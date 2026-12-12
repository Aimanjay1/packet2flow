"""Read CICFlowMeter CSVs and boil them down to a few small numbers for the charts."""

import csv
from collections import Counter
from datetime import datetime
from pathlib import Path

PROTOCOLS = {"6": "TCP", "17": "UDP", "1": "ICMP", "0": "Other"}
TIME_FORMAT = "%d/%m/%Y %I:%M:%S %p"  # how CICFlowMeter writes "Timestamp"


def _number(value: str) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def summarise(csv_files: list[Path], top: int = 10) -> dict:
    """Go through every flow row once and count what the charts need.

    Reads one row at a time, so even a CSV of hundreds of MB uses little memory.
    """
    flows = 0
    total_bytes = 0.0
    protocols = Counter()
    dst_ports = Counter()
    bytes_by_src = Counter()
    flows_per_minute = Counter()

    for path in csv_files:
        with path.open(newline="", encoding="utf-8", errors="replace") as f:
            for row in csv.DictReader(f):
                flows += 1
                size = _number(row.get("Total Length of Fwd Packet")) + _number(
                    row.get("Total Length of Bwd Packet")
                )
                total_bytes += size
                protocols[PROTOCOLS.get(row.get("Protocol", ""), "Other")] += 1
                dst_ports[row.get("Dst Port", "?")] += 1
                bytes_by_src[row.get("Src IP", "?")] += size
                try:
                    start = datetime.strptime(row.get("Timestamp", ""), TIME_FORMAT)
                    flows_per_minute[start.strftime("%Y-%m-%d %H:%M")] += 1
                except ValueError:
                    pass  # a row with an odd timestamp still counts, just not on the timeline

    return {
        "flows": flows,
        "total_bytes": int(total_bytes),
        "protocols": [{"name": k, "flows": v} for k, v in protocols.most_common()],
        "top_dst_ports": [{"port": k, "flows": v} for k, v in dst_ports.most_common(top)],
        "top_talkers": [
            {"ip": k, "bytes": int(v)} for k, v in bytes_by_src.most_common(top)
        ],
        "flows_over_time": [
            {"minute": k, "flows": v} for k, v in sorted(flows_per_minute.items())
        ],
    }