import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.v1 import repositories as api
from app.main import app
from app.services import ingestion as ing


@pytest.mark.parametrize(
    "url",
    [
        "http://github.com/a/b",
        "https://github.com.example/a/b",
        "https://github.com/a/b/tree/main",
        "https://github.com/a/..",
        "https://github.com/a/b?token=x",
        "https://user@github.com/a/b",
    ],
)
def test_bad_input(url):
    with pytest.raises(ValidationError):
        ing.Submission(url=url)


def entry(name="src/main.py", data=b"x", **options):
    return dict(
        {
            "type": "blob",
            "path": name,
            "mode": "100644",
            "size": len(data),
            "sha": "abc",
        },
        **options,
    )


@pytest.mark.parametrize(
    "path",
    [
        ".venv/main.py",
        "build/test.txt",
        ".env.dev.py",
        "../oops.py",
        "weights.pkl",
        "node_modules/a.md",
    ],
)
def test_ignored(path):
    assert ing.skip_reason(entry(path))


def test_limits_and_links():
    assert not ing.skip_reason(entry(size=250000))
    assert ing.skip_reason(entry(size=250001))
    assert ing.skip_reason(entry(mode="120000"))
    assert ing.skip_reason(entry(mode="160000", type="commit"))


def mock(entries, data=b"x", truncated=False):
    def handler(request):
        assert request.url.host == "api.github.com"
        path = request.url.path
        if path == "/repos/test/demo":
            return httpx.Response(200, json={"private": False, "default_branch": "dev"})
        if path == "/repos/test/demo/branches/dev":
            return httpx.Response(
                200,
                json={"commit": {"sha": "pinned", "commit": {"tree": {"sha": "root"}}}},
            )
        if path == "/repos/test/demo/git/trees/root":
            assert request.url.params["recursive"] == "1"
            return httpx.Response(200, json={"tree": entries, "truncated": truncated})
        assert path == "/repos/test/demo/git/blobs/abc"
        return httpx.Response(200, content=data)

    return httpx.MockTransport(handler)


def run(transport):
    state = {"repository": "test/demo", "processed": 0, "files": [], "skipped": []}
    sources = []
    asyncio.run(ing.execute(state, sources, transport))
    return state, sources


def test_routes(monkeypatch, test_db):
    async def fixture(state, sources):
        await ing.execute(state, sources, mock([entry(), entry(".env")]))

    monkeypatch.setattr(api, "execute", fixture)
    monkeypatch.setattr(api, "runs", {})
    client = TestClient(app)
    job = client.post(
        "/api/v1/repositories", json={"url": "https://github.com/test/demo.git/"}
    )
    assert job.status_code == 202
    root = "/api/v1/analysis/" + job.json()["analysis_id"]
    state = client.get(root + "/status").json()
    assert state["commit"] == "pinned"
    assert state["total"] == 2 and len(state["skipped"]) == 1
    assert client.get(root + "/files/0").json() == {"source": "x"}
    assert client.get(root + "/files/-1").status_code == 404
    assert client.get("/api/v1/analysis/invalid/status").status_code == 404


@pytest.mark.parametrize("data", [b"x\x00", b"\xff", b'password = "example_value"'])
def test_unreadable_or_sensitive(data):
    state, sources = run(mock([entry(data=data)], data))
    assert state["status"] == "ready" and not sources and len(state["skipped"]) == 1


@pytest.mark.parametrize("size,count,allowed", [(1, 201, 200), (250000, 21, 20)])
def test_budget(size, count, allowed):
    state, sources = run(
        mock([entry(f"{n}.txt", size=size) for n in range(count)], b"x" * size)
    )
    assert len(sources) == allowed
    assert state["skipped"][0]["reason"] == "Snapshot limit"


@pytest.mark.parametrize("status", [301, 401, 403, 404, 409, 429, 500])
def test_failure(status):
    state, sources = run(httpx.MockTransport(lambda req: httpx.Response(status)))
    assert state["status"] == "failed" and not sources


def test_private():
    state, _ = run(
        httpx.MockTransport(lambda req: httpx.Response(200, json={"private": True}))
    )
    assert "public" in state["error"]


def test_truncated():
    state, _ = run(mock([], truncated=True))
    assert "incomplete" in state["error"]


def test_timeout():
    def slow(request):
        raise httpx.ReadTimeout("timeout")

    state, _ = run(httpx.MockTransport(slow))
    assert "timed out" in state["error"]
