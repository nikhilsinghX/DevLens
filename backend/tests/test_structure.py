import asyncio
import subprocess

import pytest
from fastapi.testclient import TestClient

from app.analyzers.structure import analyze
from app.api.v1 import repositories
from app.main import app
from app.services import analysis

EXAMPLE = '''"""Training module."""
import os, sys as system
from ..utils import clean as prepare
@registry("model")
class Predictor(Base, metaclass=Meta):
    """Score a row."""
    @staticmethod
    async def score(x: int, /, y=2, *, strict: bool = True) -> int:
        """Return a score."""
        from . import helper
        def nested():
            return 2 if x else 3
        if strict and x:
            return nested()
        return y

if __name__ == "__main__":
    raise RuntimeError
'''


def test_scopes_and_source_ranges():
    report = analyze(EXAMPLE)
    cls, method, nested = report["symbols"]
    assert [s["kind"] for s in report["symbols"]] == ["class", "method", "function"]
    assert cls["bases"] == ["Base"] and cls["keywords"] == ["metaclass=Meta"]
    assert cls["decorators"] == ["registry('model')"]
    assert nested["qualified"] == "Predictor.score.nested"
    assert (method["start"], method["definition"], method["end"]) == (7, 8, 15)
    assert method["decorators"] == ["staticmethod"]
    assert method["is_async"] and method["returns"] == "int"
    assert method["parameters"] == "x: int, /, y=2, *, strict: bool=True"
    assert method["complexity"] == 3 and nested["complexity"] == 2
    assert report["docstring"] == "Training module."
    assert method["docstring"] == "Return a score."
    assert report["entry_points"] == [17]


def test_imports():
    a, b, c, d = analyze(EXAMPLE)["imports"]
    assert a["name"] == "os" and b["alias"] == "system"
    assert (c["module"], c["name"], c["alias"]) == ("..utils", "clean", "prepare")
    assert d["scope"] == "Predictor.score" and d["module"] == "."


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        ("return 0", 1),
        ("return a and b or c", 3),
        ("return [i for i in xs if i]", 3),
        ("for i in xs:\n    if i:\n        break", 3),
        ("try:\n    f()\nexcept ValueError:\n    pass", 2),
        ("match x:\n    case 1 if flag: pass\n    case _: pass", 3),
        ("return lambda x: 2 if x else 3", 1),
    ],
)
def test_decisions(body, expected):
    code = "def f():\n    " + body.replace("\n", "\n    ")
    assert analyze(code)["symbols"][0]["complexity"] == expected


def test_type_parameters_and_async():
    symbol = analyze("async def identity[T](arg: T) -> T: return arg")["symbols"][0]
    assert symbol["type_parameters"] == ["T"] and symbol["is_async"]


def test_no_execution():
    assert (
        analysis.parse_file("import nonexistent_xyz\nraise RuntimeError()")["status"]
        == "ok"
    )


def test_worker_failure(monkeypatch):
    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired("parser", 5)

    monkeypatch.setattr(analysis.subprocess, "run", timeout)
    assert analysis.parse_file("pass")["status"] == "error"


def test_mixed_repository(monkeypatch):
    sources = ["readme", "def broken(: pass", EXAMPLE, ""]
    run = {
        "files": [
            {"id": i, "path": name}
            for i, name in enumerate(["a.md", "bad.py", "model.PY", "empty.py"])
        ]
    }
    asyncio.run(analysis.analyze_snapshot(run, sources))
    assert run["summary"] == {
        "python_files": 3,
        "parsed": 2,
        "errors": 1,
        "classes": 1,
        "functions": 1,
        "methods": 1,
        "documented": 2,
        "imports": 4,
        "peak_complexity": 3,
    }
    run["status"] = "ready"
    monkeypatch.setattr(repositories, "runs", {"abc": (run, sources)})
    client = TestClient(app)
    root = "/api/v1/analysis/abc"
    assert "_reports" not in client.get(root + "/status").json()
    assert client.get(root + "/files/0?structure=true").json()["report"] is None
    assert client.get(root + "/files/1?structure=true").json()["report"]["line"] == 1
    assert client.get(root + "/files/2").json() == {"source": EXAMPLE}
    assert (
        client.get(root + "/files/2?structure=true").json()["report"]["symbols"][1][
            "qualified"
        ]
        == "Predictor.score"
    )


def test_output_bounds():
    assert analyze("import os\n" * 2001)["status"] == "error"
    assert analysis.parse_file('"""' + ("😀" * 90000) + '"""')["status"] == "error"


def test_offline_sample_report():
    data = TestClient(app).get("/api/v1/sample").json()
    assert [(d["name"], d["complexity"]) for d in data["report"]["symbols"]] == [
        ("clean", 2),
        ("prepare", 1),
    ]
