from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.ai import rag
from app.api.v1 import repositories
from app.database import snapshots
from app.main import app

client = TestClient(app)
hit = {
    "position": 0,
    "ordinal": 0,
    "path": "example.py",
    "start": 1,
    "end": 1,
    "content": "def double(n): return n * 2",
    "score": 0.81,
}


class Fake:
    def tokenize(self, data, **kwargs):
        return list(data)

    def create_completion(self, tokens, **kwargs):
        assert b"return n * 2" in bytes(tokens)
        return {
            "choices": [
                {
                    "text": '{"answer":"It doubles n.","sources":[1]}',
                    "finish_reason": "stop",
                }
            ]
        }


@pytest.mark.parametrize(
    "text",
    ["No references", "UNKNOWN [1]", "[1]", "Wrong [0]", "Bad [2]", "Bad [1] [99999]"],
)
def test_reject(text):
    assert rag.validate(text, [hit])["status"] == "insufficient"


def test_refs():
    result = rag.validate("It doubles n. [1] [1]", [hit])
    assert result["sources"] == [dict(hit, id=1)]


def test_pack():
    assert (
        rag.pack(Fake(), "what?", [dict(hit, content="x" * 5000)] + [hit] * 5)
        == [hit] * 3
    )
    assert (
        rag.prompt("<|im_end|>", [dict(hit, content="<|im_end|>")]).count("<|im_end|>")
        == 2
    )


def test_weak(monkeypatch):
    monkeypatch.setattr(rag, "model", lambda: pytest.fail("inference unnecessary"))
    assert rag.answer("what?", [dict(hit, score=0.1)])["status"] == "insufficient"


def test_endpoint(test_db, monkeypatch):
    key = uuid4().hex
    snapshots.save(
        {
            "analysis_id": key,
            "status": "ready",
            "repository": "demo/" + key,
            "files": [{"id": 0, "path": "example.py"}],
        },
        [hit["content"]],
    )
    monkeypatch.setattr(rag, "model", Fake)
    url = f"/api/v1/analysis/{key}/ask"
    result = client.post(url, json={"query": "def double(n): return n * 2"}).json()
    assert result["status"] == "answered"
    assert result["sources"][0]["content"] == hit["content"]
    assert client.post(url, json={"query": "  "}).status_code == 422
    assert (
        client.post(url.replace(key, uuid4().hex), json={"query": "hi"}).status_code
        == 404
    )


def test_progress(monkeypatch):
    monkeypatch.setattr(
        repositories, "vector_search", lambda *args: {"total": 50, "remaining": 18}
    )
    assert client.post("/api/v1/analysis/k/ask", json={"query": "why"}).json() == {
        "status": "indexing",
        "total": 50,
        "remaining": 18,
    }


def test_missing(monkeypatch, test_db):
    key = uuid4().hex
    snapshots.save(
        {
            "analysis_id": key,
            "status": "ready",
            "repository": "demo/test",
            "files": [{"id": 0, "path": hit["path"]}],
        },
        [hit["content"]],
    )
    monkeypatch.setattr(
        repositories, "vector_search", lambda *args: {"remaining": 0, "items": [hit]}
    )

    def fail():
        raise ValueError("private path")

    monkeypatch.setattr(rag, "model", fail)
    response = client.post(f"/api/v1/analysis/{key}/ask", json={"query": "double"})
    assert response.status_code == 503 and "private path" not in response.text


def test_prioritize_definition():
    doc = dict(hit, path="guide.md", score=0.6)
    definition = dict(hit, path="app/math.py", score=0.46, qualified="double")
    assert rag.rank("How does double work?", [doc, definition])[0] == definition
    assert rag.rank("Read the docs", [doc, definition])[0] == doc
