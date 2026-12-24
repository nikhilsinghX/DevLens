from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.analyzers.dependencies import build_graph
from app.analyzers.structure import analyze
from app.database import snapshots
from app.main import app


def fixture(files):
    rows, imports = [], []
    for i, (path, source) in enumerate(files.items()):
        report = analyze(source)
        rows.append((i, path, {"analysis": report["status"]}))
        imports.extend((i, item) for item in report.get("imports", []))
    return build_graph(rows, imports)


def pairs(g):
    return [(e["source"], e["target"]) for e in g["edges"]]


def test_diamond():
    g = fixture(
        {"a.py": "import b, c", "b.py": "import d", "c.py": "import d", "d.py": ""}
    )
    a, b, c, d = g["nodes"]
    assert a["bfs"] == [1, 2, 3] and a["dfs"] == [1, 3, 2]
    assert d["impact"] == [0, 1, 2] and d["in_degree"] == 2
    assert d["pagerank"] > b["pagerank"] == c["pagerank"] > a["pagerank"]
    assert sum(x["pagerank"] for x in g["nodes"]) == pytest.approx(1)
    assert [x["layer"] for x in g["nodes"]] == [0, 1, 1, 2]
    assert not g["cycles"]


def test_cycle_groups():
    g = fixture(
        {"a.py": "import b", "b.py": "import a", "c.py": "import c", "d.py": "import a"}
    )
    assert g["cycles"] == [[0, 1], [2]]
    assert g["nodes"][0]["impact"] == [1, 3]
    assert g["nodes"][0]["layer"] == g["nodes"][1]["layer"]


def test_alias_and_multiline_evidence():
    g = fixture(
        {
            "backend/app/main.py": "import app.utils as u\ndef f():\n    from app.utils import (\n        clean,\n    )",
            "backend/app/utils.py": "",
        }
    )
    assert pairs(g) == [(0, 1)]
    first, second = g["edges"][0]["evidence"]
    assert first["alias"] == "u"
    assert (second["scope"], second["start"], second["end"]) == ("f", 3, 5)


def test_relative_package():
    g = fixture(
        {
            "src/pkg/__init__.py": "from . import core",
            "src/pkg/core.py": "from .sub import worker",
            "src/pkg/sub/worker.py": "from ..core import run",
            "other/pkg/core.py": "",
        }
    )
    assert pairs(g) == [(0, 1), (1, 2), (2, 1)]
    assert g["cycles"] == [[1, 2]]


def test_ambiguous():
    g = fixture({"main.py": "import tools", "src/tools.py": "", "backend/tools.py": ""})
    assert not g["edges"]
    assert g["unmatched"][0]["reason"] == "ambiguous"


def test_standard_and_unknown():
    g = fixture(
        {
            "pkg/run.py": "import os, unknown_widget\nfrom ..outside import f\nfrom .missing import item"
        }
    )
    assert [u["reason"] for u in g["unmatched"]] == [
        "standard library",
        "external or missing",
        "invalid relative level",
        "unresolved relative",
    ]


def test_local_name_precedence():
    assert pairs(fixture({"run.py": "import json", "json.py": ""})) == [(0, 1)]


def test_empty_and_isolated():
    assert not fixture({"README.md": ""})["nodes"]
    g = fixture({"empty.py": "", "oops.py": "def ("})
    assert g["nodes"][1]["parse_error"]
    assert all(n["pagerank"] == 0.5 for n in g["nodes"])


def test_sparse_ids():
    g = fixture({"README.md": "", "a.py": "import b", "notes.txt": "", "b.py": ""})
    assert pairs(g) == [(1, 3)]
    assert g["nodes"][0]["bfs"] == [3]


def test_star_and_attributes():
    g = fixture(
        {"main.py": "from pkg import *\nfrom pkg import VALUE", "pkg/__init__.py": ""}
    )
    assert pairs(g) == [(0, 1)]
    assert len(g["edges"][0]["evidence"]) == 2


def test_api_roundtrip(test_db):
    client = TestClient(app)
    key = uuid4().hex
    url = "/api/v1/analysis/" + key + "/graph"
    assert client.get(url).status_code == 404
    state = {
        "analysis_id": key,
        "repository": "test/" + key,
        "status": "ready",
        "files": [{"id": 0, "path": "a.py"}, {"id": 1, "path": "b.py"}],
        "_reports": {0: analyze("import b"), 1: analyze("")},
    }
    snapshots.save(state, ["import b", ""])
    test_db.dispose()
    result = client.get(url)
    assert result.status_code == 200 and pairs(result.json()) == [(0, 1)]
    assert "import b" not in result.text
    failed = uuid4().hex
    snapshots.save(dict(state, analysis_id=failed, status="failed"), [])
    assert client.get(url.replace(key, failed)).status_code == 409
