# Lesson 04 • Reopening a Python analysis after restart

## 1. What changed?

Import a public repository. Reopen DevLens and select **Open snapshot** under Analysis history. The server retrieves the saved revision, contents, diagnostics and structural reports without another GitHub request. Importing again creates a separate analysis ID even if the commit has not changed.

The three-run RAM limit in Lesson 02 describes the old implementation. In-progress work and a few failed storage attempts remain in memory. Saved snapshots stay on disk. There is no restartable job queue, cleanup schedule, delete UI or multi-user isolation yet.

## 2. Understand the local installation

PostgreSQL provides programs such as initdb and pg_ctl. A cluster is the data directory and server managing a set of databases. We reuse the PostgreSQL 18 Windows binaries with a dedicated cluster at 127.0.0.1 port 55432. Existing installations on port 5432 stay separate. Keeping the project on D: keeps the database there too.

| Resource | Purpose |
|---|---|
| .local/postgres | Table data, configuration and transaction logs |
| .local/roles.json | Generated plain-text local passwords. Keep private. |
| .local/postgres.log | Startup and server diagnostics |
| devlens | Application snapshots |
| devlens_test | Integration tests. Each test run may add records here. |
| dl_admin | Cluster setup |
| dl_owner | Schema owner and migration login |
| dl_app | SELECT and INSERT on six application tables |

Database permissions are separated. All three credentials share a local file under the developer's Windows account. In a shared deployment, separate operating-system accounts and supply only the application password to the API. Git ignores the entire .local directory. This neither encrypts nor backs up the data.

## 3. Follow setup from scratch

Install the tools in README.md. Run these commands from the project root in PowerShell. Set PG_BIN first if the PostgreSQL bin directory is outside the default Windows installation.

```powershell
Set-Location backend
uv sync --locked
.\.venv\Scripts\python.exe local_db.py setup
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic -x test=1 upgrade head
.\.venv\Scripts\python.exe -m alembic current
.\.venv\Scripts\python.exe -m alembic check
```

local_db.py creates a restricted .local directory on Python 3.13, generates a random password for each login and calls initdb with UTF-8 and SCRAM authentication. A temporary password file is removed in a finally block. The helper starts PostgreSQL with pg_ctl, verifies the data directory, creates missing roles and databases and grants connection rights. CREATE DATABASE needs autocommit because PostgreSQL rejects it inside a transaction block.

Initial setup is complete on the development laptop. After reboot, from backend run the start command before launching FastAPI.

```powershell
.\.venv\Scripts\python.exe local_db.py start
.\.venv\Scripts\python.exe local_db.py status
```

To shut down, first stop application use and run .\.venv\Scripts\python.exe local_db.py stop. If startup fails, inspect .local/postgres.log and verify port 55432. Protect backups separately. A GitHub clone restores code only.

## 4. How Python connects

Read backend/app/database/connection.py. SQLAlchemy URL.create assembles the driver, login, password, host, port and database. Psycopg sends the actual PostgreSQL commands. create_engine builds a reusable connection pool. pool_pre_ping checks a connection before reuse. hide_parameters suppresses bound values in SQLAlchemy errors. A Session is a short-lived unit of work closed after each operation. Only the engine is cached.

For another PostgreSQL instance, DATABASE_URL and MIGRATION_DATABASE_URL are optional process environment overrides with a postgresql+psycopg driver. Provision dl_app there before migrating. The example file is not loaded automatically. Tests select the dedicated local test database.

## 5. Read the schema

In backend/app/models/snapshot.py a mapped class describes a table. Mapped annotations describe stored types. A primary key identifies one row. A foreign key requires an existing parent. A composite key combines several values.

```mermaid
erDiagram
  REPOSITORIES ||--o{ ANALYSIS_RUNS : contains
  ANALYSIS_RUNS ||--o{ FILES : captures
  ANALYSIS_RUNS ||--o{ METRICS : measures
  FILES ||--o{ CODE_SYMBOLS : defines
  FILES ||--o{ IMPORTS : declares
```

| Table | Primary key | What a row means |
|---|---|---|
| repositories | name | Lowercase owner/repository. A rename creates a new identity. |
| analysis_runs | id | One job with repository, commit, final status, save timestamp and details |
| files | run_id, position | One source file at its original import index |
| metrics | run_id, name | One integer summary value |
| code_symbols | run_id, position, ordinal | A function, method or class in source order |
| imports | run_id, position, ordinal | An imported name in source order |

File 12 in run A and file 12 in run B are different rows. A symbol references both the run and file position. Ordinals distinguish same-named declarations and preserve order. Runs have indexes on repository and save time. Save time is different from the GitHub commit date.

Stable identities and relationships are relational. Flexible details such as decorators, syntax diagnostics and skipped entries use JSON. The file report header excludes symbols and imports because the child tables hold those lists. Repeated runs currently store separate copies of source text.

## 6. Why Alembic?

The ORM describes the desired schema. A migration records how to reach it. backend/alembic.ini points to migrations. env.py selects the owner connection and supplies Base.metadata. Revision 0001 creates the tables, keys, indexes and runtime grants. Alembic tracks applied changes in its own alembic_version bookkeeping table.

When models change, generate a revision, inspect its upgrade, downgrade and grants, then apply to the test database first. Downgrading revision 0001 drops tables and data. Never use downgrade for a normal restart.

## 7. Follow a write

1. POST /api/v1/repositories checks database availability. A missing server returns 503 before consuming GitHub requests.
2. Ingestion and analysis run in memory. No transaction stays open during downloads. Only one active job is supported.
3. process() captures the result and changes the visible status to saving. asyncio.to_thread moves synchronous database work outside the API event loop.
4. snapshots.save opens a Session and db.begin. INSERT ON CONFLICT DO NOTHING reuses an existing repository. Each analysis has a separate run ID.
5. db.flush sends pending changes to PostgreSQL inside the transaction. It makes inserted parent rows available for foreign key checks. Flushing is not committing.
6. The code verifies source count and positions, writes metrics and files, flushes again and bulk-inserts the child rows in order. Failed imports save diagnostic metadata without source bodies.
7. Normal exit commits all rows. An exception rolls back the transaction. If storage fails, the API reports failure in memory. No incomplete snapshot is advertised as ready.
8. After commit, the job leaves RAM and subsequent requests read PostgreSQL. An interrupted active import must be submitted again.

## 8. Follow a read

GET /api/v1/repositories?limit=5&offset=0 returns the newest runs first, breaking ties by ID. Fetching one extra row tells the UI whether to show Older. History.tsx cancels obsolete requests when changing pages. Importer.tsx refreshes after a terminal job and requests the original status URL to reopen a snapshot.

GET /api/v1/analysis/{key}/status reconstructs metadata and metrics. Deferred columns keep large source and report fields out of status queries. GET /api/v1/analysis/{key}/files/{index}?structure=true fetches the selected source and restores symbols and imports ordered by ordinal. Error reports preserve their diagnostic. Non-Python files have a null report.

## 9. Reproduce a read without GitHub

With the server running and a successful import saved, try this in PowerShell.

```powershell
$base = 'http://127.0.0.1:8000/api/v1'
Invoke-RestMethod "$base/database"
$page = Invoke-RestMethod "$base/repositories?limit=10"
$page.items | Format-Table repository, status, created_at, commit
$item = $page.items | Where-Object status -eq ready | Select-Object -First 1
if (!$item) { throw 'Import a public Python repository first.' }
$root = "$base/analysis/$($item.analysis_id)"
$snapshot = Invoke-RestMethod "$root/status"
$snapshot.summary
$file = $snapshot.files | Where-Object path -like '*.py' | Select-Object -First 1
if ($file) {
    $data = Invoke-RestMethod "$root/files/$($file.id)?structure=true"
    $data.report.symbols | Format-Table qualified, start, end
}
```

/health checks the API process. /api/v1/database checks access to analysis_runs and reports whether vector is available on the server and enabled in this database. Both flags were false at this milestone. The Python binding alone cannot install the server extension. Semantic search needs that extension, an embedding model, a chosen dimension and a future migration.

## 10. Your first SQL exercise

From backend, run .\.venv\Scripts\python.exe and paste the Python below.

```python
from sqlalchemy import text
from app.database.connection import connect

query = text("""
    SELECT r.repository, r.revision, count(f.position) AS imported_files
    FROM analysis_runs AS r
    LEFT JOIN files AS f ON f.run_id = r.id
    GROUP BY r.id
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT 5
""")
with connect().connect() as connection:
    print(connection.execute(query).all())
```

LEFT JOIN keeps failed runs in the output. count(f.position) ignores nulls, so an empty run shows zero. Grouping by run ID keeps repeated imports distinct. Try grouping by repository to measure total files stored across runs.

## 11. Verification and interview practice

From backend run .\.venv\Scripts\python.exe -m pytest -q. The rollback test inserts a symbol for a nonexistent file after flushing parent rows. It checks that even the new repository row is absent afterward. Other cases cover duplicate IDs, ordered reconstruction, pagination, failed jobs, permissions, database unavailability and failed saves.

A live test imported DevLens commit c8c0842fb807e92670188387e740541f85ba696f. PostgreSQL held one repository, one run, 24 files, nine metrics, 42 symbols and 43 imports. After the importer exited and the dedicated cluster restarted, a new API process returned the same run through the frontend proxy. The restored main.py had 744 characters and the definitions Analysis, health and sample.

Questions to practice: Why is a branch name insufficient for reproducible history? What is the difference between flush and commit? Why use a composite foreign key? What survives a restart during saving? Which privileges would a future delete feature need?
