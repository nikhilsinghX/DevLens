"""Rebuild a labeled, pinned DevLens corpus without touching either database."""

import argparse
import json
import subprocess
from pathlib import Path
from time import perf_counter

import numpy as np

from app.ai import rag
from app.ai.chunking import split
from app.ai.embeddings import MODEL, embed
from app.ai.hybrid import hybrid
from app.analyzers.structure import analyze

REV = "93bcea9b0408b1622935cd092c62162561c862b9"
ROOT = Path(__file__).resolve().parents[1]
# A label names one canonical file and an anchor line within the expected passage.
CASES = [
    (
        "How does is_main_guard recognize the Python entry point?",
        "analyzers/structure.py",
        38,
    ),
    ("How does skip_reason exclude repository entries?", "services/ingestion.py", 50),
    ("What does graph_inputs read from PostgreSQL?", "database/snapshots.py", 171),
    ("What does module_index do?", "analyzers/dependencies.py", 15),
    ("Where does analyze_snapshot aggregate metrics?", "services/analysis.py", 32),
    ("How does build_graph construct dependencies?", "analyzers/dependencies.py", 79),
    ("Where is the PageRank damping factor defined?", "analyzers/dependencies.py", 63),
    (
        "How are model files checked against their SHA256 digests?",
        "ai/embeddings.py",
        24,
    ),
    (
        "Where are token vectors normalized into unit length embeddings?",
        "ai/embeddings.py",
        54,
    ),
    ("How are numbered citations checked for invalid IDs?", "ai/rag.py", 94),
    ("Where is the prompt token budget enforced?", "ai/rag.py", 80),
    ("Where are long passages divided with overlapping tokens?", "ai/chunking.py", 93),
    ("How do I make strawberry sorbet?", None, None),
    ("What are the lunar landing coordinates of Apollo 11?", None, None),
    ("How does the repository process Stripe refunds?", None, None),
    ("What does module_path do with __init__.py?", "analyzers/dependencies.py", 10),
    (
        "Which encoding method handles literal special tokens in tokens()?",
        "ai/chunking.py",
        28,
    ),
]


# Frozen separately from the legacy questions. Never tune retrieval on these.
HOLDOUT = [
    ("What value does model pass to n_gpu_layers?", "ai/rag.py", 57, "0"),
    ("What temperature does answer pass to create_completion?", "ai/rag.py", 143, "0"),
    (
        "Which encoding does ingest use to decode data?",
        "services/ingestion.py",
        152,
        "utf-8-sig",
    ),
    (
        "What timeout does execute pass to asyncio.timeout?",
        "services/ingestion.py",
        183,
        "300",
    ),
    ("Which SMTP host sends password reset emails?", None, None, None),
    ("Which Redis port stores shopping carts?", None, None, None),
]


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT).decode("utf-8-sig")


def corpus():
    paths = git("ls-tree", "-r", "--name-only", REV, "backend/app").splitlines()
    items = []
    for i, path in enumerate(paths):
        if not path.endswith(".py"):
            continue
        source = git("show", f"{REV}:{path}")
        for ordinal, d in enumerate(split(path, source, analyze(source), "structure")):
            if not d["blank"]:
                items.append(
                    dict(
                        d,
                        position=i,
                        ordinal=ordinal,
                        path=path,
                        content=source[d["begin"] : d["stop"]],
                    )
                )
    return items


def first(items, path, line):
    return next(
        (
            i
            for i, x in enumerate(items, 1)
            if x["path"] == path and x["start"] <= line <= x["end"]
        ),
        None,
    )


def metrics(ranks):
    return {
        "hit@1": sum(r == 1 for r in ranks) / len(ranks),
        "hit@5": sum(bool(r and r <= 5) for r in ranks) / len(ranks),
        "mrr@5": sum(1 / r for r in ranks if r and r <= 5) / len(ranks),
    }


def portfolio_report(rows, passages):
    retrieval = [r for r in rows if r["split"] == "retrieval"]
    held = [r for r in rows if r["split"] == "holdout"]
    summary = {}
    for mode in ("semantic", "hybrid"):
        ranks = [r[mode] for r in retrieval]
        summary[mode] = metrics(ranks)
        summary[mode]["mrr"] = sum(1 / r for r in ranks if r) / len(ranks)
    return {
        "revision": REV,
        "model": MODEL,
        "generator": rag.weights("1.5b").name,
        "passages": passages,
        "retrieval": retrieval,
        "holdout": held,
        "summary": summary,
    }


def run(generate=False, portfolio=False):
    generate = generate or portfolio
    items = corpus()
    texts = [f"{x['path']} {x['qualified'] or ''}\n{x['content']}" for x in items]
    matrix = np.vstack([embed(texts[i : i + 32]) for i in range(0, len(items), 32)])
    rows = []
    cases = CASES[:12] + [case[:3] for case in HOLDOUT] if portfolio else CASES
    for index, (query, file, line) in enumerate(cases):
        path = "backend/app/" + file if file else None
        if path and not first(items, path, line):
            raise ValueError(f"Missing label {path} {line}")
        scores = matrix @ embed([query])[0]
        dense = sorted(
            [dict(item, score=float(v)) for item, v in zip(items, scores, strict=True)],
            key=lambda x: -x["score"],
        )
        combined = hybrid(query, dense)
        row = {
            "split": "extra" if index >= 15 else "original",
            "question": query,
            "path": path,
            "line": line,
        }
        if portfolio:
            row["split"] = "holdout" if index >= 12 else "retrieval"
        for name, hits in (("semantic", dense), ("hybrid", combined)):
            ranked = rag.rank(query, hits[:8])
            row[name] = (
                first(hits if portfolio else hits[:5], path, line) if path else None
            )
            row[name + "_gate"] = bool(ranked)
            row[name + "_context"] = first(ranked[:3], path, line) if path else None
        if generate and (
            index >= 12 if portfolio else index in (0, 6, 9, 12, 13, 14, 15, 16)
        ):
            start = perf_counter()
            result = rag.answer(query, combined[:8], size="1.5b" if portfolio else None)
            row.update(
                status=result["status"],
                reason=result.get("reason"),
                attempts=result.get("attempts", 0),
                answer=result["answer"],
                cited=[(x["path"], x["start"], x["end"]) for x in result["sources"]],
                anchor_cited=bool(first(result["sources"], path, line))
                if path
                else None,
                seconds=round(perf_counter() - start, 2),
            )
            if portfolio:
                row.pop("seconds")
                row["expected"] = HOLDOUT[index - 12][3]
        rows.append(row)
        print(index + 1, row.get("status", ""), flush=True)
    if portfolio:
        return portfolio_report(rows, len(items))
    positives = [r for r in rows[:15] if r["path"]]
    summary = {
        mode: metrics([r[mode] for r in positives]) for mode in ("semantic", "hybrid")
    }
    for mode, values in summary.items():
        values["candidate_hit@3"] = sum(
            bool(r[mode + "_context"]) for r in positives
        ) / len(positives)
        values["negative_gate_rejections"] = sum(
            not r[mode + "_gate"] for r in rows if not r["path"]
        )
    return {
        "revision": REV,
        "model": MODEL,
        "generator": rag.NAME if generate else None,
        "passages": len(items),
        "summary": summary,
        "cases": rows,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--portfolio", action="store_true")
    parser.add_argument("--generate", action="store_true")
    parser.add_argument(
        "--output", type=Path, default=ROOT / ".local" / "evaluation.json"
    )
    args = parser.parse_args()
    report = run(args.generate, args.portfolio)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(report["summary"])
