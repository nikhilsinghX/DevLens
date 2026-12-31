"""Local invite gateway. Each account has a dedicated loopback staging worker."""

import hashlib
import json
import os
import re
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse


def create_app(accounts=None, *, transport=None):
    if accounts is None:
        accounts = json.loads(os.environ["DEVLENS_ACCOUNTS"])
    if not isinstance(accounts, list) or not accounts:
        raise ValueError("Configure isolated workers")
    workers = {}
    keys = set()
    ports = set()
    for account in accounts:
        digest = account["digest"]
        port = account["port"]
        key = account["invite"]
        if (
            not re.fullmatch("[a-f0-9]{64}", digest)
            or type(port) is not int
            or not 1024 <= port <= 65535
            or not re.fullmatch("[a-zA-Z0-9_-]{43,128}", key)
            or digest in workers
            or port in ports
            or key in keys
        ):
            raise ValueError("Invalid or shared account routing")
        workers[digest] = (port, key)
        keys.add(key)
        ports.add(port)
    if any(hashlib.sha256(key.encode()).hexdigest() in workers for key in keys):
        raise ValueError("Separate login and worker credentials")

    @asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(
            transport=transport, timeout=180, trust_env=False
        ) as client:
            app.state.client = client
            yield

    app = FastAPI(openapi_url=None, lifespan=lifespan)

    @app.middleware("http")
    async def private(request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.api_route("/{path:path}", methods=["GET", "POST"])
    async def route(path: str, request: Request):
        auth = request.headers.getlist("authorization")
        token = (
            re.fullmatch(r"Bearer ([a-zA-Z0-9_-]{43,128})", auth[0])
            if len(auth) == 1
            else None
        )
        digest = hashlib.sha256(token[1].encode()).hexdigest() if token else ""
        account = workers.get(digest)
        if not account:
            return JSONResponse(
                {"detail": "Valid access key required"},
                401,
                headers={"WWW-Authenticate": "Bearer"},
            )
        if path != "ready" and not re.fullmatch(
            r"api/v1/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*", path
        ):
            return Response(status_code=404)
        port, key = account
        body = bytearray()
        async for chunk in request.stream():
            if len(body) + len(chunk) > 16384:
                return Response(status_code=413)
            body.extend(chunk)
        url = httpx.URL(
            f"http://127.0.0.1:{port}/{path}", query=request.scope["query_string"]
        )
        try:
            upstream = await app.state.client.send(
                httpx.Request(
                    request.method,
                    url,
                    headers={
                        "Authorization": f"Bearer {key}",
                        "Content-Type": "application/json",
                    },
                    content=bytes(body),
                )
            )
        except httpx.HTTPError:
            return JSONResponse({"detail": "Worker unavailable"}, 503)
        if upstream.is_redirect or upstream.status_code == 401:
            return JSONResponse({"detail": "Worker configuration error"}, 502)
        headers = {
            k: v
            for k, v in upstream.headers.items()
            if k in {"content-type", "retry-after"}
        }
        return Response(
            upstream.content, status_code=upstream.status_code, headers=headers
        )

    return app
