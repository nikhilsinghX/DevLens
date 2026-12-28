# M28 · Preserve work and navigation

## Try it

Open the [example source link](https://devlens-nikhilsinghx.onrender.com/#Source?repo=demo&rev=example&file=routes.py&line=1). Inspect the highlighted definition, choose another file, press Back and then Forward. Refresh and copy the address into a new tab. Repeat with a pinned public project. Locally, open an analysis in History, follow a citation in Overview and copy the Code explorer URL. A local link requires access to that same DevLens installation and its stored snapshot.

## How one click becomes a restorable workspace

1. **Identify the destination.** In the browser edition, web/main.tsx resolves a temporary numeric file ID to a path. Numeric IDs can change with import coverage. The repository name, Git commit SHA, path, view and one-based line travel together. The bundled example uses a separate demo identity. In the local workspace, Importer.tsx uses an analysis ID, path and inclusive start/end lines. A snapshot ID points to a particular stored analysis even when the repository has been imported many times.
2. **Encode it.** components/navigation.ts builds a fragment with URLSearchParams. A fragment is the part after #. The host serves the same application on reload without a special route for every file. URL encoding keeps characters such as & in a filename separate from field separators. The link contains repository metadata that anyone receiving it can see. It contains no file contents, API keys or scroll coordinates.
3. **Record a history entry.** navigate() captures the previous position before pushState. That gives Back a destination without reloading the document. A duplicate destination does not push another entry. replaceState enriches a legacy local view link with its snapshot identity. The code preserves unrelated history state used by the framework. Clicking an app control updates React directly because pushState does not emit popstate.
4. **Restore on load and traversal.** listen() reads the initial address and repeats on popstate. On the public site, a matching loaded commit can be reused. A fresh tab asks web/github.ts for the specific commit tree and raw files, bypassing the current HEAD lookup. The same file count, type and byte limits apply. A pinned revision can still yield a different subset if requests fail. An unpinned HEAD cannot guarantee identity. Recovery reports this and offers a new analysis. A changed default branch cannot silently redirect a pinned link.
5. **Resolve local data.** The local app requests the named analysis status, checks the ID and ready state, looks up the exact path in its file list, then asks the API for that file and structure. An explicit link takes precedence over localStorage. Only workspace visits without a specific snapshot may use a remembered or recent analysis. If browser storage is denied the linked snapshot still works. The local server and PostgreSQL must be available.
6. **Validate the selection.** Check the line bounds against the loaded source. Structure.tsx reports clicks on definitions and imports to the parent. Chunk selections use the same range handler. Applying an initial range does not record a new click. This prevents a Back operation from immediately creating a new Forward destination. A missing local file leaves the valid snapshot accessible. A missing public file produces a warning and clears the highlight. An absent snapshot cannot be replaced with an unrelated analysis.
7. **Handle asynchronous work.** Public navigation cancels an obsolete fetch with AbortController and checks its identity before updating React. Local requests carry an increasing generation number. If a response belongs to an older operation it cannot replace the active result. This discards stale client updates without deleting server analyses.
8. **Restore the reading position.** The browser normally guesses when to scroll during history navigation. Here the source may still be downloading. The shared helper uses manual restoration, records document Y and the source pane's two axes in history.state, and coalesces scroll writes after 100 ms. It saves again on pagehide. Two animation frames allow the new UI to render. A matching saved position takes priority, otherwise a fresh link targets its section or selected line. A generation counter prevents a delayed scroll from a previous view from moving the new view. Listener cleanup restores the previous browser setting.

## What is preserved

| State | Same history entry | Link in a fresh tab |
| --- | --- | --- |
| View, snapshot, source path and selected line or local range | Restored when available | Restored when available |
| Document and source pane scroll | Best effort | Starts at linked selection or section |
| Executing previews, unsaved form input, filters, folder controls and quiz attempts | Not guaranteed across remounts | Not serialized |

This is navigation recovery. It does not cache source code for offline use, run a preview automatically, or create long-term learning records. Layout changes, delayed panels, browser history limits and collapsed sections can affect pixel positions. A local workspace link is not a public sharing service.

## Verification and reproduction

From frontend with dependencies installed, run npm.cmd run check, npm.cmd run build:web and node public.test.mjs. The public test uses Playwright and a controlled GitHub fixture to verify a second-line import, a separate document and code-pane scroll position, Back and Forward, fresh-tab pinned tree lookup, blocked browser storage, missing files, unpinned links and a 404. It also exercises the example and previous milestones at 390 and 1440 pixels. Run node imports.test.mjs, node overview.test.mjs, node trace.test.mjs, node lessons.test.mjs and node preview.test.mjs for the supporting regression checks.

For local verification, run npm.cmd run build, start the production workspace on port 3000 with the API, PostgreSQL and an existing Python snapshot, then run npm.cmd run smoke. The smoke journey opens a dashboard file, reloads, traverses history, opens a separate tab with localStorage denied, tests missing data and compares the exact selected citation text across tabs. The browser tests simulate interactions. They do not measure student comprehension.
