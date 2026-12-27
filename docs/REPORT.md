# DevLens | Repository intelligence for students

| Project field | Value |
| --- | --- |
| Category | Engineering mini project and portfolio demonstration |
| Academic level | Third year, AI and machine learning |
| Domain | Software engineering, information retrieval and applied NLP |
| Application type | Browser application with an optional local analysis stack |
| Primary language | Python for analysis, TypeScript for the user interface and browser edition |
| Research question | Can combining semantic retrieval with lexical and symbol signals make the relevant code easier to locate? |

## Problem and outcome

A student opens a repository and sees hundreds of filenames. A README might tell them how to start the program without explaining where a request goes. DevLens lets them check a hypothesis against source lines. For example, selecting the title in the Weekend walks preview reveals an h1 on line five. Opening that line makes the relationship verifiable.

[Open the live demonstration](https://devlens-nikhilsinghx.onrender.com) or [install the full edition](../README.md#recreate-dependencies-on-a-fresh-checkout).

## System design

~~~mermaid
flowchart LR
  R[Render static assets] --> B[Visitor browser]
  G[Public GitHub] -->|Tree and selected text| B
  B --> T[Import clues and source lines]
  B --> H[HTML allowlist]
  H --> F[Opaque sandbox frame]
  F -->|Element index| T
~~~

~~~mermaid
flowchart LR
  U[Local Next workspace] --> A[FastAPI]
  G[GitHub revision] --> A
  A --> P[(PostgreSQL snapshot)]
  P --> S[Python syntax and dependency graph]
  S --> C[Code chunks and embeddings]
  C --> Q[Hybrid retrieval]
  Q --> L[Local model and citation checks]
  L --> U
  P --> H[Same static preview]
  P -->|Explicit module run| W[QuickJS in WebAssembly]
~~~

| Capability | Public | Local |
| --- | --- | --- |
| Installation | None for visitors | Python, Node, PostgreSQL and model assets |
| Import | Up to 40 files and 2 MB, temporary | Up to 200 files and 5 MB, saved snapshots |
| Architecture | Pattern matches and setup clues | Python graph, reading order and setup analysis |
| Preview | Selected static HTML and CSS | Same plus separate JavaScript module sandbox |
| Source inspection | Static element to HTML | Same, with local code explorer |
| AI, comparison, review, health and evaluation | Unavailable | Available with the relevant data and models |
| Arbitrary installs, full React builds and server execution | Disabled | Disabled |

## How it works

1. **Acquisition.** A commit hash identifies one revision. The public importer selects small text blobs from its tree, prioritizes manifests and entry files and reads up to five at once. A 45-second abort and a cancel button bound the wait. Anonymous rate limits trigger a 24-path fallback. When the commit is unknown, unpinned reads cannot support a reproducible comparison. [Data handling](HOSTING.md)
2. **Structure.** Local Python parsing identifies definitions and imports without starting the application. In the graph, follow the outgoing imports from a proposed entry. An import edge indicates a dependency. Dynamic dispatch and runtime order require separate evidence. The public edition uses narrower pattern matching and can miss aliases or match examples inside strings.
3. **Retrieval.** A chunk is a bounded passage with a file and line range. Embeddings encode similarity in meaning. A lexical score rewards shared terms, and matching a symbol helps locate exact names. The local assistant ranks passages, packs evidence within its context budget, then validates citation identifiers. A valid identifier alone cannot prove the answer follows from the passage.
4. **Rendering.** The viewer parses HTML into nodes, rebuilds allowed elements, restricts resource loading, and isolates output in a sandboxed frame. Each selectable element carries a numeric reference. The host checks the frame and session before retrieving a source range. Only DevLens supplies the click listener. Generated HTML can point to an export file, without identifying its original JSX. [Implementation](PREVIEW.md)
5. **Operations.** Render publishes web/dist from the frontend directory. GitHub Actions independently checks types, browser regressions and production builds. The local API stays on loopback. A visitor never connects to the developer's database. [Deployment and recovery](HOSTING.md)

## Evidence and interpretation

The [recorded retrieval study](learning-notes/09-rag-evaluation.md) evaluated twelve positive questions at a fixed revision. Hybrid search put the expected passage first on 9/12 questions versus 7/12 for semantic search. At five results the corresponding counts were 12/12 and 11/12. Mean reciprocal rank rose from 0.704 to 0.850. Reciprocal rank gives 1 for first place and 0.5 for second. A miss at the cutoff contributes zero. After reranking both systems reached 11/12 in the top three. This last observation limits the case for improved final answers.

Only one of three positive generation probes in that study met the answer anchor. The three unrelated probes were refused. These small, project-specific samples cannot establish general answer accuracy. A follow-up study should freeze unseen repositories, label relevant passages before running retrieval and score answer support separately.

[Preview tests](PREVIEW-TESTS.md) recorded three supported loads, four correct element locations and four expected rejections. Browser checks covered two widths, including expiry under an accelerated clock. The live GitHub Pages example exercised the unpinned path. Synthetic pinned responses exercise a different path. These tests do not establish support for full applications.

## Three-minute demonstration

1. **0:00–0:45** Open Try example and follow main.py to the import of trail. Explain that these three files are teaching fixtures.
2. **0:45–1:30** Start preview. Expand River trail, click Weekend walks, then Open in Code explorer. Show line five.
3. **1:30–2:15** Import https://github.com/octocat/octocat.github.io and read the revision and coverage notice aloud. Show which files were available. Return to the example if GitHub is unavailable.
4. **2:15–3:00** Switch to a ready local Python snapshot. Open Architecture and ask about one symbol. Check a cited passage or explain the refusal. End with the retrieval counts and limitations.

## Viva questions

**Why keep two editions?** The public path removes setup friction. PostgreSQL, persistent history and model inference require resources and protections beyond static hosting.

**Why a graph and vectors?** An import graph answers structural questions. A vector search can locate a passage described in different words. A dependency path can guide further reading after retrieval.

**What does quality mean here?** Complexity, documentation and dependency cycles help prioritize human review. They cannot prove correctness or assign a developer a grade.

**What if a preview fails?** Check for an HTML entry and missing styles, inspect logs and review setup clues. A script-only root needs a pre-rendered export. Avoid executing untrusted install commands.

**What would you improve next?** Evaluate on unseen repositories and add reliable framework source maps before expanding execution scope.

## Portfolio description

Built DevLens with FastAPI, PostgreSQL and TypeScript to explore public repositories, evaluate hybrid code retrieval and trace rendered HTML to source lines. Published a browser-only edition and automated regression tests for preview isolation, interaction and source mapping.
