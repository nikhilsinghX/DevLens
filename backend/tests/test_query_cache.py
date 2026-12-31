from app.database import search


def test_scope(monkeypatch):
    calls = []

    def fake(texts):
        calls.append(texts)
        return [len(calls)]

    monkeypatch.setattr(search, "embed", fake)
    monkeypatch.setenv("DEVLENS_QUERY_CACHE", "on")
    monkeypatch.setattr(search, "_vectors", {})
    assert search.query_vector("a", "question") == 1
    assert search.query_vector("a", "question") == 1
    assert search.query_vector("b", "question") == 2
    assert "question" not in repr(search._vectors)
    for i in range(70):
        search.query_vector("a", str(i))
    assert len(search._vectors) == 64
    monkeypatch.setenv("DEVLENS_QUERY_CACHE", "off")
    assert search.query_vector("a", "69") == 73
