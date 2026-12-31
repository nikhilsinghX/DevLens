# M44 · Zero-cost local release rehearsal

**Release pending.** The approved scope is a local rehearsal. No public API or cloud database was provisioned. Keep the [browser site](https://devlens-nikhilsinghx.onrender.com/) on its existing deployment. Do not point it at a laptop or expose the desktop entry point.

## Why a separate profile?

The desktop API has one shared history, an in-memory import queue and process-local model state. Two tabs pointing to that same API would share access. The trial instead assigns a whole process and a separate PostgreSQL database to each invite. This deliberately simple isolation model costs more per visitor if hosted. It is designed for testing, not open registration.

## Trace one request

1. [The staging factory](../../backend/app/staging.py) requires an explicit database URL and invite. The harness generates each invite from 32 random bytes. The factory checks length and ASCII only. It cannot verify entropy or database isolation on its own.
2. FastAPI mounts repository routes without the sandbox. GET /health answers only whether the process responds. It does not check model readiness. Every other request needs an Authorization bearer header. A constant-time comparison rejects wrong credentials before the router reads a snapshot.
3. Two queues store recent monotonic timestamps. Expired entries leave from the left. Each admitted request adds one timestamp on the right. The initial trial limits are 120 total and 10 non-GET requests per rolling minute, shared by the profile. A full queue returns HTTP 429 with a retry hint. Restart clears this memory. These limits assume one worker and cannot enforce a durable spending cap.
4. The existing import service reads a branch, tree and blob. Only the GitHub transport is replaced by an HTTPX fixture. The parser, snapshot writes, embedding model, retrieval, review, comparison and generation are real. FastAPI TestClient waits for background tasks. This does not simulate network latency or simultaneous visitors.
5. A fresh interpreter loses the import dictionaries. Finding both snapshots again demonstrates persistence of completed work. A different profile's IDs must give 404 even in comparison. PostgreSQL separately denies the other role CONNECT.
6. Semantic search must retrieve the latest retry limit. The model must answer with 9 and provide sources. The test loads each cited file, converts one-based inclusive lines to a Python slice and compares whitespace-trimmed text. The model closes before Python tears down native libraries. This is a narrow value and citation check, not a truthfulness score.
7. The unchanged desktop entry point reopens each trial database and reads its history and source. This checks fallback compatibility only. Cloud traffic rollback and hosted backup restoration remain untested.

## Reproduce on this development machine

Prerequisites are the existing private PostgreSQL cluster, Python 3.13 environment, installed Windows llama binding and verified MiniLM and Qwen weights. Use PowerShell in backend. Keep Python assertions enabled.

```powershell
.\.venv\Scripts\python.exe local_db.py start
.\.venv\Scripts\ruff.exe check
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe rehearsal.py
```

[The harness](../../backend/rehearsal.py) verifies the cluster data directory, creates random temporary roles and databases, applies Alembic migrations using the owner, and gives the runtime roles read and insert access to application tables. No credentials are printed. Cleanup targets only databases and roles created by that invocation. Forced process termination may interrupt cleanup. All child processes share the local OS account, so this is application and database isolation only.

## Evidence and limitations

The initial minimal function and short question triggered a format rejection. The model returned no usable citation. A documented function and a complete-sentence prompt passed for both profiles. They use the same fixture, so they represent one question repeated twice. [Guard tests](../../backend/tests/test_staging.py) also exercise startup errors, wrong invites, sandbox exclusion, both quotas and expiry. The public demo continues using recorded AI.

## Cloud decision and remaining checks

[Render free service limits](https://render.com/docs/free) include 512 MB RAM and a 30-day free database lifetime. The default 1.5B GGUF alone exceeds that memory size on disk. File size is not peak RAM. A persistent deployment needs measured peak memory during imports and inference, CPU latency under load, and durable storage sized from snapshot retention. The existing Python lock selects llama-cpp-python on Windows AMD64 only. Test a Linux build and model checksums on the target CPU before planning capacity. The current vector storage uses PostgreSQL arrays.

Before any cutover, obtain approval for a costed resource plan, provision separate private staging, configure TLS and server-side sessions, replace loopback-only Next.js rewrites, scope storage by identity and enforce shared quotas. Never ship invite secrets in frontend assets. Test concurrent independent visitors importing real repositories, asking questions, inspecting citations, reviewing and comparing with the developer laptop offline. Restart the API and database, verify retained data, restore a backup to a disposable target and rehearse switching traffic to the prior known-good version. Keep the existing browser edition and Hackwarts separate throughout. Leave M44 open until those checks pass.

## Local recovery and readiness follow-up

The rehearsal now starts two import subprocesses concurrently. Both use identical synthetic GitHub input with separate database credentials. Generation runs sequentially to bound local memory. After the restart checks, pg_dump creates an in-memory custom archive of the first disposable database. The harness drops both trial databases, restores the archive to a third empty database in one transaction, and grants a new runtime role access. It checks history, isolation, comparison, review, search, answer value, cited lines and desktop compatibility again. Original credentials and grants are excluded. This exercise checks a small local backup only. It does not provide scheduled backups, hosted failover or a production traffic rollback.

The staging API distinguishes GET /health (process alive) from GET /ready (invite required). The latter checks read access to analysis, chunk and embedding tables and validates checksums for MiniLM, its tokenizer and the configured Qwen file. Successful digests are cached by path, expected hash, size and modification time. A missing asset, mismatch or database failure produces HTTP 503 with component flags. The response omits connection errors and local paths. A positive result does not guarantee low inference latency or prove that all external services are online.

To repeat, use the same rehearsal command above with PostgreSQL client tools installed in the local cluster's bin directory. The normal desktop and browser entry points are unchanged. The cloud release stays pending.
