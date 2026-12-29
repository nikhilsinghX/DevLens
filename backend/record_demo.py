"""Record the bundled Weekend walks example only. Run from backend with Node 24."""

import json
import subprocess

from app.ai import evidence, rag
from app.ai.chunking import split
from app.ai.embeddings import embed
from app.ai.hybrid import hybrid
from app.analyzers.structure import analyze


def record():
    script = (
        'import {demo} from "./web/example.ts";console.log(JSON.stringify(demo.files))'
    )
    files = json.loads(
        subprocess.check_output(
            ["node", "--input-type=module", "-e", script], cwd="../frontend"
        )
    )
    chunks = []
    for file in files:
        path, text = file["path"], file["text"]
        report = analyze(text) if path.endswith(".py") else None
        for ordinal, part in enumerate(split(path, text, report, "structure")):
            if not part["blank"]:
                chunks.append(
                    dict(
                        part,
                        path=path,
                        position=file["id"],
                        ordinal=ordinal,
                        content=text[part["begin"] : part["stop"]],
                    )
                )
    vectors = embed(
        [f"{c['path']} {c['qualified'] or ''}\n{c['content']}" for c in chunks]
    )
    for mode, query, question in [
        ("Hybrid", "trail", "What does trail() return?"),
        (
            "Semantic",
            "directions for a walk along the river",
            "Where does the river trail start?",
        ),
    ]:
        scores = vectors @ embed([query])[0]
        ranked = sorted(
            [dict(c, score=float(s)) for c, s in zip(chunks, scores, strict=True)],
            key=lambda c: c["score"],
            reverse=True,
        )
        hit = (hybrid(query, ranked) if mode == "Hybrid" else ranked)[0]
        assert evidence.related(question, hit, focused=True)
        answer = rag.answer(question, [hit], focused=True, size="1.5b")
        print(
            mode,
            query,
            hit["path"],
            hit["start"],
            hit["end"],
            hit.get("ranking", hit["score"]),
            hit["score"],
            hit.get("keyword_gain"),
            hit.get("symbol_gain"),
            hit.get("matched"),
            question,
            answer["answer"],
            answer.get("reason"),
            flush=True,
        )
        assert answer["status"] == "answered" and evidence.supported(
            answer["answer"], answer["sources"]
        )


if __name__ == "__main__":
    record()
