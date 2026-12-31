"""Disposable two-user gateway load test. Requires local_db.py start."""

import hashlib
import os
import secrets
import socket
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from statistics import median
from time import monotonic, sleep

import httpx
from fastapi.testclient import TestClient

from app.gateway import create_app
from rehearsal import database, worker


@contextmanager
def serving(profile, cache):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    login = secrets.token_urlsafe(32)
    invite = profile["DEVLENS_INVITE"]
    account = {
        "digest": hashlib.sha256(login.encode()).hexdigest(),
        "invite": invite,
        "port": port,
    }
    env = {
        k: v
        for k, v in os.environ.items()
        if k
        not in {
            "MIGRATION_DATABASE_URL",
            "GITHUB_TOKEN",
            "LLM_API_KEY",
            "DEVLENS_ACCOUNTS",
        }
    }
    with subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.staging:create_app",
            "--factory",
            "--port",
            str(port),
            "--host",
            "127.0.0.1",
            "--log-level",
            "warning",
        ],
        env={**env, **profile, "DEVLENS_QUERY_CACHE": cache},
    ) as proc:
        try:
            with httpx.Client(trust_env=False) as check:
                for _ in range(180):
                    if proc.poll() is not None:
                        raise RuntimeError("Worker stopped")
                    try:
                        check.get(f"http://127.0.0.1:{port}/health").raise_for_status()
                        break
                    except httpx.ConnectError:
                        sleep(0.5)
                else:
                    raise TimeoutError("Worker startup")
            yield account, {"Authorization": "Bearer " + login}
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=15)


def run(profiles, ids, mode):
    with (
        serving(profiles[0], mode) as a,
        serving(profiles[1], mode) as b,
        TestClient(create_app([a[0], b[0]])) as client,
    ):

        def visit(i):
            auth = (a, b)[i][1]
            history = (
                client.get("/api/v1/repositories", headers=auth)
                .raise_for_status()
                .json()
            )
            assert {item["analysis_id"] for item in history["items"]} == set(ids[i])
            other = ids[1 - i][1]
            assert (
                client.get(f"/api/v1/analysis/{other}/status", headers=auth).status_code
                == 404
            )
            times = []
            for n in range(10):
                start = monotonic()
                response = client.post(
                    f"/api/v1/analysis/{ids[i][1]}/search",
                    headers=auth,
                    json={"query": "retry_limit", "mode": "hybrid"},
                )
                elapsed = 1000 * (monotonic() - start)
                result = response.raise_for_status().json()
                assert "return 9" in result["items"][0]["content"]
                if n:
                    times.append(elapsed)
            assert (
                client.post("/api/v1/repositories", headers=auth, json={}).status_code
                == 429
            )
            return times

        with ThreadPoolExecutor(2) as pool:
            samples = sorted(t for group in pool.map(visit, range(2)) for t in group)
        print(
            mode,
            len(samples),
            "warm requests, median ms",
            round(median(samples), 2),
            "max ms",
            round(max(samples), 2),
            flush=True,
        )


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Enable assertions")
    with database() as left, database() as right:
        profiles = [left, right]
        with ThreadPoolExecutor(2) as pool:
            ids = list(pool.map(worker, profiles, ["seed", "seed"]))
        for policy in ("off", "on", "on", "off"):
            run(profiles, ids, policy)
