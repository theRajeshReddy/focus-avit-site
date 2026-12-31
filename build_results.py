"""Export public aggregate benchmark rows for the static results explorer."""
import csv
import json
from pathlib import Path
import sys

studies = [
    ("cross_device/combined_summary.csv", "T4/L4 full comparison"),
    ("baseline/summary.csv", "Local baseline comparison"),
    ("adaptive/summary.csv", "Adaptive sampling"),
    ("detector/summary.csv", "Recovery detector"),
    ("memory/summary.csv", "Object memory"),
    ("memory_controls/full/summary.csv", "Retrospective memory controls"),
]
root = Path(sys.argv[1])
groups = []
for filename, label in studies:
    source = "paper_evidence/" + filename
    with (root / source).open(newline="", encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream))
    groups.append({"label": label, "source": source, "rows": rows})
output = Path(__file__).parent / "assets" / "results.json"
output.write_text(json.dumps(groups, separators=(",", ":")) + "\n", encoding="utf-8")
