import asyncio

import pytest
from fastapi import HTTPException

from app.api.v1 import repositories as api


def test_cancel_during_download(monkeypatch):
    started = asyncio.Event()
    run = {"analysis_id": "job", "status": "downloading", "files": ["partial"]}
    sources = ["partial"]
    monkeypatch.setattr(api, "runs", {"job": (run, sources)})

    async def blocked(*args):
        started.set()
        await asyncio.sleep(60)

    monkeypatch.setattr(api, "execute", blocked)

    async def exercise():
        task = asyncio.create_task(api.process(run, sources))
        await started.wait()
        with pytest.raises(HTTPException):
            await api.cancel_import("other")
        assert (await api.cancel_import("job"))["status"] == "cancelling"
        await asyncio.wait_for(task, 2)
        assert run["status"] == "failed"
        assert not sources and not run["files"] and "job" not in api.active_imports
        with pytest.raises(HTTPException):
            await api.cancel_import("job")

    asyncio.run(exercise())


def test_saving_cannot_be_cancelled(monkeypatch):
    monkeypatch.setattr(api, "runs", {"job": ({"status": "saving"}, [])})
    monkeypatch.setattr(api, "active_imports", {"job": object()})
    with pytest.raises(HTTPException) as exc:
        asyncio.run(api.cancel_import("job"))
    assert exc.value.status_code == 409
