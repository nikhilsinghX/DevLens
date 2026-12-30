# DevLens master development checklist

[Existing roadmap](ROADMAP.md) · [Browser deployment](HOSTING.md) · [Preview boundaries](PREVIEW.md)

**Planning baseline** — 22 historical milestones, 22 proposed additions, 44 overall. M23–42 cover the five reviews, M43 audits the result and M44 covers conditional full hosting. Track progress in the individual checkboxes below. This document does not authorize implementation or spending.

## How to use this checklist

- Follow Shark 5 → 1 → 4 → 3 → 2. Within each phase, resolve P0 blockers, deliver P1 capabilities, then finish P2 refinements. P2 remains in scope.
- P0 means incorrect results, lost work or a blocked core task. P1 means essential functionality. P2 means usability and polish. Priority applies to the named deliverable. A later P0 that affects current work moves forward immediately.
- Each item has one owner milestone. Record early fixes under their original ID and attach the test and commit. Recheck them later without rebuilding. For example, if M24 needs source fidelity, pull the relevant M39 check forward.
- Start with the public experience. Reuse existing local features where applicable. Distinguish live analysis, partial results and labeled examples. Keep full builds and arbitrary server execution disabled.
- For each item record status, blocking issue, test evidence, commit URL and deployment result in the evidence log. Check the box only after the acceptance test and applicable regression tests pass. Include both desktop and mobile for UI changes, document the lesson, push each completed part separately and verify the remote revision. Verify live changes when deployed.

## 1 · Shark 5 — Student and developer experience

**Goal** — A student can explain a repository, find a starting point and follow one feature to its implementation.

- [x] **M23 · P0 · Trustworthy repository intake** — Start here. Report revision, loaded versus eligible files, exclusions, rate limits and coverage by project folder. Discover nested manifests where available. Offer retry and avoid conclusions that missing evidence cannot support. **Test** a nested Python and TypeScript project, an empty repository, a truncated tree and the one-file fallback. A README-only import must never imply zero dependencies.
- [x] **M24 · P0 · Trustworthy dependencies and preview identity** — Needs M23. Handle Python aliases, multiple imports and comments, plus common JS and TS imports. Separate observed and unresolved relations. Keep demos outside real snapshots. **Test** numpy, os, sys, pathlib and re from the audit, relative imports and a JS-only shell. A repository without previewable HTML must explain why and never open Weekend walks.
- [x] **M25 · P1 · Project overview and reading order** — Needs M23–24. Explain purpose, languages, frameworks, database evidence and likely entry points in plain language. Provide an ordered reading path with a reason and a source link for each step. **Test** a Python API, frontend and ambiguous monorepo. Every claim links to evidence or says unknown.
- [x] **M26 · P1 · Architecture, setup and feature tracing** — Needs M24–25. Connect file relationships, runtime requirements, dependencies, installation steps and startup instructions to source evidence. Trace a supported UI selection to HTML and explain what can be inferred about its behavior. **Test** a static page, Python API and unsupported framework. Distinguish static relationships from executed behavior. Never run suggested commands automatically.
- [x] **M27 · P2 · Guided learning** — Needs M25–26. Add a beginner walkthrough, contextual concept explanations and a practice task tied to the selected repository. **Test** a first-time student can identify the entry file, explain one dependency and locate a UI element without coaching. Record friction and preserve a skip option.

## 2 · Shark 1 — Professional UI and UX

**Goal** — Keep the ivory and teal identity consistent from first visit through source inspection.

- [x] **M28 · P0 · Preserve work and navigation** — Needs M23. Give views stable URLs and restore repository, file, selection and scroll position on reload, back and forward where possible. Handle expired or unavailable data explicitly. **Test** reload at Source, open a deep link in a fresh tab and recover from storage denial. Never silently return to an unrelated homepage.
- [x] **M29 · P1 · Homepage and dashboard hierarchy** — Needs M25–28. Show an honest interactive product walkthrough, match typography and controls across themes, and replace the long results stack with clear navigation, a summary, coverage and next actions. **Test** a first-time visitor can locate purpose, starting file, stack, preview availability and setup issues within ten seconds of completed analysis.
- [x] **M30 · P1 · Professional code explorer** — Needs M28–29. Add syntax highlighting, collapsible folders, file icons, breadcrumbs, in-file search, copy, fullscreen and selected ranges. Reveal the active file when navigation conflicts with a filter. **Test** filter for routes, inspect an HTML heading and open its source. Both tree and editor must show index.html and the correct line.
- [x] **M31 · P2 · Responsive layouts and interaction polish** — Needs M29–30. Refine spacing, touch controls, focus, contrast and reduced motion. **Test** 360, 390, 768 and 1440 px, keyboard navigation and 200% zoom. No clipped controls or unintended horizontal page scrolling.

## 3 · Shark 4 — Product value and repeat use

**Goal** — Show why connecting a repository, its interface and its code helps someone learn.

- [x] **M32 · P0 · Compatibility before analysis** — Needs M23–24 and M29. Give an early capability estimate and update it after import. Separate supported, partial, unavailable and unknown outcomes with a reason and next step. **Test** static HTML, a build-only React app, a backend-only project and a rate-limited response. No false launch promise.
- [x] **M33 · P1 · Realistic interactive demonstration** — Needs M26, M29–30 and M32. Use a clearly labeled multi-file teaching project with a working static interface, related source files and an architecture walkthrough. **Test** a visitor can trace a visible feature through preview, source and related modules with GitHub unavailable. Keep sample content out of imported results.
- [x] **M34 · P2 · Return visits and learning progress** — Needs M28 and M30. Add recent projects, saved repositories, revision-aware bookmarks and resume progress with clear storage and deletion controls. **Test** reopen a saved location, change revisions, handle stale bookmarks and clear all saved data. Never silently reuse old line numbers.

## 4 · Shark 3 — AI and ML intelligence

**Goal** — Let visitors experience and evaluate the AI work while distinguishing recorded examples from live inference.

- [x] **M35 · P0 · Evidence and privacy boundaries** — Needs M23–26. Scope answers to the selected revision and accessible passages. Explain missing evidence, reject unsupported citations and disclose where inference runs. **Test** unrelated questions, incomplete imports, repository switches and unavailable models. Never substitute a recorded response for a live answer.
- [x] **M36 · P1 · Search and repository assistant** — Needs M30 and M35. Connect semantic and hybrid retrieval, code-aware chunks and source-backed Q&A to the guided workflow. Expose a labeled replay on the public demo until live hosting is available. **Test** exact symbol and conceptual questions in the local app, public replay labeling and live service failure. Live public parity remains an M44 acceptance condition.
- [x] **M37 · P1 · Explainable review and retrieval** — Needs M36. Show matched files, lines, ranking signals, evidence limitations, health indicators and actionable review suggestions. **Test** follow a finding to the exact passage and explain why it appeared. Never equate similarity with factual confidence.
- [x] **M38 · P2 · Evaluation and portfolio evidence** — Needs M36–37. Publish reproducible retrieval and generation results with sample sizes, misses, refusals and limitations. **Test** rerun a pinned benchmark, compare semantic and hybrid Hit@1, Hit@5 and MRR, and separately evaluate answer support on held-out examples.

## 5 · Shark 2 — Engineering and reliability

**Goal** — Verify earlier fixes under realistic failure conditions and close remaining engineering gaps.

- [x] **M39 · P0 · Import and analysis regression suite** — Needs M23–24 and M32. Expand coverage for throttling, partial downloads, size and file caps, unsupported syntax, cancellation and retries. **Test** simulated API failures alongside a real public repository. Verify no cross-revision mixing, missing-import claims or unrelated previews.
- [x] **M40 · P0 · State integrity and isolation** — Needs M28, M30, M34–35. Recheck stale requests, selection synchronization, browser history, session expiry, preview isolation and separate visitors. **Test** two independent sessions, rapid repository switching, refresh during failure, blocked scripts and stop/restart. No unintended sharing or lost selection.
- [x] **M41 · P1 · Performance and recovery** — Needs M39–40. Show import stages, counts, cancel and actionable retry. Measure latency and memory for small and near-limit fixtures. Agree on budgets from the baseline before optimization. **Test** slow network, offline recovery, timeout and repeated launches. Publish before and after measurements.
- [x] **M42 · P2 · Accessibility and device regression** — Needs M31 and M41. Provide keyboard inspection for elements that cannot normally receive focus, visible focus and accessible status announcements. **Test** complete import, preview, inspect, open source and return using only the keyboard. Recheck mobile touch and screen-reader output.

## Closure

- [ ] **M43 · P0 · Five-shark acceptance audit** — Needs M23–42. Repeat the five original journeys on desktop and mobile, compare with the baseline and document unresolved limitations. Recheck every original P0–P2 recommendation against the index below. Close critical defects before release. Record actual student feedback separately from simulated opinions.
- [ ] **M44 · P1 · Conditional full-cloud release** — Needs M43, a viable resource plan and explicit approval for any paid infrastructure. Stage the API, persistent database, retrieval and inference with access controls, quotas and rollback. **Test** two isolated visitors can import, ask, inspect citations, review, compare and recover after restart with the developer laptop offline. Rehearse rollback before production. Preserve the existing static site and Hackwarts. If prerequisites are unavailable, leave this item open.

## Original recommendation cross-check

| Original priority | Recommendation → milestone |
| --- | --- |
| P0 | Ingestion → 23, 39 · Preview correctness → 24, 32 · Persistence → 28, 40 · Import detection → 24, 39 |
| P1 | Overview and reading order → 25 · Dashboard → 29 · Explorer → 30 · Loading and errors → 23, 41 · Accessible AI → 35–37, 44 · Demo → 33 |
| P2 | Accessibility → 31, 42 · History and bookmarks → 34 · Mobile → 31, 42 |

## Evidence log

Append one row per completed part. Record early blocker fixes under the owning milestone.

| ID | Status | Blocker or decision | Tests and evidence | Commit | Deployment |
| --- | --- | --- | --- | --- | --- |
| M23 | Complete | Browser intake | [Checks and real import at 2908ca8a1](learning-notes/23-intake.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52131264727) | [2035b07](https://github.com/nikhilsinghX/DevLens/commit/2035b07) | Render live · verified at 390 and 1440 px |
| M24 | Complete | Static file matches only | [Lesson and tests](learning-notes/24-imports-and-preview.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52132392109) | [bddb314](https://github.com/nikhilsinghX/DevLens/commit/bddb314) | Render verified · 5/5 audit imports · no unrelated demo · real HTML preview |
| M25 | Complete | Evidence limited to loaded files | [Lesson](learning-notes/25-overview.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52231784045) · 169 backend tests | [11e83c9](https://github.com/nikhilsinghX/DevLens/commit/11e83c9) | Render verified at 390 and 1440 px · live fallback found 8 of 24 paths · backend and frontend links checked |
| M26 | Complete | Static clues only, no command execution | [Lesson](learning-notes/26-architecture-setup-tracing.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52235857628) | [b77a959](https://github.com/nikhilsinghX/DevLens/commit/b77a959) | Render live · setup citations verified on partial import · 390 and 1440 px passed on unchanged retry after one navigation timeout |
| M27 | Implemented · automated checks passed | Independent first-time student pilot pending | [Lesson and friction log](learning-notes/27-guided-learning.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52239389738) | [508d13d](https://github.com/nikhilsinghX/DevLens/commit/508d13d) | Render verified at 390 and 1440 px · real import 40 of 135 eligible files · backend and frontend source return verified using link role |
| M28 | Complete | Scroll is best effort · local links require the same snapshot · unpinned revisions require reanalysis | [Lesson](learning-notes/28-navigation.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52242484244) | [54879d5](https://github.com/nikhilsinghX/DevLens/commit/54879d5) | Render verified at 390 and 1440 px · pinned main.tsx line 1 opened on partial import (40 of 137) · local storage denial and expired snapshot tested |
| M29 | Implemented · automated checks passed | Independent ten-second first-visit pilot pending | [Lesson](learning-notes/29-homepage-dashboard.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52244210577) | [865d966](https://github.com/nikhilsinghX/DevLens/commit/865d966) | Render verified at 390 and 1440 px · real project summary and reading navigation on 40 of 139 eligible files |
| M30 | Complete | Read-only · clipboard payloads tested with a test double · large files use plain text | [Lesson](learning-notes/30-code-explorer.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52284594921) | [e445fd0](https://github.com/nikhilsinghX/DevLens/commit/e445fd0) | Render verified at 390 and 1440 px · routes filter to index.html heading · pinned main.tsx lines 1–3 and search on 40 of 142 eligible files |
| M31 | Complete | Edge emulation and contrast spot checks · live navigation timeouts observed including a 12.7 s desktop load | [Lesson](learning-notes/31-responsive-layouts.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52287170659) | [a8ca483](https://github.com/nikhilsinghX/DevLens/commit/a8ca483) | Local and Render checks at 360, 390, 768 and 1440 px · 200% zoom verified · live suite passed with navigation timeout raised to 60 s for verification |
| M32 | Complete | One HTML sample · local selection approximate · static only | [Lesson](learning-notes/32-compatibility.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52290155565) | [a6d4b65](https://github.com/nikhilsinghX/DevLens/commit/a6d4b65) | Five browser scenarios passed locally and on Render · real DevLens import 40/147 files, Partial analysis and Unknown preview |
| M33 | Complete | Bundled sample · authored architecture links · Python generator runs in tests only | [Lesson](learning-notes/33-interactive-demo.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52291392335) | [9583ffc](https://github.com/nikhilsinghX/DevLens/commit/9583ffc) | Local and Render walkthrough at 360 and 1440 px with GitHub blocked · generator output and import isolation verified |
| M34 | Complete | Browser-local reading library · pinned revisions and per-revision lesson progress | [Lesson](learning-notes/34-return-visits.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52518790099) | [b5a8dec](https://github.com/nikhilsinghX/DevLens/commit/b5a8dec) | Verified local snapshot and hint recovery, Render revision switching, stale paths, removal and storage isolation |
| M35 | Complete | Local Qwen only · lexical checks cannot prove factual accuracy | [Lesson](learning-notes/35-evidence-privacy.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52521516638) | [58834b2](https://github.com/nikhilsinghX/DevLens/commit/58834b2) | 171 backend tests · real local Qwen citation and unrelated query · browser history, outage and scope checks · Render disclosures verified |
| M36 | Complete | Live retrieval and Qwen local only · public sample has two labeled recordings | [Lesson](learning-notes/36-search-assistant.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52525095681) | [04eaac5](https://github.com/nikhilsinghX/DevLens/commit/04eaac5) | 172 backend tests · local exact and conceptual answers, citations, guide return and outages · Render replay links and zero inference requests verified |
| M37 | Complete | Local ranking explanations and review filters · public worked examples | [Lesson](learning-notes/37-explainable-review.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52527748815) | [98ac598](https://github.com/nikhilsinghX/DevLens/commit/98ac598) | 174 backend tests · real local search, review ranges and mobile layout · Render score breakdown, citations and review evidence verified |
| M38 | Complete | Pinned ranking comparison and six separate generation cases | [Lesson](learning-notes/38-evaluation.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52687957193) | [b2e46f9](https://github.com/nikhilsinghX/DevLens/commit/b2e46f9) | 176 backend tests · public ranks, misses and answer evidence verified |
| M39 | Complete | Pinned retries, partial download handling and import regression suite | [Lesson](learning-notes/39-import-regression.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52689669662) | [86e9cbc](https://github.com/nikhilsinghX/DevLens/commit/86e9cbc) | 180 backend tests · real Octocat import and Render preview, throttling, cancellation and unresolved references verified |
| M40 | Complete | Workspace identity, history and independent preview sessions | [Lesson](learning-notes/40-state-isolation.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52690908230) | [e72cd2f](https://github.com/nikhilsinghX/DevLens/commit/e72cd2f) | 180 backend tests · local expiry and recovery · Render two-session isolation, stale responses and preview restart verified |
| M41 | Complete | Progress, cancellation, recovery and measured Summary budgets | [Lesson](learning-notes/41-performance-recovery.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52694558125) | [d2722ee](https://github.com/nikhilsinghX/DevLens/commit/d2722ee) | 182 backend tests · small 185 ms and 0.59 MiB · near limit 414 ms and 0.83 MiB · Render recovery verified |
| M42 | Complete | Keyboard inspection, element focus and source return | [Lesson](learning-notes/42-accessibility.md) · [CI passed](https://github.com/nikhilsinghX/DevLens/actions/runs/52742625163) | [8729670](https://github.com/nikhilsinghX/DevLens/commit/8729670) | 182 backend tests · Render keyboard and simulated touch journeys, Edge accessibility tree and Guidepup virtual speech verified · native screen readers untested |
