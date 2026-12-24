# Milestone 10 · Generation reliability and repository conversations

## 1. Trace a conversation

Open a ready snapshot and ask about an actual function, for example “How does describe parse Python code?” on an early DevLens snapshot. Expand View evidence, then select **Ask about this passage**. The banner names the exact file and lines. Ask “What does it return?” Choose **Use whole snapshot** before submitting to cancel the focus. A completed turn resets the next question to repository-wide search.

[AskRepository.tsx](../../frontend/components/AskRepository.tsx) keeps the eight newest turns in localStorage under a versioned key containing the analysis ID. It saves questions, responses and their cited excerpts in plain text in this browser profile. It loads them when you reopen the snapshot. Clear history removes that snapshot's browser key. It does not remove the imported repository or embeddings. Storage is origin-specific, so localhost and 127.0.0.1 can have different histories. If storage is blocked or full, the UI warns that changes may remain in memory only. Avoid sensitive input on shared computers.

The conversation uses explicit references. You can branch from an older citation. Each follow-up sends one previous question and one passage reference. It does not send the full transcript or treat past generated claims as facts. This bounds prompt size and avoids accumulating a previous mistake. Questions requiring several files should use whole-snapshot mode.

## 2. Follow the request through FastAPI

The endpoint remains POST /api/v1/analysis/{key}/ask. A plain JSON query uses the Milestone 09 hybrid search. It retrieves up to eight candidates, performs relevance filtering and reranking and packs up to three passages. Incomplete indexing still returns progress. To follow up, use the following request shape with the actual analysis ID and zero-based position and ordinal from a returned source.

~~~json
{
  "query": "What does it return?",
  "focus": {
    "run_id": "same-analysis-id-as-the-URL",
    "position": 12,
    "ordinal": 2,
    "previous": "How is this function implemented?"
  }
}
~~~

[repositories.py](../../backend/app/api/v1/repositories.py) validates both questions at 1–500 characters each. A different run ID returns 409, an absent or blank chunk returns 404 and extra fields such as client-supplied content inside focus return 422. The server loads structural chunks from PostgreSQL using the URL's analysis ID and the selected file position. It finds the saved ordinal and reconstructs source from the stored file. Focused requests skip similarity filtering because the user picked that passage. This permits “What does it return?” even when the pronoun alone would score poorly. The model can still abstain.

## 3. Change how tokens are generated

In Milestone 09 the model wrote prose and was asked to include reference markers. The earlier PageRank answer failed citation validation twice. The new [structured decoder](../../backend/app/ai/structured.py) separates prose and references. A typical intermediate model output looks like this.

~~~json
{"answer":"The function sets alpha to 0.85.","sources":[1]}
~~~

[rag.py](../../backend/app/ai/rag.py) serializes retrieved passages with one-based IDs, escapes role delimiters and tells Qwen that repository text is untrusted. The prompt requests a complete sentence under 35 words. This length is a prompt preference. The hard generation ceiling is 180 tokens and the context budget is 2,048, including an eight-token margin. The same model lock protects inference.

grammar(count) creates a llama.cpp grammar for the actual number of packed passages. At each decoding step the runtime restricts possible next tokens to continuations of the schema. The grammar permits an answer string followed by an array of zero to three IDs. With only one passage the only numeric ID is 1. Empty references allow the UNKNOWN response. A three-entry cache reuses the grammar for each context size. The restricted string syntax excludes double quotes, backslashes and control characters, so this assistant is intended for short explanations rather than arbitrary code transcription.

## 4. Check the response independently

decode() parses JSON, checks the field names and types and rejects empty prose, one-word responses, numeric-only fragments, unpaired backticks and embedded numeric reference markers. UNKNOWN produces a deliberate abstention. Source IDs must be real integers in range. Python treats booleans as integer subclasses, so the test explicitly excludes them. Duplicate references collapse in first-use order.

The server joins only cited paths and text. It compares ordinary decimal literals in the answer against those in the cited material. It also checks simple backtick-quoted identifiers, such as a variable or function name. For example, an answer claiming 0.95 when the only cited value is 0.85 is rejected. The server constructs the final visible markers and clickable source records itself.

These are limited consistency checks. A number could occur in unrelated code in the same source. Scientific notation, complex expressions and many unquoted names are outside these checks. An explanation can reverse a comparison or misdescribe a return value while citing the right file. Read the actual passage. The two-word check also rejects some valid terse answers.

With several passages, a malformed, truncated or unsupported response can get one retry using only the strongest passage. An explicit abstention stops immediately. One-passage follow-ups have no smaller context to retry. The UI explains the failure and keeps the previous turns available. The model has no tools or code execution access.

## 5. Reproduce the comparison

Use the project README setup, including Git history, Python 3.13 on Windows x64, MiniLM and the token counter. Run the following from backend in PowerShell. The first command selects the default 1.5B model. The optional comparison downloads an additional 491 MB into .local/rag. Each file is checked against its pinned SHA-256 digest. Only the setup command downloads generation weights.

~~~powershell
$env:DEVLENS_MODEL = "1.5b"
.\.venv\Scripts\python.exe -m app.ai.rag
.\.venv\Scripts\python.exe evaluate.py --generate --output ../.local/large.json
$env:DEVLENS_MODEL = "0.5b"
.\.venv\Scripts\python.exe -m app.ai.rag
.\.venv\Scripts\python.exe evaluate.py --generate --output ../.local/small.json
$env:DEVLENS_MODEL = "1.5b"
.\.venv\Scripts\python.exe -m pytest -q
~~~

The process reads the model choice at import time. Restart the API after changing it. The default remains the 1.5B Q4_K_M model. The [larger model](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/tree/f86cb2c1fa58255f8052cc32aeede1b7482d4361) and [smaller model](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF/tree/ebb2015119c907b064c512bf053e945850b5875f) use the same CPU runtime and prompt. No model weights or chat histories are committed.

[evaluate.py](../../backend/evaluate.py) rebuilds 116 passages from Git revision 93bcea9. The existing summary uses the original 12 positive questions and three negatives. The live generation path checks three original positives and all negatives plus two extra positive questions about module_path and tokens. The extra rows are separate from the original retrieval metrics. The negatives are rejected by the shared gate before model inference. The first positive includes loading time. CPU contention and retry counts affect timing. This is a small development comparison on one repository, with no claim of statistical significance.

## 6. Read the results

Compare [the 1.5B run](10-large.json), [the 0.5B run](10-small.json) and [Milestone 09](09-evaluation.json). The following review checks statements against the actual pinned source, independently of whether the expected anchor was cited.

| Question | 1.5B | 0.5B | Source review |
| --- | --- | --- | --- |
| Python main guard | Hit the output ceiling twice | Cited the expected function | The smaller response omits the essential __name__ and __main__ operand checks and reversal handling. |
| PageRank damping | Cited ranks and alpha = 0.85 | Cited ranks without the value | Both point to the correct location. The larger model also gives the correct value. |
| Invalid citation IDs | Rejected by citation checks | Cited validate | The smaller answer incorrectly treats repeated IDs as invalid. The pinned implementation deduplicates them and checks bounds. |
| module_path | Cited the function | Cited the function | The larger model calls the result a list, but PurePosixPath.parts and its slice are tuples. The smaller model misses the removal of the initializer component. |
| Special tokens | Output ceiling | Format rejection | The source uses encode_ordinary. Neither response passed. |
| Three negatives | All rejected | All rejected | No generation was needed for any of these. |

The 1.5B run cited the intended passage on 1/3 original and 1/2 extra positives. The 0.5B run did so on 3/3 original and 1/2 extra positives. The original Milestone 09 run had 1/3 original anchor hits. The larger model recovered PageRank and lost the main-guard answer. The results do not establish an overall quality increase. We retained the existing 1.5B default because citation counts alone give little reason to switch. Both reports include imperfect explanations for review.

During development, a numeric fragment and an incomplete backtick span passed initial ID checks. The final version checks those cases explicitly. Test controlled failures with tests/test_assistant.py, tests/test_rag.py and tests/test_hybrid.py. Browser verification included an initial question, a focused follow-up, reopening the snapshot after reload, and clearing the isolated browser history. For a larger study, use independent repositories and score every factual claim separately from the reference location.
