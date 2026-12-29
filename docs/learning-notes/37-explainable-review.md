# 37 · Explainable review and retrieval

DevLens answers two different questions. Search explains why a passage appeared for a query. Review explains why a static rule flagged a file or definition. Only review recommends a change. A search score never determines review priority.

## Walk through a result

1. Open the public example, Weekend Walks. In Overview expand **Why this result?** under the hybrid search for `trail`. The sample replays recorded output from [record_demo.py](../../backend/record_demo.py). No inference request leaves the browser.
2. MiniLM converts the query into an embedding, a list of numbers representing meaning. In the local workspace [search.py](../../backend/app/database/search.py) compares it with indexed passages from the selected snapshot. Cosine similarity describes the alignment of two vectors. The sample scores 0.513.
3. [hybrid.py](../../backend/app/ai/hybrid.py) splits the path, qualified name and text into terms. It folds case, removes common words and keeps pieces of snake_case and camelCase identifiers. BM25 rewards matching terms, discounts common terms across passages and adjusts for passage length. Repeating a term has diminishing returns.
4. The keyword contribution is 0.35 × the passage's BM25 divided by the highest BM25 in this search. If every score is zero the divisor becomes one. Matching the last component of a qualified name against an entire query token adds 0.30. A partial name alone cannot earn that bonus.
5. The sample's `routes.py` earns **0.513 + 0.350 + 0.300 = 1.163**. Sorting uses full precision, then file position and passage ordinal for ties. The UI rounds each value separately. Scores can exceed one. They measure retrieval order within this query and snapshot. They cannot certify the answer or be compared as probabilities across searches.
6. After selecting the top results, explain() locates token overlap only for those passages. Adding the zero-based offset to the first source line preserves original numbering. Path and symbol matches are listed separately. Click line 2 to see the return value. A match in a comment can also earn keyword credit, so inspect the surrounding code.
7. Switch to **Semantic · concept**. The example finds index.html at 0.637 using cosine alone. The link opens the complete passage. There is no keyword score or invented line attribution for a vector match. [RankDetails](../../frontend/components/RankDetails.tsx) renders both modes from the same data contract. A missing breakdown stays unavailable.

## Walk through a finding

Open **Review example** in the sample and follow the evidence to lines 1–2. The function returns a walk name but lacks a docstring. Add a description of the return value and compare it with the implementation. This instructional example stays fixed. Live review runs in the local workspace.

For an imported snapshot open **Code review**. [review.py](../../backend/app/analyzers/review.py) reads saved symbols and dependency relationships. It counts the measured population while producing findings, then calls the same [summary function](../../backend/app/analyzers/health.py) as Health Analytics. This avoids a second request and keeps the denominators consistent.

| Select an indicator | What passes | How to investigate |
| --- | --- | --- |
| Documentation | Definitions with recorded documentation | Coverage includes private definitions. Suggestions target public-looking names. Check accuracy manually. |
| Complexity | Scored callables below 10 | At 10 or more inspect decisions and boundary cases. The count starts at one and excludes nested definitions. Verify behavior with tests before extracting a helper. |
| Length | Callables below 60 lines | The span includes comments and nested definitions. Extract a stage only when its inputs and outputs are clear. Compare side effects. |
| Import cycle | Parsed files outside cycles | A finding groups mutually reachable modules. Open each member to inspect initialization order. Confirm behavior in a trusted test environment. |

[Review.tsx](../../frontend/components/Review.tsx) resets the text and priority filters when an indicator is selected. Select it again to clear the rule. Read the evidence, consequence, limitation, suggested action and verification step. Follow the file link to the inclusive source range. File-level findings have no invented line. Zero eligible items display **No data**. Skipped paths, parse failures and unindexed passages limit what DevLens can establish.

For eligible findings **Explain with AI** selects the structured chunk covering the beginning of the definition. It sends snapshot, file position and chunk ordinal to the local assistant. The UI checks the snapshot, single citation, path, ordinal and content before displaying an answer. A long function may extend beyond that excerpt. Read the entire highlighted range before changing code. Static recommendations remain available without the model.

## Reproduce the checks

Use the [project setup](../../README.md) first. No database migration or new model is needed.

- In backend run `.venv\Scripts\ruff.exe check` and `.venv\Scripts\python.exe -m pytest -q`. The new tests exercise rank arithmetic, token locations, zero overlap, missing files, parser coverage and parity with Health Analytics.
- In frontend run `npm.cmd run check`, `npm.cmd run build:web` and `node search.test.mjs`. Playwright opens both examples, verifies the score rows and source selections, and intercepts live inference and GitHub requests to check that none are made.
- Build and start the local workspace per the README. Run `npm.cmd run smoke`. For the real model integration use PowerShell in frontend with `$env:LOCAL_WORKSPACE="1"` then `node search.test.mjs`. This fixture requires the indexed DevLens snapshot beginning cb943a90 and local models. It checks the Complexity filter, highlighted range, score arithmetic, cited answers, service outages and return to the guide.
