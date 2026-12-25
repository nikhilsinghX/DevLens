"""Supervise one disposable offline JavaScript process per local API worker."""

import json
import os
import shutil
import subprocess
import threading
from pathlib import Path

RUNNER = Path(__file__).resolve().parents[3] / "runner"
SLOT = threading.BoundedSemaphore(1)
WALL_SECONDS = 5
MAX_BYTES = 1_000_000


def execute(entry, rows):
    if not SLOT.acquire(blocking=False):
        return {"status": "busy"}
    try:
        return _execute(entry, rows)
    finally:
        SLOT.release()


def _execute(entry, rows):
    modules = []
    size = 0
    for name, source in rows:
        if not name.endswith((".js", ".mjs")):
            continue
        if (
            len(name) > 512
            or "\\" in name
            or ":" in name
            or "\x00" in name
            or "\x00" in source
            or any(
                part in {"", ".", "..", "node_modules"} or part.startswith(".env")
                for part in name.split("/")
            )
        ):
            return {"status": "unsupported"}
        size += len(name.encode()) + len(source.encode())
        if size > MAX_BYTES or len(modules) >= 200:
            return {"status": "too_large"}
        modules.append((name, source))
    if entry not in dict(modules):
        return {"status": "unsupported"}
    node = shutil.which("node")
    if (
        not node
        or not (RUNNER / "node_modules/quickjs-emscripten/package.json").is_file()
    ):
        return {"status": "unavailable"}
    # No inherited credentials, search path, NODE_OPTIONS or user profile.
    env = {"SystemRoot": os.environ["SystemRoot"]} if os.name == "nt" else {}
    command = [
        node,
        "--permission",
        f"--allow-fs-read={RUNNER}",
        "--max-old-space-size=64",
        "--wasm-max-mem-pages=512",
        str(RUNNER / "worker.cjs"),
    ]
    try:
        proc = subprocess.run(
            command,
            input=json.dumps({"entry": entry, "modules": modules}).encode(),
            cwd=RUNNER,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=WALL_SECONDS,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            check=False,
        )
        if proc.returncode or len(proc.stdout) > 32768:
            return {"status": "failed"}
        result = json.loads(proc.stdout)
        if result["status"] in {"limit", "blocked", "failed"}:
            return {"status": result["status"]}
        if result["status"] == "completed" and isinstance(result.get("output"), str):
            return {"status": "completed", "output": result["output"][:4096]}
    except subprocess.TimeoutExpired:
        return {"status": "timeout"}
    except (ValueError, KeyError, TypeError, OSError):
        return {"status": "unavailable"}
    return {"status": "failed"}
