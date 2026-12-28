# Milestone 25 · Intelligent repository overview and reading order

## Start with a question

When reading an unfamiliar project, first ask what it does, which part you want to understand and which source backs up the answer. In the [browser edition](https://devlens-nikhilsinghx.onrender.com) choose Try example. In the local workspace open a saved snapshot and choose Overview → Repository Summary. The existing local Reading Order tab still provides its Python graph guide.

The new overview is a deterministic analysis of loaded files. It works without a model, API key or repository execution. Two students looking at the same snapshot and folder can check the same clues. A repository's own description may be outdated. Following its citation is the first verification step.

## 1. Get a consistent set of files

The [public application](../../frontend/web/main.tsx) already has a snapshot from [M23](23-intake.md). Each file carries an ID, path and source text. A partial snapshot gets a visible warning. Changing the repository resets the folder selection. Public analysis does not send files to a DevLens server.

The local workspace keeps file bodies in PostgreSQL. The new GET /api/v1/analysis/{key}/overview-files endpoint in [repositories.py](../../backend/app/api/v1/repositories.py) reuses the existing setup query. It checks the state and returns path and text pairs plus a flag for skipped entries. Unknown snapshots return 404. Pending or failed ones return 409. This is a loopback API for the local workspace. Keep it private.

The [Next.js rewrite](../../frontend/next.config.mjs) forwards the request to FastAPI. [LocalGuide](../../frontend/components/LocalGuide.tsx) fetches once per mount or retry, with caching disabled. It cancels abandoned requests and joins paths back to the original file IDs. Database row order is not guaranteed. Joining by path keeps a citation pointed at the right file. Missing data produces a retry prompt. The local request can transfer the entire bounded snapshot, up to the local import limits, on opening the summary.

## 2. Select a project

[overview.ts](../../frontend/web/overview.ts) finds directories containing package.json, pyproject.toml or requirements.txt. All loaded folders is the default. Selecting api/ includes its descendants and excludes sibling folders such as api-old/ or ui/. Directories without these markers might not receive a selector of their own.

The guide counts supported language files by extension within the selection. It includes tests in these counts. Python, JavaScript, TypeScript, HTML and CSS are recognized. A leading count describes the loaded sample, which may differ from the whole repository. A tie stays a tie. Expand each count to see the actual files.

## 3. Explain the purpose

The description reader looks for README.md directly in the selected folder. It looks for an introductory line before the first subsection, skipping common badges, comments, fenced examples, headings and command lines. It removes simple Markdown formatting, trims common demo instructions and limits the excerpt length. This is a heuristic, not a complete Markdown parser.

If the selected folder has no usable introduction, try the description in package.json or the project table of pyproject.toml. Do not borrow a child application's description for the entire parent. If neither is available, display unknown. A file and line button lets you read the surrounding context.

## 4. Explain technology evidence

[M24](24-imports-and-preview.md) supplies syntax-aware import observations. The overview ignores computed references, relative imports and known local targets for external package identification. It checks the remaining names against a small dictionary of recognized frameworks, libraries and database clients. Test, example, fixture, documentation and build directories are excluded from these clues and startup suggestions.

The browser's JSON parser reads package dependencies, peer dependencies and development dependencies. The smol-toml library reads Python project metadata without evaluating it as code. Common plain requirements entries are identified by package name. Malformed manifests or parser recovery warnings are surfaced. Imports take precedence over declarations for the same recognized technology. A package declaration may be development-only. A psycopg reference is evidence of PostgreSQL support, not proof that a database is connected. An ORM alone does not prove which database was chosen.

The engine keeps a representative source link per recognized technology. Manifest line lookup uses matching text, so repeated keys or unusual formatting can make it approximate. Unsupported tools, missing files and environment-dependent imports remain uncertain.

## 5. Decide what to read next

The engine sorts loaded paths by length and then name, inspects package main declarations, common Python launch guards, index.html and familiar filenames such as main.py, app.py and main.tsx. These are candidates. Importing a module does not prove runtime execution order.

1. Start with the current folder's README to learn the author's intent.
2. Read up to two configuration files in that folder to understand requirements.
3. Examine up to four likely starting files. If there are more, expand the candidate list.
4. After each candidate, suggest the first in-scope local import match when available. The import citation takes you to the calling file. The candidate link opens the target file at its start.
5. Deduplicate paths so one file does not repeat in a cycle. If no entry stands out, label exploration suggestions explicitly. A sparse repository can have no suggested files.

For example, the API test starts with README.md, then requirements.txt, main.py and routes.py. The statement on line two of main.py is the evidence for examining routes.py. That is a suggested study sequence, not a call stack.

## 6. Render and navigate

[StudyGuide.tsx](../../frontend/components/StudyGuide.tsx) renders both editions. React memoization reuses parsed imports when only a folder changes. The selected scope recomputes the report. The browser passes its existing import analysis, while the local workspace analyzes fetched text. Each citation supplies a file ID and one-based line. The public explorer clears a conflicting path filter before highlighting the selected source. The local explorer opens a single-line span. The two-column layout stacks on narrow screens.

## 7. Verify the result

From frontend on Node 24, with locked dependencies installed, run the following checks.

~~~powershell
npm.cmd run check
node overview.test.mjs
node imports.test.mjs
npm.cmd run build:web
node preview.test.mjs
node public.test.mjs
npm.cmd run build
~~~

The [overview suite](../../frontend/overview.test.mjs) covers a Python API, a TypeScript frontend, an ambiguous multi-project tree, scoped evidence, equal counts, malformed metadata, missing evidence, local names shadowing packages and introductory text. The [browser tests](../../frontend/public.test.mjs) click through both directions of a dependency, change project folders and verify highlighted source lines. Existing preview and intake regressions still run.

For the local suite, start the database, API and workspace as described in the [README](../../README.md). Run .venv/Scripts/ruff.exe check and .venv/Scripts/python.exe -m pytest -q from backend. From frontend run npm.cmd run smoke with a ready Python snapshot. The endpoint tests cover saved content, unknown IDs and failed snapshots.

During development, a real DevLens import at 03398a506 loaded 40 of 121 eligible files. The backend folder showed PostgreSQL evidence at backend/pyproject.toml line 12 and the frontend React link opened the import in frontend/web/main.tsx. Counts and line numbers belong to that revision only.
