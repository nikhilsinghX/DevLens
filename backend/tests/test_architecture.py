from uuid import uuid4

from test_evolution import client, save


def get(key, suffix=""):
    return client.get(f"/api/v1/analysis/{key}/architecture" + suffix)


def test_order_and_evidence(test_db):
    key = save(
        uuid4().hex,
        {
            "test_app.py": "import main",
            "main.py": "import b\nimport a\nif __name__ == '__main__': pass",
            "a.py": "import b",
            "b.py": "import c\nimport c",
            "c.py": "import b",
            "solo.py": "pass",
        },
    )
    result = get(key).json()
    assert result == get(key).json()
    rows = result["order"]
    assert [r["id"] for r in rows] == [1, 3, 2, 4, 5, 0]
    assert rows[0]["guards"] == [3] and rows[0]["hint"]
    assert rows[3]["via"]["source"] == 3 and rows[3]["via"]["count"] == 2
    assert rows[3]["depth"] == 2 and rows[3]["cycle"]
    assert result["cycles"] == 1 and len(result["edges"]) == 6
    assert rows[2]["via"]["start"] == 2
    assert rows[-1]["test"]
    assert "source" not in rows[0]


def test_selected_root(test_db):
    key = save(uuid4().hex, {"a.py": "import b", "b.py": "import os"})
    r = get(key, "?start=1").json()
    assert [x["id"] for x in r["order"]] == [1, 0]
    assert r["unmatched"] == 1 and not r["order"][0]["hint"]
    assert get(key, "?start=9").status_code == 404


def test_sparse_graph(test_db):
    key = save(uuid4().hex, {"main.py": "def :", "f.py": "pass", "readme.txt": "pass"})
    rows = get(key).json()["order"]
    assert [x["path"] for x in rows] == ["f.py", "main.py"]
    assert rows[-1]["parse_error"]
    assert get(save(uuid4().hex, {})).json()["order"] == []


def test_invalid_graph(test_db):
    assert get(uuid4().hex).status_code == 404
    assert get(save(uuid4().hex, {}, status="failed")).status_code == 409
