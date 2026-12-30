# 41 · Performance and recovery

## What changed

A public import now shows commit resolution, file discovery and download progress next to the form. If you retry a partial snapshot, progress appears next to the coverage report. The existing local workspace shows server-side stages and counts. It now retains the submitted URL and offers cancellation during active work.

## Measuring the public edition

Baseline commit [3438ae2](https://github.com/nikhilsinghX/DevLens/commit/3438ae2) and the final build used the same local Vite production setup, Edge 159.0.4402.78, a 1360 × 900 viewport, and five measured pages per fixture after one discarded warm-up. We agreed on these median budgets after measuring the baseline and before optimizing.

| Fixture | Latency budget | Added heap budget | Before | Final |
| --- | ---: | ---: | ---: | ---: |
| 4 × 5,000 bytes | 200 ms | 2 MiB | 148 ms / 1.65 MiB | 185 ms / 0.59 MiB |
| 40 × 49,000 bytes | 450 ms | 7 MiB | 451 ms / 9.32 MiB | 414 ms / 0.83 MiB |

The small median increased 37 ms. The larger median fell 37 ms (8.2%). Added JavaScript heap fell about 64% and 91% respectively. The final medians passed. One large sample took 454 ms. A median target is not a per-launch guarantee.

### Samples in execution order

Each cell lists milliseconds followed by the median added heap in MiB.

| Build | Small | Near limit |
| --- | --- | --- |
| Original | 189, 144, 148, 147, 188 / 1.65 | 451, 449, 480, 463, 449 / 9.32 |
| Deferred reader | 144, 175, 146, 146, 164 / 0.66 | 318, 298, 324, 321, 318 / 0.89 |
| Deferred reader repeat | 194, 171, 189, 176, 209 / 0.66 | 484, 477, 528, 430, 426 / 0.89 |
| Final | 186, 191, 185, 181, 172 / 0.59 | 422, 410, 454, 414, 414 / 0.83 |

[performance.mjs](../../frontend/performance.mjs) uses Playwright to open a fresh browser context for each measurement. In-page fixtures emulate a GitHub commit, tree and file responses with a requested 20 ms delay per request. Each has one Python file of repeated assignments and Markdown files of repeated headings. The script checks that all files loaded. It times form submission through Summary insertion and two animation frames with performance.now(). The initial app download is excluded. The Chromium DevTools Protocol collects garbage before each heap reading. The difference in used JavaScript heap is divided by 1,048,576 to produce MiB.

These are synthetic browser measurements on one machine. Repetitive strings may share storage. Peak process RAM, network buffers, DOM memory, real GitHub latency, AI workloads and the first opening of deferred panels are outside the measurement. Browser scheduling and background load affect timings. The two intermediate runs show why a single fast run is weak evidence of a universal speedup.

## Implementation walkthrough

1. [github.ts](../../frontend/web/github.ts) emits an optional progress callback. During discovery the total is unknown, so the progress bar is indeterminate. After selection, five asynchronous workers count each finished attempt. Checked includes failed and rejected files. Loaded counts only accepted text. The denominator is the scheduled batch, which may be smaller than the eligible population.
2. [main.tsx](../../frontend/web/main.tsx) remembers the resolved commit immediately. When several workers finish together, requestAnimationFrame presents the latest count once per frame. The controller identity prevents a superseded operation from updating a new import. The finally block cancels the pending frame, removes the offline listener and clears the deadline.
3. [Landing.tsx](../../frontend/components/Landing.tsx) keeps the URL visible. Cancel, the browser offline event and the 45-second deadline give distinct messages. Retry reuses the exact URL and known commit, including deep-link restoration. It starts a new download. Editing the input clears the previous retry. Before commit discovery, retry must resolve HEAD again.
4. Summary previously mounted the full source reader and study guide even when hidden. The new first-visit flags defer tokenization, source rows and guide computations until the relevant panel opens. The flags reset with the snapshot. Later navigation within that snapshot keeps these panels mounted, preserving selection and lesson state. This moves some work to first use.
5. [Importer.tsx](../../frontend/components/Importer.tsx) sends POST /api/v1/analysis/{key}/cancel through the Next.js rewrite. [FastAPI](../../backend/app/api/v1/repositories.py) looks up the active asyncio task for that analysis ID and requests cancellation during resolution, listing, downloading or analysis. The task removes incomplete sources and reports, records a failed job with an explicit cancellation message and unregisters itself. The endpoint returns 202 for an accepted request. Polling observes the terminal state. Unknown or no longer cancellable jobs receive 409. A database save cannot be interrupted by this endpoint. A parser already running in a worker thread may finish separately. This process-local design assumes the existing single-user, single-worker API.
6. Local Retry analysis starts a fresh server job from the retained repository URL. This can resolve a newer revision. The public retry stays pinned once discovery succeeds.

## Repeat the tests

From frontend after the [development setup](../../README.md) run the following in PowerShell.

```powershell
npm.cmd run check
npm.cmd run build:web
node performance.mjs --check
node recovery.test.mjs
```

Use node performance.mjs without --check to record results without enforcing the budgets. For a baseline comparison build the earlier revision in a separate checkout using the same benchmark script and dependencies. Avoid other workloads while measuring. Shared CI runners run the functional tests and leave timing thresholds to controlled runs.

[recovery.test.mjs](../../frontend/recovery.test.mjs) holds the second response open, verifies one checked and loaded file, cancels, invokes the registered 45-second callback directly, disconnects the browser context and reconnects it. It verifies one commit lookup across retries, opens deferred source, checks selection and launches two fresh imports. The deadline test avoids a real 45-second wait. With SITE set to the Render URL the assets come from production while GitHub responses remain controlled.

From backend run `.venv\Scripts\python.exe -m pytest -q`. [test_cancel.py](../../backend/tests/test_cancel.py) checks job isolation, cancellation cleanup and the save boundary. A separate real local Octocat request through the Next.js proxy was cancelled during resolution and returned zero files.
