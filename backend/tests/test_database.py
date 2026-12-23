from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.api.v1 import repositories
from app.database import snapshots
from app.main import app

client = TestClient(app)


def snapshot():
    key = uuid4().hex
    return {
        "analysis_id": key,
        "status": "ready",
        "repository": "Demo/" + key,
        "commit": "a" * 40,
        "branch": "main",
        "processed": 3,
        "skipped": [{"path": ".env", "reason": "Excluded path"}],
        "summary": {"parsed": 1, "errors": 1, "functions": 2},
        "files": [
            {"id": 0, "path": "README.md"},
            {"id": 1, "path": "src/run.py"},
            {"id": 2, "path": "bad.py"},
        ],
        "_reports": {
            1: {
                "status": "ok",
                "docstring": "Δ",
                "symbols": [{"name": "z"}, {"name": "a"}],
                "imports": [{"name": "os"}],
                "entry_points": [],
            },
            2: {"status": "error", "message": "Invalid syntax", "line": 1},
        },
    }


SOURCES = ["hello", "import os\ndef z(): pass\ndef a(): pass", "def broken("]


def test_roundtrip(test_db):
    state = snapshot()
    key = state["analysis_id"]
    snapshots.save(state, SOURCES)
    test_db.dispose()
    assert snapshots.status(key) == {k: v for k, v in state.items() if k != "_reports"}
    assert snapshots.source(key, 0, True) == {"source": "hello", "report": None}
    for index in (1, 2):
        assert snapshots.source(key, index, True) == {
            "source": SOURCES[index],
            "report": state["_reports"][index],
        }
    assert snapshots.source(key, 1, False) == {"source": SOURCES[1]}


def test_rollback_on_foreign_key_failure(test_db):
    state = snapshot()
    state["_reports"][99] = {"symbols": [{"name": "orphan"}]}
    with pytest.raises(IntegrityError):
        snapshots.save(state, SOURCES)
    assert snapshots.status(state["analysis_id"]) is None
    assert snapshots.source(state["analysis_id"], 1, True) is None
    with test_db.connect() as conn:
        assert not conn.scalar(
            text("SELECT count(*) FROM repositories WHERE name=:name"),
            {"name": state["repository"].lower()},
        )


def test_duplicate_run_preserves_original(test_db):
    state = snapshot()
    snapshots.save(state, SOURCES)
    with pytest.raises(IntegrityError):
        snapshots.save(state, ["changed", *SOURCES[1:]])
    assert snapshots.source(state["analysis_id"], 0, False)["source"] == "hello"


def test_history_same_repo_multiple_runs(test_db):
    state = snapshot()
    snapshots.save(state, SOURCES)
    newer = dict(state, analysis_id=uuid4().hex, commit="b" * 40)
    snapshots.save(newer, ["new", *SOURCES[1:]])
    page = client.get("/api/v1/repositories?limit=1").json()
    assert page["more"] and page["items"][0]["analysis_id"] == newer["analysis_id"]
    assert (
        client.get("/api/v1/repositories?limit=1&offset=1").json()["items"][0][
            "analysis_id"
        ]
        == state["analysis_id"]
    )
    assert client.get("/api/v1/repositories?limit=101").status_code == 422
    assert snapshots.source(state["analysis_id"], 0, False)["source"] == "hello"


def test_failed_job_has_no_source(test_db):
    state = snapshot()
    state.update(status="failed", error="test failure")
    snapshots.save(state, SOURCES)
    saved = snapshots.status(state["analysis_id"])
    assert saved["error"] == "test failure" and not saved["files"]
    assert snapshots.source(state["analysis_id"], 0, True) is None


def test_runtime_privileges(test_db):
    with test_db.connect() as db:
        assert db.scalar(text("SELECT current_database()")) == "devlens_test"
        assert db.scalar(text("SELECT current_user")) == "dl_app"
        for privilege in ["DELETE", "UPDATE", "TRUNCATE"]:
            assert not db.scalar(
                text("SELECT has_table_privilege('files',:p)"), {"p": privilege}
            )
        assert not db.scalar(text("SELECT has_schema_privilege('public','CREATE')"))
    assert client.get("/api/v1/database").json()["storage"] == "postgresql"


def test_offline_error(monkeypatch):
    def offline():
        raise OSError("private diagnostic")

    monkeypatch.setattr(snapshots, "engine", offline)
    for route in ("/api/v1/database", "/api/v1/repositories"):
        response = client.get(route)
        assert response.status_code == 503 and "private diagnostic" not in response.text
    assert client.get("/health").status_code == 200


def test_save_failure_not_ready(monkeypatch, test_db):
    async def fixture(run, sources):
        run.update(status="ready")

    def fail(*args):
        raise ValueError("private diagnostic")

    monkeypatch.setattr(repositories, "runs", {})
    monkeypatch.setattr(repositories, "execute", fixture)
    monkeypatch.setattr(snapshots, "save", fail)
    key = client.post(
        "/api/v1/repositories", json={"url": "https://github.com/demo/repo"}
    ).json()["analysis_id"]
    status = client.get(f"/api/v1/analysis/{key}/status").json()
    assert status["status"] == "failed" and "private diagnostic" not in status["error"]
    assert snapshots.status(key) is None
