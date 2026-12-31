# DevLens technical guide

[Project overview](../README.md) · [Setup and startup](WORKSPACE.md#recreate-dependencies-on-a-fresh-checkout) · [Privacy review](../SECURITY.md) · [Engineering lessons](learning-notes/)

## System boundaries

The browser edition works without a DevLens backend. The desktop workspace is a separate Next.js application. It shares UI components with the browser edition and adds a single-user Python API. The invite gateway and Linux container are optional trial profiles. The hosted demo does not connect to them.

```mermaid
flowchart TD
    Browser[Vite browser edition] -->|pinned reads| GitHub
    Browser --> Shared[Shared reader and static preview]
    Desktop[Next.js workspace] --> Shared
    Desktop -->|loopback rewrites| API[FastAPI desktop]
    API -->|public source| GitHub
    API --> Analysis[Python analyzers]
    API --> DB[(PostgreSQL)]
    API --> Search[MiniLM and hybrid ranking]
    Search --> DB
    Search --> Answer[Literal lookup or Qwen]
    API -->|explicit local run| Runner[QuickJS in Wasm]
```

## Installation and configuration

Use the [Windows installation commands](WORKSPACE.md#recreate-dependencies-on-a-fresh-checkout) once, then the [two-terminal startup sequence](WORKSPACE.md#run-locally-in-windows-powershell). Commands assume the repository root unless stated otherwise. Use the locked versions in [uv.lock](../backend/uv.lock) and [package-lock.json](../frontend/package-lock.json). Model setup needs network access and disk space. Do not commit the .local directory.

| Setting | Purpose and default |
| --- | --- |
| PG_BIN | PostgreSQL 18 binary directory for the Windows cluster helper |
| DATABASE_URL | SQLAlchemy runtime connection using postgresql+psycopg. Desktop falls back to private local credentials on port 55432 |
| MIGRATION_DATABASE_URL | Owner connection used by Alembic. Keep separate from the application role |
| GITHUB_TOKEN | Optional server-only GitHub credential. Public browser requests omit credentials |
| DEVLENS_MODEL | 1.5B default. Set to 0.5b before installing and starting to select the smaller Qwen model |
| TIKTOKEN_CACHE_DIR | Tokenizer cache override. Default under .local/tokenizers |
| DEVLENS_QUERY_CACHE | Set to off to bypass repeated query-vector reuse |
| DEVLENS_INVITE, DEVLENS_ACCOUNTS | Trial-only configuration. See [account provisioning](learning-notes/44-accounts.md) |

Desktop URLs are http://127.0.0.1:3000 and http://127.0.0.1:8000. The [Next.js rewrite list](../frontend/next.config.mjs) forwards selected API routes. Use the API port directly for OpenAPI and diagnostics. Stop foreground servers with Ctrl+C. From backend, run `.\.venv\Scripts\python.exe local_db.py stop` when no process needs the cluster.

## Follow one repository

1. **Browser intake.** [github.ts](../frontend/web/github.ts) validates the public GitHub URL, resolves or reuses a commit and requests the recursive tree. A rate-limited tree can fall back to a small list of common files only with a known revision. Failure to pin the commit stops the import. The public budget is 40 files, 200,000 bytes per candidate, 10,000 lines per file and 2,000,000 bytes overall. Truncation and skipped files constrain conclusions.
2. **Desktop intake.** [The router](../backend/app/api/v1/repositories.py) checks database availability and assigns a run ID. The [ingestion service](../backend/app/services/ingestion.py) resolves the default branch and reads tree and blob IDs. It rejects private repositories and incomplete or oversized trees. Limits are 200 selected files, 250,000 bytes each and 5,000,000 bytes overall. The import deadline is 300 seconds. Secret filtering is best effort.
3. **Parsing.** [Analysis](../backend/app/services/analysis.py) walks supported Python syntax without running it. Symbols, import records, signatures, decision counts and errors are recorded per file. A syntax error can reduce metric coverage without stopping the entire snapshot.
4. **Persistence.** A background task keeps progress in process memory. Normal transitions are queued, resolving, listing, downloading, analyzing, saving and ready. Failure and cancellation can end earlier. Saving a snapshot is transactional. The worker releases completed state after persistence. An interrupted in-flight job is not a durable queue. Use one worker.
5. **Reading.** Open Summary, follow the reading order and inspect a dependency. Graph edges run from importer to dependency. Reverse traversal estimates affected importers. Static analysis cannot guarantee runtime dispatch. A possible API match is a navigation hint.
6. **Preview.** [The preview component](../frontend/components/Preview.tsx) maps reconstructed HTML elements to source ranges. Selecting River trail in the sample opens its markup. The guided example also links the generator and stylesheet. Repository scripts do not run in this frame. See [restrictions](PREVIEW.md).
7. **Comparison.** Choose different ready snapshots of the same repository. [Evolution](../backend/app/analyzers/evolution.py) compares stored observations. [Review](../backend/app/analyzers/review.py) produces rule-based findings. [Health](../backend/app/analyzers/health.py) aggregates measured signals. Changes in coverage can change the results. Review findings are prompts for inspection, not measured repair time.

## Storage model

The [SQLAlchemy definitions](../backend/app/models/snapshot.py) and [Alembic revisions](../backend/migrations/versions/) are authoritative. A run ID identifies an analysis. A commit alone does not distinguish two imports of the same revision.

| Table | Identity and responsibility |
| --- | --- |
| repositories | Normalized repository name |
| analysis_runs | Run ID, repository, revision, status and metadata |
| files | Run and file position. Source belongs to that snapshot |
| metrics | Run and metric name |
| code_symbols | Run, position and ordinal for definitions |
| imports | Run, position and ordinal for import records |
| code_chunks | Run, file, strategy, version and ordinal. Stores offsets and line ranges |
| chunk_embeddings | Chunk identity plus model. Stores real-valued arrays |

Lines in the reader are one-based. File positions and chunk ordinals are zero-based. For exact source slicing, begin is inclusive and stop is exclusive. [Chunk storage](../backend/app/database/chunks.py) materializes text from the saved file on read. Run the backfill command in the workspace guide for pre-chunk snapshots. Desktop data has no automatic expiry. Browser library deletion is independent of database retention.

## From question to citation

- [Chunking](../backend/app/ai/chunking.py) builds structure-aware and fixed windows. The cl100k_base budget is 384 tokens with a 32-token overlap target. This tokenizer is separate from MiniLM's tokenizer.
- [Embeddings](../backend/app/ai/embeddings.py) split input into 254-token subwindows plus special tokens. ONNX Runtime processes batches of up to eight. Masked hidden states are summed across non-padding positions and normalized into a 384-dimensional vector.
- [Search](../backend/app/database/search.py) indexes up to 32 missing chunks per request. Repeat while remaining is positive. The worker scans normalized vectors in batches of 256 and computes dot products. It uses PostgreSQL arrays and NumPy, so no vector extension is required for ranking.
- [Hybrid scoring](../backend/app/ai/hybrid.py) adds cosine similarity, up to 0.35 for normalized BM25 and 0.30 for a symbol match. A score can exceed one. It is not a probability. Position and ordinal break ties.
- The ask route retrieves up to eight hybrid hits or resolves a focused chunk by its server-side identifiers. It checks source coordinates, stored content and relevance. [Literal extraction](../backend/app/ai/facts.py) can answer selected Python value questions without inference. Ambiguous matches and unsupported codec claims can be declined.
- [Generation](../backend/app/ai/rag.py) packs up to three passages within a 2,048-token context and reserves 180 output tokens. Qwen runs locally with constrained output. [Decoding](../backend/app/ai/structured.py) checks shape and source IDs. [Evidence checks](../backend/app/ai/evidence.py) filter unsupported claims. Valid references do not guarantee semantic correctness.
- The reader rechecks saved sources before restoring conversations. See [evaluation limits](learning-notes/44-evaluation.md) and [repeated-query timings](learning-notes/44-load.md).

## Desktop HTTP reference

All paths below are relative to the API origin. Use GET /docs for interactive schemas and GET /openapi.json for machine-readable definitions. Replace placeholders with values from the same run. JSON examples use ordinary double quotes.

| Verb | Path | Request and result |
| --- | --- | --- |
| GET | /health | Process liveness |
| GET | /api/v1/sample | Bundled analysis and source |
| GET | /api/v1/database | Database connectivity and vector extension information |
| GET | /api/v1/runtime | Selected model and installed sizes |
| POST | /api/v1/repositories | Body with url. Returns 202, analysis_id and status |
| GET | /api/v1/repositories | History with limit 1–100 and nonnegative offset |
| GET | /api/v1/analysis/{key}/status | Current job or stored result |
| POST | /api/v1/analysis/{key}/cancel | Request cancellation during an eligible active stage |
| GET | /api/v1/analysis/{key}/files/{index} | Source. Add structure=true for analysis details |
| GET | /api/v1/analysis/{key}/files/{index}/chunks | strategy is structure or fixed |
| GET | /api/v1/analysis/{key}/graph | Resolved graph and relationships |
| GET | /api/v1/analysis/{key}/architecture | Optional start file index |
| GET | /api/v1/analysis/{key}/overview-files | Bounded snapshot for the shared reader |
| GET | /api/v1/analysis/{key}/setup | Technology and setup findings |
| GET | /api/v1/analysis/{key}/review | Findings and explanations |
| GET | /api/v1/analysis/{key}/health | Repository quality indicators |
| GET | /api/v1/analysis/{key}/evolution | Repository timeline |
| GET | /api/v1/analysis/{key}/compare/{base} | Compare key against the earlier selected run |
| POST | /api/v1/analysis/{key}/search | query up to 500 characters, mode semantic or hybrid, limit 1–20 |
| POST | /api/v1/analysis/{key}/ask | query, optional size and focus. Responses can be indexing, answered or insufficient |
| POST | /api/v1/analysis/{key}/sandbox | Explicit local-only ES module entry or null self-test. Requires the workspace origin and run header. Excluded from staging |

Focus contains run_id, position, ordinal and optional previous question. Do not supply source text. [Local execution boundaries](learning-notes/17-isolation.md) explain the separate QuickJS runner.

### Read-only smoke check

With the API running and an existing ready snapshot, run this in PowerShell. The commands read history and source metadata without creating a repository.

```powershell
$base = 'http://127.0.0.1:8000/api/v1'
$history = Invoke-RestMethod "$base/repositories?limit=10"
$ready = $history.items | Where-Object status -eq 'ready' | Select-Object -First 1
if ($ready) {
    $id = $ready.analysis_id
    Invoke-RestMethod "$base/analysis/$id/status"
    Invoke-RestMethod "$base/analysis/$id/setup"
}
```

For a new analysis, post a public repository URL as the url field. Wait for ready before searching. A representative search body is `{"query":"Where is configuration loaded?","mode":"hybrid","limit":5}`. The corresponding ask body is `{"query":"Where is configuration loaded?"}`.

## Operations and troubleshooting

| Symptom | Check |
| --- | --- |
| Missing files or rate limit | Inspect coverage and the pinned revision. Wait for GitHub's reset before retrying. Avoid comparing partial input as complete. |
| 401 or 403 | Check the trial invite or local execution policy. A gateway login differs from the internal worker credential. |
| 404 or 409 | Confirm run, file and ordinal belong together. Wait for saving to finish. Check for an active import or incomplete chunk backfill. |
| 422 | Review the endpoint schema and compare IDs. Validation responses deliberately omit the submitted data. |
| 429 | Trial worker limits apply over a rolling minute. Respect Retry-After. |
| 503 | Check the cluster, schema and model setup. A live process can still lack required assets. |
| Static preview is empty | Confirm the snapshot contains actual HTML. Client-rendered applications may need a static export. |
| Search returns indexing | Repeat the same request to advance a bounded batch. Missing vectors are computed lazily. |

The [staging profile](../backend/app/staging.py) exposes process liveness at /health and authenticated storage and checksum checks at /ready. The [gateway](../backend/app/gateway.py) routes to separate workers. Neither changes the single-user desktop API. Review [data flows](../SECURITY.md) before working with repository material.

## Tests, recovery and release

Run the [baseline checks](WORKSPACE.md#verify-the-project) with the test database migrated. Do not run the Next.js build and type check simultaneously. For additional checks use these entry points from the indicated directory.

| Directory | Command | Scope |
| --- | --- | --- |
| frontend | npm.cmd run build:web | Browser assets in web/dist |
| frontend | node acceptance.mjs | Playwright public journeys with local fixtures |
| frontend | node zoom.test.mjs | Narrow layouts and zoom |
| frontend | node ../docs/screenshots.mjs | Bundled sample only |
| backend | python evaluate_projects.py | Cross-project evaluation with locked installed packages |
| backend | python rehearsal.py | Temporary databases, import, isolation, citations, backup and restore |
| backend | python load_trial.py | Concurrent loopback workers and query cache comparison |

Use the backend virtual environment for Python commands. To refresh the README screenshots, build the browser edition, then run `node ../docs/screenshots.mjs` from frontend with Edge installed. The script replaces four images in docs/screens. Inspect them before committing.

The [recovery rehearsal](learning-notes/44-rehearsal.md) uses disposable data. It does not back up personal snapshots. Keep independent, access-controlled backups before schema changes and verify restoration on a separate database. For Linux packaging see [the container guide](learning-notes/44-linux.md). For static-site operation see [hosting](HOSTING.md). The [release checklist](MASTER-CHECKLIST.md) keeps the cloud cutover conditional on independent visitor tests, recovery, resource limits and explicit hosting approval.
