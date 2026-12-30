import asyncio

import httpx
import pytest

from app.services import ingestion


@pytest.mark.parametrize("failure", ["throttle", "short", "cancel", "timeout"])
def test_interrupted_snapshot_and_clean_retry(failure):
    attempts = []

    def serve(req):
        path = req.url.path.removeprefix("/repos/test/demo")
        attempts.append(path)
        if not path:
            return httpx.Response(
                200, json={"private": False, "default_branch": "main"}
            )
        if path == "/branches/main":
            return httpx.Response(
                200,
                json={"commit": {"sha": "pinned", "commit": {"tree": {"sha": "root"}}}},
            )
        if path == "/git/trees/root":
            return httpx.Response(
                200,
                json={
                    "truncated": False,
                    "tree": [
                        {
                            "path": f"{name}.py",
                            "type": "blob",
                            "mode": "100644",
                            "size": 3,
                            "sha": name,
                        }
                        for name in ("first", "second")
                    ],
                },
            )
        if path == "/git/blobs/second" and attempts.count(path) == 1:
            if failure == "cancel":
                raise asyncio.CancelledError
            if failure == "short":
                return httpx.Response(200, content=b"x")
            if failure == "timeout":
                raise httpx.ReadTimeout("interrupted")
            return httpx.Response(403, headers={"x-ratelimit-remaining": "0"})
        return httpx.Response(200, content=b"x=1")

    for retry in (False, True):
        state = {"repository": "test/demo", "files": [], "skipped": [], "processed": 0}
        sources = []
        task = ingestion.execute(state, sources, httpx.MockTransport(serve))
        if failure == "cancel" and not retry:
            with pytest.raises(asyncio.CancelledError):
                asyncio.run(task)
        else:
            asyncio.run(task)
        assert attempts[-5:] == [
            "",
            "/branches/main",
            "/git/trees/root",
            "/git/blobs/first",
            "/git/blobs/second",
        ]
        assert state["commit"] == "pinned"
        if retry:
            assert state["status"] == "ready"
            assert sources == ["x=1", "x=1"]
            assert [f["id"] for f in state["files"]] == [0, 1]
        else:
            assert state["processed"] == 1 and state["status"] == "failed"
            assert not sources and not state["files"] and "_reports" not in state
            assert {
                "cancel": "cancelled",
                "short": "mismatch",
                "timeout": "timed out",
                "throttle": "rate limit",
            }[failure] in state["error"]
