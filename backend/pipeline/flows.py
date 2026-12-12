"""Turn PCAP files into flow CSVs with CICFlowMeter (github.com/ahlashkari/CICFlowMeter)."""

import os
import shutil
import subprocess
import sys
from pathlib import Path


class FlowError(Exception):
    pass


def cicflowmeter_command() -> Path:
    """Where the `cfm` launcher is. Set CICFLOWMETER_HOME to the unzipped CICFlowMeter folder."""
    home = os.environ.get("CICFLOWMETER_HOME")
    if not home:
        raise FlowError("CICFLOWMETER_HOME is not set. Add it to backend/.env")
    cfm = Path(home) / "bin" / ("cfm.bat" if sys.platform == "win32" else "cfm")
    if not cfm.exists():
        raise FlowError(f"CICFlowMeter launcher not found at {cfm}")
    return cfm


def convert_folder(pcap_files: list[Path], out_dir: Path, timeout: int = 1800) -> list[Path]:
    """Run CICFlowMeter on the given captures and return the CSV files it wrote.

    Runs one program and waits for it, so call it with asyncio.to_thread()
    from async code.
    """
    cfm = cicflowmeter_command()
    in_dir = out_dir / "_input"
    in_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    # CICFlowMeter skips files it doesn't think are captures, and it ignores
    # names ending in .pcapng. libpcap can still read pcapng, so we give every
    # file a .pcap name. A hard link costs no extra disk space; copy if that fails.
    for src in pcap_files:
        dest = in_dir / (src.stem + ".pcap")
        try:
            os.link(src, dest)
        except OSError:
            shutil.copy2(src, dest)

    # The launcher looks for its native library at "../lib/native", relative to
    # the folder it is started from. Giving the full path lets us start it anywhere.
    native = Path(cfm).parent.parent / "lib" / "native"
    env = {**os.environ, "JAVA_OPTS": f"-Xmx256m -Djava.library.path={native}"}

    try:
        result = subprocess.run(
            [str(cfm), str(in_dir), str(out_dir)],
            env=env,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        raise FlowError("CICFlowMeter took too long and was stopped")
    finally:
        shutil.rmtree(in_dir, ignore_errors=True)

    csv_files = sorted(out_dir.glob("*_Flow.csv"))
    if result.returncode != 0 or not csv_files:
        # Show the end of CICFlowMeter's own output: that's where the reason is.
        tail = (result.stdout + result.stderr).strip()[-1500:]
        raise FlowError(f"CICFlowMeter failed (exit code {result.returncode}). {tail}")
    return csv_files