# Milestone 26 · Architecture, setup and feature tracing

## Try it in two minutes

1. Open [DevLens](https://devlens-nikhilsinghx.onrender.com) and select **Try example**. In Overview, find **Architecture & setup**. In the local workspace the same panel is in Overview → Repository Summary.
2. Select main.py under **Explore a module**. The outgoing arrow goes to routes.py. Select it and the incoming arrow takes you back. **Import at main.py:1** opens the statement. The arrow changes focus, while the citation opens code.
3. Start the static preview, expand River trail and inspect **Feature trace**. Open the source. The first summary inside details provides native browser disclosure behavior. The example's Python files are a separate lesson. No evidence connects that click to a Python server.
4. Import a public project with a package.json or pyproject.toml. Choose a project folder. Compare the runtime, package and startup suggestions against the cited lines. Review project instructions before considering any installation.

## 1. Reuse the snapshot

[Milestone 23](23-intake.md) supplies file IDs, paths and text. [Milestone 24](24-imports-and-preview.md) parses code and identifies possible local file matches. [Milestone 25](25-overview.md) supplies project scope and a source navigation callback. The new [TracePanel](../../frontend/components/TracePanel.tsx) receives these from [StudyGuide](../../frontend/components/StudyGuide.tsx). The public application analyzes selected files in the browser. The local edition reads the saved snapshot. No additional service or model is needed.

Each piece of evidence points to a file and a one-based source line. A partial import can omit dependencies, handlers or configuration. “No match” describes the loaded sample.

## 2. Follow the file relationships

A file is a graph node. An observed import with a single candidate target supplies a directed edge. If main.py imports routes.py, main.py is the source and routes.py the target. The [trace engine](../../frontend/web/trace.ts) collects file IDs in the selected folder using a Set and keeps local edges whose two endpoints are in that set.

React stores the focused file ID. Two filters find incoming and outgoing edges in one pass each. Clicking an arrow sets the next focus. There is no recursive expansion, so cycles such as A → B → A do not cause infinite traversal. The source button carries the original import line. React memoizes scope analysis and resets focus when the folder changes. The public import trail still lists unresolved references.

This describes source dependencies. Imports can occur conditionally, be type-only or refer to a different file at runtime.

## 3. Identify possible client and server connections

The [Lezer visitor](../../frontend/web/imports.ts) reuses the existing syntax walk and a moving line counter. It recognizes a direct top-level FastAPI or Flask constructor assignment, checks for an associated package import, then considers simple HTTP decorators on the observed application variable.

~~~python
from fastapi import FastAPI
app = FastAPI()

@app.get("/walks")
def walks():
    return []
~~~

A supported client example is the following statement.

~~~javascript
fetch("/walks")
~~~

The analyzer records a GET request because the fetch call has a literal path and no options. It also recognizes direct axios.get, post, put, patch and delete calls with literal paths. Client query strings are removed for matching. Comments and strings containing example calls are not themselves calls.

The trace engine indexes Python handlers in a Map by method and path. GET /walks and POST /walks are distinct keys. With one match, the panel gives source links for the client and possible handler. With multiple matches, it reports uncertainty. With no match it reports the missing evidence. Unlike the import graph, these candidates can cross project folders because a frontend and API often live separately. Selecting a folder retains calls with at least one end in the selection.

The visitor does not send a request. Dynamic URLs, fetch options, wrappers, aliases, router mounting, prefix rewriting, custom transports, parameterized paths and deployment configuration may prevent or invalidate a match. The same path on different origins can mean different things. Treat the result as a place to investigate.

## 4. Construct a setup checklist

Configuration files are read as data. JSON.parse reads package.json and smol-toml reads pyproject.toml. Each card supplies a working folder and source citation. Line matching for manifest keys is best effort and can land on an earlier repeated key. A first-line link can identify a file when a specific value is unknown.

| Input | What to look for | Suggested interpretation |
| --- | --- | --- |
| package.json | engines.node, packageManager, dependencies, devDependencies and scripts | Check Node compatibility, inspect the packages and review a supported start script |
| pyproject.toml | project.requires-python and project.dependencies | Confirm interpreter requirements and whether the project can be installed with pip |
| requirements.txt | Ordinary package names | Review the dependency file before considering installation in an isolated Python environment |
| Python code | Application objects and a direct launch guard | Inspect possible server entry points or script startup |
| HTML | Loaded HTML paths | Try a static preview if supported content is present |

The package summary displays up to ten names and a count of additional names. For Node, npm, pnpm, yarn and bun are recognized. Missing manager metadata yields an explicitly labeled npm assumption. The first available script name among dev, start and serve is used. A script body is never interpolated into the suggestion. An unsupported manager or missing script yields an explanation. A malformed manifest does not break the rest of the guide.

For Python, the closest enclosing Python manifest provides the working directory when present. For example, backend/app/main.py below backend/pyproject.toml becomes app.main. An application variable named app produces the possible Uvicorn target app.main:app. Flask has its own launch form. A conventional main guard can indicate a direct script. The actual module search path, server installation, secrets, data services and environment still require verification. Manifest suggestions are alternatives when multiple tools coexist.

All suggestions are text. There is no installer or launch control for these commands. Installing packages and invoking project scripts can execute arbitrary code. Read the linked sources, review the README and use appropriate isolation. The separate local module sandbox is unchanged.

## 5. Explain a selected feature

[Preview.tsx](../../frontend/components/Preview.tsx) uses parse5 to preserve original HTML locations while rebuilding allowed markup in the sandbox. During that walk it now records contextual explanations alongside each selectable tag. Walking the ancestors handles a nested label inside a summary or button.

- The first summary child of details normally toggles native disclosure.
- A heading provides structure. A button label alone cannot establish what the application does.
- Navigation and inline event attributes are disabled. If a handler attribute was present, the explanation says it was removed.
- Supported local script and stylesheet references link to the declaration and the loaded file. A page reference does not establish which element a script controls.

The existing trusted click listener passes only a selection reference and session identity. The parent verifies the sender, looks up the range and shows the explanation and original HTML. No repository JavaScript is enabled. A JavaScript-only shell still needs a static export.

## 6. Verify and reproduce

From frontend, after installing the locked dependencies and using Node 24, run the following.

~~~powershell
npm.cmd run check
node imports.test.mjs
node overview.test.mjs
node trace.test.mjs
npm.cmd run build:web
node preview.test.mjs
node public.test.mjs
npm.cmd run build
~~~

The [trace tests](../../frontend/trace.test.mjs) cover circular imports, scoped relationships, literal API paths, method mismatches, multiple handlers, Python launch guards, FastAPI, Flask, Node metadata, static HTML and unsupported configurations. The [browser suite](../../frontend/public.test.mjs) clicks through both import directions, checks the source lines behind a request and route, verifies the native disclosure explanation and opens a disabled script reference. It also checks the existing JavaScript-only shell rejection and mobile layout. The CI workflow runs the new tests on pushes and pull requests.

For local verification, use the running API, Next workspace and ready Python snapshot described in the [README](../../README.md), then run npm.cmd run smoke. For a deployed browser check, set SITE to the deployed HTTPS origin before running node public.test.mjs. Its controlled fixtures simulate repository responses. A separate real import of DevLens during development used eight common paths under GitHub throttling. The backend and frontend startup links opened the FastAPI constructor and dev script declaration respectively. This verifies source navigation, not successful installation or runtime connectivity.
