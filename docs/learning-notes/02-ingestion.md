# Lesson 02 • From a GitHub URL to a readable snapshot

## 1. Define the boundary

The importer reads text from a public repository at a single commit. It does not clone history, install requirements, import modules, execute downloaded code, run AST analysis on remote files or send them to an LLM. The sample analyzer below the import panel still uses its bundled file. This separation makes it possible to diagnose collection problems before testing analysis.

Read the implementation in this order: frontend/components/Importer.tsx, frontend/next.config.mjs, backend/app/main.py, backend/app/api/v1/repositories.py, backend/app/services/ingestion.py and backend/tests/test_ingestion.py.

## 2. Submit an import

The Next.js home page renders the existing sample on the server. Importer is a client component because the form and file list respond to browser events. React state holds the run, current file, error and busy flag. preventDefault keeps the browser from reloading. FormData reads the URL, JSON.stringify serializes it and fetch sends a POST. The busy flag prevents double submission in this tab.

The three Next.js rewrites proxy only the submission, status and source paths to FastAPI. The browser sees the same origin. No GitHub token travels through the form. Start FastAPI on port 8000 and Next on 3000 using the README.

## 3. Validate before making a network request

FastAPI matches POST /api/v1/repositories and builds the Pydantic Submission object. The URL has a 256-character ceiling. The validator trims surrounding space, one trailing slash and a .git suffix. A full regular expression match requires HTTPS, the literal github.com host, an owner and one repository component. Queries, fragments, credentials, extra path segments and dot traversal are rejected with HTTP 422. It is deliberately stricter than every URL GitHub might accept.

Only the extracted owner and repository enter the fixed https://api.github.com/repos/ base. Redirects are disabled. A renamed repository may require its canonical URL. Do not send secrets in the URL.

## 4. Return a job ID quickly

The APIRouter attaches three handlers under /api/v1. A random UUID identifies each analysis independently of repository name. The server inserts a state dictionary and a separate list of source strings. BackgroundTasks schedules execute after the HTTP 202 response. Accepted means queued, not successful.

One FastAPI process handles one active import. A second simultaneous import gets 409. The fourth submission evicts the oldest of three retained runs. Unknown IDs return 404. Restarting the API clears all runs. This milestone uses no database, durable queue or account isolation. Keep it on localhost with one worker. A production service would need durable jobs, per-user authorization, expiry and quotas.

## 5. Resolve the exact revision

HTTPX AsyncClient reuses network connections. Each await yields control during network waits so the same process can answer status requests. Blob requests are sequential to keep memory and simultaneous requests low. A request has a 15-second HTTPX timeout and the overall job has a five-minute deadline.

1. GET /repos/{owner}/{repo} returns visibility, language and default_branch. We remove the final slash for this endpoint. A live run exposed a 404 with the trailing slash. The mock checks the exact path.
2. GET /repos/{owner}/{repo}/branches/{branch} returns a commit. Quote the branch as a URL component. Record its SHA and the root tree SHA inside commit.commit.tree.sha.
3. GET /repos/{owner}/{repo}/git/trees/{tree_sha}?recursive=1 lists the snapshot. Reject a truncated response or more than 10,000 entries. A metadata response above 8 MB also fails.
4. GET /repos/{owner}/{repo}/git/blobs/{sha} requests the original bytes of each selected blob using the raw media type.

A branch can move while a job runs. The tree identifies a directory structure and the blob identifies file contents. Once the branch resolves, all later lookups use those fixed identifiers. Language is repository metadata, not proof that every file is Python.

## 6. Decide what belongs in the snapshot

Directory entries do not count toward total. A regular blob must have mode 100644 or 100755. An executable bit is only metadata. Symlinks and submodules are skipped. Check path components against the ignored directories, environment filenames and unsafe separators. Compare extensions case-insensitively against .py, .md, .txt and .toml.

A single file can occupy at most 250,000 bytes. Reserve at most 200 files and 5,000,000 bytes in tree order before downloading. A file that would exceed the remaining bytes is skipped. A smaller later file can still fit. A content rejection does not refill the reserved slot. For example, twenty 250,000-byte files exhaust the byte budget long before the count limit.

## 7. Read bounded text

The read helper streams bytes in chunks, rejects oversized responses and checks the received length against tree metadata. UTF-8 with optional byte order mark is accepted. Invalid byte sequences, embedded zero bytes and some likely credentials cause a skip. The credential expression is a heuristic. It can miss real secrets and flag harmless test strings. Only use public repositories you are comfortable inspecting.

Accepted text stays in memory. Each metadata entry stores its zero-based index, path, byte count, physical line count and blob SHA. Source paths are never written to the filesystem. React displays text inside a pre element without treating the source as HTML.

## 8. Observe progress and read a file

GET /api/v1/analysis/{key}/status returns queued, resolving, listing, downloading, ready or failed. The UI polls once per second until a terminal state. During downloading, processed counts completed content checks. selected includes candidates that might later fail decoding. On success total equals the number of imported files plus skipped entries. A repository with no matching text can finish ready with an empty list.

GET /api/v1/analysis/{key}/files/{index} checks readiness and index bounds before returning source. Negative values must be rejected because Python would otherwise interpret -1 as the last item. Metadata stays separate from source so polling never copies all the text.

## 9. Handle failure

Invalid tokens, missing revisions, private repositories, rate limits, timeouts and malformed responses return a failed job with a safe message. Failed jobs drop any partial source strings and accepted file metadata. HTTP 200 on status means the status lookup worked. Check the status field for the outcome. Retry by submitting a new job.

Public access works without a token. Budget three GitHub requests plus one per candidate. If throttled, wait for the limit to reset. The optional GITHUB_TOKEN must be in the backend process environment before launch. Use minimal read access. The .env.example file is a template only. Never paste a real token into a tracked file, a screenshot, the URL or chat.

## 10. Try it independently

With the backend running, execute in PowerShell:

```powershell
$api = 'http://127.0.0.1:8000/api/v1'
$body = @{url='https://github.com/nikhilsinghX/DevLens'} | ConvertTo-Json
$job = Invoke-RestMethod "$api/repositories" -Method Post -ContentType application/json -Body $body
$root = "$api/analysis/$($job.analysis_id)"
do {
    Start-Sleep -Seconds 1
    $run = Invoke-RestMethod "$root/status"
    $run.status
} until ($run.status -in 'ready','failed')
$run.error
$run.files | Format-Table id,path,lines,bytes
$run.skipped | Format-Table path,reason
if ($run.files.Count -gt 0) { (Invoke-RestMethod "$root/files/0").source }
```

## 11. Read the tests

pytest parameterization runs one test with several inputs. HTTPX MockTransport replaces the network with a Python handler that checks the request path and returns a controlled response. FastAPI TestClient exercises the real routes. Its background tasks finish before the test call returns, so the live run separately checks the network path.

Tests include URL rejection, normalized clone URLs, a non-main branch, excluded paths, file mode, exact byte and count boundaries, invalid encoding, credential-like text, inaccessible repositories, throttling, truncation, timeouts and invalid indexes. No live token is required for these tests.

A live run through port 3000 at commit c10918fba950a66f921a55d00b459689ccd1f63f found 39 non-directory entries, imported 17, skipped 22 and retrieved backend/app/main.py. This was the previous published revision. Counts change as new commits land.

## 12. Practice for the viva

- Why not download a ZIP? The tree lets us reject irrelevant and oversized entries before transferring their bodies. The tradeoff is more API requests.
- Why keep skipped paths? They explain coverage. A later assistant must not claim it reviewed excluded files.
- Why separate bytes and lines? UTF-8 characters vary in size. Bytes govern storage and transfer, while line numbers support citations.
- Why not use the branch name for each file? Different downloads could otherwise refer to different commits.
- What improves next? Parse the in-memory Python text, preserve source ranges and record syntax errors per file.

Reference material: [GitHub branches](https://docs.github.com/en/rest/branches/branches), [Git trees](https://docs.github.com/en/rest/git/trees), [Git blobs](https://docs.github.com/en/rest/git/blobs).
