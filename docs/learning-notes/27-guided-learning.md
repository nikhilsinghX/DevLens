# Milestone 27 · Guided learning and concept discovery

## Your first five minutes

Open **Try example → Overview → Start walkthrough**. You can skip the whole guide or a single question. Try answering before opening a hint. After an attempt, use the file and line links to check your reasoning. Return to the guide and continue. Review skipped questions at the end or restart for a fresh run.

1. Find the likely entry file. In the example, pick `main.py`. An entry point is where execution can begin. Look for a startup instruction or familiar filename. A repository can contain several programs, so confirm the choice against its launch instructions.
2. Follow the import from `main.py` to `routes`. Read the import aloud as “main uses routes”. The arrow goes from the consumer to the provider. What could fail if that module disappeared? Check whether the name is used before predicting a particular error.
3. Find **Weekend walks**. Click that heading in the practice preview or choose the matching numbered source line. Predict what would change if you edited the heading. You can complete this exercise without a mouse.

Repeat with a public project. Select its backend and frontend separately. The questions change with the evidence. The final prompts are for explaining the code in your own words. DevLens checks the choices and element matches only. A perfect score cannot establish understanding.

## How the program builds a lesson

1. **Inputs.** The public app and local workspace share `frontend/components/StudyGuide.tsx`. It already has the loaded files, selected folder, M25 overview and parsed imports. Passing these as typed React properties keeps the walkthrough consistent with the rest of the screen. There is no separate model, database migration or API key for this feature.
2. **Start on demand.** In `Walkthrough.tsx`, React state holds a question index. Negative values keep lesson generation off. Once started, useMemo reuses the result while the inputs and active state stay the same. Moving through questions need not reparse HTML.
3. **Collect evidence.** In `frontend/web/lessons.ts`, lessons() restricts candidates to the selected files. It favors an entry with import evidence and avoids using alternative likely entries as wrong answers. The existing Lezer syntax analysis supplies import edges. A resolved local edge is particularly useful because a student can open both ends. The caller link points at the import. The target opens at line one for exploration, without claiming that line defines the imported symbol. Computed imports are excluded. An unresolved name may belong to a package or an unloaded file.
4. **Introduce vocabulary in context.** Take the first framework and database clues, when available. A lookup table pairs technologies with brief explanations. For example, a FastAPI route decorator associates a request with a function. A package manifest records a declaration, while an import shows a source reference. Neither proves a running service or successful database connection.
5. **Find a visual exercise.** parse5 converts HTML into a tree with source locations. The bounded search examines up to three HTML files, preferring index.html, and looks for short direct text in supported elements. It skips unsuitable content such as scripts. An HTML shell rendered entirely by JavaScript may have no eligible task. CSS visibility and runtime changes cannot be inferred reliably. The source alternative remains useful when a preview hides an element.
6. **Build the questions.** Each lesson bundles a concept, question, correct answer, alternatives, hint, explanation and file evidence. choices() inserts the answer at a repeatable position using line number and title length. This keeps retries stable. There are at most five questions. A sparse nonempty selection gets an evidence exercise if no topic applies. Empty input produces no invented answers.

## How interaction works

- **Feedback.** A wrong choice keeps the question open. Hints, misses and successful answers expose evidence so the first screen does not give away the filename. A solved question locks its choices. Progress tracks distinct question indices for hints, retries, skips and solves. A retry count of one may represent several mistakes on one question. The counters stay in memory.
- **Preview.** The existing isolated preview in `Preview.tsx` maps rendered elements back to HTML. After the existing frame and token checks, the optional practice handler receives the selection. Compare the tag and character offset because two buttons may share a line. The line alternative checks the requested source location. Practice runs no repository build or backend.
- **Navigation.** The local code explorer replaces the overview. Importer keeps a small memory object per analysis and LocalGuide passes it down. An effect saves progress there so remounting can restore it for the same folder. In the public app the guide stays mounted and a return link takes the student back. A folder change starts a new guide. Refreshing loses progress. No answers are sent to an analytics service.

## Friction log and verification

| Observation during development | Change and regression check |
| --- | --- |
| Local source navigation could discard the question | Restore snapshot progress and exercise the return path in smoke.cjs |
| Mobile source navigation left duplicate guides and an unresponsive question | Give sibling React components distinct keys and assert exactly one walkthrough after navigation |
| Skip looked like the main next action | De-emphasize skip and emphasize continuing after a correct answer |
| A visible citation revealed the entry answer | Reveal evidence after a hint or attempt |
| Two HTML buttons can occupy one line | Preserve parser offsets and test same-line elements |

From `frontend` with project dependencies installed, run the following in PowerShell.

```powershell
npm.cmd run check
node lessons.test.mjs
node imports.test.mjs
node overview.test.mjs
node trace.test.mjs
npm.cmd run build:web
node preview.test.mjs
node public.test.mjs
```

The first command checks TypeScript contracts. Node tests cover lesson data, folder isolation, sparse inputs, imports, overview and tracing. Vite builds the public edition. Browser checks exercise isolated preview behavior and use Playwright with Edge at 390 and 1440 pixels for the public journey, including an incorrect answer, hints, source return, preview selection, review, restart and keyboard practice. The browser workflow includes the lesson test. For local verification run `npm.cmd run build`, start the production workspace with the API and PostgreSQL as described in the README, then run `npm.cmd run smoke` in another terminal.

### Independent student pilot still pending

Automated journeys simulate actions. No first-time student has yet participated in this check. Give a new student the example without the answer key above. Ask them to identify where the program likely starts, explain which file uses which module, and locate a visible heading in source. Allow built-in hints and skipping. Observe without coaching. Record each independent result, evidence cited, hints, wrong turns and any assistance needed. Treat a skipped task as unverified. Repeat on another supported repository to check whether the reasoning transfers.
