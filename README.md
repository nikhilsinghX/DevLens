# DevLens • Milestone 01

DevLens helps students understand Python projects. This first working slice reads a bundled file, extracts its structure and displays real counts. It needs no keys, database login, GitHub access or model download.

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

Expected results are three passing tests, clean lint and type checks, and a successful build. FastAPI's test client currently warns about its HTTPX adapter. This is a future compatibility issue to handle when updating the test dependencies.
