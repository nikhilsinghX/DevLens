"""Local-only M44 rehearsal. Use the project's private development cluster."""

import json
import os
import re
import secrets
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path

import httpx
import psycopg
from psycopg import sql
from sqlalchemy import URL
from sqlalchemy.engine import make_url

from local_db import BIN, CREDS, DATA, PORT

HOST = "127.0.0.1"


def url(name, user, password):
    return URL.create(
        "postgresql+psycopg",
        username=user,
        password=password,
        host=HOST,
        port=PORT,
        database=name,
    ).render_as_string(hide_password=False)


def archive_tool(name, program, *options, data=None):
    """Only handle synthetic trial data, never pass passwords in argv."""
    if not re.fullmatch("dl_trial_[a-f0-9]{16}", name):
        raise ValueError("Expected trial database")
    owner = json.loads(CREDS.read_text())["dl_owner"]
    return subprocess.run(
        [
            str(BIN / program),
            "-h",
            HOST,
            "-p",
            str(PORT),
            "-U",
            "dl_owner",
            "-w",
            "-d",
            name,
            *options,
        ],
        env={**os.environ, "PGPASSWORD": owner},
        check=True,
        timeout=90,
        input=data,
        stdout=subprocess.PIPE,
    ).stdout


@contextmanager
def database(archive=None):
    roles = json.loads(CREDS.read_text())
    name = "dl_trial_" + secrets.token_hex(8)
    ident = sql.Identifier(name)
    password = secrets.token_hex(32)
    admin = {
        "host": HOST,
        "port": PORT,
        "user": "dl_admin",
        "password": roles["dl_admin"],
        "autocommit": True,
    }
    with psycopg.connect(dbname="postgres", **admin) as conn:
        if (
            DATA.resolve()
            != Path(conn.execute("SHOW data_directory").fetchone()[0]).resolve()
        ):
            raise RuntimeError("Unexpected cluster")

        def command(statement, *args):
            conn.execute(sql.SQL(statement).format(ident, *args))

        command("CREATE ROLE {} LOGIN PASSWORD {}", sql.Literal(password))
        try:
            command("CREATE DATABASE {} OWNER dl_owner")
            try:
                command("REVOKE ALL ON DATABASE {} FROM PUBLIC")
                command("GRANT CONNECT ON DATABASE {} TO {}", ident)
                if archive is None:
                    owner = url(name, "dl_owner", roles["dl_owner"])
                    subprocess.run(
                        [sys.executable, "-m", "alembic", "upgrade", "head"],
                        env=dict(os.environ, MIGRATION_DATABASE_URL=owner),
                        check=True,
                    )
                else:
                    archive_tool(
                        name,
                        "pg_restore",
                        "--single-transaction",
                        "--no-owner",
                        "--no-acl",
                        data=archive,
                    )
                with psycopg.connect(dbname=name, **admin) as grant:
                    grant.execute(
                        sql.SQL(
                            "GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO {}"
                        ).format(ident)
                    )
                    grant.execute(
                        sql.SQL("REVOKE ALL ON alembic_version FROM {}").format(ident)
                    )
                yield {
                    "DATABASE_URL": url(name, name, password),
                    "DEVLENS_INVITE": secrets.token_urlsafe(32),
                }
            finally:
                command("DROP DATABASE {}")
        finally:
            command("DROP ROLE {}")


def visit(action, payload):
    from fastapi.testclient import TestClient

    from app.ai import rag
    from app.api.v1 import repositories
    from app.main import app
    from app.services.ingestion import execute
    from app.staging import create_app

    db = make_url(os.environ["DATABASE_URL"])
    if (
        db.host != HOST
        or db.port != PORT
        or db.username != db.database
        or not re.fullmatch("dl_trial_[a-f0-9]{16}", db.database or "")
    ):
        raise RuntimeError("Expected temporary local database")
    token = os.environ["DEVLENS_INVITE"]
    headers = {"Authorization": "Bearer " + token}
    with TestClient(app if action == "legacy" else create_app(), headers=headers) as c:

        def get(path):
            response = c.get("/api/v1/" + path)
            response.raise_for_status()
            return response.json()

        if action == "seed":
            assert not get("repositories")["items"]
            ids = []
            for value in (7, 9):
                source = f'def retry_limit():\n    """Return the maximum number of retry attempts allowed for a failed download."""\n    return {value}\n'.encode()

                def fixture(request, value=value, source=source):
                    path = request.url.path
                    if path.endswith("/branches/main"):
                        return httpx.Response(
                            200,
                            json={
                                "commit": {
                                    "sha": str(value) * 40,
                                    "commit": {"tree": {"sha": "root"}},
                                }
                            },
                        )
                    if path.endswith("/git/trees/root"):
                        return httpx.Response(
                            200,
                            json={
                                "tree": [
                                    {
                                        "path": "retry.py",
                                        "type": "blob",
                                        "mode": "100644",
                                        "size": len(source),
                                        "sha": "abc",
                                    }
                                ],
                                "truncated": False,
                            },
                        )
                    if path.endswith("/git/blobs/abc"):
                        return httpx.Response(200, content=source)
                    assert path == "/repos/test/demo"
                    return httpx.Response(
                        200, json={"private": False, "default_branch": "main"}
                    )

                async def ingest(run, sources):
                    await execute(run, sources, httpx.MockTransport(fixture))

                repositories.execute = ingest
                key = (
                    c.post(
                        "/api/v1/repositories",
                        json={"url": "https://github.com/test/demo"},
                    )
                    .raise_for_status()
                    .json()["analysis_id"]
                )
                assert get(f"analysis/{key}/status")["status"] == "ready"
                ids.append(key)
            return ids
        own, other = payload
        assert {r["analysis_id"] for r in get("repositories")["items"]} == set(own)
        prefix = f"analysis/{own[1]}/"
        assert "return 9" in get(prefix + "files/0")["source"]
        if action == "legacy":
            return "desktop compatibility"
        for path in ("status", "files/0", "review"):
            assert c.get(f"/api/v1/analysis/{other[1]}/{path}").status_code == 404
        assert c.get("/api/v1/" + prefix + "compare/" + other[0]).status_code == 404
        get(prefix + "review")
        get(prefix + "compare/" + own[0])
        q = {
            "query": "How many retry attempts does retry_limit allow for a failed download? Explain in a sentence."
        }

        def post(path):
            return c.post("/api/v1/" + prefix + path, json=q).raise_for_status().json()

        assert "return 9" in post("search")["items"][0]["content"]
        try:
            answer = post("ask")
        finally:
            if rag.model.cache_info().currsize:
                rag.model().close()
                rag.model.cache_clear()
        assert answer["status"] == "answered", answer.get("reason")
        assert re.search(r"\b9\b", answer["answer"]) and answer["sources"]
        for item in answer["sources"]:
            lines = get(prefix + f"files/{item['position']}")["source"].splitlines()
            assert (
                item["content"].strip()
                == "\n".join(lines[item["start"] - 1 : item["end"]]).strip()
            )
        return "restart, isolation, review, comparison, retrieval, value and citation passed"


def worker(profile, action, payload=None):
    env = {
        k: v
        for k, v in os.environ.items()
        if k not in ("MIGRATION_DATABASE_URL", "GITHUB_TOKEN", "LLM_API_KEY")
    }
    result = subprocess.run(
        [sys.executable, __file__, action],
        input=json.dumps(payload),
        text=True,
        stdout=subprocess.PIPE,
        env={**env, **profile},
        check=True,
        timeout=240,
    )
    return json.loads(result.stdout.strip().splitlines()[-1])


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Assertions required")
    if len(sys.argv) > 1:
        print(json.dumps(visit(sys.argv[1], json.load(sys.stdin))))
    else:
        with database() as a, database() as b:
            for current, other in ((a, b), (b, a)):
                target = make_url(other["DATABASE_URL"]).database
                own = make_url(current["DATABASE_URL"])
                with psycopg.connect(
                    host=HOST,
                    port=PORT,
                    user=own.username,
                    password=own.password,
                    dbname=own.database,
                ) as check:
                    assert check.execute(
                        "SELECT has_database_privilege(current_user,%s,'CONNECT')",
                        (target,),
                    ).fetchone() == (False,)
            print("Cross-database CONNECT denied", flush=True)
            with ThreadPoolExecutor(max_workers=2) as pool:
                jobs = [pool.submit(worker, profile, "seed") for profile in (a, b)]
                first, second = [job.result() for job in jobs]
            print("Concurrent fixture imports committed", flush=True)
            for profile, ids in ((a, [first, second]), (b, [second, first])):
                print(worker(profile, "verify", ids), flush=True)
                print(worker(profile, "legacy", ids), flush=True)
            archive = archive_tool(
                make_url(a["DATABASE_URL"]).database,
                "pg_dump",
                "--format=custom",
                "--no-acl",
            )
        # Original trial databases no longer exist. Reopen using a new role.
        with database(archive) as restored:
            print("Restored:", worker(restored, "verify", [first, second]), flush=True)
            print(worker(restored, "legacy", [first, second]), flush=True)
        print("Trial databases and roles removed")
