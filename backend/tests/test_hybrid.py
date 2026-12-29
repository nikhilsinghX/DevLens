from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.ai.hybrid import explain, hybrid, terms
from app.ai.rag import rank
from app.analyzers.structure import analyze
from app.database import snapshots
from app.main import app
from evaluate import first, metrics


def item(i, name, score):
    return {
        "path": "demo.py",
        "position": 0,
        "ordinal": i,
        "content": "def " + name,
        "qualified": name,
        "score": score,
        "start": i + 1,
        "end": i + 1,
    }


def test_identifiers():
    assert set(terms("how does parseFile save_run")) == {
        "parsefile",
        "parse",
        "file",
        "save_run",
        "save",
        "run",
    }


def test_rescue():
    hits = [item(0, "generic", 0.55), item(1, "Reader.find_tag", 0.18)]
    results = hybrid("find_tag", hits)
    assert results[0]["symbol_match"]
    assert results[0]["score"] == 0.18
    assert rank("find_tag", results)[0]["ordinal"] == 1
    assert "ranking" not in hits[0]


def test_empty_and_ties():
    assert hybrid("a", []) == []
    results = hybrid("the", [item(1, "abc", 0.1), item(0, "xyz", 0.1)])
    assert [r["ordinal"] for r in results] == [0, 1]
    assert not rank("the", results)


def test_metrics():
    assert metrics([1, 2, 6, None]) == {"hit@1": 0.25, "hit@5": 0.5, "mrr@5": 0.375}
    hits = [item(0, "alpha", 0.4), item(1, "beta", 0.3)]
    assert first(hits, "demo.py", 2) == 2
    assert first(hits, "other.py", 2) is None


def test_frequency():
    hits = [item(0, "alpha", 0.5), item(1, "beta", 0.5)]
    results = hybrid("beta", hits)
    assert results[0]["bm25"] > results[1]["bm25"] == 0
    assert results[0]["ranking"] == pytest.approx(1.15)


def test_modes(test_db):
    key = uuid4().hex
    src = "def compute_total(): return 55\ndef other(): return 0\n"
    snapshots.save(
        {
            "analysis_id": key,
            "repository": "demo/" + key,
            "status": "ready",
            "files": [{"id": 0, "path": "ledger.py"}],
            "_reports": {0: analyze(src)},
        },
        [src],
    )
    url = f"/api/v1/analysis/{key}/search"
    client = TestClient(app)
    body = {"query": "compute_total", "limit": 1}
    dense = client.post(url, json=body).json()["items"]
    assert "ranking" not in dense[0]
    hits = client.post(url, json=dict(body, mode="hybrid")).json()["items"]
    assert len(hits) == 1 and hits[0]["symbol_match"] and hits[0]["start"] == 1
    assert client.post(url, json=dict(body, mode="bad")).status_code == 422


def test_generic_word_cannot_override_gate():
    hits = hybrid("repository refunds", [item(0, "Repository", 0.1)])
    assert not rank("repository refunds", hits)


@pytest.mark.parametrize(
    ("first_text", "attempts", "status"),
    [("UNKNOWN", 1, "insufficient"), ("no cite", 2, "answered")],
)
def test_retry(monkeypatch, first_text, attempts, status):
    from app.ai import rag

    outputs = iter(
        [
            '{"answer":"UNKNOWN","sources":[]}'
            if first_text == "UNKNOWN"
            else first_text,
            '{"answer":"A definition","sources":[1]}',
        ]
    )

    class Fake:
        def tokenize(self, data, **kwargs):
            return list(data)

        def create_completion(self, tokens, **kwargs):
            return {"choices": [{"text": next(outputs), "finish_reason": "stop"}]}

    monkeypatch.setattr(rag, "model", Fake)
    result = rag.answer("definition", [item(0, "one", 0.6), item(1, "two", 0.5)])
    assert result["status"] == status and result["attempts"] == attempts


def test_signal_breakdown():
    sample = dict(
        item(0, "find_tag", 0.18),
        path="docs/utils.py",
        start=16,
        end=18,
        content="def find_tag():\n    # docs\n    return 1",
    )
    hit = explain(hybrid("docs find_tag", [sample])[0])
    assert hit["keyword_gain"] == pytest.approx(0.35)
    assert hit["symbol_gain"] == 0.30
    assert hit["ranking"] == pytest.approx(
        hit["score"] + hit["keyword_gain"] + hit["symbol_gain"]
    )
    assert hit["path_terms"] == ["docs"] and "find_tag" in hit["symbol_terms"]
    assert hit["line_matches"] == [
        {"line": 16, "terms": ["find", "find_tag", "tag"]},
        {"line": 17, "terms": ["docs"]},
    ]
    miss = explain(hybrid("unrelated", [sample])[0])
    assert miss["line_matches"] == [] and miss["ranking"] == miss["score"]
