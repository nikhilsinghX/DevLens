# Lesson 03 • How DevLens reads Python

## 1. Start with a prediction

Open http://127.0.0.1:3000 and scroll to Sample analysis. Select clean and then prepare. The selected declaration and body are highlighted. The sample works without GitHub access when both local servers are running.

```python
def clean(value):
    if value is None:
        return 0
    return float(value)


def prepare(row):
    return {"score": clean(row.get("score"))}
```

There are two definitions. clean occupies lines 1–4 and has two possible paths through its if. prepare occupies 7–8 and has no explicit branch. Calling clean does not transfer its decisions to prepare. A blank line changes a line number but adds no decision.

## 2. Follow the files in execution order

| File | Responsibility |
|---|---|
| backend/app/services/ingestion.py | Completes download checks, awaits analysis, then marks the run ready |
| backend/app/services/analysis.py | Selects Python paths, runs one parser at a time and combines reports |
| backend/app/analyzers/structure.py | Turns source into a syntax tree, walks it and produces JSON |
| backend/app/api/v1/repositories.py | Keeps large reports out of polling responses and serves one on request |
| backend/app/main.py | Registers the API and attaches a report to the bundled example |
| frontend/components/Importer.tsx | Polls progress, displays totals and requests a selected file |
| frontend/components/Structure.tsx | Shows definitions, imports, diagnostic messages and numbered source |
| frontend/app/page.tsx | Reuses the same viewer for the local sample |
| backend/tests/test_structure.py | Defines known answers and checks the results |

## 3. From downloaded file to analysis job

The importer keeps metadata in run["files"] and decoded strings in sources. For example, if README.md is file 0 and model.py is file 1, the first Python file is still sources[1]. Filtering paths must preserve the original ID. The analyzer lowercases the filename before checking .py. Markdown, TXT and TOML remain readable without a Python report.

The job changes from downloading to analyzing. The browser can display parsed + errors out of python_files. After all attempts the job becomes ready even when some files failed. Check errors before making coverage claims. A repository containing no Python files has zero counts.

## 4. Why a separate parser process?

asyncio.to_thread lets the API event loop answer polls while a thread waits for subprocess.run. The parent starts the current Python interpreter with -I and -S and the fixed path to our own parser. Isolated mode limits environment-dependent Python imports. Skipping site initialization avoids third-party startup code. It passes downloaded text through standard input. No repository path becomes a command, and the parser never calls exec, eval or import on repository text.

The parent reads JSON from standard output. Each child has a five-second timeout. A failed child yields a file diagnostic. A file can contribute at most 2,000 definition and import records combined. The worker rejects a serialized ASCII report over 1,000,000 characters. These are output and time limits, not an operating-system memory sandbox. The existing five-minute deadline covers ingestion and analysis together. A long job can still fail as a whole. Running one process per file trades startup cost for failure isolation.

## 5. Convert characters into structure

ast.parse applies the local Python 3.13 grammar. A module is the root. Its body holds statements. A function contains arguments, a body and possibly annotations and decorators. This is the shape of clean, simplified.

```text
Module
  FunctionDef clean
    arguments: value
    If
      Compare: value is None
      Return: 0
    Return
      Call: float(value)
```

Try this from the backend directory to see the actual tree.

```powershell
.\.venv\Scripts\python.exe -c "import ast; print(ast.dump(ast.parse('def f(x): return x'), indent=2))"
```

This reads grammar only. Syntax can parse even when a name will fail at runtime. Decorators and annotations are represented as expressions. They are never evaluated. Syntax introduced after the installed grammar may fail.

## 6. Track definitions and ownership

Inventory inherits ast.NodeVisitor. visit dispatches to the handler named after each node type. ClassDef, FunctionDef and AsyncFunctionDef share definition(). generic_visit walks children. A stack remembers the current nesting. Push when entering a definition, record it, visit children and pop when leaving.

```text
Predictor                   class
Predictor.score             method
Predictor.score.nested      function
```

A definition directly owned by a class is a method. The helper inside score is a function because its immediate parent definition is a method. This prevents double-counting methods in the function total. Qualified names describe lexical nesting. Repeated definitions can share a name, so use commit, path and line range together to distinguish them.

The recorded definition line contains def or class. The start includes the earliest decorator expression. The inclusive end is the last line reported by the AST. Comments following the body are normally excluded. ast.unparse reconstructs parameter syntax, defaults, annotations, generic type parameters, decorators, base expressions and class keywords. Quotes and spacing can change. The viewer retains the original text. ast.get_docstring reads the initial string literal of a module, class or function. A comment alone is not a docstring.

## 7. Capture imports and entry points

For import os, sys as system, two import records are produced. For from ..utils import clean as prepare, the module is ..utils, the name is clean and the alias is prepare. The handler keeps relative dots, scope and start/end lines. An import inside a conditional or a function is still counted. Counts represent imported names including repeated occurrences, not unique packages.

The main guard detector recognizes a top-level equality comparison between __name__ and "__main__" in either order. This is an entry-point clue. It cannot identify every framework route, packaging entry point or dynamic import. Resolving names into files belongs to dependency graph work.

## 8. Calculate the decision score

Decisions is a second visitor. It starts at one for each named function or method. It visits only body statements. It excludes nested function, class and lambda bodies when scoring the parent. Named nested functions receive their own scores.

| Construct | Increment |
|---|---|
| if, elif, ternary expression | 1 each |
| for, async for, while | 1 each |
| except handler | 1 each |
| a and b and c | 2, one per short-circuit operator |
| comprehension | 1 per generator and 1 per filter |
| match | 1 per non-catch-all case and 1 per guard |
| else, return, ordinary call | 0 |

For if strict and x, the result is 1 baseline + 1 if + 1 and = 3. For return [x for x in items if x], it is 1 + 1 generator + 1 filter = 3. A plain return scores 1. This is a documented branch-count heuristic inspired by cyclomatic complexity. It is neither an exact control-flow graph calculation nor a Radon result. Different tools handle match, exceptions and expressions differently. High scores identify code worth reading, not proven defects.

## 9. Aggregate and diagnose

Successful reports contribute to class, method, function, imported-name and documented-definition totals. The documentation denominator is classes + functions + methods. Module docstrings are shown separately. Peak complexity is the largest callable score. With no callables, the API uses zero and the UI shows a dash.

A SyntaxError returns a message, line and column when available. An empty Python file parses successfully with zero definitions. A malformed file remains readable, contributes one error and does not change the definition totals. Parser timeouts, crashes and output limits also have diagnostic paths. Skipped files never reach the parser.

## 10. Read the API and interface

The status endpoint removes the internal _reports map before serializing. The old file endpoint still returns just source. Add ?structure=true to obtain source and report for that same ID. Non-Python files return a null report. This avoids sending all docstrings every second. Reports live in the temporary three-run store and disappear when the process restarts.

Run the following in PowerShell while the local API is running.

```powershell
$api = 'http://127.0.0.1:8000/api/v1'
$sample = Invoke-RestMethod "$api/sample"
$sample.report.symbols | Format-Table qualified,kind,start,end,complexity
```

For a public import use the following. A GitHub rate limit can interrupt downloading. Wait for reset or configure a backend-only GITHUB_TOKEN. Never put a token into the URL.

```powershell
$body = @{ url='https://github.com/nikhilsinghX/DevLens' } | ConvertTo-Json
$job = Invoke-RestMethod "$api/repositories" -Method Post -ContentType application/json -Body $body
$root = "$api/analysis/$($job.analysis_id)"
do {
  Start-Sleep -Seconds 1
  $run = Invoke-RestMethod "$root/status"
} until ($run.status -in 'ready','failed')
if ($run.status -eq 'failed') { throw $run.error }
$run.summary
$file = $run.files | Where-Object path -eq 'backend/app/main.py'
$result = Invoke-RestMethod "$root/files/$($file.id)?structure=true"
$result.report.symbols | Format-Table qualified,kind,start,end,complexity
```

In the browser, React stores the selected file in state. A new path mounts a fresh Structure component, clearing the old selection. Clicking a definition stores its span and scrolls to the first source line. Python numbers lines from 1, while the browser indexes children from 0, so jump subtracts one. Imports and syntax diagnostics use the same navigation. The displayed qualified signature is a navigation label. Copy executable syntax from the original source.

## 11. Evidence and exercises

From backend run .\.venv\Scripts\python.exe -m pytest tests/test_structure.py -q. The tests check an annotated async method, nested functions, import aliases, class keywords, a main guard, hand-scored branches, source that would raise if executed, an interrupted worker, a mixed snapshot and output bounds. A separate test checks the offline example.

A temporary authenticated GitHub integration test used the published revision f2aa92bd18f37fd4bd5b8f278558f3bfbd6ac74f. It parsed 16 of 16 eligible Python files, finding 15 functions, one method, three classes and 24 import records. No definition had a nonempty docstring. ingest scored 20 at lines 101–175. These figures describe that revision only.

Practice: add an elif to a copy of clean and predict its score before running analyze. Move a helper into a class and compare method and function totals. Break one parenthesis and check that the other files remain available. Explain why a high decision score alone says nothing about model accuracy.
