"""Single invite, single worker rehearsal. Never mount the desktop app publicly."""

import os
import secrets
from collections import deque
from functools import lru_cache
from hashlib import file_digest
from pathlib import Path
from time import monotonic

from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.ai import embeddings, rag
from app.api.v1.repositories import router
from app.database import snapshots


@lru_cache(maxsize=8)
def verified(path, expected, size, modified):
    # File metadata invalidates cached reads when a weight is replaced.
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest() == expected


def assets_ready():
    assets = {
        embeddings.CACHE / Path(name).name: digest
        for name, digest in embeddings.FILES.items()
    }
    assets[rag.PATH] = rag.SHA
    for path, expected in assets.items():
        info = path.stat()
        if not verified(path, expected, info.st_size, info.st_mtime_ns):
            return False
    return True


def schema_ready():
    with snapshots.engine().connect() as db:
        for table in ("analysis_runs", "code_chunks", "chunk_embeddings"):
            db.execute(text(f"SELECT 1 FROM {table} LIMIT 0"))
    return True


def create_app():
    key = os.getenv("DEVLENS_INVITE", "")
    if len(key) < 43 or not key.isascii() or not os.getenv("DATABASE_URL"):
        raise RuntimeError("Set an isolated database and a random 32-byte invite")
    app = FastAPI(openapi_url=None)
    # Only include repository routes. No sandbox execution in this profile.
    allowed = APIRouter(
        routes=[r for r in router.routes if not r.path.endswith("/sandbox")]
    )
    app.include_router(allowed)
    calls = deque()
    writes = deque()

    @app.get("/ready")
    def readiness():
        checks = {}
        for label, check in (("storage", schema_ready), ("model_files", assets_ready)):
            try:
                checks[label] = check()
            except (OSError, SQLAlchemyError):
                checks[label] = False
        return JSONResponse(checks, status_code=200 if all(checks.values()) else 503)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if request.url.path == "/health" and request.method == "GET":
            return JSONResponse({"status": "ok"})
        if not secrets.compare_digest(
            request.headers.get("authorization", "").encode(), f"Bearer {key}".encode()
        ):
            return JSONResponse({"detail": "Invite required"}, 401)
        now = monotonic()
        limits = [(calls, 120)]
        if request.method != "GET":
            limits.append((writes, 10))
        for queue, cap in limits:
            while queue and queue[0] <= now - 60:
                queue.popleft()
            if len(queue) >= cap:
                return JSONResponse(
                    {"detail": "Wait before retrying"},
                    429,
                    headers={"Retry-After": "60"},
                )
        for queue, _ in limits:
            queue.append(now)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    return app
