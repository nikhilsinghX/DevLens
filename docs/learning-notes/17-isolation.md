# 17 · Isolated JavaScript execution

[Desktop](../sandbox-desktop.png) · [Phone](../sandbox-mobile.png)

## What runs

This local prototype evaluates one saved JavaScript ES module on demand in a fresh QuickJS interpreter compiled to WebAssembly. It supports plain .js and .mjs files with explicit relative imports and dependencies already bundled into those files. A run produces text or a status. Importing a repository alone never runs it.

Full builds stay disabled. There is no npm installation of repository dependencies, shell, server, Python runtime, JSX or TypeScript compiler, DOM, browser preview or external package resolution inside the guest. Milestone 18 must respect these boundaries. Keep the API bound to loopback. This has not been audited for adversarial public workloads.

## Run the demonstration

From the repository root install the trusted runner dependencies once. Node 24 and npm are required.

```powershell
Set-Location runner
npm.cmd ci --ignore-scripts
Set-Location ..
```

Start DevLens using the [README](../../README.md). Open History, choose a completed snapshot and select Live Preview. Click Run self-test. The server substitutes two fixed fixture files. One exports 6 × 7, the other imports it and checks the types of process and fetch. The expected output is `42 undefined undefined`. A file named check.mjs in the snapshot cannot replace the fixture.

To try an actual entry, import a repository containing both example files below. Choose main.mjs from the selector and click Run module. The path is relative to the repository root and is case sensitive. Expected output is 42. Older snapshots may have no imported JavaScript.

```js
// lib.js
export const twice = n => n * 2
```

```js
// main.mjs
import { twice } from "./lib.js"
console.log(twice(21))
```

## Trace one request

1. [Sandbox.tsx](../../frontend/components/Sandbox.tsx) lists supported saved files. A click sends POST `/api/v1/analysis/{key}/sandbox` with a JSON entry path or explicit null for the self-test. The client sends X-DevLens-Run with value 1 and disables its controls until the response.
2. [FastAPI](../../backend/app/api/v1/repositories.py) checks the local browser origin and custom header. Pydantic rejects extra fields such as arbitrary source or command text. These browser checks are not user authentication. Missing snapshots return 404, unfinished snapshots 409. The existing SQLAlchemy reader obtains files from the selected run.
3. [The supervisor](../../backend/app/services/isolated.py) acquires a nonblocking semaphore. One API worker allows one active child. Overlapping requests receive busy. The semaphore releases in finally, including after a failure. The limit applies per API worker and does not throttle the database reads that precede it.
4. Admission filters paths, counts UTF-8 bytes and requires a matching entry in the snapshot. All admitted JS modules in that snapshot are available for relative imports. Do not place secrets in repository files. A module could print text from its own bundle. The self-test receives only the two fixtures.
5. Python launches a fixed Node executable and trusted worker via an argument list. The environment inherits only SystemRoot on Windows. Project code and paths travel as JSON over standard input. No project directory is mounted or written. Node's permission mode restricts the trusted worker's file reads to the runner directory. The guest has no Node filesystem bridge. A missing runner yields unavailable without switching to native execution.
6. [worker.cjs](../../runner/worker.cjs) creates a QuickJS runtime and context inside WebAssembly. The guest sees a small console implemented inside the interpreter. There is no host require, process, fetch or socket API supplied to it. The module loader resolves ./ and ../ against an in-memory Map and rejects root escapes, missing modules, URLs, Node built-ins and bare package names. The loader never uses the OS to open a repository path.
7. QuickJS evaluates the entry as an ES module. The worker services queued promise jobs one at a time, checks the entry promise and stops on the configured limits. A recursive promise chain initially caused a misleading completion result. A separate job budget now stops it. Completed means the entry finished under this interpreter. It does not validate application correctness or every detached asynchronous task.
8. Only bounded console text from a completed run is displayed as React text. Raw stack traces and child stderr are withheld. Unsupported paths, blocked imports, errors and limit conditions have separate status messages. Failed can also indicate memory pressure. A new worker is used for the next run, with no shared JS globals or temporary project files.

## Budget and cleanup

| Control | Limit |
| --- | --- |
| Module input | 200 files and 1,000,000 UTF-8 bytes including paths |
| Guest memory | 8 MiB QuickJS heap and 256 KiB stack |
| Interpreter work | 2,000 interrupt polling intervals and a one-second deadline checked during execution |
| Promise jobs | At most 1,024 jobs |
| Worker timeout | Five seconds after process creation, enforced by Python subprocess.run |
| Output | Up to 4,096 UTF-16 units of guest console text |
| Additional engine settings | 512 Wasm pages per memory and 64 MiB V8 old space |

The interrupt count is a work budget, not a CPU percentage. A Wasm page is 64 KiB, so 512 pages equal 32 MiB. These settings do not cap total process memory. Python kills and waits for the child on timeout. Normal exit discards interpreter state. A production deployment would also need independent OS quotas, network isolation, authentication, service-wide admission controls and cleanup after supervisor failures.

## Test and interpret the results

After installing the runner and configuring the test database, run from backend.

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_isolated.py -q
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check
```

[The focused suite](../../backend/tests/test_isolated.py) runs real disposable interpreters. It checks relative imports, denied module classes, absent host APIs, input and output limits, busy and missing-runner cases, execution limits, asynchronous behavior, API admission, fixture separation and state cleanup. The timeout test temporarily shortens the outer deadline to force termination, then verifies the next run succeeds. Browser tests use the fixed self-test at desktop and phone widths. These are functional checks of the exposed capabilities, not an independent security audit.

See the [WebAssembly security model](https://webassembly.org/docs/security/) for the host boundary and the [QuickJS Emscripten API](https://github.com/justjake/quickjs-emscripten) for runtime limits and module loading.
