"""Run a disposable parser for each Python file and aggregate only successful reports."""

import asyncio
import json
import subprocess
import sys
from pathlib import Path

from app.analyzers import structure


def parse_file(source):
    try:
        result = subprocess.run(
            [sys.executable, "-I", "-S", str(Path(structure.__file__).resolve())],
            input=source.encode("utf-8"),
            capture_output=True,
            timeout=5,
            check=True,
        )
        # JSON may contain escaped unpaired surrogates. Replace those before serving UTF-8.
        report = json.loads(result.stdout)
        clean = json.dumps(report, ensure_ascii=False).encode("utf-8", "replace")
        return json.loads(clean)
    except (OSError, subprocess.SubprocessError, ValueError):
        return {
            "status": "error",
            "message": "Parser stopped or exceeded five seconds.",
        }


async def analyze_snapshot(run, sources):
    files = [f for f in run["files"] if f["path"].lower().endswith(".py")]
    counts = {
        "python_files": len(files),
        "parsed": 0,
        "errors": 0,
        "classes": 0,
        "functions": 0,
        "methods": 0,
        "imports": 0,
        "documented": 0,
        "peak_complexity": 0,
    }
    reports = {}
    run.update(status="analyzing", summary=counts, _reports=reports)
    for file in files:
        index = file["id"]
        report = await asyncio.to_thread(parse_file, sources[index])
        reports[index] = report
        file["analysis"] = report["status"]
        if report["status"] == "error":
            counts["errors"] += 1
            continue
        counts["parsed"] += 1
        counts["imports"] += len(report["imports"])
        for symbol in report["symbols"]:
            key = {"class": "classes", "method": "methods", "function": "functions"}[
                symbol["kind"]
            ]
            counts[key] += 1
            counts["documented"] += int(bool(symbol["docstring"]))
            counts["peak_complexity"] = max(
                counts["peak_complexity"], symbol.get("complexity", 0)
            )
