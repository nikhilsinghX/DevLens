# Milestone 08 · RAG and repository intelligence

## 1. What you can demonstrate

Open a ready snapshot, find **Ask this repository** and ask a question mentioning a function in that revision. On the example DevLens snapshot, try “How does describe parse Python code?” Expand **View evidence** to read the retrieved passage. Select the filename to highlight its original lines. Try an unrelated question next. This is single-turn Q&A. A second request does not inherit conversation history.

Retrieval-augmented generation (RAG) adds retrieved material to a language model's input at request time. MiniLM retrieves candidate evidence. Qwen writes a short explanation. Neither model is trained on the imported project. Changing snapshots changes the available evidence without changing the weights.

~~~text
Question + snapshot ID
    → MiniLM query vector → snapshot-only cosine search → eight candidates
    → relevance cut → rerank → fit up to three passages
    → Qwen prompt → generated text → citation check
    → answer + original passages → source viewer
~~~

## 2. Prepare local inference

Follow the [README](../../README.md) database, tokenizer and embedding setup. From backend on Windows x64 with Python 3.13 run the following.

~~~powershell
uv sync --locked
.\.venv\Scripts\python.exe -m app.ai.rag
~~~

The dependency lock pins a Windows AMD64 CPU wheel of llama-cpp-python 0.3.19. The binding lets Python call llama.cpp directly. Other platforms require a compatible runtime installed separately. The CLI downloads the [Qwen2.5-Coder 1.5B Instruct GGUF artifact](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/tree/f86cb2c1fa58255f8052cc32aeede1b7482d4361) into ignored .local/rag. GGUF packages the model for local inference. Q4_K_M uses reduced precision to keep the weights around 1.12 GB. Allow additional memory for computation and cached attention state.

In [rag.py](../../backend/app/ai/rag.py), setup() checks the local SHA-256 digest, streams missing weights to a temporary file and promotes it only after verification. A valid copy is reused. Inference verifies the file before the first load and never downloads weights. An absent runtime or model can produce HTTP 503. Run setup again and restart the API. No cloud generation key is required. Keep the service bound to localhost.

## 3. Follow one request

[AskRepository.tsx](../../frontend/components/AskRepository.tsx) trims the question, records it for display and sends JSON through the Next.js rewrite. A pending state prevents repeated submissions. Switching snapshots unmounts the panel and aborts its browser request. In-flight CPU work may still finish. The proxy timeout is extended to 180 seconds for slower local inference.

[ask_repository()](../../backend/app/api/v1/repositories.py) validates 1–500 characters with Pydantic. It reuses Milestone 07's search handler, including status checks, indexing and snapshot isolation. Missing embeddings are generated in batches of 32. An indexing response tells the browser to repeat the POST until the snapshot is ready. This avoids answering from a partially built index. Existing vectors stay in PostgreSQL. No migration or answer-history table is required.

[search.py](../../backend/app/database/search.py) embeds the question, scores normalized chunk vectors by dot product and returns up to eight candidates with original source, file position, path, symbol, score and line range. The generator never sees another snapshot's chunks through this retrieval call.

## 4. Decide which evidence fits

rank() removes hits below 0.32 raw cosine similarity. For Python sources it adds 0.25 if a qualified symbol's final component matches a question word. It adds 0.10 for Python paths outside a tests directory unless the question explicitly mentions tests, testing, test, docs or documentation. The API preserves the original similarity. These ranking weights are heuristics. The exact name bonus only helps definitions already in the retrieved set.

Example with rounded values from a saved snapshot: a guide scored 0.57 and describe scored 0.56. The direct definition receives both bonuses for a question naming describe, so its ranking value becomes 0.91. Semantic search remains available separately with its original ranking.

pack() tries whole passages in descending priority. It re-tokenizes the entire proposed prompt using Qwen's own vocabulary, including the question, paths, JSON, instructions and role markers. 2,048 context tokens minus 180 output tokens and eight safety tokens leaves 1,860 tokens for input. A passage that will not fit is skipped. Up to three passages are included. If none fits, return insufficient evidence.

## 5. Generate an explanation

prompt() assigns temporary IDs starting at one. The system instruction asks for a short answer grounded in the supplied passages and numbered references, or UNKNOWN when information is missing. The user message contains JSON with evidence and the question. Escaping the start of special role delimiters keeps those delimiters in supplied text from creating new model turns. Repository content is untrusted. Prompt instructions reduce risk but cannot guarantee immunity to misleading text. The generator has no shell, tools or permissions to act on instructions.

model() caches one local instance. A process-local lock serializes access to its mutable inference state. Four CPU threads process the prompt and generate tokens. During prompt processing the transformer computes representations of the input. During decoding it predicts a next token using the preceding tokens, appends it and repeats. Temperature zero requests greedy decoding. Generation stops at the model's end marker or the output ceiling. Truncated answers are rejected.

## 6. Check and display citations

validate() extracts numeric references such as [1], removes duplicates in first appearance order and checks each number against the actual packed list. It rejects missing references, invalid IDs, citation-only output and responses containing UNKNOWN. Valid IDs are mapped back to the server's original records. The model cannot set the clickable filename or line range. React displays the generated explanation as text, with expandable evidence and buttons wired to the existing source viewer.

This checks reference identity, not factual entailment. A valid citation can still support only part of a claim. Inspect the passage. A conservative rejection can also hide a useful answer, especially if the model forgets its references. Search directly to inspect candidates when that happens.

## 7. Exercise the API

~~~powershell
$base = 'http://127.0.0.1:8000/api/v1'
$id = ((Invoke-RestMethod "$base/repositories").items | Where-Object status -eq 'ready' | Select-Object -First 1).analysis_id
$body = @{query='How does describe parse Python code?'} | ConvertTo-Json
do {
    $r = Invoke-RestMethod "$base/analysis/$id/ask" -Method Post -ContentType 'application/json' -Body $body
} while ($r.status -eq 'indexing')
$r.answer
$r.sources | Select-Object id,path,start,end,qualified,score
~~~

| Result | Meaning |
| --- | --- |
| indexing | More embeddings needed. Read total and remaining |
| answered | Answer with one or more accepted source IDs |
| insufficient | Evidence or output failed a check. Sources are empty |
| HTTP 404 / 409 | Unknown analysis or snapshot unavailable |
| HTTP 422 | Invalid question |
| HTTP 503 | Check model setup, database or migrations |

## 8. Test retrieval separately from generation

Run the README checks. To focus on this feature, run .\.venv\Scripts\python.exe -m pytest tests/test_rag.py -q from backend. [The tests](../../backend/tests/test_rag.py) use controlled generation to exercise reproducible rejection cases and real search with the test database for the endpoint round trip. They cover context limits, duplicate and invalid IDs, role markers, weak matches, reranking, indexing, missing runtime and invalid requests. The live API and browser exercises additionally use the real local weights.

For your viva, prepare questions with known source ranges and a separate set that the repository cannot answer. Record whether the expected passage survives retrieval, whether each claim follows from its citation, and whether unanswerable questions are declined. Time the initial model load separately from warm queries. These measurements distinguish retrieval errors, generation errors and latency.

## 9. Live observations

On the local example snapshot, Edge displayed an explanation of ast.parse and the AST walk and opened backend/app/analyzers/python_source.py lines 6–17. Another request for the same question returned insufficient evidence. The FastAPI creation question cited the opening passage of backend/app/main.py containing the constructor. A cooking question was declined. These checks show specific outcomes, not an accuracy estimate. Even with greedy decoding, treat generated explanations as drafts and inspect the source.
