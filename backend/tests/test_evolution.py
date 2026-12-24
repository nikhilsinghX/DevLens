from uuid import uuid4

from fastapi.testclient import TestClient

from app.analyzers.evolution import measures
from app.analyzers.structure import analyze
from app.database import snapshots
from app.main import app

client = TestClient(app)


def save(repo, files, skipped=(), status="ready"):
    key = uuid4().hex
    reports = {i: analyze(text) for i, text in enumerate(files.values())}
    snapshots.save(
        {
            "analysis_id": key,
            "repository": repo,
            "status": status,
            "commit": key,
            "files": [
                {"id": i, "path": p, "lines": len(content.splitlines())}
                for i, (p, content) in enumerate(files.items())
            ],
            "skipped": [{"path": p} for p in skipped],
            "_reports": reports,
            "summary": {"functions": 1, "classes": 0, "methods": 0, "documented": 0},
        },
        list(files.values()),
    )
    return key


def compare(a, b):
    return client.get(f"/api/v1/analysis/{b}/compare/{a}")


def test_files_and_symbols(test_db):
    repo = uuid4().hex
    base = save(
        repo,
        {
            "a.py": "def f(x): return x",
            "b.py": "import a",
            "gone.py": "",
            "limited.py": "pass",
        },
    )
    target = save(
        repo.upper(),
        {
            "b.py": "import a",
            "a.py": "import b\ndef f(x):\n if x: return x",
            "new.py": "",
        },
        ["limited.py"],
    )
    result = compare(base, target).json()
    assert result["counts"] == {
        "unchanged": 1,
        "modified": 1,
        "removed": 1,
        "added": 1,
        "scope": 1,
    }
    assert result["complexity"][0]["delta"] == 1
    assert result["edges"] == {"added": [["a.py", "b.py"]], "removed": []}
    assert result["cycles"]["added"] == [["a.py", "b.py"]]
    reverse = compare(target, base).json()
    assert reverse["complexity"][0]["delta"] == -1
    assert reverse["edges"]["removed"] == result["edges"]["added"]
    assert reverse["cycles"]["removed"] == result["cycles"]["added"]


def test_coverage():
    assert measures({"documented": 0})["coverage"] is None
    assert (
        measures({"functions": 1, "methods": 2, "classes": 1, "documented": 1})[
            "coverage"
        ]
        == 25
    )


def test_validation_and_history(test_db):
    repo = uuid4().hex
    a = save(repo, {})
    b = save(repo, {"x.py": "pass"})
    failed = save(repo, {}, status="failed")
    other = save(uuid4().hex, {})
    assert compare(a, a).status_code == 422
    assert compare(a, other).status_code == 422
    assert compare(failed, b).status_code == 409
    assert compare(a, uuid4().hex).status_code == 404
    points = client.get(f"/api/v1/analysis/{a}/evolution").json()["points"]
    assert [x["id"] for x in points] == [a, b]
    assert client.get(f"/api/v1/analysis/{uuid4().hex}/evolution").status_code == 404


def test_duplicate_names(test_db):
    repo = uuid4().hex
    a = save(repo, {"a.py": "def f(): pass\ndef f(): pass"})
    b = save(repo, {"a.py": "def f(): pass"})
    result = compare(a, b).json()
    assert result["ambiguous"] == 1 and not result["complexity"]
