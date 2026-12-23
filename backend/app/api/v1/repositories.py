from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.services.ingestion import Submission, execute

router = APIRouter(prefix="/api/v1")
# One local worker. Only finished snapshots can be evicted.
runs: dict[str, tuple[dict, list[str]]] = {}


@router.post("/repositories", status_code=202)
async def submit(body: Submission, tasks: BackgroundTasks):
    if any(r["status"] not in ("ready", "failed") for r, _ in runs.values()):
        raise HTTPException(409, "Another import is running. Try again shortly.")
    if len(runs) >= 3:
        runs.pop(next(iter(runs)))
    key = uuid4().hex
    run = {
        "analysis_id": key,
        "repository": body.url.removeprefix("https://github.com/"),
        "status": "queued",
        "files": [],
        "skipped": [],
        "processed": 0,
    }
    sources: list[str] = []
    runs[key] = run, sources
    tasks.add_task(execute, run, sources)
    return {"analysis_id": key, "status": "queued"}


@router.get("/analysis/{key}/status")
async def status(key: str):
    if key not in runs:
        raise HTTPException(404, "Run expired. Import again.")
    return {k: v for k, v in runs[key][0].items() if k != "_reports"}


@router.get("/analysis/{key}/files/{index}")
async def source(key: str, index: int, structure: bool = False):
    if key not in runs:
        raise HTTPException(404, "Run expired.")
    run, sources = runs[key]
    if run["status"] != "ready":
        raise HTTPException(409, "Snapshot unavailable.")
    if not 0 <= index < len(sources):
        raise HTTPException(404, "Unknown file.")
    if structure:
        return {"source": sources[index], "report": run["_reports"].get(index)}
    return {"source": sources[index]}
