from uuid import uuid4

from test_evolution import client, save
from test_ingestion import entry, mock, run

from app.analyzers.setup import diagnose


def report(files, markers=()):
    return diagnose(
        files.items(), [{"path": p, "reason": "Unsupported format"} for p in markers]
    )["projects"]


PKG = '{"engines":{"node":">=20"},"scripts":{"dev":"vite && echo PRIVATE_LITERAL"},"dependencies":{"react":"18","vite":"5"}}'


def test_mixed():
    api, web = report(
        {
            "api/pyproject.toml": '[project]\nrequires-python=">=3.11"\ndependencies=["fastapi>=0.9"]',
            "api/app/main.py": "app = FastAPI()",
            "web/package.json": PKG,
            "web/index.html": "",
            "web/src/main.tsx": "",
        },
        ["web/pnpm-lock.yaml", "api/uv.lock"],
    )
    assert api["technologies"] == ["FastAPI"] and api["managers"] == ["uv"]
    assert api["commands"] == ["python -m uvicorn app.main:app"]
    assert api["runtimes"] == ["Python >=3.11"]
    assert web["candidate"] == "Vite candidate" and web["commands"] == ["pnpm run dev"]
    assert "TypeScript" in web["languages"]
    assert "Node.js >=20" in web["runtimes"] and "PRIVATE_LITERAL" not in str(web)


def test_conflict():
    p = report({"package.json": PKG}, ["yarn.lock", "package-lock.json"])[0]
    assert not p["commands"] and "Conflicting" in str(p["issues"])


def test_unknown_and_static():
    assert report({"README.md": "Hi"}) == []
    assert report({"index.html": "<html>"})[0]["candidate"] == "Static HTML candidate"
    assert report({}, ["package.json"])[0]["candidate"] == "Manual review"


def test_bad_input():
    for name, body in [
        ("package.json", "["),
        ("pyproject.toml", "[bad"),
        ("package.json", "null"),
    ]:
        assert "Invalid" in str(report({name: body})[0]["issues"])


def test_configuration():
    p = report(
        {
            "requirements.txt": "Flask==3\n# other",
            "app.py": 'app = Flask(__name__)\nx=os.getenv("DB_NAME","PRIVATE_LITERAL")',
            "config.js": "process.env.PORT; import.meta.env.VITE_HOST",
        }
    )[0]
    assert p["variables"] == [
        "DB_NAME",
        "PORT",
        "VITE_HOST",
    ] and "PRIVATE_LITERAL" not in str(p)
    assert p["technologies"] == ["Flask"]
    assert p["commands"] == ["python -m flask --app app:app run"]


def test_import_formats():
    accepted = [
        "package.json",
        "index.html",
        "app.tsx",
        "app.js",
        ".nvmrc",
        ".python-version",
    ]
    state, _ = run(
        mock(
            [
                entry(n)
                for n in accepted
                + [".env", ".env.local", "node_modules/package.json", "other.json"]
            ]
        )
    )
    assert [f["path"] for f in state["files"]] == accepted


def test_endpoint(test_db):
    key = save(uuid4().hex, {"package.json": PKG, "index.html": ""})

    def get(k):
        return client.get(f"/api/v1/analysis/{k}/setup")

    assert get(key).json()["projects"][0]["scripts"] == ["dev"]
    assert get(uuid4().hex).status_code == 404
    assert get(save(uuid4().hex, {}, status="failed")).status_code == 409


def test_public_html_under_package():
    (web,) = report(
        {"frontend/package.json": PKG, "frontend/public/index.html": "<html>"},
        ["frontend/package-lock.json"],
    )
    assert web["candidate"] == "Manual review"


def test_server_preferred_over_helpers():
    p = report(
        {
            "requirements.txt": "fastapi",
            "api.py": "app = FastAPI()",
            "tasks.py": 'if __name__ == "__main__": pass',
        }
    )[0]
    assert p["commands"] == ["python -m uvicorn api:app"]
    assert "Uvicorn" in str(p["issues"])


def test_overview_files(test_db):
    def get(key):
        return client.get(f"/api/v1/analysis/{key}/overview-files")

    files = {"README.md": "# Study", "api/main.py": "import sqlite3"}
    key = save(uuid4().hex, files)
    data = get(key).json()
    assert {row["path"]: row["text"] for row in data["files"]} == files
    assert data["partial"] is False
    assert get(uuid4().hex).status_code == 404
    assert get(save(uuid4().hex, {}, status="failed")).status_code == 409
