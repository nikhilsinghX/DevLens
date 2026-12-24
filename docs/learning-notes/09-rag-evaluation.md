# Milestone 09 · Evaluating repository Q&A

## 1. Reproduce the experiment

Open a ready snapshot and run the same question in **Hybrid · meaning + keywords** and **Semantic only**. Pick a real function name from that revision. The result list shows the original cosine score and, in hybrid mode, the combined score, up to six matching terms and any exact symbol match. Click a passage to inspect the retrieved lines. Switching modes clears the previous ranking. Ask this repository automatically uses hybrid retrieval.

For the controlled comparison use a Git checkout containing commit 93bcea9, the completed Milestone 08 revision. Install dependencies and the two tokenizers and models using the README. From backend on Windows run these commands.

~~~powershell
.\.venv\Scripts\python.exe evaluate.py
.\.venv\Scripts\python.exe evaluate.py --generate --output ..\.local\live.json
.\.venv\Scripts\python.exe -m pytest -q
~~~

The first run writes .local/evaluation.json by default. The second enables the real Qwen path on six questions. You can read the [recorded run](09-evaluation.json) without loading either model. If Git cannot find the pinned commit, fetch the missing history. A source ZIP lacks Git history.

## 2. Define the evaluation before searching

[evaluate.py](../../backend/evaluate.py) reads Python files under backend/app from the pinned Git tree with git ls-tree and git show. It analyzes text without executing the historical source. It runs the current AST analyzer and structure splitter, then drops blank chunks. This yields 116 passages. The harness runs in memory and leaves your databases and snapshots alone. Search endpoint tests separately exercise the PostgreSQL path.

CASES contains 12 answerable questions and three negatives. Each positive has one expected file and one line. A passage hits when its path matches and its inclusive range covers that anchor. A different chunk from the same file does not count. One anchor is a practical simplification. It can miss other valid answers. Six questions name a function directly, so this sample favors identifier-aware methods.

The negative cases cover an unrelated recipe, an unrelated factual question and a feature absent from this codebase. These cases must be scored separately. Treating them as retrieval misses would penalize correct refusals.

## 3. Compare retrieval methods

Both methods see the same MiniLM vectors. Each input combines path, qualified name and original text. The evaluator computes each passage embedding once per run and uses normalized matrix multiplication for the semantic baseline. Production reads saved vectors from PostgreSQL. In [search.py](../../backend/app/database/search.py) semantic mode materializes only the winners. Hybrid mode examines every eligible passage before taking the requested limit. A rare exact symbol can therefore rescue a passage outside the semantic shortlist.

[hybrid.py](../../backend/app/ai/hybrid.py) implements the following steps with Python's regular expressions, Counter and math.log.

1. Preserve full identifiers and also split snake_case and common camelCase boundaries. For example, graph_inputs contributes graph_inputs, graph and inputs. Case-fold the terms and remove common English words.
2. Count term occurrences in the path, symbol and content. Record passage length and the number of passages containing each query term. Repeated query words count once.
3. Compute BM25, a keyword relevance function that rewards distinctive terms, limits the effect of repeating one term and accounts for passage length. N is the passage count, df is document frequency, f is term frequency and L is the passage length. The implementation uses k1 = 1.2 and b = 0.75.

~~~text
IDF = ln(1 + (N - df + 0.5) / (df + 0.5))
term contribution = IDF × f × 2.2 / (f + 1.2 × (0.25 + 0.75 × L / average L))
BM25 = sum of term contributions
~~~

4. Divide each BM25 value by the highest value for this query. If the highest is zero, all keyword contributions stay zero. Add an exact match when a whole query word equals the last component of the qualified name.

~~~text
rank score = cosine + 0.35 × normalized BM25 + 0.30 × exact match
~~~

A cosine of 0.50, normalized BM25 of 0.8 and an exact match yield 1.08. Scores can exceed one. They order passages within a query and have no probability interpretation. File position and ordinal break ties. The weights are engineering choices. The corpus is rescanned on each hybrid search, adding CPU, database reads and memory use. No new data table or package was needed.

## 4. Follow the API through generation

POST /api/v1/analysis/{key}/search accepts a body like the following.

~~~json
{"query":"How does graph_inputs work?","mode":"hybrid","limit":5}
~~~

The search API keeps semantic mode as its default for existing clients. The browser defaults to hybrid. Hybrid hits include score (raw cosine), bm25, ranking, matched and symbol_match. Unsupported modes return HTTP 422. Both modes reuse the same resumable indexing behavior.

POST /api/v1/analysis/{key}/ask retrieves eight hybrid candidates. [rag.py](../../backend/app/ai/rag.py) uses the combined score for priority while retaining the Python implementation preference for code questions. It avoids applying the old exact-name bonus twice. The evidence gate still checks raw cosine against 0.32. A weak exact symbol can pass when its qualified name includes an underscore or the query contains an opening parenthesis. This heuristic limits accidental matches on generic names. A question about Stripe refunds initially matched the Repository class.

The context builder packs up to three passages within Qwen's token limit. When multiple passages yield truncated or uncited output, the generator retries once using only the best passage. It never retries an explicit UNKNOWN. Both attempts require valid references. Responses expose attempts when generation ran. An insufficient response includes a reason such as no_candidates, context_limit, model_abstained, citation_check or output_limit. An ID check verifies the cited record exists. Only reading the source can establish whether the explanation follows from it.

## 5. Interpret the measurements

For each positive, first() finds the 1-based position of the labeled passage. A null result means no hit inside the measured cutoff. Hit@1 counts questions where the first result is correct. Hit@5 counts questions where any of the first five matches. Mean reciprocal rank at five averages 1/rank, with zero for a miss. For ranks 1, 2 and a miss, MRR@5 equals (1 + 0.5 + 0) / 3 = 0.5.

| Metric on 12 positives | Semantic | Hybrid |
| --- | ---: | ---: |
| Hit@1 | 7/12 | 9/12 |
| Hit@5 | 11/12 | 12/12 |
| MRR@5 | 0.704 | 0.850 |
| Top three after RAG filtering and reranking | 11/12 | 11/12 |

The prompt-budget passage moved into fifth place but still missed the first three candidates after reranking. The long-passage splitter fell from first to second. The graph builder rose from fifth to second. The top-three measure is computed before token packing. It cannot establish which evidence the model ultimately read.

## 6. Examine the live generation subset

The optional run selects three answerable cases and all three negatives in advance. It records each returned answer, cited paths and line ranges, whether any citation covers the expected anchor, rejection reason, number of attempts and seconds spent in rag.answer(). The first timing includes model loading. Retrieval and corpus construction are outside those timings.

| Question | Result | Attempts | Seconds |
| --- | --- | ---: | ---: |
| Entry point detection | Cited the expected is_main_guard passage | 1 | 14.43 |
| PageRank damping | Failed citation validation | 2 | 11.10 |
| Citation checking | Model abstained | 1 | 9.12 |
| Sorbet, Apollo 11 and Stripe | All three rejected at the evidence gate | 0 | 0.00 rounded |

The first answer describes the common operand order but omits how the function swaps reversed operands. The PageRank passage actually contains alpha = 0.85. The citation-checker implementation is also available. These are two answerable cases where retrieval worked and generation still failed. The one anchor hit out of three positive generation attempts is not a factual accuracy estimate. Negative rejections happened before invoking Qwen. Neither benchmark scores free-form claims automatically.

## 7. Reuse the evaluation

To extend CASES, select an immutable revision, inspect its source, write questions and label the paths and lines before measuring. The harness checks that anchors exist. Keep a separate unseen test set from other repositories, include more paraphrases, and manually mark whether every generated claim follows from its citation. The current small development set informed the generic-name rule, so its performance should not be extrapolated to unseen repositories. Compare the same hardware and separate cold start from warm latency when benchmarking speed.

[Automated tests](../../backend/tests/test_hybrid.py) cover identifier splitting, keyword scoring, ordering, filtering, metric math, API mode validation, PostgreSQL round trips and bounded retries. The recorded JSON provides the separate live inference results.
