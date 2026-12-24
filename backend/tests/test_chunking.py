from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.ai.chunking import split, tokens
from app.analyzers.structure import analyze
from app.database import chunks, snapshots
from app.main import app


@pytest.mark.parametrize("strategy", ["fixed", "structure"])
@pytest.mark.parametrize(
    "src",
    [
        "",
        " \r\n",
        "😀漢字Δ" * 1900,
        "x" * 15000,
        "def f():\r\n" + "    print('x')\r\n" * 800,
        "<|endoftext|>",
    ],
)
def test_coverage(src, strategy):
    report = analyze(src)
    rows = list(split("a.py", src, report, strategy))
    cursor = 0
    for row in rows:
        a, b = row["begin"], row["stop"]
        assert a <= cursor < b <= len(src)
        assert len(tokens(src[a:b])) == row["tokens"] <= 384
        assert len(tokens(src[a:cursor])) == row["overlap"] <= 32
        assert row["start"] == 1 + src.count("\n", 0, a)
        assert row["end"] == 1 + src.count("\n", 0, b - 1)
        cursor = b
    assert cursor == len(src)


def test_scopes():
    src = "import os\nclass A:\n    @staticmethod\n    def f():\n        def nested(): pass\n        return nested()\n"
    rows = list(split("a.py", src, analyze(src), "structure"))
    assert [(r["start"], r["end"]) for r in rows] == [
        (1, 1),
        (2, 2),
        (3, 4),
        (5, 5),
        (6, 6),
    ]
    assert rows[2]["qualified"] == rows[4]["qualified"] == "A.f"
    assert rows[3]["qualified"] == "A.f.nested"
    assert len(list(split("a.py", src, None, "fixed"))) == 1


def test_fallback():
    assert (
        next(split("a.py", "def ?", analyze("def ?"), "structure"))["kind"]
        == "fallback"
    )
    src = "# One\n~~~python\n# comment\n~~~\n## Two"
    assert [r["qualified"] for r in split("a.md", src, None, "structure")] == [
        "One",
        "Two",
    ]
    with pytest.raises(ValueError):
        list(split("x", "", None, "bogus"))


def test_roundtrip(test_db):
    key = uuid4().hex
    src = "import sys\ndef f(): return 1\n"
    snapshots.save(
        {
            "analysis_id": key,
            "repository": "Demo/" + key,
            "status": "ready",
            "files": [{"id": 0, "path": "a.py"}],
            "_reports": {0: analyze(src)},
        },
        [src],
    )
    client = TestClient(app)
    url = f"/api/v1/analysis/{key}/files/0/chunks"
    data = client.get(url).json()
    assert [i["content"] for i in data["items"]] == src.splitlines(True)
    chunks.backfill()
    assert client.get(url).json() == data
    assert client.get(url + "?strategy=fixed").json()["items"][0]["content"] == src
    assert client.get(url + "?strategy=bad").status_code == 422
    assert client.get(url.replace("/0/", "/1/")).status_code == 404
