from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.ai import rag
from app.api.v1 import repositories
from app.database import snapshots
from app.main import app

client = TestClient(app)


@pytest.fixture
def boundary(test_db):
    key = uuid4().hex
    snapshots.save(
        {
            "analysis_id": key,
            "repository": "demo/example",
            "commit": "a" * 40,
            "status": "ready",
            "skipped": [{"path": "ignored.txt", "reason": "type"}],
            "files": [{"id": 0, "path": "main.py"}],
        },
        ["def subtotal(amount): return amount"],
    )
    item = repositories.file_chunks(key, 0)["items"][0]
    return key, dict(item, position=0, path="main.py", score=0.99)


def ask(key, query, **kwargs):
    return client.post(f"/api/v1/analysis/{key}/ask", json=dict(query=query, **kwargs))


def test_scope_and_support(boundary, monkeypatch):
    key, hit = boundary
    monkeypatch.setattr(
        repositories, "vector_search", lambda *a: {"remaining": 0, "items": [hit]}
    )

    def answer(q, hits, **kwargs):
        assert hits == [hit]
        return {
            "status": "answered",
            "answer": "subtotal returns amount [1]",
            "sources": [dict(hit, id=1)],
        }

    monkeypatch.setattr(rag, "answer", answer)
    response = ask(key, "What does subtotal return?")
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["scope"] == {
        "run_id": key,
        "repository": "demo/example",
        "revision": "a" * 40,
        "loaded": 1,
        "skipped": 1,
        "inference": "local",
    }
    assert response.json()["status"] == "answered"
    assert ask(key, "subtotal", sources=[hit]).status_code == 422
    for body in [
        "subtotal returns amount. It also predicts the weather. [1]",
        "Forecast tomorrow's weather [1]",
        "subtotal uses `fake.value` [1]",
    ]:
        monkeypatch.setattr(
            rag,
            "answer",
            lambda *a, body=body, **kw: {
                "status": "answered",
                "answer": body,
                "sources": [dict(hit, id=1)],
            },
        )
        assert ask(key, "subtotal").json()["reason"] == "unsupported_claim"
    monkeypatch.setattr(
        rag,
        "answer",
        lambda *a, **kw: {
            "status": "answered",
            "answer": "subtotal returns amount [1]",
            "sources": [dict(hit, id=1, end=90)],
        },
    )
    assert ask(key, "subtotal").json()["sources"] == []


def test_unrelated_and_wrong_passage(boundary, monkeypatch):
    key, hit = boundary
    monkeypatch.setattr(rag, "answer", lambda *a, **kw: pytest.fail("no generation"))
    monkeypatch.setattr(
        repositories, "vector_search", lambda *a: {"remaining": 0, "items": [hit]}
    )
    assert ask(key, "Predict the weather in Tokyo").json()["reason"] == "unrelated"
    ref = {"run_id": key, "position": 0, "ordinal": 0, "previous": "subtotal"}
    assert (
        ask(key, "Forecast tomorrow's weather", focus=ref).json()["status"]
        == "insufficient"
    )
    for field, value in [
        ("path", "other.py"),
        ("ordinal", 99),
        ("start", 5),
        ("content", "untrusted subtotal"),
    ]:
        hit[field] = value
        assert ask(key, "subtotal").json()["sources"] == []
        hit.update(repositories.file_chunks(key, 0)["items"][0], path="main.py")


def test_first_passage_question(boundary, monkeypatch):
    key, hit = boundary
    focus = {"run_id": key, "position": hit["position"], "ordinal": hit["ordinal"]}

    def generate(query, hits, *, focused):
        assert focused and len(hits) == 1
        assert (
            query.endswith("What does subtotal return?")
            and "Previous question" not in query
        )
        return {
            "status": "answered",
            "answer": "subtotal returns amount [1]",
            "sources": [dict(hits[0], id=1)],
        }

    monkeypatch.setattr(rag, "answer", generate)
    assert (
        ask(key, "What does subtotal return?", focus=focus).json()["status"]
        == "answered"
    )
    assert ask(key, "subtotal", focus=dict(focus, content="fake")).status_code == 422
