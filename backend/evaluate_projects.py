"""Offline cross-project retrieval and source-literal evaluation on locked dependencies."""

from importlib.metadata import version
from importlib.util import find_spec
from pathlib import Path

import numpy as np

from app.ai import evidence
from app.ai.chunking import split
from app.ai.embeddings import embed
from app.ai.facts import lookup
from app.ai.hybrid import hybrid
from app.analyzers.structure import analyze

PROJECTS = {
    "httpx": (
        "0.29.0",
        [
            ("_config.py", 248, "DEFAULT_MAX_REDIRECTS", 20),
            ("_urlparse.py", 29, "MAX_URL_LENGTH", 65536),
        ],
    ),
    "uvicorn": (
        "0.58.0",
        [
            ("config.py", 81, "STARTUP_FAILURE", 3),
            ("logging.py", 11, "TRACE_LOG_LEVEL", 5),
        ],
    ),
    "starlette": (
        "1.11.2",
        [
            ("status.py", 123, "HTTP_404_NOT_FOUND", 404),
            ("status.py", 151, "HTTP_503_SERVICE_UNAVAILABLE", 503),
        ],
    ),
}


def suite(project, cases):
    root = Path(find_spec(project).origin).parent
    passages = []
    for i, name in enumerate(sorted({x[0] for x in cases} | {"__init__.py"})):
        text = (root / name).read_text(encoding="utf8")
        for n, chunk in enumerate(split(name, text, analyze(text), "structure")):
            if not chunk["blank"]:
                passages.append(
                    dict(
                        chunk,
                        path=name,
                        position=i,
                        ordinal=n,
                        content=text[chunk["begin"] : chunk["stop"]],
                    )
                )
    inputs = [f"{h['path']} {h['qualified'] or ''}\n{h['content']}" for h in passages]
    vectors = np.vstack([embed(inputs[i : i + 16]) for i in range(0, len(inputs), 16)])
    correct = top = 0
    for path, line, name, value in [*cases, (None, None, "MISSING_TEST_LIMIT", None)]:
        q = f"What value is {name} set to?"
        scores = vectors @ embed([q])[0]
        hits = hybrid(
            q, [dict(h, score=float(s)) for h, s in zip(passages, scores, strict=True)]
        )[:8]
        answer = lookup(q, hits)
        if path is None:
            if answer is not None:
                raise ValueError("Unrelated literal returned")
            continue

        def matches(h, path=path, line=line):
            return h["path"] == path and h["start"] <= line <= h["end"]

        if not any(matches(h) for h in passages):
            raise ValueError(f"Missing anchor {name}")
        top += int(matches(hits[0]))
        if (
            answer
            and answer["status"] == "answered"
            and f"`{value}`" in answer["answer"]
            and matches(answer["sources"][0])
            and evidence.supported(answer["answer"], answer["sources"])
        ):
            correct += 1
    return top, correct


if __name__ == "__main__":
    for name, (expected, cases) in PROJECTS.items():
        if version(name) != expected:
            raise SystemExit("Dependency changed. Check labels before running.")
        first, correct = suite(name, cases)
        print(
            name,
            "top1",
            first,
            "verified",
            correct,
            "of",
            len(cases),
            "absent literal skipped",
            flush=True,
        )
