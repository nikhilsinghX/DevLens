"""Summarize measured review signals without estimating repair hours."""

from collections import Counter, defaultdict
from statistics import mean


def summarize(report, stats, python_files, decisions, length):
    buckets = stats["simple"], stats["moderate"], stats["complex"]
    parsed = report["analyzed"]
    groups = defaultdict(list)
    cyclic = set()
    for item in report["findings"]:
        if item["rule"] == "Import cycle":
            cyclic.update(item["related"])
        for path in item["related"] or [item["path"]]:
            groups[path].append(item)

    def ratio(label, n, d):
        return {
            "label": label,
            "passed": n,
            "total": d,
            "percent": 100 * n / d if d else None,
        }

    calls = stats["calls"]
    metrics = [
        ratio("Documented definitions", stats["docs"], stats["definitions"]),
        ratio(f"Decision score below {decisions}", sum(buckets[:2]), sum(buckets)),
        ratio(f"Shorter than {length} lines", calls - stats["long"], calls),
        ratio("Files outside import cycles", parsed - len(cyclic), parsed),
    ]
    complete = (
        parsed == python_files
        and sum(buckets) == calls
        and all(m["total"] for m in metrics)
    )
    files = []
    for path, items in groups.items():
        counts = Counter(i["priority"] for i in items)
        files.append(
            {
                "path": path,
                "counts": counts,
                "rules": Counter(i["rule"] for i in items),
                "points": 3 * counts["High"] + 2 * counts["Medium"] + counts["Low"],
            }
        )
    return {
        "commit": report["commit"],
        "parsed": parsed,
        "python_files": python_files,
        "skipped": report["skipped"],
        "metrics": metrics,
        "index": mean(m["percent"] for m in metrics) if complete else None,
        "distribution": dict(
            zip(["1–4", f"5–{decisions - 1}", f"{decisions}+"], buckets, strict=True)
        ),
        "findings": len(report["findings"]),
        "files": sorted(files, key=lambda f: (-f["points"], f["path"])),
    }
