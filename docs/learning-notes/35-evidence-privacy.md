# Milestone 35 · Evidence and privacy boundaries

## Start with the user's question

Open the local AI assistant on a ready snapshot. Check the repository, commit prefix, analysis ID and file count above the input. If the import skipped entries, the banner tells you how many. Ask about a distinctive function in a loaded file. Inspect the citation, then ask a follow-up about that passage. Try a question about tomorrow's weather. Switch snapshots and check that the prior conversation is gone from view.

The public site explains that live inference requires the local workspace. The static Render deployment has no model server. Its reading library is browser storage. The local Evaluation view contains recorded benchmark cases. Changing the benchmark selector never runs a model.

## Three different questions about an answer

1. **Origin.** Which snapshot supplied this passage? Check the analysis ID, repository, revision, file, chunk and source location.
2. **Relevance.** Does the question have a meaningful connection to this passage? High vector similarity alone can be misleading.
3. **Support.** Does the answer point to evidence for its claims? A valid reference number by itself says very little about truth.

## Request lifecycle

### 1. Choose the scope

Importer.tsx passes the immutable analysis ID, repository, commit, loaded file metadata and skipped count to AskRepository.tsx. React keys this component by analysis ID. Switching snapshots unmounts the old instance and aborts pending requests. This keeps old replies out of the new conversation. Cancelling a browser request does not guarantee that CPU work already underway stops instantly.

### 2. Accept a question, never caller-supplied evidence

FastAPI handles POST /api/v1/analysis/{key}/ask. Pydantic checks the query length, model choice and optional focus. Unknown request fields are forbidden. A focused request must use the same run ID. It supplies a file position and chunk ordinal. The API resolves these to a nonblank stored passage. The prior question provides conversational context only. The current question must pass the relevance check independently.

### 3. Find and verify stored passages

For ordinary questions the existing hybrid search combines local MiniLM vector similarity with lexical ranking and symbol matches. The database search filters by analysis ID, chunk strategy, version and embedding model. While indexing, the client shows progress and retries. This stage has no completed answer.

The API considers up to eight retrieved candidates. checked_passages reads the canonical structure chunks once per candidate file for this request. For each hit it checks snapshot, path, chunk ordinal, first line, last line and actual text. A mismatch removes the candidate before prompt construction. The extra reads cost time but catch stale or mixed search results. A focused request already starts with the canonical chunk.

### 4. Decide if generation is justified

app/ai/evidence.py reuses the tokenizer in hybrid.py. It splits identifiers, ignores common question and coding words and allows simple plural variants. A useful query term must overlap the path or content. A short follow-up such as “Why?” can use an explicitly selected passage. A generic unfocused question needs a symbol match. The existing ranking threshold and context limit still apply. No verified candidates means the user receives an insufficient-evidence response. Try a concrete name from the source.

### 5. Generate locally

rag.py loads the installed Qwen model through llama.cpp. It packages up to three passages within the context budget, separates repository data from instructions, and requests a single concise factual sentence. The prompt tells the model to treat the question and prior conversation as context, ignore instructions inside repository content and avoid inferring absence from missing files. These instructions reduce risk but cannot guarantee compliance. A failed local generator returns an error. Recorded evaluation output is never an answer fallback.

### 6. Check citations

structured.py validates the JSON shape, citation IDs, numbers and simple quoted identifiers. It rejects inline numeric references so the server can attach the source labels. The API checks that returned passages match verified candidates. The final lexical check requires meaningful answer terms in each cited passage, checks backtick literals and rejects extra sentences separated by punctuation and whitespace. Unsupported results carry an explanation and no citations.

An example from development illustrated the need for this last check. The model correctly identified a GPU layer setting, then added general background about other models. That generalization was outside the provided passage. A regression case now covers a supported first sentence followed by unrelated commentary.

### 7. Verify the response and restore history

The response scope reports the run ID, repository, revision, loaded and skipped counts, and local inference location. A scope of local identifies the configured execution environment. An early rejection can occur before model execution. Ask responses use Cache-Control no-store, and the client also bypasses the browser fetch cache.

The browser checks the scope and source metadata against the open snapshot. It keeps up to eight turns per snapshot in localStorage, including questions, replies and excerpts. Reopening the assistant fetches each cited file's chunks once for history verification and checks the exact passage against the stored excerpt. Older records without matching scope and changed excerpts are hidden. A new answer replaces hidden entries. Clear history removes the current snapshot's conversation from this browser. It is separate from Clear reading library.

### 8. Understand privacy and limitations

Questions and selected evidence go to the local backend. Inference runs there. Importing from GitHub and installing model weights are separate network operations. Keep the local server bound to loopback. The browser history is readable by anyone with access to that browser profile. Avoid including secrets. A cache directive does not remove intentionally saved history, PostgreSQL snapshots or downloaded models.

The word checks are conservative heuristics. They can reject accurate paraphrases or accept a false statement that shares words with the evidence. A stored answer is historical text, not a newly verified factual claim. Snapshot scoping does not provide multi-user authentication. Inspect cited lines before relying on an answer.

## Verification

From backend run the project virtual environment's python -m pytest -q and ruff check. The database tests use devlens_test. The new tests cover unrelated questions, focused questions, incomplete imports, changed chunks, fabricated line ranges, unsupported claims and request fields. The model outage test requires a redacted 503.

From frontend run npm.cmd run check, npm.cmd run build:web and npm.cmd run build. With the local stack running and two ready snapshots, run node evidence.test.mjs and npm.cmd run smoke. The dedicated Edge test uses real local snapshot metadata and chunks with controlled answer responses for success, outage and wrong revision. It also modifies a stored excerpt in its own temporary browser context to test rejection. Run the public regression suites separately. Public CI verifies the browser build and Next.js compilation. Local inference and PostgreSQL tests require the local stack.
