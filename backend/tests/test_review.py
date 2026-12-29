from uuid import uuid4

from test_evolution import client, save


def get(key):
    return client.get(f"/api/v1/analysis/{key}/review")


def test_threshold_and_evidence(test_db):
    body = "def decide(x):\n" + "    if x: return x\n" * 9
    key = save(uuid4().hex, {"a.py": body, "b.py": body.rsplit("    if", 1)[0]})
    result = get(key).json()
    assert result == get(key).json()
    assert result["counts"] == {"High": 1, "Low": 2}
    first = result["findings"][0]
    assert (first["path"], first["name"], first["start"], first["end"]) == (
        "a.py",
        "decide",
        1,
        10,
    )
    assert all(f["why"] and f["action"] and f["check"] for f in result["findings"])
    assert body not in str(result)


def test_public_and_length(test_db):
    body = "def _work():\n" + "    pass\n" * 59
    key = save(
        uuid4().hex,
        {
            "a.py": body + "class A:\n    'Docs'\n    def run(self): pass\n",
            "b.py": "def _work():\n" + "    pass\n" * 58,
        },
    )
    rows = get(key).json()["findings"]
    assert [(r["rule"], r["name"]) for r in rows] == [
        ("Length", "_work"),
        ("Documentation", "A.run"),
    ]


def test_cycle_and_error(test_db):
    key = save(
        uuid4().hex,
        {"b.py": "import a", "a.py": "import b", "bad.py": "def :"},
        ["skip.py"],
    )
    report = get(key).json()
    assert report["analyzed"] == 2 and report["skipped"] == 1
    gap, cycle = report["findings"]
    assert gap["rule"] == "Analysis gap"
    assert cycle["related"] == ["a.py", "b.py"]


def test_clean_and_invalid(test_db):
    repo = uuid4().hex
    assert get(save(repo, {"a.py": "def ok():\n    'Hello'"})).json()["findings"] == []
    assert get(uuid4().hex).status_code == 404
    assert get(save(repo, {}, status="failed")).status_code == 409


def test_review_health_trace(test_db):
    key = save(
        uuid4().hex, {"a.py": "def hello(): pass", "b.py": "def :"}, ["missing.py"]
    )
    report = get(key).json()
    metrics = client.get(f"/api/v1/analysis/{key}/health").json()["metrics"]
    assert report["python_files"] == 2 and report["analyzed"] == 1
    assert report["skipped"] == 1
    assert report["indicators"][0] == dict(metrics[0], rule="Documentation")
    assert [r["rule"] for r in report["indicators"]] == [
        "Documentation",
        "Complexity",
        "Length",
        "Import cycle",
    ]
    assert report["indicators"][0]["passed"] == 0
    assert report["indicators"][0]["total"] == 1
