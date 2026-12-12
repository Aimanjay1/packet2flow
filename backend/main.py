import asyncio
import os
import re
import shutil
import uuid
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from pipeline.virustotal import VirusTotalClient

from fastapi.responses import FileResponse

from pipeline.flows import convert_folder
from pipeline.summary import summarise

load_dotenv()
API_KEY = os.environ.get("VT_API_KEY")
if not API_KEY:
    raise RuntimeError("VT_API_KEY is not set. Add it to backend/.env")

BASE_DIR = Path(__file__).parent
UPLOADS = BASE_DIR / "uploads"
OUTPUTS = BASE_DIR / "outputs"
ALLOWED = {".pcap", ".cap", ".pcapng"}

ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]

app = FastAPI(title="Packet2Flow API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

vt = VirusTotalClient(API_KEY)
jobs: dict[str, dict] = {}
_tasks: set[asyncio.Task] = set()


def safe_name(name: str, index: int) -> str:
    base = re.sub(r"[^A-Za-z0-9._-]", "_", Path(name).name)
    return f"{index:03d}_{base}"


def save_upload(upload: UploadFile, dest: Path):
    with dest.open("wb") as out:
        shutil.copyfileobj(upload.file, out, 1024 * 1024)


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/analyses")
async def create_analysis(files: list[UploadFile] = File(...)):
    job_id = uuid.uuid4().hex
    job_dir = UPLOADS / job_id
    job_dir.mkdir(parents=True)

    items = []
    for i, upload in enumerate(files):
        name = upload.filename or f"file{i}"
        if Path(name).suffix.lower() not in ALLOWED:
            continue
        dest = job_dir / safe_name(name, i)
        await asyncio.to_thread(save_upload, upload, dest)
        items.append({"name": name, "path": str(dest), "status": "queued"})

    if not items:
        shutil.rmtree(job_dir)
        raise HTTPException(400, "No .pcap, .cap or .pcapng files received.")

    jobs[job_id] = {"id": job_id, "status": "running", "overall": None, "files": items}
    start_task(run_scan(job_id))
    return {"job_id": job_id}


async def run_scan(job_id: str):
    job = jobs[job_id]
    for item in job["files"]:
        item["status"] = "scanning"
        try:
            item.update(await vt.scan_file(item["path"]))
            item["status"] = "done"
        except Exception as exc:
            item["status"] = "error"
            item["error"] = str(exc)

    flags = {f.get("flag") for f in job["files"]}
    job["overall"] = (
        "malicious" if "malicious" in flags
        else "suspicious" if "suspicious" in flags
        else "clean" if "clean" in flags
        else None
    )
    job["status"] = "done"


@app.get("/analyses/{job_id}")
def get_analysis(job_id: str):
    job = jobs.get(job_id)
    if job is None:
        raise HTTPException(404, "Unknown analysis")
    files = [{k: v for k, v in f.items() if k != "path"} for f in job["files"]]
    return {**job, "files": files}

def start_task(coro):
    """Run a job in the background and keep a reference so it isn't lost."""
    task = asyncio.create_task(coro)
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)

@app.post("/analyses/{job_id}/convert")
async def start_conversion(job_id: str):
    job = jobs.get(job_id)
    if job is None:
        raise HTTPException(404, "Unknown analysis")
    if job["status"] != "done":
        raise HTTPException(409, "Wait for the VirusTotal scan to finish first.")
    if job.get("conversion", {}).get("status") in ("running", "done"):
        return {"status": job["conversion"]["status"]}  # pressing twice does nothing
    if not (UPLOADS / job_id).exists():
        raise HTTPException(410, "The uploaded files are gone. Please upload them again.")

    job["conversion"] = {"status": "running"}
    start_task(run_conversion(job_id))
    return {"status": "running"}


async def run_conversion(job_id: str):
    job = jobs[job_id]
    pcaps = [Path(f["path"]) for f in job["files"]]
    try:
        csv_files = await asyncio.to_thread(convert_folder, pcaps, OUTPUTS / job_id)
        summary = await asyncio.to_thread(summarise, csv_files)
        job["conversion"] = {
            "status": "done",
            "csv_files": [p.name for p in csv_files],
            "summary": summary,
        }
        # The captures are no longer needed, so don't keep them on the server.
        # (After an error we keep them, so "Try again" still has something to convert.)
        shutil.rmtree(UPLOADS / job_id, ignore_errors=True)
    except Exception as exc:
        job["conversion"] = {"status": "error", "error": str(exc)}


@app.get("/analyses/{job_id}/csv/{name}")
def download_csv(job_id: str, name: str):
    job = jobs.get(job_id)
    allowed = job.get("conversion", {}).get("csv_files", []) if job else []
    if name not in allowed:  # only files this job produced, never any other path
        raise HTTPException(404, "Unknown CSV file")
    return FileResponse(OUTPUTS / job_id / name, media_type="text/csv", filename=name)