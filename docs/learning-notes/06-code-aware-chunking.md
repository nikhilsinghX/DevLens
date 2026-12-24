# Milestone 06 · Code-aware chunking

## 1. Start with a question

Suppose you ask DevLens “Where does the API create its app?” A later retrieval system needs a small piece of evidence with a reliable location. Sending an entire repository repeatedly would waste context. Cutting every few hundred characters can separate a decorator from the function it changes. A **chunk** is a bounded passage we can retrieve individually. This milestone creates those passages and their citations. Embeddings, similarity ranking and answer generation come later.

To follow along, open a saved snapshot, select a Python file and locate **Chunk explorer** above the source. Choose a chunk, read its preview and press **Show lines**. Then select **Fixed windows**. Watch which neighboring definitions now share the preview.

## 2. Follow one file by hand

~~~python
import os
class Reader:
    @staticmethod
    def load():
        def decode(): return "ok"
        return decode()
~~~

The ingestion engine supplies the saved string. Milestone 03 parsed Python into an abstract syntax tree (AST), a tree of language constructs. Its report already knows definition names and line ranges. Reusing these facts keeps chunk navigation consistent with the existing symbol viewer. The splitter never imports or runs the submitted Python.

| Lines | Owner | Reason |
| --- | --- | --- |
| 1 | module | Import outside every definition |
| 2 | Reader | Class header before the method |
| 3–4 | Reader.load | Decorator belongs with its method |
| 5 | Reader.load.decode | Nested function takes ownership |
| 6 | Reader.load | Execution returns to the surrounding scope in the source listing |

The fixed strategy fits all six lines into one window. The structural strategy produces five passages. The two load passages have the same name. Use the ordinal to distinguish them. A passage can be a fragment and need surrounding context to make sense.

## 3. Turn line ranges into slices

Read [chunking.py](../../backend/app/ai/chunking.py) from split() back to its helpers.

1. Build a list containing zero and the offset after each line break. Windows CRLF counts as one break. Python string offsets count Unicode code points. Byte positions and JavaScript UTF-16 indices may differ.
2. Convert a 1-based inclusive symbol range to a half-open interval. For the string "a\\nb", line starts are [0, 2]. Line one uses source[0:2], including the newline. Line two ends at len(source).
3. regions() sorts definitions by starting position, putting the widest first on ties. A stack starts with the module. Push when entering a definition, pop finished scopes before entering a sibling. Emit any intervening characters under the current owner. Finally drain the stack. A cursor prevents repeated parent text.
4. If Python parsing failed or a report is missing, use fallback text windows. For Markdown, recognize hash headings and skip heading-like comments inside common triple-backtick or tilde fences. Other files use text windows. This heuristic is intentionally narrower than a full Markdown parser.
5. Fixed mode bypasses the ownership step. Both modes use the same tokenizer and limits, making the baseline useful for later experiments.

## 4. Fit passages into a token budget

A token is a vocabulary unit. A word might need several units and a unit can represent only part of a Unicode character. tiktoken uses cl100k_base locally. The first setup downloads vocabulary data into the ignored .local/tokenizers directory unless TIKTOKEN_CACHE_DIR overrides it. No API key is required. encode_ordinary treats special-looking strings inside code as ordinary source.

windows() examines up to 4,096 characters per iteration to bound work on a very long line. When the candidate exceeds 384 tokens, decode the first 384 tokens as bytes and discard an incomplete trailing UTF-8 sequence from the candidate. The original string remains intact. The next window still covers those characters. Highly compressible text can hit the character guard before the token ceiling.

For structural windows that need another part, search the latter portion for a paragraph boundary, then a newline, then a space. If no separator fits, cut at the character boundary. Recount the exact substring because tokenization can change at a new boundary. Shorten until within budget. A window must advance beyond the previous endpoint.

Reuse up to 32 tokens from the end as context for the next part within the same region. Recheck the suffix independently. No overlap crosses between owners. The overlap is already included in the chunk count. For example, a 384-token passage followed by a passage with 32 repeated tokens spends some capacity preserving continuity. These are initial engineering choices. Measure the final embedding input again after adding any path or signature and selecting its model.

## 5. Understand every returned field

| Field | Interpretation |
| --- | --- |
| run_id, position, path | Saved analysis, zero-based file number and readable path |
| strategy, version | structure or fixed, with policy version v1 |
| encoding, limit, max_overlap | Token vocabulary and the two ceilings |
| complete | Empty source or stored results available. Coverage is verified separately by tests |
| items[].ordinal | Zero-based order within that file, strategy and version |
| begin, stop | Exact Python slice, including begin and excluding stop |
| start, end | Human-readable inclusive line range via binary search on line starts |
| kind, qualified | Region type and optional scoped name or section title |
| part | One-based window within a contiguous region, restarting when the owner resumes |
| tokens, overlap | Actual passage count and repeated prefix count |
| blank | Whitespace-only passage retained for reconstruction. Skip these when embedding |
| content | Text sliced on read. Highlighting shows whole lines, even for a partial line |

## 6. Save and retrieve

[Snapshot saving](../../backend/app/database/snapshots.py) runs in a worker thread. After inserting the file rows, SQLAlchemy flushes them so the foreign keys can resolve. [store()](../../backend/app/database/chunks.py) enumerates both strategies and inserts metadata into PostgreSQL in the same transaction. A failed save rolls back the snapshot. This adds CPU work inside the transaction. Larger repositories may benefit from preprocessing before writing.

Alembic migration 0002 creates code_chunks and grants the application role read and insert access. The primary key combines strategy, version, analysis, file number and ordinal. Replaying the backfill ignores duplicate keys. Change VERSION when changing boundaries, because conflicts preserve the original rows. Deleting a parent file cascades to its spans. Old snapshots can be processed one file per transaction using their saved reports without fetching GitHub again.

The API validates strategy, reads rows ordered by ordinal and slices the stored file once per result. Try this from PowerShell after starting the API and saving a snapshot.

~~~powershell
$base = 'http://127.0.0.1:8000/api/v1'
$id = (Invoke-RestMethod "$base/repositories").items[0].analysis_id
$result = Invoke-RestMethod "$base/analysis/$id/files/0/chunks?strategy=structure"
$result.items | Select-Object ordinal, qualified, start, end, tokens, overlap
~~~

Choose a ready analysis containing files. A missing file gives 404, an active run or pending backfill gives 409, an invalid strategy gives 422 and database access errors give 503. Empty files return an empty list. The endpoint returns all chunks for one file, so highly fragmented files can have large responses.

## 7. Trace the interface

Next.js forwards the request to FastAPI. Importer passes the run and file ID to [ChunkExplorer](../../frontend/components/ChunkExplorer.tsx). React uses an effect to fetch on selection changes. AbortController cancels obsolete requests. The dropdown and Previous/Next buttons change the selected array index locally. Show lines passes the span to Structure, which scrolls and highlights the original source. The preview uses server-sliced text to avoid cross-language offset conversion.

## 8. Verify and defend the design

Run the README setup and checks. For just this lesson, run the following from backend with the test migration applied.

~~~powershell
.\\.venv\\Scripts\\python.exe -m pytest tests/test_chunking.py -q
~~~

[The tests](../../backend/tests/test_chunking.py) walk each passage with a cursor. Its beginning must be at or before the cursor and its end strictly beyond it. The last cursor must equal the string length. This proves coverage even with overlap. Reconstruct by appending source[cursor:stop] at each step. Recount every slice and repeated prefix independently. Other cases exercise nesting, invalid Python, fenced headings, emojis, CRLF, empty input, long lines, API validation and repeated database writes.

On a local 24-file snapshot, structure produced 127 passages with a maximum of 383 tokens. Fixed produced 48 with a maximum of 384. In backend/app/main.py the comparison was six versus one. These numbers include whitespace and depend on the revision.

**Which strategy wins?** Counts alone cannot answer that. Label questions with expected files and lines. Hold the embedding model and retrieval budget constant, compare how often a top-five result covers the expected evidence, and record latency and total indexed tokens. Tiny structural fragments may need parent context.

**Why avoid a general RAG framework here?** The saved AST already supplies precise ranges. Direct slicing makes coverage, token counts and citations independently testable. A later retriever can consume the same records.

**What can go wrong?** A missing tokenizer cache requires network access on first use. Run the setup command before importing. A parse error reduces structural precision. A dynamic import or runtime relationship cannot be inferred from chunk boundaries. The browser highlights full lines, so use content for the precise fragment.
