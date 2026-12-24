# Milestone 11 · The DevLens workspace

[Desktop screenshot](../dashboard-desktop.png) · [Mobile screenshot](../dashboard-mobile.png)

## 1. Start with the user's task

An import produces an immutable snapshot with its own analysis ID. A screen is a view of that snapshot. This distinction lets you inspect a graph, open a source file and ask about the code without importing the repository again.

The original concept used separate landing and processing screens. This implementation keeps onboarding inside Dashboard and progress inside Import. It gives Search, Evaluation and History dedicated destinations. The bundled example remains under Import. Documentation is available in the learning notes. The violet active state, mint evidence links and dark background follow the initial prototype.

| View | What to try | Underlying data |
| --- | --- | --- |
| Dashboard | Select the graph hub, an adjacent file or a large file | Saved status plus graph |
| Import | Submit a public GitHub URL or expand the bundled example | POST repositories then GET analysis status |
| History | Reopen a revision or inspect a failure | Paginated PostgreSQL snapshot metadata |
| Overview | Inspect parsed files, decision scores and skipped paths | Static analyzer summary and exclusions |
| Code explorer | Filter paths, choose a chunk and jump to lines | Saved source, AST report and chunk spans |
| Dependencies | Pan, zoom, switch graph mode, inspect imports and cycles | Directed Python import graph |
| Search | Compare hybrid and semantic results using one query | MiniLM vectors, BM25 and exact names |
| AI assistant | Ask a question, inspect evidence and focus a follow-up | Local Qwen generation and browser history |
| Evaluation | Change the report model and expand answers | Two checked-in Milestone 10 reports |
| Settings | Choose an installed model and adjust source text size | Local runtime inventory and browser preferences |

## 2. Follow startup from Next.js to PostgreSQL

[page.tsx](../../frontend/app/page.tsx) is a Next.js server component. On each page load it requests the bundled sample from FastAPI with a three-second timeout. Success supplies the demo and lights the API badge. The badge reflects that request only. It cannot guarantee that PostgreSQL and both models are healthy throughout the session.

[Importer.tsx](../../frontend/components/Importer.tsx) is the client workspace. It needs React state, browser storage, event listeners and forms. Its first effect reads the location hash and preferences, fetches runtime information and looks at up to 100 recent snapshot records. It selects the remembered ready analysis if present in that list, otherwise the newest ready one. Older snapshots remain accessible through History. A clean installation offers Import and History when no snapshot exists.

The browser calls relative /api/v1 paths. [next.config.mjs](../../frontend/next.config.mjs) rewrites those calls to FastAPI on port 8000. This lets the frontend use its own origin. The local production build runs on port 3000. Both services and PostgreSQL must be running for the full experience.

The navigation array binds each label to a Lucide SVG icon. A label such as Code explorer becomes #code-explorer. The hashchange listener updates the active panel on Back and Forward. The fragment stores the view only. Selected repository and settings are browser preferences. A link to a fragment does not share a private snapshot or a file selection with another device.

## 3. Understand state and transitions

React state holds the current snapshot, selected file and line span, navigation, busy flags, errors and preferences. Changes to state rerender the relevant UI. Effects synchronize browser events, server requests and local storage. Event handlers perform user-initiated operations. Loading and busy are separate because restoring initial state and acting on a file happen at different times.

1. Import reads the URL with FormData. The API validates it before the frontend clears the previous selection. A rejected URL leaves the previous workspace available.
2. After acceptance, the client polls the job status about once per second. Download and analysis counts come from the backend. Completion returns to Dashboard. History refreshes when its version changes.
3. A graph node, search hit, file list row or assistant citation invokes the same open function with a file ID, path and optional range. The API returns text and its saved structure. The file viewer receives that range and scrolls to the original lines.
4. Search and assistant panels stay mounted after first use while the same snapshot is open. This preserves results on a trip to the source. Changing the snapshot resets file selection and keys the panels by analysis ID to separate conversations. The file filter matches paths case-insensitively.
5. Ctrl+K or Command+K opens Search. Escape dismisses the mobile drawer. Keyboard users can activate graph labels with Enter or Space.

## 4. Derive the visualizations

[Dashboard.tsx](../../frontend/components/Dashboard.tsx) computes counts from the selected run. The line card sums the saved line count for every imported file, including Markdown and configuration. Function and class counts come from the Python analyzer. Methods are reported separately in Overview.

For the donut, group file paths by lowercase extension. For each group compute 100 × count / total. SVG pathLength=100 treats a full circle as 100 units. strokeDasharray controls segment length and the cumulative strokeDashoffset places each segment after its predecessors. A small gap separates neighboring colors. Numeric labels display actual counts and percentages. Zero files produce no segments. The five largest files come from sorting a copy of the file array by lines so the source browser keeps its original order.

The preview sorts graph nodes by incoming degree, then outgoing degree. The center is the file imported by the most other modules. Incoming edges point from importers toward the hub. Outgoing edges point toward its dependencies. The preview draws up to four neighbors per side, or two on narrow panels. The count labels use the entire graph. A file may appear on both sides when imports run both ways. Select Full graph to inspect the full network in React Flow.

The public dashboard screenshots show snapshot cb943a90. It had 53 imported files, 4,330 lines across all file types, 145 functions, 19 classes and 63 directed import links. These values will change when you select another revision.

## 5. Implement responsive design

[globals.css](../../frontend/app/globals.css) sets the shared color palette, panel spacing, typography, borders and focus styles. Tailwind utilities continue to handle smaller component layouts. CSS Grid controls chart columns and metric cards. Flexbox aligns buttons, badges and labels. At 980 pixels or less the desktop rail becomes a menu drawer. At 760 pixels or less the charts stack and the metrics form two columns.

The graph uses a container query because the available card width depends on its surrounding layout. At 500 pixels or less it switches from left-to-right curves to a vertical layout. This fixes a clipped-label problem discovered during screenshot review. The mobile file list uses basenames, and opening a file reveals its full path. The donut uses a dedicated class name to avoid a collision with Tailwind's ring utility.

## 6. Connect Settings to local inference

GET /api/v1/runtime returns the configured default and supported model files present on disk. The response omits local paths. The selector stores the chosen size in this browser. A request can include an optional size of 0.5b or 1.5b. Leaving it out preserves the server's environment default. Pydantic rejects unknown values. The browser cannot supply a file path or download URL.

[rag.py](../../backend/app/ai/rag.py) maps the size to a pinned digest and revision. Only the setup command downloads weights. The inference path checks the selected file's hash before loading. The process lock serializes model use and the one-entry cache limits the number of cached instances. Switching models incurs loading costs. The runtime inventory checks presence only, so a damaged file can be listed and subsequently fail verification. The font setting writes a CSS custom property used by source previews.

## 7. Interpret Evaluation correctly

[Evaluation.tsx](../../frontend/components/Evaluation.tsx) imports the two saved JSON reports at build time. It plots Hit@1, Hit@5 and MRR@5 from the original 12 labeled positives. It also lists eight generation cases, including five positives and three negatives. The model selector changes the displayed report. The Settings selector changes actual inference. The report remains tied to the pinned benchmark revision regardless of the active snapshot. Regenerate the reports and rebuild to publish new results.

## 8. Test the product

With the README dependencies installed, run the following from the repository root.

~~~powershell
Set-Location backend
.\.venv\Scripts\ruff.exe check
.\.venv\Scripts\python.exe -m pytest -q
Set-Location ..\frontend
npm.cmd run check
npm.cmd run build
~~~

Run the API and the frontend, then use npm.cmd run smoke from frontend. The [Playwright script](../../frontend/smoke.cjs) requires Microsoft Edge and a ready snapshot containing local Python imports. Use DevLens itself as the most recent ready import. The browser contexts are isolated. The script visits all ten views at 1440 and 390 CSS pixels, checks page overflow, verifies source navigation, switches evaluation reports, reloads preferences and checks for uncaught page errors.

Additional manual and automated checks during development covered a real 0.5B answer, Ctrl+K, a hybrid result with a source highlight, Back navigation, invalid import validation and the dashboard screenshots. The browser suite covers smoke testing. A full accessibility audit and physical-device testing remain outside these checks. The backend suite includes a model-selection test using controlled generation. No schema migration was required.
