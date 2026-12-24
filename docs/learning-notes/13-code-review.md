# 13 · Automated code review and explainable recommendations

[Desktop](../review-desktop.png) · [Phone](../review-mobile.png)

## 1. Run the demo

Open History, select a completed Python snapshot and choose Code review under Intelligence. Start with High priority, choose Complexity, and search for a symbol. The path opens Code explorer at the stored range. Return to Code review and click Explain with AI for a separate local explanation. Report saves text for a human reviewer. JSON preserves structured fields for analysis.

The unit of review is a saved snapshot. Edits on disk become visible after importing the relevant revision. No step executes the imported repository, changes its files or automatically posts a review to GitHub.

## 2. Follow the request

1. [Importer.tsx](../../frontend/components/Importer.tsx) supplies the snapshot ID, selected model size and existing open-file callback to [Review.tsx](../../frontend/components/Review.tsx). The React key is the snapshot ID, so switching snapshots resets the old filters and explanations.
2. A React effect requests GET `/api/v1/analysis/{key}/review`. Its cleanup aborts the request on unmount. Retry changes a version counter to run the effect again. [Next.js](../../frontend/next.config.mjs) forwards the request to FastAPI on the local machine.
3. [The router](../../backend/app/api/v1/repositories.py) checks active runs and delegates to the database helper. Unknown IDs return 404. Active and other unready runs return 409. A ready run returns a JSON report even when the findings list is empty.
4. [review.py](../../backend/app/analyzers/review.py) opens a SQLAlchemy session. The existing Milestone 12 loader reconstructs graph relationships from stored import records. A dictionary maps snapshot-local file positions to paths. A file header query identifies parser failures. A symbol query supplies names, kinds, ranges, docstrings and scores. This avoids parsing source again. The review reuses existing PostgreSQL tables and requires no migration.
5. The inner add function converts each rule result into the same shape. Evidence records what was observed. Why explains a possible consequence. Action proposes an edit or inspection. Check describes how to test it. The file position lets the UI navigate without guessing a filename.
6. Sorting by priority index, path, line and rule keeps the same snapshot reproducible. Counter summarizes priorities. One callable can produce multiple findings. Counts measure rule matches, not distinct bugs.
7. The browser filters on priority, rule and case-insensitive path, symbol or cycle member. It initially displays ten matches. Show more increases this by ten. Filtering and pagination happen after downloading all findings. This is suitable for the current bounded imports. Much larger imports would benefit from server pagination.

## 3. Understand the five rules

| Rule | Priority | Trigger | What to investigate |
| --- | --- | --- | --- |
| Analysis gap | High | A stored report has error status | Check Python syntax, interpreter compatibility and parser limits before relying on totals. |
| Complexity | High | Decision score at least 10 | Identify independent branches and missing boundary tests. |
| Length | Medium | Callable spans at least 60 lines | Look for stages with independent inputs and outputs. |
| Import cycle | Medium | A mutually reachable group appears in the local import graph | Inspect module initialization order and deferred imports. |
| Documentation | Low | A public-looking top-level class, function or direct method lacks a nonblank docstring | Check the intended public contract against callers. |

I chose 10 and 60 as starting review thresholds. They are inclusive and configurable in the Python constants DECISIONS and LENGTH. Priority represents suggested inspection order. It does not estimate the probability of failure. Adjust thresholds only after reviewing representative examples.

[The AST visitor](../../backend/app/analyzers/structure.py) starts a callable at one and adds decision points for constructs including branches, loops, exception handlers and Boolean alternatives. Nested definitions are excluded from its decision count. Nine simple if statements therefore reach ten. The score does not measure elapsed time.

Length is end line minus definition line plus one. Decorators above the definition are excluded. Blank lines, comments and nested definitions within the range contribute. A long function with a clear single responsibility may be best left alone.

The documentation rule splits the qualified name on dots. A top-level name has one component and a direct method has two. Any component starting with an underscore excludes it. This convention can still include tests or internal helpers and ignores explicit export lists. That explains why this count can differ from all undocumented definitions in Compare.

An import cycle is one group of files, represented by its first sorted path and the full related list. Group membership does not encode the order of a traversal. A deferred import may avoid a runtime problem. Inspect Dependencies before moving shared code.

## 4. Trace a real recommendation

The saved DevLens revision cb943a90 had 42 successfully analyzed Python files and 35 skipped paths. The review reported 15 complexity flags, six long callables, one import cycle, 150 documentation suggestions and no analysis gaps. The total was 172. This is a historical example.

Open backend/app/ai/chunking.py and inspect regions at lines 33–90. Its score was 22. Its span was 90 − 33 + 1 = 58, so only the complexity threshold fired. The function assigns source to the innermost definition and resumes the enclosing scope afterwards.

A possible change is to extract conversion of symbol line ranges to character offsets. First record the exact output for an empty module, a nested function, adjacent functions and a failed parse. After extraction compare the ordered tuples. Confirm that no text disappears or appears twice and that parent ownership resumes after each nested definition. If the helper makes the flow harder to follow, keep the original and retain the tests.

## 5. Separate evidence from model output

The rule engine produces complete findings without a model. For a named symbol, the Insight component optionally retrieves structure-aware chunks for that file. It chooses the first nonblank passage containing the definition line. It sends the snapshot ID, position, chunk ordinal, rule evidence and question to the existing focused POST /ask endpoint under the analysis route.

FastAPI retrieves that passage again from the selected snapshot. [The local generation pipeline](../../backend/app/ai/rag.py) packs the evidence, uses constrained output and [checks references](../../backend/app/ai/structured.py). The UI displays a cited answer, insufficient evidence or an availability message. The model cannot change priority or rule counts. A valid reference does not guarantee a correct interpretation.

In the browser test the cited passage covered lines 33–75 of regions. The full function extended to line 90. This illustrates why a chunk explanation should be checked against the complete source before editing. Cycle groups and parser failures have no single named definition to explain.

## 6. Evaluate and reproduce

Follow the root README setup first. In backend run the focused suite with the test database configured.

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_review.py -q
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check
```

[The tests](../../backend/tests/test_review.py) check both sides of the 9/10 and 59/60 boundaries, public methods, private helpers, a clean example, a cycle, parser failure, skipped scope, invalid snapshots and repeated output. In frontend run the following with the API and production frontend running on ports 8000 and 3000. The optional flag exercises a local model when the first finding is a named symbol.

```powershell
$env:DEVLENS_TEST_AI='1'
npm.cmd run smoke
```

[The browser suite](../../frontend/smoke.cjs) checks filters, both exports and navigation into source at 1440 and 390 pixels. The optional model check runs on desktop and accepts a cited response or abstention. On the example snapshot the model returned a cited response.

Both downloads contain the whole rule report regardless of filters. They exclude source bodies and on-demand AI responses. Review paths and symbol names before sharing. Use this Python example next to the JSON export to independently verify totals.

```python
from collections import Counter
from pathlib import Path
import json

report = json.loads(Path("review-cb943a90.json").read_text(encoding="utf-8"))
rows = report["findings"]
assert Counter(f["priority"] for f in rows) == report["counts"]
print(Counter(f["rule"] for f in rows))
```

For a portfolio evaluation, sample findings across rules and have a reviewer label each useful, unnecessary or unclear. Report useful findings divided by reviewed findings per rule. To measure misses, independently inspect files that triggered no rules as well. Passing software tests alone cannot establish recommendation usefulness.
