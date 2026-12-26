import asyncio
import itertools
import os
import re
import shutil
import uuid
from pathlib import Path
 
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
 
from pipeline.virustotal import VirusTotalClient, verdict_from
 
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
 
# Every new file and job gets the next number (1, 2, 3...). When two files are the
# same size, the smaller number (the one that arrived first) goes first.
arrival = itertools.count(1)
# The two background workers. None means "not running right now".
# Keeping them in this dict also stops Python from throwing a running task away.
workers: dict[str, asyncio.Task | None] = {"scan": None, "convert": None}
 
 
def safe_name(name: str, index: int) -> str:
    base = re.sub(r"[^A-Za-z0-9._-]", "_", Path(name).name)
    return f"{index:03d}_{base}"
 
 
def save_upload(upload: UploadFile, dest: Path):
    with dest.open("wb") as out:
        shutil.copyfileobj(upload.file, out, 1024 * 1024)
 
 
@app.get("/health")
def health_check():
    return {"status": "ok"}
 
# A hash is only hex digits (0-9, a-f): 32 of them for MD5, 40 for SHA-1, 64 for SHA-256.
HASH_RE = re.compile(r"[0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{64}")


@app.get("/hashes/{value}")
async def search_hash(value: str):
    """Look up a hash on VirusTotal, without uploading anything.

    This only finds files VirusTotal has seen before. It costs one VirusTotal
    request, and it waits its turn behind any scan that is running (rate limit).
    """
    value = value.strip().lower()
    if not HASH_RE.fullmatch(value):
        raise HTTPException(400, "That isn't an MD5, SHA-1 or SHA-256 hash.")
    try:
        attrs = await vt.lookup(value)
    except Exception:
        raise HTTPException(502, "Couldn't reach VirusTotal. Try again in a minute.")
    if attrs is None:
        raise HTTPException(404, "VirusTotal has never seen a file with this hash.")

    sha256 = attrs.get("sha256", value)  # the report link always uses the SHA-256
    return {
        "hash": value,
        "sha256": sha256,
        "name": attrs.get("meaningful_name") or (attrs.get("names") or [None])[0],
        "type": attrs.get("type_description"),
        "size": attrs.get("size"),
        "last_analysis_date": attrs.get("last_analysis_date"),  # seconds since 1970
        **verdict_from(attrs, sha256),
    }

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
        items.append({
            "name": name,
            "path": str(dest),
            "size": dest.stat().st_size,  # in bytes, used to put small files first
            "seq": next(arrival),
            "status": "queued",
        })
 
    if not items:
        shutil.rmtree(job_dir)
        raise HTTPException(400, "No .pcap, .cap or .pcapng files received.")
 
    jobs[job_id] = {"id": job_id, "status": "running", "overall": None, "files": items}
    wake_worker("scan", scan_worker)
    return {"job_id": job_id}
 
 
# ---------- The processing queue: smallest first, one at a time ----------
 
def scan_line():
    """Every file still waiting for VirusTotal, from every job, in the order they will go."""
    waiting = [
        (item, job)
        for job in jobs.values()
        for item in job["files"]
        if item["status"] == "queued"
    ]
    return sorted(waiting, key=lambda pair: (pair[0]["size"], pair[0]["seq"]))
 
 
def convert_line():
    """Every job waiting for CICFlowMeter, smallest total size first."""
    waiting = [job for job in jobs.values() if job.get("conversion", {}).get("status") == "queued"]
    return sorted(waiting, key=lambda job: (job["conversion"]["size"], job["conversion"]["seq"]))
 
 
def wake_worker(name: str, worker):
    """Start the worker if it isn't already running. Calling this twice is harmless."""
    task = workers[name]
    if task is None or task.done():
        workers[name] = asyncio.create_task(worker())
 
 
async def scan_worker():
    """Scan the smallest waiting file, then the next smallest, until nothing is left."""
    while line := scan_line():
        item, job = line[0]
        item["status"] = "scanning"
        try:
            item.update(await vt.scan_file(item["path"]))
            item["status"] = "done"
        except Exception as exc:
            item["status"] = "error"
            item["error"] = str(exc)
        if all(f["status"] in ("done", "error") for f in job["files"]):
            finish_job(job)
 
 
async def convert_worker():
    """Convert one job at a time, so two CICFlowMeters never share the small server."""
    while line := convert_line():
        await run_conversion(line[0]["id"])
 
 
def finish_job(job: dict):
    """All files of the job are scanned: work out the overall flag."""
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
    # Place in the queue: 1 means "next in line", 2 means "one file before it", and so on.
    # Files that aren't waiting get None (null in the JSON).
    places = {item["seq"]: n for n, (item, _) in enumerate(scan_line(), start=1)}
    files = [
        {**{k: v for k, v in f.items() if k != "path"}, "queue_position": places.get(f["seq"])}
        for f in job["files"]
    ]
    result = {**job, "files": files}
    if job.get("conversion", {}).get("status") == "queued":
        place = [j["id"] for j in convert_line()].index(job_id) + 1
        result["conversion"] = {**job["conversion"], "queue_position": place}
    return result
 
 
@app.post("/analyses/{job_id}/convert")
async def start_conversion(job_id: str):
    job = jobs.get(job_id)
    if job is None:
        raise HTTPException(404, "Unknown analysis")
    if job["status"] != "done":
        raise HTTPException(409, "Wait for the VirusTotal scan to finish first.")
    if job.get("conversion", {}).get("status") in ("queued", "running", "done"):
        return {"status": job["conversion"]["status"]}  # pressing twice does nothing
    if not (UPLOADS / job_id).exists():
        raise HTTPException(410, "The uploaded files are gone. Please upload them again.")
 
    job["conversion"] = {
        "status": "queued",
        "size": sum(f["size"] for f in job["files"]),
        "seq": next(arrival),
    }
    wake_worker("convert", convert_worker)
    return {"status": "queued"}
 
 
async def run_conversion(job_id: str):
    job = jobs[job_id]
    job["conversion"]["status"] = "running"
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