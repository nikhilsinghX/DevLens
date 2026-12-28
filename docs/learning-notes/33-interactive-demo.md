# Milestone 33 · Realistic interactive demonstration

## A 60-second presentation

1. On the public homepage choose **Try example**. In the summary find **Trace the River trail card** and choose **Go to sample preview**. On the local homepage choose **Try sample preview** instead.
2. Choose **Start preview**. Click **River trail** or focus the label and press Enter. Directions appear and the panel turns green. Try Hill loop too. Each disclosure works independently.
3. Select the River trail summary again if you inspected something else. Choose **Open in Code explorer**. Point to the highlighted summary inside the details element on line 6. The browser provides the disclosure behavior.
4. Use the numbered architecture links. Follow the template in main.py to the return value in routes.py, then inspect the open-state rule in walks.css.
5. On the public edition use Imports to inspect the Python relationship or Overview to follow the reading order. Reload a sample source link and DevLens can reconstruct the sample without requesting GitHub. Select New repository to leave. In the local edition close the inline sample to return to the normal workflow.

## What do the files do?

| File | Responsibility | What to try |
| --- | --- | --- |
| routes.py | Provides the first route's name through trail() | Find the return statement |
| main.py | Imports trail, escapes the name and writes index.html | Find the function call inside the f-string |
| index.html | Bundled output with two details elements and a linked stylesheet | Open a summary with the keyboard |
| walks.css | Sets typography, spacing, focus feedback and the open background | Inspect details[open] |
| README.md | Explains how to regenerate the sample outside DevLens | Inspect it in the public file tree |

## Two phases of the same feature

**Build time.** The Python import makes trail available in main.py. Calling it yields a string. html.escape quotes characters such as < and & so a name can be inserted as text into HTML. Python evaluates the expression inside the f-string braces. pathlib writes the resulting document as UTF-8 in the current directory. The exercise uses standard library modules only.

**Viewing time.** The preview gets the finished HTML and reads the linked CSS by path from the same snapshot. Activating summary toggles the open attribute on its parent details element. The CSS attribute selector matches while the attribute exists. Changing the name requires rebuilding the HTML. Expanding the card requires no Python, app JavaScript or server request.

## Implementation walkthrough

- **frontend/web/example.ts** defines five in-memory files. A Snapshot groups the paths, IDs, text, revision and count into the shape used by the public analyzer. The sample template is derived from the bundled page by replacing the first trail name with a Python expression. A test independently executes that template to check the output. Visiting the site never invokes Python.
- **Line links.** Each teaching stop includes a file path and a distinctive text fragment. find locates the file. split separates lines, findIndex finds the first matching line, and adding one converts a zero-based array index to an editor line number. The tests reject missing matches. If the text becomes ambiguous, update the anchor and inspect the linked line.
- **frontend/components/WalkMap.tsx** renders the four teaching stops as an ordered list. Each button passes a file ID and line to its parent. The sequence follows a learner's question backward from the rendered feature. The build diagram shows the forward direction. These explanations are authored for this sample. They do not infer a build pipeline for arbitrary repositories.
- **frontend/web/main.tsx** passes the existing show function for public navigation. It updates the source location, clears incompatible filters and follows the existing history rules. The demo object identity controls visibility, so a real project with identically named files cannot activate the map.
- **frontend/components/Landing.tsx** provides a local toggle. LocalWalk keeps only the selected file and line in React state. After rendering, requestAnimationFrame moves focus to the marked line. This compact reader avoids creating a database snapshot or changing the active local repository.
- **Preview.tsx** already maps parsed elements to source ranges. We reuse it unchanged. Clicking a summary identifies the original HTML, whereas the four architecture links are curated. The script restrictions on imported pages remain in force.
- **frontend/app/globals.css** styles the teaching interface. CSS Grid fits the cards into the available width. The sample's own stylesheet lives inside the preview. These are separate visual layers.

## Verify it yourself

Use Node 24, Python 3, the installed frontend dependencies and Edge. Windows uses the project's backend virtual environment. From frontend run:

~~~powershell
npm.cmd run check
npm.cmd run build:web
node demo.test.mjs
node public.test.mjs
node compatibility.test.mjs
node zoom.test.mjs
~~~

For the local walkthrough, start the production local workspace on port 3000 and run demo.test.mjs with LOCAL_WORKSPACE=1. For the deployed walkthrough set SITE to the public URL with LOCAL_WORKSPACE unset.

The generator check writes only the two trusted sample Python files in a new temporary directory and compares the resulting HTML after newline normalization. It never evaluates a user's imported project. Browser tests block and count GitHub API and raw-file requests, open the card with Enter, check computed CSS, follow source links and check horizontal fit at 360 and 1440 pixels. The public regression suite imports a different fixture and checks for leftover teaching content. GitHub Actions runs the demo suite on Chromium.

## Boundaries

The hosted application itself still needs to load. GitHub independence does not imply offline caching. The walkthrough teaches one static generation pattern. It provides no general Python execution, framework builds or backend hosting. The local sample uses a compact source reader. The full sample workspace and shareable source links are in the public edition.
