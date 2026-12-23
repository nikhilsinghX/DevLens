from fastapi.testclient import TestClient

from app.analyzers.python_source import describe
from app.main import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_sample():
    response = client.get("/api/v1/sample")
    assert response.status_code == 200
    data = response.json()
    assert data["functions"] == ["clean", "prepare"]
    assert data["lines"] == len(data["source"].splitlines()) == 8
    assert data["classes"] == 0


def test_no_execution():
    code = "raise RuntimeError()\nclass Demo:\n    async def run(self): pass"
    assert describe(code) == {"lines": 3, "classes": 1, "functions": ["run"]}
