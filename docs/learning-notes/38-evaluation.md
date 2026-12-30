# 38 · Evaluation and portfolio evidence

[Recorded results](38-results.json) · [Runner](../../backend/evaluate.py) · [Public example](https://devlens-nikhilsinghx.onrender.com/#project?repo=demo&rev=example)

**On 12 labeled questions about one DevLens revision, hybrid retrieval placed the target first nine times and semantic retrieval seven times.** These are measurements of the existing rankers. This milestone added measurement and inspection, without tuning the models.

## Reproduce the experiment

Use a full Git clone at the M38 feature commit with the [backend environment](../../README.md) installed. Keep the evaluator at that commit. It reads the older corpus itself. In PowerShell from backend run the following commands. The first two verify or download pinned model assets. Use the default 1.5B configuration.

```powershell
.\.venv\Scripts\python.exe -m app.ai.embeddings
.\.venv\Scripts\python.exe -m app.ai.rag
.\.venv\Scripts\python.exe evaluate.py --portfolio --output ..\.local\rerun.json
.\.venv\Scripts\python.exe -m pytest tests/test_portfolio.py
```

Compare revision, model IDs, passage count, question order, ranks, responses and citations in the local output with the recorded JSON. Keep the published baseline intact. The first run recorded ranks through five. A second run recorded full ranks and reproduced the same top-five metrics and all six answer texts. Runtime and hardware can affect generation even at temperature zero.

## How the runner works

1. Git lists Python files under backend/app at [93bcea9b](https://github.com/nikhilsinghX/DevLens/tree/93bcea9b0408b1622935cd092c62162561c862b9/backend/app). Reading blobs directly avoids executing that revision or touching the user's databases.
2. The structure analyzer and splitter produce 116 nonblank passages. Each has a path and inclusive line range. A positive requires the exact path and a range covering the labeled line. A missing label stops the run. Other valid passages can be penalized.
3. Quantized MiniLM encodes paths, qualified names and code in batches of 32. NumPy computes dot products with normalized query vectors. Semantic search sorts by this similarity. Hybrid reuses the same candidates and adds normalized BM25 and exact-name bonuses.
4. The runner finds the first matching passage in each full ordering. Hit@k is the fraction ranked at most k. Mean reciprocal rank averages 1/rank. A second-place result contributes 0.5. MRR@5 discards credit below the first five. The separate six questions never enter these denominators.

| Measure | Semantic | Hybrid |
| --- | ---: | ---: |
| Hit@1 | 7/12 (58.3%) | 9/12 (75.0%) |
| Hit@5 | 11/12 (91.7%) | 12/12 (100%) |
| MRR | 0.706 | 0.850 |
| MRR@5 | 0.704 | 0.850 |

The prompt-budget target moved from rank 37 to 5. Neither candidate gate accepted that query. The overlapping-token target moved from 1 to 2. Hybrid can also hurt. Two additional first-place hits are a 16.7 percentage-point difference in this small sample.

## Audit answer support separately

The evaluator passes the top eight hybrid candidates to the existing answer pipeline. Filtering, reranking, context packing and structured response validation can change what reaches the user. The JSON context field records a target's position among the first three reranked candidates before packing. The expected value is held outside the model prompt.

Four source-backed questions and two absent-feature controls were fixed separately from the retrieval labels. They are held out from those 12 questions only. This is a known codebase and the GPU question resembles an earlier integration check. This sample cannot establish generalization to unseen projects.

| Question | Expected evidence | Observed outcome |
| --- | --- | --- |
| GPU layers | rag.py L57, 0 | No candidate survived filtering |
| Temperature | rag.py L143, 0 | Output failed format validation |
| Decode encoding | ingestion.py L152, utf-8-sig | Wrong answer, tiktoken, citing chunking.py L18–25 |
| Async timeout | ingestion.py L183, 300 | Supported, 300 seconds with target citation |
| Password reset SMTP host | Absent | Declined before generation |
| Shopping cart Redis port | Absent | Declined before generation |

All four positive targets ranked first in hybrid search. The system returned answers for 2/4, declined 2/4 and passed the expected-value plus citation check for 1/2 returned answers, or 1/4 of the positive set. It rejected both negative controls. Those controls test the gate, not the model's standalone refusal behavior.

[Benchmark.tsx](../../frontend/components/Benchmark.tsx) renders the same recorded file in both editions. It compares lowercased answer tokens with each expected literal and requires a cited source covering the anchor. This narrow check can accept misleading sentences or miss paraphrases. Inspect the linked lines manually. For example, [the decoder](https://github.com/nikhilsinghX/DevLens/blob/93bcea9b0408b1622935cd092c62162561c862b9/backend/app/services/ingestion.py#L152) contradicts the generated encoding answer. A well-ranked passage alone cannot guarantee a supported response.

## Portfolio takeaway

Report the sample size, baseline, improvement and wrong answer together. The next experiment should use independent repositories and fresh labels. Investigate which candidates survive context selection before changing weights. Keep this run as a historical baseline.
