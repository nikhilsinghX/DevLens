# 40 · State integrity and isolation

A source selection belongs to a repository revision, file and line range. A preview belongs to one launch. The tests check that the interface preserves those relationships while requests, browser history and timers compete.

## 1. Reproduce a race

Imagine clicking Retry import on a partial snapshot, then opening Source. The tree response arrives after the click. Previously the successful retry could return the reader to Summary. In [main.tsx](../../frontend/web/main.tsx), moving to a panel, selecting source or restoring history now calls abandonRequest. It removes the controller from the active slot before aborting it. This order matters because the catch and finally blocks check ownership before updating errors and loading state. An old completion therefore cannot clear a newer operation.

This is an intentional tradeoff. Navigating away cancels a pending public retry. The previous usable snapshot stays available. Retry again from Summary if you want to finish the import.

## 2. Keep selections attached to evidence

The public URL contains repository, revision, path and optional inclusive line bounds. [navigation.ts](../../frontend/components/navigation.ts) keeps scroll offsets with the history entry. Back, Forward and reload restore the selection. An unavailable file or invalid range used to leave the first file visible under an error. Now the reader and active file marker stay empty. Choose an available file to continue.

On the local side [Importer.tsx](../../frontend/components/Importer.tsx) asks the API for current status on history restoration, including the previously loaded snapshot. That adds a network request and prevents cached ready state from masking an expired snapshot. The generation counter discards responses from superseded navigations. Reopening requires the requested analysis ID and ready state. Import polling checks the returned ID. Opening source validates the file ID/path pair and checks line bounds against the actual source. The chunk and structure components include the analysis ID in their React keys. Matching file names across snapshots cannot reuse those component instances.

## 3. Give every preview a lifetime

[Preview.tsx](../../frontend/components/Preview.tsx) renders a filtered static document. A sandboxed iframe runs a nonce-authorized DevLens helper for element selection. Repository scripts and inline event handlers are excluded. The message listener checks the current frame, opaque origin, session token, selection index and deadline. Restart uses the new token as the React key, creating a fresh frame. Stop clears the selection, deadline and document and invalidates outstanding rendering work.

The five-minute lifetime starts when rendering succeeds. Background tabs can delay JavaScript timers. The preview therefore also checks wall-clock time on visibility changes and page restoration. Cleanup removes the timer and listeners. The generation check prevents an old timer from stopping a replacement session.

## 4. Exercise separate visitors

[The public Playwright test](../../frontend/isolation.test.mjs) opens two independent browser contexts with separate storage. Controlled GitHub responses supply three repositories with the same file names and different contents. Promises hold a request until the next action finishes, making the race repeatable. The test saves different repositories, restores a range, abandons a retry, switches projects, rejects missing files and lines, refreshes during an outage and recovers. It verifies script blocking, stop and restart, then advances one page's clock and sends a page restoration event. The second preview and its inspection state remain intact.

[The local test](../../frontend/local-isolation.test.mjs) uses a ready local snapshot. It intercepts status calls in one tab with HTTP 410 and later with an incorrect analysis ID. The test checks that the reader disappears and that a reload restores the same URL once the real API responds again. It does not delete database records.

Independent browser profiles have separate local storage. Tabs sharing a profile and origin can share saved library data. The local API and PostgreSQL workspace remain single-user tools. These tests do not provide server-side tenant authorization. Keep the local service private.

## 5. Repeat the checks

After the [project setup](../../README.md), run these commands in frontend using PowerShell.

```powershell
npm.cmd run check
npm.cmd run build:web
node isolation.test.mjs
node public.test.mjs
node preview.test.mjs
```

For the local test start FastAPI and Next.js with a ready snapshot at 127.0.0.1 port 3000, then run `node local-isolation.test.mjs` and `npm.cmd run smoke`. To test the deployed frontend use the commands below. GitHub requests remain simulated in the two-visitor test. The application assets come from Render.

```powershell
$env:SITE = "https://devlens-nikhilsinghx.onrender.com"
node isolation.test.mjs
Remove-Item Env:SITE
```
