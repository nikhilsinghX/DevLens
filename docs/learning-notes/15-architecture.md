# 15 · Architecture visualization and repository reading order

[Relationships](../relationships-desktop.png) · [Flow](../flow-desktop.png) · [Reading on a phone](../reading-mobile.png)

## 1. Try a real repository

Open a completed DevLens import from History. In Overview → Reading Order, start with the suggested module. Select a filename to read that file. Select an import citation to inspect the exact declaration in the importing file instead. A main guard badge opens the guard line. Choose a different start to explore a library or utility independently.

Architecture replaces Dependencies in the sidebar. Existing #dependencies links still open Architecture. Dependency Graph keeps the interactive map. Module Relationships centers on one file and separates dependencies from importers. Execution Flow shows only modules reachable by following outgoing local imports from the selected start. That is a static exploration aid. It cannot predict actual runtime branches, function calls or request timing.

## 2. Follow the data

1. [Importer.tsx](../../frontend/components/Importer.tsx) handles navigation and source selection. [Overview.tsx](../../frontend/components/Overview.tsx) mounts the same Guide component used by [Architecture.tsx](../../frontend/components/Architecture.tsx). That keeps ranking and evidence consistent across the two screens.
2. React requests GET `/api/v1/analysis/{key}/architecture`. Choosing an override adds `?start=4` for file position 4 in that particular snapshot. Positions can change between imports. The client aborts outdated requests, shows errors with a retry and lets you reset the selection.
3. The [Next.js rewrite](../../frontend/next.config.mjs) forwards the request to [FastAPI](../../backend/app/api/v1/repositories.py). The endpoint returns 404 for unknown snapshots or missing Python file IDs, 409 for unfinished or failed runs and a valid empty order for snapshots without Python. FastAPI validates the optional integer parameter.
4. [graph_inputs](../../backend/app/database/snapshots.py) uses SQLAlchemy to retrieve the saved file positions, paths, metadata and ordered import declarations from PostgreSQL. The optional headers flag adds the previously saved parser report headers, including main guard line numbers. The graph endpoint keeps its original row shape. The queries skip file source bodies. No new database tables, model weights or repository execution are required.
5. [The architecture analyzer](../../backend/app/analyzers/architecture.py) reuses [build_graph](../../backend/app/analyzers/dependencies.py) to resolve local Python imports. A directed edge A → B means code in A imports B. NetworkX identifies groups of mutually reachable files. The response labels cycle members and preserves a link to the earliest declaration for each directed pair. Count records how many observations support that pair. Multiple import aliases can share a line.
6. Each step contains the file ID and path, incoming and outgoing counts, guard lines, filename and test hints, parse and cycle flags, group root, hop depth and the incoming discovery edge called via. A root has no via. The browser uses a Map keyed by position to display source paths and sends line ranges to Code explorer. The graph may contain additional relationships beyond the single discovery edge.

## 3. Separate observations from guesses

The parser records top-level Python main guards such as `if __name__ == "__main__":`. The statement is evidence of conditional script behavior. It does not establish how production starts the application. A server can load a Python object from another module without passing through a guard.

For a suggested root, Python compares a tuple of criteria in order. Prefer a file without a parse error, then a file outside test naming conventions. Prefer conventional filenames such as main.py, __main__.py, app.py, manage.py, asgi.py and wsgi.py. Next prefer a guard, more outgoing links, more incoming links, then alphabetic path. A user selection overrides that ranking. The test heuristic recognizes test and tests directories, test_ prefixes and _test.py suffixes. These rules rank roots only. A dependency can still appear early when directly imported.

The observations are source declarations. Resolving them to local paths is static analysis. Standard library imports, external packages, ambiguous names and missing targets stay outside the local links. Dynamic imports, aliases in deployment configuration and skipped files can hide relationships. The dependency map provides additional import details.

## 4. Walk through breadth-first search

Imagine main imports routes then config. Both import storage. Storage imports routes, and tools is isolated.

| Queue before processing | Visit | New additions |
| --- | --- | --- |
| main | main at hop 0 | routes, config |
| routes, config | routes at hop 1 | storage |
| config, storage | config at hop 1 | none |
| storage | storage at hop 2 | none |
| tools | tools at a new root | none |

A deque removes the oldest queued item first. The seen set marks files when enqueued so shared dependencies and circular imports cannot add duplicates. Sorting outgoing links by source line then target path gives stable order. Each hop measures the shortest number of local import edges from the chosen start in the first group. Consecutive rows can be siblings. Inspect the import citation to see the actual parent.

When the queue empties, the next unseen ranked file starts another group. This can include an importer of a previously visited file. It need not be a disconnected component in the undirected sense. Reading Order covers all imported Python files exactly once. Execution Flow shows the first group only. Module Relationships includes all direct edges in either direction, even edges omitted from the traversal tree.

With V modules and E resolved links, the additional traversal takes O(V + E) after sorting. Root sorting costs O(V log V) and neighbor sorting adds the sum of d log d over outgoing degrees. The reused graph builder also runs its own centrality, cycle and per-node traversal calculations. The complete endpoint therefore has additional cost.

## 5. Verify against saved imports

| DevLens revision | Modules | Local links | Cycle groups | Files with guards | Reachable including main.py |
| --- | ---: | ---: | ---: | ---: | ---: |
| c8c0842f | 19 | 12 | 0 | 1 | 6 |
| cb943a90 | 42 | 63 | 1 | 7 | 16 |

Both imports suggested backend/app/main.py by filename. In cb943a90 read main.py, analyzers/python_source.py, api/v1/repositories.py and services/analysis.py under backend/app first. The latter three are siblings at hop one. Next inspect ai/rag.py at hop two. Select the citation to discover which file imports it. Change the start to test how direction affects reachability.

The live verification compared module and edge totals with the existing graph API, then checked each discovery edge's source ID, target ID and line against its stored import evidence. This validates consistency with the graph. It cannot independently establish runtime behavior.

## 6. Reproduce the checks

Follow the [README setup](../../README.md) and configure the test database. From backend run the following.

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_architecture.py -q
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check
```

[The tests](../../backend/tests/test_architecture.py) cover shared dependencies, repeated imports, cycles, main guards, deterministic ordering, manual starts, an isolated file, parse failures, empty input and invalid requests. From frontend run npm.cmd run check and npm.cmd run build. With the servers running and a ready snapshot containing local links, run npm.cmd run smoke. [The Edge test](../../frontend/smoke.cjs) checks navigation, switching the start, reading list coverage and opening an import at desktop and phone widths.
