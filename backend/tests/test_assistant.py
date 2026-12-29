import json
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.ai import rag
from app.ai.structured import decode
from app.database import snapshots
from app.main import app

source = {"path": "main.py", "content": "alpha = 0.85"}


@pytest.mark.parametrize(
    ("text", "refs", "reason"),
    [
        ("Wrong number 0.5", [1], "unsupported_number"),
        ("Uses `beta` here", [1], "unsupported_identifier"),
        ("Partial `alpha", [1], "format"),
        ("1", [1], "format"),
        ("Bad ID", [True], "citation_check"),
        ("Bad ID", [2], "citation_check"),
        ("See [2]", [1], "citation_check"),
        ("Missing reference", [], "citation_check"),
        ("UNKNOWN", [], "model_abstained"),
    ],
)
def test_invalid(text, refs, reason):
    assert decode(json.dumps({"answer": text, "sources": refs}), [source]) == (
        None,
        reason,
    )


def test_checked():
    result, _ = decode('{"answer":"Uses `alpha` = 0.85.","sources":[1,1]}', [source])
    assert result["answer"].endswith("[1]") and len(result["sources"]) == 1
    assert decode("broken", [source]) == (None, "format")


def test_focus(monkeypatch, test_db):
    key = uuid4().hex
    snapshots.save(
        {
            "analysis_id": key,
            "repository": "demo/" + key,
            "status": "ready",
            "files": [{"id": 0, "path": "example.txt"}],
        },
        ["saved evidence"],
    )

    def answer(query, hits, *, focused):
        assert focused and "Previous topic" in query and "Follow-up" in query
        assert len(hits) == 1 and hits[0]["content"] == "saved evidence"
        return {"status": "answered"}

    monkeypatch.setattr(rag, "answer", answer)
    client = TestClient(app)
    url = f"/api/v1/analysis/{key}/ask"
    ref = {"run_id": key, "position": 0, "ordinal": 0, "previous": "Previous topic"}

    def ask(**edits):
        return client.post(url, json={"query": "Why?", "focus": dict(ref, **edits)})

    assert ask().status_code == 200
    assert ask(run_id=uuid4().hex).status_code == 409
    assert ask(ordinal=99).status_code == 404
    assert ask(content="untrusted").status_code == 422


def test_model_choice(monkeypatch):
    monkeypatch.setattr(
        snapshots,
        "status",
        lambda key: {"repository": "demo/test", "status": "ready", "files": []},
    )
    from app.api.v1 import repositories

    client = TestClient(app)
    monkeypatch.setattr(
        repositories, "vector_search", lambda *a: {"remaining": 0, "items": []}
    )
    monkeypatch.setattr(rag, "answer", lambda *a, **kw: kw)
    url = "/api/v1/analysis/test/ask"
    assert client.get("/api/v1/runtime").json()["default"] in rag.MODELS
    assert (
        client.post(url, json={"query": "why", "size": "0.5b"}).json()["size"] == "0.5b"
    )
    assert client.post(url, json={"query": "why", "size": "other"}).status_code == 422
