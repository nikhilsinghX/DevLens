import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.staging import create_app


@pytest.mark.parametrize("staged", [False, True])
def test_private_validation(monkeypatch, staged):
    monkeypatch.setenv("DEVLENS_INVITE", "a" * 43)
    monkeypatch.setenv("DATABASE_URL", "unused")
    with TestClient(create_app() if staged else app) as c:
        if staged:
            denied = c.get("/ready")
            assert (
                denied.status_code == 401
                and denied.headers["cache-control"] == "no-store"
            )
            c.headers["Authorization"] = "Bearer " + "a" * 43
        for path, body in [
            ("repositories", {"url": "private-input"}),
            ("analysis/example/ask", {"query": " ", "unexpected": "private-input"}),
        ]:
            r = c.post("/api/v1/" + path, json=body)
            assert r.status_code == 422 and "private-input" not in r.text
            assert r.headers["cache-control"] == "no-store"
            assert r.headers["referrer-policy"] == "no-referrer"
        assert c.get("/health").headers["x-content-type-options"] == "nosniff"
