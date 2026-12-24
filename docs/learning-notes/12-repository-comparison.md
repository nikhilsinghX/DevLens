# 12 · Repository comparison, code evolution and quality intelligence

## 1. Start with a question

Did the project become harder to maintain as it grew? Start with two saved imports of the same repository. A snapshot is one analysis run at a specific revision. Base is the starting point and target is the destination. Every signed change is target minus base. Swapping them reverses the question without changing the database.

Open History, open a snapshot, then select Compare. With only one completed import, use Import to add another revision. DevLens pairs your selection with the preceding import when possible. For the earliest import it selects the first two. Check the commits in both selectors before interpreting the numbers. The workspace header stays on the original selection.

[Desktop view](../comparison-desktop.png) · [Phone view](../comparison-mobile.png)

## 2. Follow one request from the screen to storage

1. [Importer.tsx](../../frontend/components/Importer.tsx) mounts Comparison with the active analysis ID as its React key. Opening another snapshot resets this component's local state.
2. [Comparison.tsx](../../frontend/components/Comparison.tsx) requests GET `/api/v1/analysis/{id}/evolution`. The [Next.js rewrites](../../frontend/next.config.mjs) forward browser requests to FastAPI. This keeps browser traffic on the same origin.
3. [The API router](../../backend/app/api/v1/repositories.py) delegates database work to [evolution.py](../../backend/app/analyzers/evolution.py). Read timeline first. SQLAlchemy opens a PostgreSQL session, finds the repository, then fetches ready runs with a left outer join to metric rows. That join preserves runs even when a metric is missing. A dictionary groups rows by run ID. Creation time and ID give a consistent order.
4. The browser stores the history and selected pair. A second effect requests GET `/api/v1/analysis/{target}/compare/{base}`. Notice that the target comes first in the URL. The router passes base first to the calculation. Changing either selection cancels the previous fetch using AbortController so late responses cannot overwrite a newer selection.
5. An unknown snapshot returns HTTP 404. An unfinished or failed comparison input returns 409. Using the same ID twice or mixing repositories returns 422. Two separate imports of one commit are allowed and the screen flags that case.
6. The loader reads existing files, symbols, imports and metrics for each run. Only the selected pair needs graph reconstruction. There is no migration, checkout, source execution, embedding call or LLM request in this calculation. Identical stored inputs and analyzer logic give reproducible results.

## 3. Trace the Files tab by hand

Imagine the base contains a.py and b.py. The target contains b.py and c.py. The union of paths is a.py, b.py, c.py. Python dictionaries let the engine look up each side by path. Sorting gives stable output even when the database returns a different row order.

| Observation | Result |
| --- | --- |
| Only in base | Removed unless target explicitly skipped it |
| Only in target | Added unless base explicitly skipped it |
| Imported on one side and explicitly skipped on the other | Scope |
| Present on both sides with identical Git blob SHA | Unchanged |
| Present on both sides with different Git blob SHA | Modified |

If either SHA is missing the engine compares stored source text. A blob identifies file content. Two commits can therefore share an unchanged file. Renames appear as removal plus addition. Files skipped on both sides are outside the union. Search paths and select a status to narrow the visible rows. On a phone, scroll the table sideways for more columns.

A file growing from 50 to 60 lines has a net change of +10. It could have gained 30 lines and lost 20. Net size cannot recover that editing history. Counts include imported text and blank lines. Reviewing skipped paths and parse errors first helps explain surprising totals.

## 4. Calculate quality indicators

Definitions = classes + functions + methods. Coverage = 100 × documented definitions / definitions. A missing documentation count or zero denominator produces an unavailable value, displayed as a dash. A known zero documented out of ten gives 0%. Keep full precision until display.

| DevLens measure | c8c0842f | cb943a90 | Change |
| --- | ---: | ---: | ---: |
| Imported files | 24 | 53 | +29 |
| Lines including text | 1,032 | 4,330 | +3,298 |
| Functions | 29 | 145 | +116 |
| Methods | 8 | 12 | +4 |
| Classes | 5 | 19 | +14 |
| Definitions | 42 | 176 | +134 |
| Documented | 1 | 14 | +13 |
| Docstring coverage | 2.38% | 7.95% | +5.57 percentage points |
| Peak decision score | 20 | 24 | +4 |
| Local dependency links | 12 | 63 | +51 |
| Skipped paths | 26 | 35 | +9 |

Compute 100 × (14/176 − 1/42) to reproduce the coverage change. Documentation grew faster than the denominator, but 162 definitions still lacked docstrings. Presence alone says nothing about accuracy. Check public entry points first.

The peak can rise because a new function appeared. To investigate existing code, the engine groups scored symbols by file path, qualified name and kind. A qualified name distinguishes two classes' methods with the same short name. Only one-to-one matches enter the change list. Duplicate matches count as ambiguous. Renamed or moved definitions have no stable match. The largest increases appear first. In repositories.py the source handler went from 5 to 7 and status from 4 to 5. Inspect their new branches and test paths before deciding whether to refactor. The stored decision score is a project heuristic, separate from runtime cost.

## 5. Explain the dependency changes

The existing graph builder resolves local Python imports. File position 3 can represent a different module after another file is inserted. The loader converts both endpoints to paths before comparing directed pairs. A → B means A imports B. A gains an outgoing link and B gains an incoming link. Sets collapse repeated imports. Target minus base gives added edges and base minus target gives removed edges.

Cycle groups contain mutually reachable files. Sorting member paths makes comparison independent of traversal order. A group gaining a member appears as an old group removed and a new one added. In this example chunks.py and snapshots.py in backend/app/database formed a new group. Inspect where each import executes, particularly imports inside functions. A static cycle warrants review and can work at runtime. Dynamic imports and excluded modules limit what the graph can see.

## 6. Use the history and exports

Change the metric below the table to compare ready imports. Violet identifies the base and mint identifies the target. Dates represent import time. Importing an old branch today can put it at the end of the chart. Two observations only describe a difference. More comparable snapshots are needed to establish a trend.

[comparison.ts](../../frontend/lib/comparison.ts) defines TypeScript response shapes, formats differences and creates browser Blob downloads. Report produces readable TXT. JSON preserves structured data and history for analysis. Both export the comparison independently of the visible filter. Review repository paths, timestamps and IDs before sharing. The downloads omit file bodies.

Try this in Python beside your downloaded report, replacing the filename.

```python
import json
from collections import Counter
from pathlib import Path

report = json.loads(Path("comparison.json").read_text(encoding="utf-8"))
counts = Counter(row["status"] for row in report["files"])
assert counts == Counter(report["counts"])
for change in report["complexity"]:
    assert change["after"] - change["before"] == change["delta"]
print(counts)
```

## 7. Verify independently

Follow the [root setup and verification instructions](../../README.md) first. With the test database configured, run the focused checks from backend.

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_evolution.py -q
```

[The tests](../../backend/tests/test_evolution.py) exercise comparisons, coverage, history, invalid pairs and ambiguous symbols. With both servers running and two ready imports, run `npm.cmd run smoke` from frontend. [The Edge test](../../frontend/smoke.cjs) checks wide and narrow layouts, filters, tabs, downloads and reversal. A single ready import exercises the empty state instead.

From the DevLens repository root, run `git diff --no-renames --name-status c8c0842f cb943a90`. Compare only paths in the report. Git omits unchanged paths and includes files outside the imported scope. All 53 imported paths agreed in this example, with 29 added, 4 modified, 20 unchanged and 0 removed. Swap and check that 29 additions become 29 removals. This independently checks path classification. Git cannot validate the Python metrics.

For a viva, explain why each signal has a denominator or scope. More links can follow from more files. High incoming counts identify places where a change could affect several callers. A useful next step is to inspect those callers and their tests before editing a shared module.
