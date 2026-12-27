# Milestone 24 · Accurate dependencies and preview correctness

## 1. Reproduce the two bugs

In the original browser version a single regular expression looked for imports in several languages. Run the four statements below through the old importer and only pathlib appears. With no HTML in the snapshot the viewer could still offer Weekend walks. Both failures were reproduced on the pre-change public build using intercepted GitHub responses in Edge.

~~~python
import numpy as np
import os, sys
from pathlib import Path
import re  # regex
~~~

| Source line | Observed module names | Explanation |
| --- | --- | --- |
| 1 | numpy | np is the local alias |
| 2 | os, sys | A comma separates two imports on the same line |
| 3 | pathlib | Path is the name requested from the module |
| 4 | re | The comment is separate syntax |

## 2. Select the right parser

Read [web/imports.ts](../../frontend/web/imports.ts) alongside this lesson. The browser already holds a bounded set of text files from [M23](23-intake.md). It builds a Map keyed by exact repository path. Looking up a candidate by path avoids scanning every loaded file for each reference. The browser now includes .mjs and .cjs alongside the existing JS, JSX, TS, TSX and Python inputs.

Lezer builds a syntax tree from text. A node groups a language construct and records its offsets. The Python grammar recognizes ImportStatement. The JavaScript grammar also supports JSX and TypeScript through its dialect configuration. The TS parser leaves JSX off so type syntax is interpreted in the right context. The shared SyntaxNode type makes the TypeScript compiler check how we read those nodes. Parsing happens in the browser without installing the imported project's packages or executing its code. The existing local Python analysis remains independent.

## 3. Extract observations

The tree visitor walks the file in source order. It increments a line counter from one whenever it crosses a newline. It never needs to count the same prefix again. A multiline import links to the beginning of its statement. A syntax recovery node triggers a file warning because a malformed file can produce incomplete evidence.

For Python, collect direct children except comments. Split at the import keyword. A module before the keyword in a from statement supplies a single reference. For a simple import, accumulate tokens until a comma and ignore the alias following as. Treat a dots-only prefix specially. For example, from . import helpers, views produces .helpers and .views. A quoted example inside a string is a string node and cannot be mistaken for a real import statement.

For JS and TS, read the string literal directly attached to an import or re-export declaration. Recognize literal import calls and direct require calls. If the argument is computed, retain the source line and mark the target dynamic. A comment, a string mentioning require or a property call such as client.require is outside the direct-call rule.

## 4. Check local paths

A reference is something the parser observed. A possible file is a unique match in the loaded snapshot. An unresolved reference can be external, built in, ambiguous, dynamically computed or omitted during import.

- Python relative imports start at the importing folder. Each extra leading dot moves up one level. Absolute imports check the repository root and enclosing Python projects indicated by requirements.txt or pyproject.toml, including their src directories. Try both module.py and module/__init__.py.
- JS relative paths start beside the importing source. Normalize dot segments, reject traversal above the root, then check exact, extension and directory index alternatives.
- Return a link only for a single match. If both lib.js and lib.ts are present, leave ./lib unresolved. A different environment may choose between them using configuration outside the snapshot.

The browser cannot certify installed versions, module execution order, runtime aliases, custom search paths or conditional branches. Type-only imports and re-exports count as references. An identifier named require might be shadowed. No package-install advice should be derived solely from these results.

## 5. Present the result

[web/main.tsx](../../frontend/web/main.tsx) memoizes the analysis by project. Selecting a line, typing a filter or expanding a list reuses the previous result. The initial view shows 60 references, with a control to show more. The source button passes a file ID and one-based line into the existing explorer. A second button opens a candidate file at its start. This does not promise a particular symbol definition.

## 6. Preserve preview identity

[Preview.tsx](../../frontend/components/Preview.tsx) is shared between the public browser and local Next workspace. The teaching HTML now lives in [web/example.ts](../../frontend/web/example.ts). Only the explicit example workspace supplies it. The viewer has no fallback to that module.

1. Derive the HTML choices from the active snapshot. If none were loaded, explain the limitation and omit the launch controls.
2. On launch, verify the selection belongs to the list and read its source. Keep the existing size limits, HTML allowlist, isolated frame and restricted click listener.
3. If stripping unsupported elements leaves no static content, explain that the page may need a pre-rendered export. A shell containing just an empty root and a script cannot produce a preview.
4. On selection change, clear the old frame, selection and source excerpt. Increment a generation number so an earlier asynchronous read cannot replace a newer preview. Preserve manual stop and five-minute expiry.
5. A successful preview names its exact HTML path. Selecting an element uses the location recorded for that file. Static text can appear even when interactive parts of a framework application are unavailable.

## 7. Reproduce the checks

From frontend on Node 24, install locked dependencies with npm ci on a fresh checkout. Then run the commands below.

~~~powershell
npm.cmd run check
node imports.test.mjs
npm.cmd run build:web
node preview.test.mjs
node public.test.mjs
npm.cmd run build
~~~

For the local integration suite, start the API and Next workspace with a ready Python snapshot as described in the [README](../../README.md), then run npm.cmd run smoke. For deployed browser checks set SITE to the deployed origin before running node public.test.mjs. This suite intercepts GitHub traffic by default to make error cases deterministic.

The import tests exercise the five original names, aliases, comments, grouped and relative imports, nested Python projects, ambiguous and missing files, JSX, typed imports, re-exports, CommonJS, computed imports and syntax warnings. Browser tests cover source navigation, example expiry, missing HTML, a JavaScript-only shell, switching to real HTML and clearing stale state. The separate preview suite checks four source locations and four rejection cases. CI runs the parser tests on every push and pull request.

A real DevLens import at 3eeeacf6f contained 96 references in 40 loaded files from 117 eligible files. The frontend/web/index.html shell had no renderable static content. These counts describe that particular sample. They do not estimate detection accuracy on all repositories.
