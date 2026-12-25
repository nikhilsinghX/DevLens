# 16 · Technology detection and automated setup diagnosis

[Desktop](../setup-desktop.png) · [Phone](../setup-mobile.png)

Open a completed snapshot and choose Live Preview. Setup diagnosis is the first capability in this workspace. It reads stored files, suggests startup candidates and lists configuration questions. It does not install dependencies or run the imported project. Isolation and interactive execution are separate roadmap items.

## Follow one import

1. [Ingestion](../../backend/app/services/ingestion.py) keeps the pinned revision, path exclusions, size limits, UTF-8 checks and best-effort credential filtering. New imports can also include package.json, .nvmrc, .python-version, HTML and common JS/TS extensions. Actual .env files and their variants remain excluded. Code and manifests can contain sensitive text even after filtering. Keep snapshots private.
2. [The database reader](../../backend/app/database/snapshots.py) loads the selected run, its path/source pairs and skipped records through SQLAlchemy. The request uses existing PostgreSQL tables. No schema migration or new GitHub request is needed. Earlier snapshots stay unchanged.
3. [FastAPI](../../backend/app/api/v1/repositories.py) serves GET `/api/v1/analysis/{key}/setup`. An unknown ID returns 404. Active or unready runs return 409. A repository with no supported evidence returns an empty projects list.
4. [The detector](../../backend/app/analyzers/setup.py) groups files under the nearest recognized manifest or lockfile directory. This separates frontend and backend dependencies. An index.html under an existing package directory, such as public/index.html, should not on its own create a standalone static project. Unassigned sources fall back to the repository root.
5. Python's json and tomllib parse structured manifests. Ordinary text matching identifies common requirements, entry points and environment access patterns. Sets deduplicate names. Sorting makes output stable. The response lists package names, technology labels, runtimes, managers, script names, command candidates, variable names, issues, supporting paths and filename-only markers.
6. [Setup.tsx](../../frontend/components/Setup.tsx) fetches the report through the Next.js rewrite. React cancels obsolete requests and provides retry. Expand Declared packages and Source evidence. A file link uses the saved file position to open Code explorer. A filename-only marker has no stored source.

## Interpret the evidence

| Evidence | Inference | Limitation |
| --- | --- | --- |
| package.json dependencies, devDependencies and peerDependencies | Recognized libraries including Vite, React, Next.js, Vue and Express | A declaration cannot confirm actual use or installation. |
| engines.node or .nvmrc | Node version hint | Only simple constraints are displayed. |
| pyproject.toml, requirements.txt, .python-version | Python requirements and runtime hints | Recursive requirements, complex workspaces and dynamic configuration need manual review. |
| Lockfile names or packageManager | npm, pnpm, Yarn, Bun, uv or Poetry | Lockfile contents are not resolved. Conflicting JS managers suppress JS command suggestions. |
| dev, start or serve scripts | Manager-specific script invocation | The script body is not copied into the diagnosis. Even a familiar script name can run arbitrary code. |
| FastAPI or Flask assignments, Django manage.py | Likely server command relative to the project directory | Factories, aliases and custom module paths may need corrections. Generic Python main guards are fallback candidates only. |
| os.getenv, os.environ, process.env or import.meta.env patterns | Variable names to check | Comments and optional settings can match. Dynamic names may be missed. The detector does not consult your machine's environment or establish which keys are missing. |

A static HTML or Vite candidate means the snapshot matches a limited pattern. It says nothing about successful builds, complete assets or trusted behavior. Check warnings and skipped files. A Manual review label can indicate incomplete evidence or a stack outside the initial preview targets. The existing AST graph and health calculations still target Python.

## Worked example and verification

The saved cb943a90 snapshot contains the backend Python manifest, a uv.lock filename and a FastAPI entry. The report identifies Python >=3.13,<3.14 and suggests `python -m uvicorn app.main:app` relative to backend. Several maintenance utilities also had main guards. Prioritizing the server avoids presenting every helper as a web application.

This historical snapshot skipped frontend/package.json. The npm lockfile name alone cannot establish a framework. Reimport to collect the currently available revision with the expanded format list. A separate local detector check using the current manifests, application entry and lockfile names identified Next.js, React and `npm run dev` relative to frontend. Neither inferred command was executed by the detector.

Run the [README checks](../../README.md) with the test database configured. In backend use ` .\.venv\Scripts\python.exe -m pytest tests/test_setup.py -q` for the nine focused tests. [Fixtures](../../backend/tests/test_setup.py) cover a mixed project, conflicting managers, static and unsupported input, malformed manifests, configuration names, import exclusions, API states, nested HTML and server priority. [Browser tests](../../frontend/smoke.cjs) exercise the screen, expandable evidence and source navigation at 1440 and 390 pixels. Tests establish the supported patterns, not universal compatibility.
