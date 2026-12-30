import asyncio
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import SQLAlchemyError

from app.ai import evidence, rag
from app.analyzers import evolution, review, setup
from app.analyzers.architecture import describe
from app.analyzers.dependencies import build_graph
from app.database import chunks, snapshots
from app.database.search import search
from app.services import isolated
from app.services.ingestion import Submission, execute

router = APIRouter(prefix="/api/v1")
# Progress is process-local. On commit, reads move to PostgreSQL.
active_imports: dict[str, asyncio.Task] = {}
runs: dict[str, tuple[dict, list[str]]] = {}


def read_db(operation, *args):
    try:
        return operation(*args)
    except (SQLAlchemyError, OSError, ValueError, KeyError) as exc:
        raise HTTPException(
            503, "Database unavailable. Check the local server and migrations."
        ) from exc


async def process(run, sources):
    key = run["analysis_id"]
    task = asyncio.current_task()
    assert task is not None
    active_imports[key] = task
    try:
        await execute(run, sources)
    except asyncio.CancelledError as exc:
        if exc.args != ("user-cancel",):
            raise
        sources.clear()
        run.pop("_reports", None)
        run.update(status="failed", error="Import cancelled.", files=[])
        return
    finally:
        active_imports.pop(key, None)
    final = run.copy()
    run["status"] = "saving"
    try:
        await asyncio.to_thread(snapshots.save, final, sources)
    except (SQLAlchemyError, OSError, ValueError, KeyError):
        runs[key] = (
            {
                "analysis_id": key,
                "repository": run["repository"],
                "status": "failed",
                "error": "Snapshot could not be saved. Check PostgreSQL and retry.",
                "files": [],
                "skipped": [],
            },
            [],
        )
    else:
        runs.pop(key, None)


@router.post("/repositories", status_code=202)
async def submit(body: Submission, tasks: BackgroundTasks):
    await asyncio.to_thread(read_db, snapshots.health)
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
    tasks.add_task(process, run, sources)
    return {"analysis_id": key, "status": "queued"}


@router.post("/analysis/{key}/cancel", status_code=202)
async def cancel_import(key: str):
    task = active_imports.get(key)
    if not task or key not in runs:
        raise HTTPException(409, "Import is no longer cancellable. Check History.")
    run = runs[key][0]
    if run["status"] not in ("resolving", "listing", "downloading", "analyzing"):
        raise HTTPException(409, "This stage cannot be cancelled.")
    run["status"] = "cancelling"
    task.cancel("user-cancel")
    return {"analysis_id": key, "status": "cancelling"}


@router.get("/database")
def database():
    return read_db(snapshots.health)


@router.get("/repositories")
def history(limit: int = Query(10, ge=1, le=100), offset: int = Query(0, ge=0)):
    return read_db(snapshots.history, limit, offset)


@router.get("/analysis/{key}/status")
async def status(key: str):
    if key in runs:
        return {k: v for k, v in runs[key][0].items() if k != "_reports"}
    state = await asyncio.to_thread(read_db, snapshots.status, key)
    if state is None:
        raise HTTPException(404, "Unknown analysis.")
    return state


@router.get("/analysis/{key}/files/{index}")
async def source(key: str, index: int, structure: bool = False):
    if not 0 <= index < 200:
        raise HTTPException(404, "Unknown file.")
    if key in runs:
        run, sources = runs[key]
        if run["status"] != "ready":
            raise HTTPException(409, "Snapshot unavailable.")
        if index >= len(sources):
            raise HTTPException(404, "Unknown file.")
        result = {"source": sources[index]}
        if structure:
            result["report"] = run["_reports"].get(index)
        return result
    result = await asyncio.to_thread(read_db, snapshots.source, key, index, structure)
    if result is None:
        raise HTTPException(404, "Unknown file.")
    return result


@router.get("/analysis/{key}/graph")
def graph(key: str):
    if key in runs:
        raise HTTPException(409, "Snapshot unavailable.")
    state, files, imports = read_db(snapshots.graph_inputs, key)
    if state is None:
        raise HTTPException(404, "Unknown analysis.")
    if state != "ready":
        raise HTTPException(409, "Snapshot unavailable.")
    return build_graph(files, imports)


@router.get("/analysis/{key}/files/{index}/chunks")
def file_chunks(
    key: str, index: int, strategy: Literal["structure", "fixed"] = "structure"
):
    if key in runs:
        raise HTTPException(409, "Snapshot unavailable.")
    if not 0 <= index < 200:
        raise HTTPException(404, "Unknown file.")
    result = read_db(chunks.read, read_db(snapshots.engine), key, index, strategy)
    if result is None:
        raise HTTPException(404, "Unknown file.")
    if not result["complete"]:
        raise HTTPException(409, "Chunk backfill required.")
    return result


class SearchRequest(BaseModel):
    mode: Literal["semantic", "hybrid"] = "semantic"
    model_config = ConfigDict(str_strip_whitespace=True)
    query: str = Field(min_length=1, max_length=500)
    limit: int = Field(default=5, ge=1, le=20)


@router.post("/analysis/{key}/search")
def vector_search(key: str, body: SearchRequest):
    if key in runs:
        raise HTTPException(409, "Snapshot unavailable.")
    try:
        state, result = search(key, body.query, body.limit, body.mode)
    except (SQLAlchemyError, ValueError, OSError) as exc:
        raise HTTPException(
            503, "Check the local embedding model and database migrations."
        ) from exc
    if state is None:
        raise HTTPException(404, "Unknown analysis.")
    if state != "ready":
        raise HTTPException(409, "Snapshot unavailable.")
    return result


class Focus(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    run_id: str = Field(min_length=1, max_length=100)
    position: int = Field(ge=0, lt=200)
    ordinal: int = Field(ge=0)
    previous: str | None = Field(default=None, min_length=1, max_length=500)


@router.get("/runtime")
def runtime():
    return {
        "default": rag.DEFAULT,
        "installed": [s for s in rag.MODELS if rag.weights(s).is_file()],
    }


class Question(BaseModel):
    size: Literal["1.5b", "0.5b"] | None = None
    focus: Focus | None = None
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    query: str = Field(min_length=1, max_length=500)


def checked_passages(key, hits):
    """Match retrieved evidence to stored chunks before generation."""
    files = {}
    for hit in hits:
        pos = hit["position"]
        if pos not in files:
            files[pos] = file_chunks(key, pos)
        file = files[pos]
        if file["run_id"] != key or file["path"] != hit["path"]:
            continue
        item = next((c for c in file["items"] if c["ordinal"] == hit["ordinal"]), None)
        if (
            item
            and not item["blank"]
            and all(item[field] == hit[field] for field in ("start", "end", "content"))
        ):
            yield hit


@router.post("/analysis/{key}/ask")
def ask_repository(key: str, body: Question, response: Response):
    response.headers["Cache-Control"] = "no-store"
    focus = body.focus
    query = body.query
    if focus:
        if focus.run_id != key:
            raise HTTPException(409, "Choose a source from this snapshot.")
        file = file_chunks(key, focus.position)
        passage = next(
            (
                x
                for x in file["items"]
                if x["ordinal"] == focus.ordinal and not x["blank"]
            ),
            None,
        )
        if passage is None:
            raise HTTPException(404, "Unknown passage.")
        hits = [dict(passage, path=file["path"], position=focus.position)]
        if focus.previous:
            query = f"Previous question for context only: {focus.previous}\nFollow-up about this passage: {body.query}"
        else:
            query = (
                "Use one short direct quote from the passage, including the name and its value. Question: "
                + body.query
            )
    else:
        result = vector_search(key, SearchRequest(query=query, limit=8, mode="hybrid"))
        if result["remaining"]:
            return {
                "status": "indexing",
                "remaining": result["remaining"],
                "total": result["total"],
            }
        hits = result["items"]
    metadata = read_db(snapshots.status, key)
    if not metadata or metadata["status"] != "ready":
        raise HTTPException(409, "Choose a ready snapshot.")
    scope = {
        "run_id": key,
        "repository": metadata["repository"],
        "revision": metadata.get("commit"),
        "loaded": len(metadata["files"]),
        "skipped": len(metadata.get("skipped", [])),
        "inference": "local",
    }
    candidates = hits if focus else checked_passages(key, hits)
    verified = [
        h for h in candidates if evidence.related(body.query, h, focused=bool(focus))
    ]
    if hits and not verified:
        return dict(rag.validate("", []), reason="unrelated", scope=scope)
    try:
        options = {"size": body.size} if body.size else {}
        result = rag.answer(query, verified, focused=bool(focus), **options)
    except (ValueError, RuntimeError, OSError, ImportError) as exc:
        raise HTTPException(
            503,
            "Local generation unavailable. Check the runtime and run python -m app.ai.rag in backend.",
        ) from exc
    if result.get("status") == "answered":
        sources = result.get("sources", [])
        if (
            not sources
            or any(
                not any(
                    all(
                        s.get(k) == h[k]
                        for k in (
                            "path",
                            "position",
                            "ordinal",
                            "content",
                            "start",
                            "end",
                        )
                    )
                    for h in verified
                )
                for s in sources
            )
            or not evidence.supported(result["answer"], sources)
        ):
            return dict(rag.validate("", []), reason="unsupported_claim", scope=scope)
    return dict(result, scope=scope)


@router.get("/analysis/{key}/evolution")
def evolution_history(key: str):
    result = read_db(evolution.timeline, key)
    if result is None:
        raise HTTPException(404, "Unknown analysis.")
    return result


@router.get("/analysis/{key}/compare/{base}")
def comparison(key: str, base: str):
    if key in runs or base in runs:
        raise HTTPException(409, "Wait for both snapshots to finish.")
    result = read_db(evolution.compare, base, key)
    if result is None:
        raise HTTPException(404, "Unknown analysis.")
    if result == "pending":
        raise HTTPException(409, "Both snapshots must be ready.")
    if result == "invalid":
        raise HTTPException(
            422, "Select two different snapshots of the same repository."
        )
    return result


@router.get("/analysis/{key}/review")
def code_review(key: str):
    return review_result(key, False)


@router.get("/analysis/{key}/health")
def repository_health(key: str):
    return review_result(key, True)


def review_result(key, health):
    if key in runs:
        raise HTTPException(409, "Wait for analysis to finish.")
    result = read_db(review.review, key, health)
    if result is None:
        raise HTTPException(404, "Unknown analysis.")
    if result == "pending":
        raise HTTPException(409, "Choose a ready snapshot.")
    return result


@router.get("/analysis/{key}/architecture")
def architecture(key: str, start: int | None = None):
    if key in runs:
        raise HTTPException(409, "Snapshot unavailable.")
    state, files, imports = read_db(snapshots.graph_inputs, key, True)
    if state is None:
        raise HTTPException(404, "Unknown analysis.")
    if state != "ready":
        raise HTTPException(409, "Snapshot unavailable.")
    result = describe(files, imports, start)
    if result is None:
        raise HTTPException(404, "Unknown Python file.")
    return result


@router.get("/analysis/{key}/overview-files")
def overview_files(key: str):
    """Read the bounded local snapshot once for the shared browser analyzer."""
    if key in runs:
        raise HTTPException(409, "Snapshot unavailable.")
    state, rows, skipped = read_db(snapshots.setup_inputs, key)
    if state is None:
        raise HTTPException(404, "Unknown analysis.")
    if state != "ready":
        raise HTTPException(409, "Snapshot unavailable.")
    return {
        "files": [{"path": path, "text": source} for path, source in rows],
        "partial": bool(skipped),
    }


@router.get("/analysis/{key}/setup")
def setup_report(key: str):
    if key in runs:
        raise HTTPException(409, "Snapshot unavailable.")
    state, rows, skipped = read_db(snapshots.setup_inputs, key)
    if state is None:
        raise HTTPException(404, "Unknown analysis.")
    if state != "ready":
        raise HTTPException(409, "Snapshot unavailable.")
    return setup.diagnose(rows, skipped)


class SandboxRun(BaseModel):
    model_config = ConfigDict(extra="forbid")
    entry: str | None = Field(min_length=1, max_length=512)


@router.post("/analysis/{key}/sandbox")
def sandbox(key: str, body: SandboxRun, request: Request):
    if request.headers.get("x-devlens-run") != "1" or request.headers.get(
        "origin"
    ) not in {"http://127.0.0.1:3000", "http://localhost:3000"}:
        raise HTTPException(403, "Local workspace only.")
    if key in runs:
        raise HTTPException(409, "Snapshot unavailable.")
    state, rows, _ = read_db(snapshots.setup_inputs, key)
    if state is None:
        raise HTTPException(404, "Unknown analysis.")
    if state != "ready":
        raise HTTPException(409, "Snapshot unavailable.")
    if body.entry is None:
        return isolated.execute(
            "check.mjs",
            [
                (
                    "check.mjs",
                    'import {value} from "./value.js";console.log(value,typeof process,typeof fetch)',
                ),
                ("value.js", "export const value = 6*7;"),
            ],
        )
    return isolated.execute(body.entry, rows)
