from uuid import uuid4

import pytest
from test_evolution import client, save

from app.services import isolated


def run(source):
    return isolated.execute("main.js", [("main.js", source)])


def test_local_modules_only():
    result = isolated.execute(
        "src/app.mjs",
        [
            ("src/app.mjs", 'import {n} from "../lib.js";console.log(n+1)'),
            ("lib.js", "export const n=41"),
        ],
    )
    assert result == {"status": "completed", "output": "42\n"}


@pytest.mark.parametrize(
    "spec",
    [
        "node:fs",
        "node:net",
        "node:child_process",
        "https://example.invalid/x.js",
        "../outside.js",
        "./missing.js",
        "/etc/passwd",
        "react",
    ],
)
def test_denied(spec):
    assert run(f'import "{spec}"')["status"] == "blocked"


def test_no_host_capabilities(monkeypatch):
    monkeypatch.setenv("DEVLENS_CANARY", "fixture")
    result = run(
        "console.log(typeof process,typeof require,typeof fetch,typeof WebSocket,typeof XMLHttpRequest,typeof Deno,typeof std,typeof os)"
    )
    assert result["output"] == " ".join(["undefined"] * 8) + "\n"


def test_cleanup_and_limits():
    assert run("globalThis.marker=42; while(true){}")["status"] == "limit"
    assert run("console.log(typeof marker)")["output"] == "undefined\n"
    assert run("new ArrayBuffer(32*1024*1024)")["status"] == "failed"
    assert len(run("console.log('a'.repeat(50000))")["output"]) == 4096
    assert run("throw Error('private')") == {"status": "failed"}


def test_hard_timeout(monkeypatch):
    with monkeypatch.context() as m:
        m.setattr(isolated, "WALL_SECONDS", 0.05)
        assert run("while(true){}")["status"] == "timeout"
    assert run("console.log(7)")["output"] == "7\n"


def test_admission():
    assert isolated.execute("bad.py", [("bad.py", "pass")])["status"] == "unsupported"
    assert isolated.execute("../x.js", [("../x.js", "")])["status"] == "unsupported"
    assert run("x" * isolated.MAX_BYTES)["status"] == "too_large"
    with isolated.SLOT:
        assert run("")["status"] == "busy"


def test_no_fallback(monkeypatch):
    monkeypatch.setattr(isolated.shutil, "which", lambda _: None)
    assert run("1")["status"] == "unavailable"


def test_endpoint(test_db):
    key = save(uuid4().hex, {"a.js": "console.log(21*2)"})
    url = f"/api/v1/analysis/{key}/sandbox"
    headers = {"Origin": "http://127.0.0.1:3000", "x-devlens-run": "1"}
    assert client.post(url, json={"entry": "a.js"}).status_code == 403
    assert (
        client.post(
            url, json={"entry": "a.js", "code": "42"}, headers=headers
        ).status_code
        == 422
    )
    assert (
        client.post(url, json={"entry": "a.js"}, headers=headers).json()["output"]
        == "42\n"
    )
    assert (
        client.post(url, json={"entry": "absent.js"}, headers=headers).json()["status"]
        == "unsupported"
    )


def test_self_check(test_db):
    key = save(uuid4().hex, {"check.mjs": "throw Error()"})
    url = f"/api/v1/analysis/{key}/sandbox"
    headers = {"Origin": "http://localhost:3000", "x-devlens-run": "1"}
    assert (
        client.post(url, json={"entry": None}, headers=headers).json()["output"]
        == "42 undefined undefined\n"
    )
    assert client.post(url, json={"entry": "check.mjs"}, headers=headers).json() == {
        "status": "failed"
    }


def test_guest_state_and_jobs():
    assert run("globalThis.secret=123; console.log('done')")["status"] == "completed"
    assert run("console.log(typeof secret)")["output"] == "undefined\n"
    assert run("const f=()=>Promise.resolve().then(f);f()")["status"] in {
        "limit",
        "timeout",
    }


def test_finite_async_module():
    assert run("console.log(await Promise.resolve(42))") == {
        "status": "completed",
        "output": "42\n",
    }
