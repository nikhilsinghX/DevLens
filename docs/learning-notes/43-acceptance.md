# M43 · Five-shark acceptance audit

The baseline is the [original review backlog](../MASTER-CHECKLIST.md#original-recommendation-cross-check). These are qualitative task comparisons. There was no timed usability study to measure improvement against.

## Five journeys in review order

| Reviewer perspective | Starting concern | What a visitor can now do | What remains uncertain |
| --- | --- | --- | --- |
| 5 · Student | Where do I start reading? | Open the sample, follow a dependency to a definition, answer a question, retry or skip and inspect HTML source. | A link can work even when a student finds the explanation confusing. |
| 1 · Designer | Does the homepage explain the product and lead into readable code? | Move from a sample file to highlighted source, find text, select a range, copy and return. Test the same actions on a narrow screen. | Layout and focus tests cannot measure visual appeal. |
| 4 · Product | Why try it and why return? | Check compatibility before analysis, inspect a demo style, bookmark a range and recover lesson progress. | Storage is browser-specific. Clearing site data can erase progress. |
| 3 · ML | Can I verify what the assistant says? | Inspect semantic and hybrid scores, open a cited range, inspect a failed answer and see the local-only boundary. | Public evidence is recorded. No new model quality measurement or live public inference. |
| 2 · Engineering | Can a failed or delayed import corrupt another session? | Run two contexts with different revisions, change projects, cancel a slow read and retry after an offline failure. | Controlled failures cannot cover every GitHub incident. |

## All 13 recommendations

Each row identifies a check and its acceptance boundary. Suite names refer to frontend files ending in .test.mjs.

| Priority | Original item | Evidence and decision |
| --- | --- | --- |
| P0 | Ingestion | ingestion + public exercise empty trees, limits, partial reads and pinned retries. Pass for supported public inputs. |
| P0 | Preview correctness | preview + public verify HTML identity, source mappings, absent HTML and disabled scripts. Pass for filtered static pages only. |
| P0 | Persistence | library + isolation check restored ranges, missing paths, stale requests and separate sessions. Pass with local storage available. |
| P0 | Import detection | imports checks relative paths, ambiguity, computed imports and syntax warnings. Pass for static detection. Dynamic targets can remain unknown. |
| P1 | Overview and reading order | overview + public check folder changes and evidence links. Pass as suggested reading order. |
| P1 | Dashboard | public checks the summary and movement into repository views. Pass for navigation. |
| P1 | Explorer | public checks syntax, search, ranges, fullscreen and copy with a simulated clipboard. Pass. |
| P1 | Loading and errors | recovery checks counts, cancellation, deadline, retry and repeated launches. Pass. |
| P1 | Accessible AI | search checks replay labels, cited lines, ranking and absence of live input. Partial overall. Public live questions remain conditional on M44. |
| P1 | Demo | demo checks preview to style to source and reload without GitHub requests. Pass. |
| P2 | Accessibility | accessibility checks keyboard inspection, focus return, touch and status semantics. Pass for automation. Native screen readers still need human testing. |
| P2 | History and bookmarks | library checks resume, deletion, cancel and clear. Pass within a browser profile. |
| P2 | Mobile | public + accessibility cover narrow layouts and simulated touch. Pass for emulation. Physical iOS and Android remain unverified. |

## How the test works

1. Build the public app with Vite. This creates the browser assets that the local preview server serves. TypeScript checks types separately. The six focused suites in browser.yml exercise ingestion, imports, overview, trace, lessons and preview before acceptance.
2. Run [acceptance.mjs](../../frontend/acceptance.mjs). Node launches each suite with the same Node executable. The script resolves its own directory so relative paths remain stable. It rejects LOCAL_WORKSPACE to avoid mixing local model checks into the public verdict.
3. Playwright drives Edge locally and Chromium on GitHub. The public suite covers 360, 390, 768 and 1440 CSS pixels. Accessibility and demo keep their own matrices. Compatibility and library run at 360 and 1440. Search, isolation and recovery run at 390 and 1440.
4. Each process receives a fresh environment copy. AUDIT_WIDTH is cleared before choosing a width so a shell setting cannot override the matrix. The five parameterized suites convert the environment string to a number for Playwright. Isolation gives both visitors the same dimensions and independent browser contexts.
5. The runner waits for each child to exit. This keeps servers and browser state separate and ties failures to a suite and width. A launch error, signal or nonzero exit stops CI. All 13 invocations must finish. Their count happens to equal the recommendation count. Several suites contribute to each recommendation.
6. SITE directs the suites to Render. REAL enables a real desktop GitHub import in public.test.mjs. Most other cases intercept GitHub requests with controlled data so delays, changed revisions and failed responses are repeatable. Passing those cases verifies the deployed client under those conditions.

### Reproduce from frontend in PowerShell with Node 24 and Edge

```powershell
npm.cmd ci
npm.cmd run check
foreach ($name in 'ingestion','imports','overview','trace','lessons','preview') {
  node "$name.test.mjs"
  if ($LASTEXITCODE) { throw $name }
}
npm.cmd run build:web
node acceptance.mjs
$env:SITE = 'https://devlens-nikhilsinghx.onrender.com'
$env:REAL = '1'
node acceptance.mjs
Remove-Item Env:SITE, Env:REAL
```

## Human feedback and release limits

The project owner reported that seniors found the old purple design generic and the product purpose and installation requirements unclear. That feedback predates the current interface. No fresh student sessions were recorded in this audit. The five perspectives above are simulated. For a follow-up, ask a student to locate a feature unaided, explain a citation and resume a bookmark. Record the device, task outcome and first point of confusion with consent.

A successful public audit leaves full hosting open. Keep arbitrary builds disabled. The historical M38 generation check still matters. Only one of two returned answers passed the narrow value and citation check. Two other answerable prompts were declined. A working citation link alone cannot establish a correct answer. See the [evidence log](../MASTER-CHECKLIST.md#evidence-log) for CI and deployment results.
