# Milestone 07 · Embeddings and vector search

## 1. Try the feature

Open a ready snapshot and type **parse Python functions and classes** under Semantic search. Press Search. The first request begins indexing. Once all batches are saved, the five nearest passages appear. Click a result to open its original lines. A score ranks similarity. It does not say whether the code is correct or give the probability of a good answer.

This is retrieval, the R in RAG. The output is evidence that a human can inspect. No language model generates an answer. Indexing and queries run on the local CPU. Model setup needs internet access once. The GitHub importer still needs network access for new repositories.

## 2. Understand the data flow

~~~text
saved snapshot → structural chunks → remove whitespace-only records
    → path + qualified symbol + source → local encoder → PostgreSQL REAL[]

question → same encoder → normalized query vector
    → compare against this snapshot's vectors → sort → original source lines
~~~

An embedding is an ordered list of numbers learned by a pretrained neural network. Similar texts can have vectors pointing in similar directions even if their wording differs. A dimension has no fixed human label. We run inference with frozen weights. There is no training step or fine-tuning on your repositories.

## 3. Install and verify the encoder

Follow the [README](../../README.md) setup. From backend, run these after uv sync --locked and the database configuration.

~~~powershell
.\.venv\Scripts\python.exe -m app.ai.embeddings
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic -x test=1 upgrade head
~~~

[embeddings.py](../../backend/app/ai/embeddings.py) pins [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41) and verifies SHA-256 digests for tokenizer.json and the quantized ONNX file. A digest mismatch stops setup. The files stay in ignored .local/minilm. If missing or damaged, rerun setup before starting the API. The serving path never downloads weights. The CLI smoke test prints (1, 384), one row of 384 values.

The approximately 23 MB quantized model keeps CPU inference practical on a laptop. ONNX Runtime executes its computational graph with two intra-operation threads. The tokenizer converts text into vocabulary IDs. A one-entry cache reuses the tokenizer and session. This general English model is a starting point for code search. Identifier fragments, similar APIs and non-English queries can be difficult.

## 4. Follow a chunk through embed()

1. Prefix the saved text with its repository-relative path and qualified symbol if present. A short return statement benefits from its enclosing name. The returned citation still points to unmodified source.
2. Encode without automatic truncation or padding. Milestone 06 counts cl100k_base tokens. MiniLM uses its own WordPiece vocabulary. The 384-token chunk ceiling and 384-dimensional output happen to share a number but measure different things.
3. Split the new IDs into groups of 254. Add [CLS] and [SEP] to each group. For example, 600 IDs produce windows of lengths 256, 256 and 94 including the special tokens. Every window contributes. Context cannot cross window boundaries inside the transformer.
4. Run up to eight windows at a time. Pad rows to the longest sequence in that batch. input_ids contains vocabulary IDs, attention_mask marks real tokens with 1 and padding with 0, and token_type_ids is all zero for a single passage.
5. The first model output has shape (batch, sequence length, 384). Each position now has a vector informed by neighboring positions. Multiply by the expanded mask so padding contributes zero, sum over positions, then accumulate windows belonging to the same original text.
6. Divide each total by its Euclidean length. Summing and normalizing gives the same direction as mean pooling and normalizing, since the token count is a positive scalar. Reject zero or nonfinite lengths. Each final vector has length approximately one.

A 384-element float32 vector needs 1,536 bytes of raw values before database metadata. Quantization refers to the model, while the stored outputs use floating point.

## 5. Save work and resume safely

[Migration 0003](../../backend/migrations/versions/0003_chunk_embeddings.py) creates chunk_embeddings. Its composite foreign key points to a specific source chunk. Its primary key also includes the model identifier. The application role can select and insert. The parent deletion cascades. When changing preprocessing, pooling, weights or tokenizer, bump the model identifier to keep incompatible vectors separate.

[search.py](../../backend/app/database/search.py) checks the run is ready, selects the current structure version, skips blank records and compares file/ordinal pairs with saved vectors. Each POST embeds up to 32 missing chunks. It releases the read transaction before inference and commits the batch together. Conflicting keys are ignored. A process-local lock serializes searches on this single-worker app to limit concurrent memory demand.

If remaining is positive, the client submits the same request again. Stopping cancels the browser request. A running server batch may still finish and future searches reuse saved work. An interrupted request never produces a ranking from a partially indexed set. Existing installations need the Milestone 06 backfill first. Without chunk records the search sees an empty collection.

## 6. Calculate similarity by hand

Cosine similarity is the dot product divided by both vector lengths. After normalization the denominator is one. For a tiny illustrative query [1, 0], candidate A [0.8, 0.6] scores 0.8 and candidate B [0, 1] scores 0. A ranks first. The same calculation runs in 384 dimensions.

The PostgreSQL server used for this milestone lacks the pgvector extension. We store REAL arrays and read vectors in groups of up to 256. NumPy computes matrix @ target, producing one score per row. Every eligible vector is scored. Sorting uses descending score and then file position and ordinal to resolve ties. Only winning source spans are returned. Negative scores are possible. There is no confidence threshold.

This exact scan takes O(N × 384) arithmetic plus O(N log N) sorting. It also transfers all selected vectors to the API. Metadata and scores grow with N. For larger collections, benchmark database-side vector search against this exact baseline. A nearest-neighbor index can trade recall for latency.

## 7. Call the API directly

[FastAPI route](../../backend/app/api/v1/repositories.py) accepts POST /api/v1/analysis/{key}/search. Because the first call writes embedding rows, use POST. Pick a ready snapshot in the following example.

~~~powershell
$base = 'http://127.0.0.1:8000/api/v1'
$id = ((Invoke-RestMethod "$base/repositories").items | Where-Object status -eq 'ready' | Select-Object -First 1).analysis_id
$body = @{query='parse Python functions and classes';limit=5} | ConvertTo-Json
do {
    $r = Invoke-RestMethod "$base/analysis/$id/search" -Method Post -ContentType 'application/json' -Body $body
    Write-Output $r.remaining
} while ($r.remaining -gt 0)
$r.items | Select-Object path,start,end,qualified,score
~~~

The trimmed query must contain 1–500 characters. The result limit defaults to five and accepts 1–20. Invalid requests return 422, unknown analyses 404, unavailable runs 409 and handled setup/database failures 503. The response includes model, total, remaining and items. Each hit contains file position, chunk ordinal, path, line range, qualified name, original content and similarity.

[VectorSearch.tsx](../../frontend/components/VectorSearch.tsx) displays progress and uses AbortController for stopping and unmounting. The Next.js rewrite forwards the local request. Clicking a hit calls the file viewer with its position and line span. The preview displays up to 180 characters. The source viewer provides surrounding context.

## 8. Verify and evaluate

Run the full README checks. For targeted tests use .\.venv\Scripts\python.exe -m pytest tests/test_search.py -q from backend. [The tests](../../backend/tests/test_search.py) exercise actual inference, long-input sensitivity, normalization, corrupted cache rejection, validation, ranking, empty inputs, snapshot isolation, duplicate prevention and resumption across a 33-chunk example. They require the verified model files and migrated test database.

A saved 24-file example contained 127 structural passages. Removing whitespace left 89. Remaining counts went 57 → 25 → 0. Repeated searches reused all 89. The query “parse Python functions and classes” placed backend/app/analyzers/python_source.py line 6 first at approximately 0.611. “download github repository files” retrieved the ingestion lesson first. “fastapi app” ranked a test ahead of the application module. These are observations on one revision. Scores can vary with quantized inference and batching.

For a portfolio experiment, label expected files and line ranges for 20 questions before tuning. Compute hit rate at five as questions with a relevant top-five hit divided by all questions. Average the reciprocal rank of the first relevant hit, counting misses as zero. Measure cold indexing separately from warm query latency. Compare against keyword matching on the same files. Report misses alongside wins, especially questions where documentation outranks implementation.
