# Milestone 32 · Compatibility before analysis

## Try it

Paste a public GitHub repository into the homepage or the local Import screen. Select **Check compatibility**. Read both rows and their next steps. Choose **Analyze** to import directly or after checking. Compare the estimate with **Compatibility · loaded files** in the overview.

A React project might contain readable TypeScript and an empty HTML mount point. React needs JavaScript to populate that element. DevLens can explain the source, yet a static preview of an empty element would teach you very little. This distinction is why there are two answers.

## Follow a request through the code

1. **Capture intent.** Landing.tsx and Importer.tsx use the same React hook in components/Compatibility.tsx. React state stores the URL, pending flag, result and error. Typing clears the previous estimate. The check button has type button so it cannot submit the form. Skipping it saves requests.
2. **Prevent stale results.** A ref holds the active AbortController across renders. Cancel, editing, starting an import or leaving the component invalidates the old request. A 15 second timer aborts a slow check. Only the current controller can publish a result or clear pending state. The finally block clears the timer even on failure.
3. **Resolve a revision.** In web/github.ts, discover validates the GitHub URL, resolves commits/HEAD to a 40-character commit ID and asks for that revision's recursive file tree. Think of the tree as a directory listing with sizes. The raw file URL uses the same revision so a branch change cannot mix two versions within a successful check. The title shows its first eight characters. A later import can see a newer commit.
4. **Select candidates.** Filter paths by file type, mode, excluded directories and size. The public check shares the import ranking and limits. Metadata can identify likely text files but cannot prove that they decode. Truncated trees and skipped eligible candidates reduce confidence. The local browser check approximates server selection. The backend still decides which files enter the snapshot.
5. **Read one page at most.** sampleProject prefers an index.html entry. Without HTML it stops at the listing. Otherwise read streams bytes through a UTF-8 TextDecoder, counts bytes and cancels the reader when finished. Binary markers, decoding failures or over 10,000 lines prevent a confident page assessment. No repository script runs. The check never installs a package or starts a server.
6. **Evaluate evidence.** assess produces typed findings with state, reason and next action. It calls the same renderPage function as Preview.tsx. That parser checks for static content and records scripts and inline handlers before removing them. The estimate supplies no companion files. Linked styles may therefore remain unverified. A successful result describes a static representation only. It cannot guarantee identical appearance, working forms, navigation, API data or authentication.
7. **Recompute on import.** Brief.tsx passes the loaded paths and text to assess. Its loader can now resolve companion CSS from the snapshot. A cleanup guard ignores outdated answers. web/main.tsx also supplies the fallback flag. The overview does not reuse an earlier estimate or fetch files to fill gaps.
8. **Display the decision.** Report renders the two findings with text labels and styles in app/globals.css. The optional check uses a polite live region for updates. A failed request gives one unknown message for the check and a recovery action. It leaves Analyze available.

## How to interpret the states

| State | Source analysis | Static preview |
| --- | --- | --- |
| Supported | Eligible paths estimated or files loaded within reported coverage | Selected HTML has static content and no detected script or stylesheet limitation |
| Partial | Some files found with incomplete coverage | Static content exists, but scripts stay off or styling is uncertain |
| Unavailable | Complete selection has no eligible files | No eligible HTML or the only checked page has no usable static content |
| Unknown | Discovery failed or incomplete with no evidence | Could not read the page, partial coverage hides possible HTML, or another page remains unchecked after a failure |

An HTTP 429 or qualifying 403 stops the estimate. GitHub may provide a retry time. Normal public analysis may still probe common paths. A README found that way gives Partial analysis and Unknown preview. The fallback can use HEAD if revision resolution failed. A missing page in a limited sample says little about the full repository.

## Cost and scope

| Selection budget | Public | Local estimate |
| --- | ---: | ---: |
| Files | 40 | 200 |
| Bytes per file | 200,000 | 250,000 |
| Total bytes | 2,000,000 | 5,000,000 |

These are source selection budgets. The GitHub tree response is separate. A successful estimate uses two GitHub API calls plus zero or one raw file request. Checking and analyzing separately can consume more quota than analyzing directly. Both estimates run in the browser against public GitHub using requests without credentials. There is no model call, database migration or new service.

## Reproduce the tests

From frontend with dependencies installed and Edge available, run:

~~~powershell
npm.cmd run check
npm.cmd run build:web
node compatibility.test.mjs
node public.test.mjs
node zoom.test.mjs
~~~

The Playwright suite uses a 360 px viewport and intercepts GitHub requests to keep cases repeatable. It checks no discovery on typing, the revision and number of raw reads, no preview iframe during estimation, clearing on edit and horizontal fit. The public suite compares estimates with actual imports of the fixtures.

| Fixture | Estimate | Loaded preview |
| --- | --- | --- |
| Static main element, then a script added to the import fixture | Supported | Partial |
| Empty React mount and JSX source | Unavailable | Unavailable |
| Python only | Unavailable | Unavailable |
| HTML linking a local CSS file | Partial | Supported |
| Rate limit with only README available via fallback | Unknown | Unknown |

The changing fixture deliberately supplies different content to test recomputation. Real committed file contents are immutable. Set SITE to the deployed URL for the same controlled checks against production assets. With the local production server running on port 3000, LOCAL_WORKSPACE=1 exercises the local homepage estimates and Import navigation. It skips backend imports of mock repositories. Run npm.cmd run smoke with the local stack for saved snapshot navigation. CI runs the public compatibility cases in Chromium.
