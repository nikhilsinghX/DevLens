"""Index missing chunks incrementally and rank a single snapshot by cosine."""

import os
from hashlib import sha256
from threading import Lock

import numpy as np
from sqlalchemy import and_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.ai.chunking import VERSION
from app.ai.embeddings import MODEL, embed
from app.ai.hybrid import explain, hybrid
from app.database import snapshots
from app.models.snapshot import Chunk, Embedding, File, Run

worker = Lock()
_vectors = {}


def query_vector(key, query):
    """Called under worker lock. Keep at most 64 vectors, no raw questions."""
    if os.getenv("DEVLENS_QUERY_CACHE", "on") != "on":
        return embed([query])[0]
    token = (key, MODEL, sha256(query.encode()).digest())
    if token in _vectors:
        vector = _vectors.pop(token)
    else:
        vector = embed([query])[0]
        if len(_vectors) >= 64:
            del _vectors[next(iter(_vectors))]
    _vectors[token] = vector
    return vector


def scope(table, key):
    return and_(
        table.run_id == key, table.strategy == "structure", table.version == VERSION
    )


def search(key, query, limit, mode="semantic"):
    with worker, Session(snapshots.engine()) as db:
        state = db.scalar(select(Run.status).where(Run.id == key))
        if state != "ready":
            return state, None
        existing = set(
            db.execute(
                select(Embedding.position, Embedding.ordinal).where(
                    scope(Embedding, key), Embedding.model == MODEL
                )
            )
        )
        chunks = {
            (c.position, c.ordinal): c.details
            for c in db.scalars(
                select(Chunk)
                .where(scope(Chunk, key))
                .order_by(Chunk.position, Chunk.ordinal)
            )
            if not c.details["blank"]
        }
        missing = [pair for pair in chunks if pair not in existing]
        batch = missing[:32]
        files = {}

        def passage(pair):
            pos, _ = pair
            if pos not in files:
                files[pos] = db.get(File, (key, pos))
            file = files[pos]
            d = chunks[pair]
            return file.path, file.source[d["begin"] : d["stop"]]

        if batch:
            texts = []
            for pair in batch:
                path, content = passage(pair)
                label = chunks[pair]["qualified"] or ""
                texts.append(f"{path} {label}\n{content}")
            db.commit()
            vectors = embed(texts)
            rows = [
                {
                    "run_id": key,
                    "strategy": "structure",
                    "version": VERSION,
                    "model": MODEL,
                    "position": pos,
                    "ordinal": n,
                    "vector": vector.tolist(),
                }
                for (pos, n), vector in zip(batch, vectors, strict=True)
            ]
            db.execute(insert(Embedding).on_conflict_do_nothing(), rows)
            db.commit()
        remaining = len(missing) - len(batch)
        result = {
            "model": MODEL,
            "total": len(chunks),
            "remaining": remaining,
            "items": [],
        }
        if remaining or not chunks:
            return state, result
        target = query_vector(key, query)
        scores = []
        stmt = select(Embedding).where(scope(Embedding, key), Embedding.model == MODEL)
        for group in db.scalars(stmt.execution_options(yield_per=256)).partitions():
            matrix = np.asarray([r.vector for r in group], dtype=np.float32)
            scores.extend(
                (float(score), (r.position, r.ordinal))
                for score, r in zip(matrix @ target, group, strict=True)
            )
        for score, pair in sorted(scores, key=lambda entry: (-entry[0], entry[1]))[
            : limit if mode == "semantic" else None
        ]:
            path, content = passage(pair)
            d = chunks[pair]
            result["items"].append(
                {
                    "position": pair[0],
                    "ordinal": pair[1],
                    "path": path,
                    "start": d["start"],
                    "end": d["end"],
                    "qualified": d["qualified"],
                    "content": content,
                    "score": score,
                }
            )
        if mode == "hybrid":
            result["items"] = [
                explain(h) for h in hybrid(query, result["items"])[:limit]
            ]
        return state, result
