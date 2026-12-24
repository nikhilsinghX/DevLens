# Lesson 05 • From an import statement to a dependency graph

## 1. Start with a question

If we change a Python module, which files should we check first? Direct importers are a good starting point. Other modules may reach the changed module through several intermediate imports. DevLens can show both groups and the source lines behind each direct link. Whether a change actually breaks a caller depends on runtime behavior and tests.

Open a saved analysis, choose **Direct neighbors**, then select backend/app/main.py in the module list. Click an import line to jump to its source. Choose **Potential impact** to inspect reverse reachability. No new GitHub request is needed.

![A saved DevLens snapshot with main.py selected](../dependency-graph.png)

## 2. Follow the request

| File | Job |
|---|---|
| frontend/components/Importer.tsx | Mount the graph only when a saved run is ready. Pass the file-opening function down. |
| frontend/components/DependencyGraph.tsx | Fetch the graph, select modules and present the interactive and text views. |
| frontend/next.config.mjs | Forward the graph route to the local API on port 8000. |
| backend/app/api/v1/repositories.py | Reject missing runs with 404 and unfinished or failed runs with 409. |
| backend/app/database/snapshots.py | Read ordered Python metadata and recorded imports for this analysis ID. |
| backend/app/analyzers/dependencies.py | Resolve imports and compute the graph, traversal orders and metrics. |
| frontend/components/Structure.tsx | Highlight the original declaration in the source viewer. |
| backend/tests/test_graph.py | Check known graphs and exercise a real database round trip. |

GET /api/v1/analysis/{key}/graph computes the graph on demand. graph_inputs selects the job status, then file positions, paths and metadata, then import records ordered by file position and ordinal. It never selects the source text. It closes the database session before running graph algorithms. Milestone 04 already saved the evidence, so no new table or migration is necessary. Old snapshots also work. A newer version of the resolver can change results on the same stored evidence.

## 3. Define a node and an edge

A directed graph G = (V, E) has a set of vertices V and directed edges E. One Python file is a vertex. A → B means A imports B. Keep this direction in mind when reading PageRank and impact. An arrow does not mean A calls a particular function in B.

We use NetworkX DiGraph. A file keeps its original integer ID even if another file is Markdown. For example, the Python IDs in a snapshot can be 1 and 3. JavaScript uses a Map for lookup because indexing a two-element list at position 3 would be incorrect. IDs are meaningful only within their run.

All Python files are added first. Empty files and isolated modules therefore remain visible in All files. Files with parser errors are marked. Their missing outgoing evidence cannot establish that they have no dependencies. Non-Python files stay accessible in the source explorer.

## 4. Convert a path into module names

Git paths use forward slashes. PurePosixPath interprets them consistently on Windows without reading the filesystem. Remove the final extension. For an __init__.py file, drop the final __init__ component so the package has a name.

| Stored path | Candidate names |
|---|---|
| main.py | main |
| pkg/__init__.py | pkg |
| src/pkg/clean.py | src.pkg.clean and pkg.clean |
| backend/app/services/analysis.py | backend.app.services.analysis and app.services.analysis |

The absolute index stores tuples of identifier components mapped to sets of IDs. It considers the repository root and directories named src or backend. A second index preserves the physical path for relative references. A set keeps multiple matches visible. If src/tools.py and backend/tools.py both match import tools, show ambiguous and add no edge.

These are source-root conventions. DevLens does not run a project's packaging code or inspect runtime sys.path. Re-exports, custom package loaders, unusual source roots and name shadowing can change Python's actual resolution.

## 5. Resolve an import record by hand

Consider this statement from backend/app/main.py at revision c8c0842.

```python
from app.analyzers.python_source import describe
```

1. The stored record gives the base module app.analyzers.python_source and imported name describe.
2. Try a more specific module named app.analyzers.python_source.describe. A from-import can name a submodule.
3. When there is no such module, try the base. In this snapshot that resolves to backend/app/analyzers/python_source.py.
4. Store a link from file 12 to file 5 and attach the original import record, including line 6. This identifies a likely source module. It does not prove the imported attribute exists.
5. An alias changes the local binding without changing the target module. Star imports use the base only.

For from ..core import run inside src/pkg/sub/worker.py, one leading dot starts at src/pkg/sub and the second moves up to src/pkg. Append core, then try run as a child module before falling back to core. The physical index resolves src/pkg/core.py. The resolver rejects ascents past its source-root boundary.

Unmatched absolute references with a standard-library top-level name are labeled standard library after local candidates are checked. Other unresolved absolute names are labeled external or missing because a file could have been excluded at ingestion. Relative failures and ambiguous matches are labeled separately. Dynamic import calls are outside the recorded AST import statements.

## 6. Preserve evidence without counting the same link twice

For each resolved pair, create a directed edge only if one does not exist. Append every declaration to its evidence list. If A imports two functions from B, the graph has one edge with two records. One instruction importing two names can therefore yield two records on the same line. Scope, alias and source span survive.

The saved DevLens revision c8c0842 contains 43 imported names. The resolver found 18 standard-library records and 12 external or missing records. The other 13 matched internal targets. Two records connected repositories.py to ingestion.py, giving 12 distinct file pairs. Eight of 19 Python files participated in an internal link. The remaining 11 are available under All files.

## 7. Learn traversal with a diamond

```mermaid
graph LR
    A --> B
    A --> C
    B --> D
    C --> D
```

The fixture declares B before C. The virtual starting node A is omitted from the returned lists.

| Computation | Result | Why |
|---|---|---|
| Breadth first from A | B, C, D | A queue visits direct neighbors before deeper nodes. |
| Depth first from A | B, D, C | Follow one branch before backtracking. |
| Impact of D | A, B, C | Each has a path to D. |
| In-degree of D | 2 | B and C directly import it. |
| Out-degree of A | 2 | A directly imports B and C. |

NetworkX bfs_tree and dfs_preorder_nodes track visited nodes so shared dependencies appear once. Import order determines ties. nx.ancestors returns reverse reachability. Impact is sorted by file ID and is not a severity ranking. The full snapshot supplies the traversal even when the canvas shows only direct neighbors.

## 8. Circular imports and layout

If A imports B and B imports A, each can reach the other. A strongly connected component is a maximal set of mutually reachable vertices. A component with more than one vertex is a cycle group. A one-vertex component counts only when it has a self-edge. One group may contain many individual cycles.

The backend uses strongly_connected_components, then condensation to collapse each component into a single vertex. The condensed graph is acyclic. topological_generations assigns layers from importers toward dependencies. Components are expanded again for the UI. Layer order is a layout aid, not a runtime execution sequence. Amber marks cyclic members. Circular imports do not automatically cause runtime failures.

## 9. PageRank on a dependency graph

The implementation uses the NetworkX graph with a small Python power iteration. This keeps the installed dependencies sufficient without adding a scientific solver. Every vertex starts with 1/N, where N is the number of Python files. Each iteration uses damping d = 0.85.

```text
sink_mass = sum of current ranks of nodes with zero outgoing links
base = (1 - d + d * sink_mass) / N
next[v] = base + d * sum(rank[u] / out_degree[u] for every u pointing to v)
```

For A → B, the initial scores are 0.5 each. B has no outgoing edges. The first base is (0.15 + 0.85 × 0.5) / 2 = 0.2875. A receives only that base. B receives another 0.425, giving 0.7125. Total mass remains one. Repeat until the sum of absolute changes falls below 0.000000001 or 150 iterations finish.

In the saved snapshot, services/analysis.py has three distinct incoming links, while analyzers/structure.py has two and the highest PageRank. The latter receives weight from analysis.py, which itself receives weight from several modules. Scores depend on the snapshot, including isolated files. They are not predictions of defects or business importance.

## 10. Explore the interface

React Flow renders a zoomable canvas. Connected files hides isolated modules except a selected isolate. Direct neighbors puts incoming modules on the left and dependencies on the right. All files includes empty modules. Select a node or use the ranked selector. Clicking an arrow opens its first import record. Expand Direct links to reach every individual line and Other imports to examine unmatched evidence. Show the textual lists when a large canvas is hard to read.

The frontend sends the importing file ID to the existing source endpoint and passes its inclusive line span to Structure. A React effect selects the range and calls scrollIntoView. The browser indexes source children from zero, so it subtracts one from the first source line. The source viewer shows original text. Graph labels reconstruct readable declarations from metadata.

## 11. Reproduce the query

Start the services using the README. With a saved successful run, execute in PowerShell.

```powershell
$base = 'http://127.0.0.1:3000/api/v1'
$recent = Invoke-RestMethod "$base/repositories?limit=50"
$run = $recent.items | Where-Object status -eq ready | Select-Object -First 1
if (!$run) { throw 'Import a public Python repository first.' }
$graph = Invoke-RestMethod "$base/analysis/$($run.analysis_id)/graph"
$graph.nodes | Sort-Object pagerank -Descending | Format-Table path, in_degree, out_degree, pagerank
$graph.edges | Select-Object source, target
$graph.unmatched | Group-Object reason | Select-Object Name, Count
```

The response has nodes, edges, cycles and unmatched records. A node exposes bfs, dfs, impact, layer, degree counts, pagerank and parse_error. A link contains source, target and evidence. Reopen any available revision to inspect the exact graph for that snapshot.

## 12. Performance and tests

Let V be the number of Python files, E the distinct internal links and R the stored import records. Indexing and resolving usually take work proportional to path lengths and R. One traversal or SCC decomposition takes O(V + E). The prototype precomputes three traversals for every node, costing O(V × (V + E)) and up to O(V²) stored IDs. PageRank takes O(K × (V + E)) for K iterations. Evidence adds O(R) records. The importer caps the selection at 200 files. Large dense graphs can still be expensive. For larger repositories, compute traversals on demand and cache by revision plus resolver version.

From backend run .\.venv\Scripts\python.exe -m pytest tests/test_graph.py -q. Eleven tests cover a diamond, mutual cycles and self-imports, multiline aliases, nested packages, collisions, unmatched reasons, local name precedence, empty and invalid files, sparse IDs, star imports and PostgreSQL/API reconstruction. Real data had no cycle groups. The cycle fixture proves the positive case.

For viva preparation, explain why a file with many importers might have lower PageRank than another module, why an unmatched import should not become a guessed edge, and why removing repeated links must not remove their source references.
