# Browser delivery

From frontend use Node 24, npm ci, npm run check, npm run build:web and node public.test.mjs. The test serves web/dist on loopback, checks an example and a simulated GitHub import and closes the server. Set REAL=1 for a live desktop import, SITE for a deployed URL. Run node preview.test.mjs separately for isolation tests. Windows uses Edge. GitHub Actions installs Chromium and builds the local Next frontend as well.

Render static site settings use main, root frontend, build command npm ci && npm run check && npm run build:web and publish directory web/dist. Auto-deploy watches frontend changes. CI runs independently. No API key, database, private model or local API belongs on this site. To roll back, select a prior successful static deploy in Render or revert the faulty change in Git and push. Repeat the URL test and compare asset names. Do not change other services.

The browser asks GitHub for the commit and tree, then requests selected text at the pinned revision. Requests omit credentials. GitHub receives visitor IP and repository paths. File contents live in React state and ordinary browser caches may apply. Only public GitHub URLs are accepted. At most 40 files, 200 KB and 10,000 lines each, 2 MB total. Truncated trees and missing eligible files produce partial results. Under anonymous API rate limits, the app checks 24 common paths at the resolved revision, or at HEAD if commit lookup was limited. Only HEAD reads are unpinned and can cross revisions.

Verified local production bundles at 390 and 1440 pixels, including a pinned fixture and a real public repository using rate-limit fallback. The offline example stays available if GitHub cannot be reached.
