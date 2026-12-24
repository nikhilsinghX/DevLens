from uuid import uuid4

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.ai import embeddings
from app.database import snapshots
from app.main import app
from app.models.snapshot import Embedding

client = TestClient(app)


def create(sources):
    key = uuid4().hex
    snapshots.save(
        {
            "analysis_id": key,
            "status": "ready",
            "repository": "demo/" + key,
            "files": [{"id": i, "path": f"{i}.txt"} for i in range(len(sources))],
        },
        sources,
    )
    return key


def ask(key, query="password reset", limit=3):
    return client.post(
        f"/api/v1/analysis/{key}/search", json={"query": query, "limit": limit}
    )


def test_model():
    vectors = embeddings.embed(
        ["hello", "hello " * 500 + "music " * 300, "hello " * 800]
    )
    assert vectors.shape == (3, 384)
    assert np.allclose(np.linalg.norm(vectors, axis=1), 1)
    assert vectors[1] @ vectors[2] < 0.99


def test_integrity(monkeypatch, tmp_path):
    monkeypatch.setattr(embeddings, "CACHE", tmp_path)
    (tmp_path / "tokenizer.json").write_text("bad")
    with pytest.raises(ValueError):
        embeddings.verify()


def test_rank_and_cache(test_db):
    create(["password reset from another snapshot"])
    key = create(["bake a chocolate cake", "reset a forgotten password by email", "  "])
    data = ask(key).json()
    assert data["total"] == 2 and data["remaining"] == 0
    first, second = data["items"]
    assert first["position"] == 1 and first["score"] > second["score"]
    assert first["content"] == "reset a forgotten password by email"
    assert first["start"] == first["end"] == 1
    assert ask(key, limit=1).json()["items"] == [first]
    with test_db.connect() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(Embedding)
                .where(Embedding.run_id == key)
            )
            == 2
        )


def test_incremental(test_db):
    key = create(["document"] * 33)
    part = ask(key).json()
    assert part["remaining"] == 1 and not part["items"]
    assert ask(key).json()["remaining"] == 0


def test_empty(test_db):
    assert ask(create(["", "   "])).json()["items"] == []
    assert ask(uuid4().hex).status_code == 404


@pytest.mark.parametrize(
    ("q", "limit"), [("  ", 2), ("x" * 501, 1), ("a", 0), ("a", 21)]
)
def test_validation(q, limit):
    assert ask("unknown", q, limit).status_code == 422
