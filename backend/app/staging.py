"""Single invite, single worker rehearsal. Never mount the desktop app publicly."""

import os
import secrets
from collections import deque
from time import monotonic

from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import JSONResponse

from app.api.v1.repositories import router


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
