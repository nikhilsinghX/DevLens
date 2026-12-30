# DevLens

[Open the free browser edition](https://devlens-nikhilsinghx.onrender.com) · [Project report and viva](docs/REPORT.md) · [Presentation](docs/presentation.html) · [Roadmap](docs/ROADMAP.md)

DevLens helps students explore public GitHub repositories, identify likely starting files and trace imports back to their source.

Start with **Try example → Live preview → Start preview → Weekend walks → Open in Code explorer**. Download the HTML presentation and open it in a browser for keyboard navigation or printing.

[Milestone 42](docs/learning-notes/42-accessibility.md) adds keyboard inspection of static HTML, source return focus and virtual screen-reader checks. Run `node accessibility.test.mjs` from frontend after the public build.

[Milestone 41](docs/learning-notes/41-performance-recovery.md) adds import progress, cancellation and retry. The report includes measured Summary latency and retained JavaScript heap for two fixtures. Run `node performance.mjs --check` from frontend after building the public edition.

[Milestone 40](docs/learning-notes/40-state-isolation.md) checks stale requests, selection history, expired snapshots and two independent browser sessions. Run `node isolation.test.mjs` after the public build.

[Milestone 39](docs/learning-notes/39-import-regression.md) tests pinned retries, partial files, throttling, cancellation, import uncertainty and preview isolation. Run `node ingestion.test.mjs` from frontend with Node 24.

[Milestone 38](docs/learning-notes/38-evaluation.md) compares semantic and hybrid retrieval on 12 labeled questions and audits six separate answer cases. [Inspect the raw results](docs/learning-notes/38-results.json) or open the public example.

[Milestone 37](docs/learning-notes/37-explainable-review.md) explains search scores, links matched terms to source lines and connects health indicators to actionable review findings. The public example includes a worked review.

[Milestone 36](docs/learning-notes/36-search-assistant.md) connects guided learning to local hybrid and semantic search, code-aware chunks and cited Q&A. Try the two labeled recordings in the public example. Run `node search.test.mjs` after the browser build.

[Milestone 35](docs/learning-notes/35-evidence-privacy.md) verifies passages against the local snapshot and labels stored replies and recorded benchmarks. Local inference uses Qwen. This browser keeps up to eight questions, responses and excerpts per snapshot until you clear conversation history. Check source lines before relying on a claim.

[Milestone 34](docs/learning-notes/34-return-visits.md) adds a browser reading library with recent revisions, saved repositories, source ranges and guided learning progress. Run node library.test.mjs from frontend after building the browser edition.

[Milestone 33](docs/learning-notes/33-interactive-demo.md) connects a working trail card to its HTML, CSS and Python generator. Use **Try example** on the public site or **Try sample preview** locally. Run `node demo.test.mjs` from frontend after the browser build.

[Milestone 32](docs/learning-notes/32-compatibility.md) adds an optional **Check compatibility** before analysis and checks the loaded files again in the overview. Static previews keep scripts, builds and servers disabled.

[Milestone 31](docs/learning-notes/31-responsive-layouts.md) improves keyboard navigation, touch controls and zoomed layouts. Run `node zoom.test.mjs` from frontend with Edge installed after building the browser edition.

[Milestone 30](docs/learning-notes/30-code-explorer.md) adds a searchable folder tree, syntax highlighting, line ranges, copying and fullscreen reading. [Open lines 5–6 of the bundled HTML example](https://devlens-nikhilsinghx.onrender.com/#Source?repo=demo&rev=example&file=index.html&line=5&end=6).

[Milestone 29](docs/learning-notes/29-homepage-dashboard.md) opens with a project summary and links to the reading order, stack, preview and setup evidence. The homepage tour uses the same files as the public example.

[Milestone 28](docs/learning-notes/28-navigation.md) restores source links, selections and browser history. [Open a selected line in the example](https://devlens-nikhilsinghx.onrender.com/#Source?repo=demo&rev=example&file=routes.py&line=1), switch files and press Back.

[Milestone 27](docs/learning-notes/27-guided-learning.md) adds optional practice in both editions. Choose **Try example → Overview → Start walkthrough** to find a starting file, explain an import and locate a heading in the preview or source.

[Milestone 26](docs/learning-notes/26-architecture-setup-tracing.md) adds interactive file relationships, possible client-to-API matches, source-linked setup guidance and HTML feature tracing. Select **Try example → Overview → Architecture & setup** to explore.

[Milestone 25](docs/learning-notes/25-overview.md) explains the folder selector, evidence links and suggested reading order in both editions.

**Browser edition** reads selected public files directly from GitHub. [Trace Python and JavaScript/TypeScript imports to source lines](docs/learning-notes/24-imports-and-preview.md), check setup clues and inspect static HTML and CSS. [Limits and deployment](docs/HOSTING.md) · [Preview mechanics](docs/PREVIEW.md) · [Test results](docs/PREVIEW-TESTS.md)

**Local edition** adds PostgreSQL snapshots, Python analysis, architecture, comparison, code review, search, AI and a separate WebAssembly sandbox. [Fresh checkout](#recreate-dependencies-on-a-fresh-checkout). Full builds and imported servers remain disabled.

## Local features and historical screenshots

DevLens helps students understand Python projects. Import a public GitHub repository at a pinned revision, track progress, inspect source and review exclusions. The independent offline demo analyzes a bundled Python file.

Live Preview now supports an offline JavaScript sandbox. Select Run self-test or choose a saved .js or .mjs module with local relative imports. Full builds and servers remain disabled. [Lesson 17](docs/learning-notes/17-isolation.md) · [Desktop](docs/sandbox-desktop.png) · [Phone](docs/sandbox-mobile.png)

Open Live Preview for read-only setup diagnosis. New imports include web manifests and source formats. [Lesson 16](docs/learning-notes/16-setup.md) · [Desktop](docs/setup-desktop.png) · [Phone](docs/setup-mobile.png)

Explore Architecture for the dependency graph, module relationships and static import paths. Overview → Reading Order suggests where to start. [Lesson 15](docs/learning-notes/15-architecture.md) · [Desktop](docs/relationships-desktop.png) · [Phone](docs/reading-mobile.png)

Open Overview → Health Analytics to compare Python health indicators and prioritize files for review. [Lesson 14](docs/learning-notes/14-health.md) · [Desktop](docs/health-desktop.png) · [Mobile](docs/health-mobile.png)

Open Code review to inspect prioritized Python findings, jump to source, request a local AI explanation and export TXT or JSON. [Lesson 13](docs/learning-notes/13-code-review.md) · [Desktop](docs/review-desktop.png) · [Mobile](docs/review-mobile.png)

Open Compare to review two saved imports of one repository. Inspect file changes, docstring coverage, complexity and dependency cycles, then export TXT or JSON. [Lesson 12](docs/learning-notes/12-repository-comparison.md) · [Desktop](docs/comparison-desktop.png) · [Mobile](docs/comparison-mobile.png)

![DevLens repository dashboard](docs/dashboard-desktop.png)

[Lesson 11 — dashboard design, navigation, local models and testing](docs/learning-notes/11-workspace.md) · [Mobile preview](docs/dashboard-mobile.png)

Select Import to analyze a repository or History to reopen a snapshot. Ctrl+K opens Search. Settings changes the assistant model and source text size. Evaluation displays saved benchmark runs. With the app running and a ready Python snapshot containing local imports, run npm.cmd run smoke from frontend to check all thirteen views in Edge.

[Lesson 10 — structured decoding, citation checks, conversation memory and model comparison](docs/learning-notes/10-generation-reliability.md) · [1.5B run](docs/learning-notes/10-large.json) · [0.5B run](docs/learning-notes/10-small.json)

## Compare retrieval and evaluate answers

Try the same function name in Hybrid and Semantic only. Hybrid combines MiniLM, BM25 and exact symbol matches. Ask this repository uses hybrid retrieval. On twelve labeled backend questions, the first result hit the expected source in nine hybrid searches and seven semantic searches. In Milestone 09, one of three live answerable prompts produced a citation covering its target. Inspect the evidence.

[Lesson 09 — reproduce the evaluation](docs/learning-notes/09-rag-evaluation.md) · [Per-question results](docs/learning-notes/09-evaluation.json)

## Ask this repository

Open a ready snapshot, ask about a function, expand the evidence and select a citation to highlight the original code. MiniLM retrieves passages and Qwen2.5-Coder generates a structured answer locally. Select **Ask about this passage** for a focused follow-up. This browser keeps up to eight turns and cited excerpts per snapshot in local storage. Use **Clear history** to remove them. Check the source before relying on it. The model can make mistakes or decline a question even when relevant code exists.

The locked generation runtime targets Windows x64 with Python 3.13. Setup downloads about 1.12 GB of model weights into .local/rag. Other platforms need a compatible llama-cpp-python runtime. The automated suite uses controlled generation. Run the live example in the lesson to test the actual weights.

[Lesson 08 — retrieval, context selection, local generation and citations](docs/learning-notes/08-rag-repository-intelligence.md)

## Search a snapshot

Open a ready snapshot, describe the code in **Semantic search**, then click a ranked passage to inspect its source. First search builds resumable batches of local MiniLM embeddings. Setup downloads about 23 MB of verified model files. Queries run on CPU using exact cosine similarity over PostgreSQL arrays. No API key or pgvector server extension is required.

[Lesson 07 — local inference, vector storage, ranking, API and evaluation](docs/learning-notes/07-embeddings-vector-search.md)

## Compare code chunks

Open a snapshot and select a file. Use **Chunk explorer** to compare code-aware and fixed windows, inspect overlap and jump to source lines. Both use cl100k_base with up to 384 tokens per window and 32 tokens of overlap. First setup downloads tokenizer data. Run the backfill once for existing snapshots.

[Lesson 06 — code-aware chunking, worked example, storage, API and evaluation](docs/learning-notes/06-code-aware-chunking.md)

## Explore the dependency graph

Open a snapshot and select a Python file on the graph or in the ranked module list. Arrows point from importer to dependency. Use **Direct neighbors** to see local relationships, click an import to highlight its source, or switch between breadth-first, depth-first and potential impact views. Amber identifies circular groups. Graphs use saved static imports, so runtime behavior may differ.

![DevLens graph with main.py selected](docs/dependency-graph.png)

[Lesson 05 — import resolution, NetworkX, PageRank, cycle groups, interactive navigation and exercises](docs/learning-notes/05-dependency-graph.md)

## Reopen a saved analysis

Open **Analysis history** and choose a snapshot. Its original revision, metrics, file contents and Python reports load from local PostgreSQL without another GitHub request. In-progress imports remain in memory. Stored snapshots have no automatic expiry. Keep the local database and passwords private.

[Lesson 04 — database setup, schema, transaction walkthrough, SQL exercise and tests](docs/learning-notes/04-postgresql.md)

## Explore Python structure

Select a Python file after import to browse definitions, signatures, inheritance, imports, main guards and docstrings. Click a definition to highlight its source lines. The bundled example also works offline. Syntax errors appear per file. Summary counts cover successfully parsed Python files only.

The decision score starts at one per callable and counts explicit branches and short-circuit operators. It is a project-defined metric. [Lesson 03 explains the algorithm, limits, API, tests and worked examples](docs/learning-notes/03-static-analysis.md).

## Import a repository

Open Import, enter a public https://github.com/owner/repo URL and select **Start analysis**. Choose a file in Code explorer to inspect its contents. Open Overview to see skipped paths. The importer needs network access. Optional GITHUB_TOKEN is read from the API environment only.

Local single-worker prototype. Stores completed imports and failure records in PostgreSQL. One active job at a time. Supports Python, Markdown, text, TOML, JS/TS, HTML, CSS, package.json and selected runtime pins up to 250 KB each, 200 files and 5 MB total. Imports do not execute code. Explicit local runs are limited to JavaScript ES modules in QuickJS/Wasm. Secret filtering is best effort. Keep the service on localhost.

[Lesson 02 — request flow, source walkthrough, limits, PowerShell example and tests](docs/learning-notes/02-ingestion.md)

## Run locally in Windows PowerShell

Open this DevLens folder in VS Code. Use Terminal > New Terminal twice. Both terminals start in the folder containing this README. Install dependencies first on a fresh checkout.

On a fresh checkout, complete the dependency and database setup below first. The database uses local port 55432.

**Terminal A — API**

```powershell
Set-Location backend
.\.venv\Scripts\python.exe local_db.py start
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Terminal B — web**

```powershell
Set-Location frontend
npm.cmd run dev
```

Open [DevLens](http://127.0.0.1:3000), [interactive API documentation](http://127.0.0.1:8000/docs), [health](http://127.0.0.1:8000/health) or [sample JSON](http://127.0.0.1:8000/api/v1/sample). Stop development servers with Ctrl+C in each terminal.

## Recreate dependencies on a fresh checkout

Install PostgreSQL 18 binaries, Python 3.13, uv, Git and Node 24 with npm. Set PG_BIN if PostgreSQL is outside its standard Windows installation folder. From this folder run the commands below.

```powershell
Set-Location backend
uv sync --locked
.\.venv\Scripts\python.exe -m app.ai.embeddings
.\.venv\Scripts\python.exe -m app.ai.rag
.\.venv\Scripts\python.exe -m app.ai.chunking
.\.venv\Scripts\python.exe local_db.py setup
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.database.chunks
.\.venv\Scripts\python.exe -m alembic -x test=1 upgrade head
Set-Location ../runner
npm.cmd ci --ignore-scripts
Set-Location ../frontend
npm.cmd ci --ignore-scripts
```

## Verify the project

Run from the project root with development servers stopped to avoid competing build output.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check
Set-Location ../frontend
npm.cmd run check
npm.cmd run build
```

Expected results are 182 passing tests, clean lint and type checks, and a successful build.
