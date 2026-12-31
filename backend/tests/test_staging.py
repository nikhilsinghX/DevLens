import pytest
from fastapi.testclient import TestClient

from app import staging


def test_profile(monkeypatch):
    monkeypatch.delenv("DEVLENS_INVITE", raising=False)
    with pytest.raises(RuntimeError):
        staging.create_app()
    monkeypatch.setenv("DEVLENS_INVITE", "a" * 43)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError):
        staging.create_app()
    monkeypatch.setenv("DATABASE_URL", "unused")
    now = [0]
    monkeypatch.setattr(staging, "monotonic", lambda: now[0])
    with TestClient(staging.create_app()) as c:
        assert c.get("/health").status_code == 200
        assert c.get("/api/v1/repositories").status_code == 401
        c.headers["Authorization"] = "Bearer " + "b" * 43
        assert c.get("/api/v1/repositories").status_code == 401
        c.headers["Authorization"] = "Bearer " + "a" * 43
        for _ in range(10):
            assert c.post("/api/v1/analysis/id/sandbox").status_code == 404
        assert c.post("/api/v1/repositories").status_code == 429
        for _ in range(110):
            assert c.get("/docs").status_code == 404
        assert c.get("/docs").status_code == 429
        now[0] = 60
        assert c.get("/docs").status_code == 404


def test_readiness(monkeypatch, tmp_path):
    from hashlib import sha256

    monkeypatch.setenv("DEVLENS_INVITE", "x" * 43)
    monkeypatch.setenv("DATABASE_URL", "unused")
    monkeypatch.setattr(staging, "schema_ready", lambda: True)
    monkeypatch.setattr(staging.embeddings, "FILES", {})
    path = tmp_path / "test.gguf"
    monkeypatch.setattr(staging.rag, "PATH", path)
    monkeypatch.setattr(staging.rag, "SHA", sha256(b"good").hexdigest())
    with TestClient(staging.create_app()) as c:
        assert c.get("/ready").status_code == 401
        c.headers["Authorization"] = "Bearer " + "x" * 43
        assert c.get("/ready").status_code == 503
        path.write_bytes(b"good")
        assert c.get("/ready").status_code == 200
        path.write_bytes(b"bad")
        assert c.get("/ready").json() == {"storage": True, "model_files": False}

        def offline():
            raise staging.SQLAlchemyError("private")

        monkeypatch.setattr(staging, "schema_ready", offline)
        result = c.get("/ready")
        assert result.status_code == 503 and result.json() == {
            "storage": False,
            "model_files": False,
        }
        assert result.headers["Cache-Control"] == "no-store"
        assert c.get("/health").status_code == 200
