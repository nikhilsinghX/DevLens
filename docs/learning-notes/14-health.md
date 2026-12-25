# 14 · Repository health analytics and technical debt intelligence

[Desktop](../health-desktop.png) · [Mobile](../health-mobile.png)

## 1. Start with a decision

Which file should I inspect first? Did a change improve one quality measure while another got worse? Open a saved import in History, choose Overview → Health Analytics and expand How the index works. Compare with another import. In Technical debt, filter for ingestion.py and select the path to inspect the source. Open Code review to see the recommendations and verification steps.

Health describes the Python code DevLens successfully analyzed. Technical debt here means possible future maintenance work. A review point is a way to order inspections. It has no conversion to hours, money or probability of failure.

## 2. Trace a click to the database

1. [Importer.tsx](../../frontend/components/Importer.tsx) passes the active analysis ID, file list and navigation callbacks into [Overview.tsx](../../frontend/components/Overview.tsx). Changing snapshots resets local state through the React key. Repository Summary remains the default. Selecting Health Analytics mounts the analytics component.
2. The component uses Promise.all to request GET `/api/v1/analysis/{id}/health` and GET `/api/v1/analysis/{id}/evolution` concurrently. [Next.js](../../frontend/next.config.mjs) forwards both paths to the local FastAPI server. The history response lists completed imports of this repository. A second effect fetches only the selected baseline's health. AbortController cancels stale requests. Removing the baseline clears the displayed differences.
3. [The FastAPI router](../../backend/app/api/v1/repositories.py) shares validation between review and health. Unknown IDs give 404. An active or unready run gives 409. Database failures use the existing error handler. A ready snapshot with no callable definitions is still a valid request.
4. [review.py](../../backend/app/analyzers/review.py) opens a SQLAlchemy session on PostgreSQL. The [evolution loader](../../backend/app/analyzers/evolution.py) reconstructs local import relationships. The review engine checks file analysis headers and reads stored symbol records. The health flag enables extra counters during this traversal. Reusing the review thresholds keeps the two screens consistent.
5. [health.py](../../backend/app/analyzers/health.py) groups findings by path, deduplicates cycle members in a set, calculates ratios and sorts the files. The response contains counts, rates, a distribution and file references. No source bodies are required. The computation uses saved evidence without executing the imported project, calling an LLM or changing the database schema.
6. The browser renders proportional CSS bars with numeric labels. The score and indicators use two decimals for display. A file click looks up the current snapshot's file ID and calls the existing Code explorer callback. Open code review navigates to the full review screen.

## 3. Build comparable measurements

A raw count grows with project size. Use a fraction to retain context. Each indicator returns label, passed, total and percent. For a positive denominator, percent = 100 × passed / total. A zero denominator produces null. The UI displays N/A.

| Indicator | Numerator | Denominator | Limits |
| --- | --- | --- | --- |
| Documentation | Definitions with a truthy stored docstring | All classes, functions and methods | Presence cannot establish accuracy. Review uses a narrower public-name rule. |
| Complexity | Decision score below 10 | Scored functions and methods | The AST visitor counts control-flow choices, excluding nested definitions from the parent score. |
| Length | Fewer than 60 lines | Functions and methods | End minus definition line plus one includes comments and blank lines. |
| Dependency structure | Parsed files outside detected cycles | Parsed Python files | Static local imports can miss dynamic behavior. Files without imports contribute too. |

For the distribution, each scored callable enters exactly one band, 1–4, 5–9 or 10+. The first two bands make the numerator for complexity. Scores of exactly 10 and lengths of exactly 60 trigger review. A long and complex function can affect both measures.

The index is the arithmetic mean of all four full-precision percentages. Equal weighting gives each indicator 25% influence. This project-specific heuristic is transparent and easy to reproduce. It has no empirical calibration against defects. The mean can conceal weak documentation or double-count correlated properties. Always inspect individual rates.

Require all four denominators, complete parsing of imported Python files and a score for every callable. Otherwise withhold the index and keep available observations visible. Skipped paths are outside this scope. A complete index can still describe only part of a repository. Static data cannot establish uptime, test coverage, security or runtime performance.

## 4. Reproduce the two saved DevLens results

| Measure | c8c0842f | cb943a90 | Change |
| --- | ---: | ---: | ---: |
| Documented | 1/42 | 14/176 | +5.57 pp |
| Below decision threshold | 33/37 | 142/157 | +1.26 pp |
| Below length threshold | 36/37 | 151/157 | −1.12 pp |
| Outside cycles | 19/19 | 40/42 | −4.76 pp |
| Index | 72.22 | 72.45 | +0.24 points |
| Review findings | 43 | 172 | +129 |

Run this independent arithmetic example in Python.

```python
def index(pairs):
    return 25 * sum(n / d for n, d in pairs)

old = index([(1, 42), (33, 37), (36, 37), (19, 19)])
new = index([(14, 176), (142, 157), (151, 157), (40, 42)])
print(f"{old:.2f} → {new:.2f} ({new - old:+.2f})")
```

Subtract before rounding. The raw difference is about 0.23735. The current 157 callables split into 118, 24 and 15. The count of high-complexity callables grew from 4 to 15, yet the fraction below threshold increased. More findings and a higher index can coexist. The default baseline follows import time, which need not match Git ancestry. Compare like scopes and check skipped paths.

## 5. Rank files for inspection

Python defaultdict groups findings and Counter tallies priorities. A file receives three points per High, two per Medium and one per Low. A cycle is one repository finding attributed to every participant so all members can be found. Avoid summing per-file counts to reconstruct the repository total. Higher totals sort first, then path breaks ties.

For backend/app/services/ingestion.py the report found three complexity flags, one length flag and seven documentation suggestions. The total is 3 × 3 + 1 × 2 + 7 = 18. Check the three complex callables first. Review existing boundary tests before splitting branches. Larger files can accumulate more points, and many documentation suggestions can outweigh a smaller set of high-priority findings. The points do not feed the index.

## 6. Verify the implementation

Follow [the project setup](../../README.md) first. In backend, run the focused PostgreSQL tests with the test database configured.

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_health.py -q
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check
```

[The five tests](../../backend/tests/test_health.py) cover a clean example, exact thresholds, sparse and partially parsed input, cycle attribution and invalid snapshots. In frontend, run npm.cmd run check and npm.cmd run build. With both services running and a ready Python snapshot, run npm.cmd run smoke. [Edge checks](../../frontend/smoke.cjs) exercise the tab, baseline clearing when available, file filtering, navigation and layout at 1440 and 390 pixels.

For an independent check, use Compare for definitions, coverage and callable counts, then Code review for the number of length and complexity findings and the union of cycle members. Subtract the flagged counts from their respective totals. Both historical indices and finding counts matched this calculation. These checks verify implementation consistency. Evaluating usefulness would require independent developer judgments on more repositories.
