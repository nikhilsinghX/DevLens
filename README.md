# DevLens • Milestone 03

DevLens helps students understand Python projects. Import a public GitHub repository at a pinned revision, track progress, inspect source and review exclusions. The independent offline demo analyzes a bundled Python file.

## Explore Python structure

Select a Python file after import to browse definitions, signatures, inheritance, imports, main guards and docstrings. Click a definition to highlight its source lines. The bundled example also works offline. Syntax errors appear per file. Summary counts cover successfully parsed Python files only.

The decision score starts at one per callable and counts explicit branches and short-circuit operators. It is a project-defined metric. [Lesson 03 explains the algorithm, limits, API, tests and worked examples](docs/learning-notes/03-static-analysis.md).

## Import a repository

Open the web app, enter a public https://github.com/owner/repo URL and select **Import repository**. Choose a file to inspect its contents. Open skipped entries to see what was excluded. The importer needs network access. Optional GITHUB_TOKEN is read from the API environment only.

Local single-worker prototype. Retains three runs in RAM until restart, one active job at a time. Supports Python, Markdown, text and TOML up to 250 KB each, 200 files and 5 MB total. No remote code is executed. Secret filtering is best effort. Keep the service on localhost.

[Lesson 02 — request flow, source walkthrough, limits, PowerShell example and tests](docs/learning-notes/02-ingestion.md)

## Run locally in Windows PowerShell

Open this DevLens folder in VS Code. Use Terminal > New Terminal twice. Both terminals start in the folder containing this README. Install dependencies first on a fresh checkout.

**Terminal A — API**

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal B — web**

```powershell
Set-Location frontend
npm.cmd run dev
```

Open [DevLens](http://127.0.0.1:3000), [interactive API documentation](http://127.0.0.1:8000/docs), [health](http://127.0.0.1:8000/health) or [sample JSON](http://127.0.0.1:8000/api/v1/sample). Stop development servers with Ctrl+C in each terminal.

## Recreate dependencies on a fresh checkout

Install Python 3.13, uv, Git and Node 24 with npm. From this folder run the commands below.

```powershell
Set-Location backend
uv sync --locked
Set-Location ../frontend
npm.cmd ci --ignore-scripts
```

## Verify the project

Run from the project root with development servers stopped to avoid competing build output.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check
Set-Location ../frontend
npm.cmd run check
npm.cmd run build
```

Expected results are 47 passing tests, clean lint and type checks, and a successful build. FastAPI's test client currently warns about its HTTPX adapter. This is a future compatibility issue to handle when updating the test dependencies.
