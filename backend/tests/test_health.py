from uuid import uuid4

from test_evolution import client, save


def get(key):
    return client.get(f"/api/v1/analysis/{key}/health")


def check(files):
    return get(save(uuid4().hex, files)).json()


def test_clean(test_db):
    r = check({"a.py": "def f():\n    'doc'"})
    assert r["index"] == 100 and r["files"] == []


def test_boundaries(test_db):
    body = "def f():\n" + "    if True: pass\n" * 9 + "    pass\n" * 50
    r = check({"a.py": body})
    assert [m["percent"] for m in r["metrics"]] == [0, 0, 0, 100]
    assert r["index"] == 25
    assert r["files"][0]["points"] == 6
    assert r["distribution"] == {"1–4": 0, "5–9": 0, "10+": 1}


def test_sparse(test_db):
    for files in [
        {},
        {"a.py": "pass"},
        {"a.py": "class A: pass"},
        {"a.py": "def :", "b.py": "def f(): pass"},
    ]:
        assert check(files)["index"] is None
    assert check({"a.py": "pass"})["metrics"][0]["percent"] is None


def test_cycle_members(test_db):
    r = check({"b.py": "import a", "a.py": "import b\ndef f():\n    'doc'"})
    assert r["metrics"][-1]["percent"] == 0
    assert r["index"] == 75
    assert r["findings"] == 1
    assert [(f["path"], f["points"]) for f in r["files"]] == [("a.py", 2), ("b.py", 2)]


def test_invalid(test_db):
    assert get(uuid4().hex).status_code == 404
    assert get(save(uuid4().hex, {}, status="failed")).status_code == 409
