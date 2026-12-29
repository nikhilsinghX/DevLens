# Milestone 36 · Search and repository assistant

## Try the local workflow

1. Open a ready snapshot. In Overview, start guided learning and select **Search this snapshot**. The search covers the loaded revision, even if the guide was narrowed to a folder.
2. Use **Hybrid** for a name such as model or compute_total. Use **Semantic only** for a description of behavior. On first use DevLens indexes the loaded snapshot locally. Stop interrupts the request. Previously committed embedding batches can be reused.
3. Choose the result itself to open its lines in Code explorer. Choose **Ask about result** to carry that passage into the assistant. Neither action generates an answer automatically.
4. Check the file and line range. Expand **Inspect selected passage** and type a specific question. Select **Ask**. The source is fixed for this question. **Use whole snapshot** removes the focus and allows a new retrieval.
5. Open a citation. Check the highlighted lines and selected code-aware chunk. Try **Ask about chunk** to use a different passage. Whitespace and fixed windows cannot be sent as code-aware source references.
6. Choose **Find related code** to revisit search or **Return to guided learning** to reopen Overview. The guide retains the current lesson through the reading library. Search results and pending passage selections are transient UI state.

## Try the public demonstration

Choose **Try example** on the homepage. In Summary or Overview find **Recorded replay**. Compare **Hybrid · exact symbol** with **Semantic · concept**. Expand the recorded passage or follow its citation to the source. The two cases are fixed, captured from the bundled Weekend walks example. They are available without GitHub or an inference server after the site loads. They never appear as answers for an imported repository.

| Mode | Query | Top passage | Recorded score |
| --- | --- | --- | --- |
| Hybrid | trail | routes.py lines 1–2 | 1.163 |
| Semantic | directions for a walk along the river | index.html lines 1–13 | 0.637 |

The first answer names River trail. The second gives the starting point at the old bridge. These are recordings, with no live prompt field or paid API. The local edition runs new questions. Full public inference remains part of the conditional hosting plan.

## How a question travels through DevLens

### 1. Start from the lesson

Importer.tsx owns the local workspace, active run and view. It supplies a search callback through LocalGuide.tsx to StudyGuide.tsx. The shared guide renders the shortcut only when the callback exists. This avoids exposing an unusable local action on the public site. The existing guide state and revision-aware bookmarks continue to operate independently.

### 2. Rank candidate passages

VectorSearch.tsx sends a trimmed query and mode to the local search endpoint. It retains the submitted text above the results so editing the input cannot relabel an earlier result. Switching modes clears previous results. A failed request clears the earlier list and displays an error.

The existing backend partitions code into chunks, preserving Python definitions when structure information is available. It embeds a chunk's path, qualified name and content using MiniLM. The same encoder embeds the question. With vectors normalized to unit length, a dot product gives cosine similarity. The local PostgreSQL index stores embeddings scoped to the snapshot, model, strategy and chunking version.

Hybrid mode combines cosine similarity, a normalized BM25 term score and an exact symbol bonus. The current scoring formula is cosine + 0.35 × normalized BM25 + 0.30 × exact match. An exact match contributes 1 before scaling. Hybrid scores may exceed 1. Neither score represents a probability that an answer is true.

### 3. Select a passage

Each result offers source navigation and an explicit assistant action. The frontend keeps the passage text for inspection. PromptTarget carries the current analysis ID and passage to the assistant. The assistant waits for any history verification or pending generation, accepts only the active run and consumes the target once. The user enters the question separately. Changing the snapshot clears the handoff.

ChunkExplorer.tsx tries to match an incoming range exactly, then looks for a chunk containing its first line. If several chunks share identical ranges, the first match is shown. The chosen chunk has a zero-based ordinal. The UI displays a one-based number. A fixed-window ordinal could refer to entirely different text under structural chunking, so this action is only offered for nonblank structural chunks.

### 4. Resolve the reference on the server

The first question about a search result or chunk sends a reference like this alongside the query:

~~~json
{
  "run_id": "selected-snapshot-id",
  "position": 7,
  "ordinal": 5
}
~~~

The backend resolves the file and structural chunk from PostgreSQL. The client cannot submit arbitrary passage text. Focus.previous is optional. A first question asks for a concise extract grounded in the selected passage. A real follow-up from a prior citation includes the earlier question as context. The previous search term never becomes invented dialogue.

### 5. Generate or decline

The existing evidence checks still compare relevance, source locations, answer vocabulary, values, identifiers and references. The installed Qwen model may decline a question. If the service is unavailable, a failed request produces a visible error. Stored answers remain labeled as history. The public replay is not connected to the local error path. A citation takes the learner through the existing source reader and range validation.

### 6. Record the teaching example

backend/record_demo.py reads the built-in TypeScript example with Node 24. It runs the Python structure analyzer and chunker in memory, embeds all nonblank chunks, ranks them, selects the top passage and generates a focused Qwen 1.5B answer. It checks relevance and answer support. It does not call GitHub or execute imported repositories. Run it from backend with the local virtual environment. Review its printed output before updating frontend/web/Replay.tsx. The two recordings are committed constants. A deployment does not regenerate them.

## Testing and reproducibility

From backend, run the virtual environment's python -m pytest -q and ruff check. From frontend run npm.cmd run check, npm.cmd run build:web, node search.test.mjs and the existing browser suites. The public test blocks GitHub, search and generation requests, verifies both recorded interactions and follows the two source citations. Set SITE to verify those same cases against a deployed build.

For the live integration run the local production frontend, API, PostgreSQL and installed models. Set LOCAL_WORKSPACE=1 for node search.test.mjs. This optional integration test expects a saved DevLens snapshot at commit prefix cb943a90 and the default local 1.5B model. It uses actual search and inference for the first two answers, then intercepts requests to simulate separate generation and retrieval failures. It verifies guide recovery. The standard public CI path requires neither that snapshot nor the models.

The exact-symbol query model found backend/app/ai/rag.py lines 45–59 in the test revision. The answer reported n_gpu_layers = 0. The conceptual query about comparing query vectors and embeddings found the data-flow explanation in the embedding lesson. The answer described an embedding as an ordered list of numbers learned by a pretrained neural network. These observations are specific to the tested revision and model. Inspect the current citations before relying on an answer.
