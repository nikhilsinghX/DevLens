# 39 · Import and analysis regression suite

A regression test repeats a behavior that must keep working when the implementation changes. Here the main question is whether every displayed finding and preview belongs to the selected revision, even if GitHub stops responding halfway through.

## Follow one public import

1. [discover](../../frontend/web/github.ts) validates the GitHub link and resolves the default branch to a 40-character commit ID. HEAD can move between two requests. A 403 with rate-limit evidence or a 429 before identification now stops the import. A plain permission denial stays a separate error.
2. A tree request lists files at that commit. If the tree alone is throttled, DevLens can still try 24 common paths at the known commit. A compatibility estimate never performs this fallback. Common-path counts describe guesses, and no authoritative byte count is available for these fallback files.
3. The public browser selects regular supported files across directories. A file can contain at most 200,000 bytes. Selection stops at 40 files or a total budget of 2,000,000 bytes. Actual bytes also consume the budget during streaming, including discarded downloads. The local service uses separate caps of 250,000 bytes, 200 files and 5,000,000 bytes.
4. Five browser workers share a cursor. Each claims one index before waiting on the network. They decode UTF-8 incrementally, catch invalid sequences and compare received bytes against tree metadata before accepting a file. This catches short responses. A byte count cannot detect an equal-length substitution. Fallback reads retain streaming limits.
5. If a worker observes throttling, it sets a shared flag. Other requests already in flight can finish. Workers stop claiming new files. A getter exposes the latest reset time to the UI. With no successes, a rate-limit error reaches the user. Otherwise the report distinguishes skipped, failed and excluded entries.
6. [The browser UI](../../frontend/web/main.tsx) uses AbortController to stop a request. It checks controller identity before applying results so older requests cannot replace newer state. Retry import now passes the current snapshot SHA. A failed or cancelled retry leaves the previous results visible. Start a fresh analysis to resolve a newer default branch.
7. Analysis reads only accepted files. A failed module download leaves a reference unresolved. An unresolved reference can also be a built-in or external package. The syntax warning identifies incomplete parser coverage. Truncated HTML is excluded before preview selection, so a prior repository's preview cannot stand in for the missing page.

## Local import lifecycle

[The Python service](../../backend/app/services/ingestion.py) resolves branch, tree and blob IDs. It validates the raw byte counts before analysis. The new cancellation handler removes transient reports, clears source text and file records, marks the job failed and re-raises CancelledError so the task owner still observes cancellation. A fresh local job resolves the branch again. The public retry button instead stays on the original commit.

## Tests and why they matter

| Exercise | Expected evidence |
| --- | --- |
| [Node network fixtures](../../frontend/ingestion.test.mjs) | No raw request before a SHA, invalid UTF-8 and short HTML discarded, unresolved imports, parser warning, exact caps, throttled queue, abort and pinned retry |
| [Browser journey](../../frontend/public.test.mjs) | Cancel a blocked retry, preserve old results, make no new HEAD lookup, show syntax and coverage warnings, remove preview when HTML is incomplete |
| [Python HTTPX transport](../../backend/tests/test_import_regression.py) | Interrupt the second blob with throttling, short data, cancellation or timeout. Confirm cleanup after the first success and contiguous IDs on a fresh job |
| [Real public fixture](https://github.com/octocat/octocat.github.io/tree/3a9796cf19902af0f7e677391b340f1ae4128433) | The pinned Node check expects five supported files and an HTML entry point. The real browser journey separately follows the current branch and checks Octocat content in the frame |

Network fixtures are deterministic and run without GitHub credentials. The optional real checks need network access and available GitHub quota. The browser exercise can change if the upstream site changes. The public workflow runs the deterministic Node and browser checks. Run Python tests separately.

## Reproduce in PowerShell

Use the [development setup](../../README.md) first. From the repository root run the following commands.

```powershell
Set-Location backend
.\.venv\Scripts\ruff.exe check
.\.venv\Scripts\python.exe -m pytest -q
Set-Location ../frontend
npm.cmd run check
npm.cmd run build:web
node ingestion.test.mjs
node public.test.mjs
$env:REAL = "1"
node ingestion.test.mjs
node public.test.mjs
Remove-Item Env:REAL
```

To check a deployed build set SITE to the public URL before running public.test.mjs. The test intercepts simulated GitHub calls in its own browser context. It does not modify the upstream repository.
