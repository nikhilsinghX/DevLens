"""Persist source coordinates. Only materialize text when reading a file."""

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.ai.chunking import ENCODING, LIMIT, OVERLAP, STRATEGIES, VERSION, split
from app.models.snapshot import Chunk, File


def store(db, key, index, path, source, report):
    rows = [
        {
            "run_id": key,
            "position": index,
            "strategy": strategy,
            "version": VERSION,
            "ordinal": n,
            "details": item,
        }
        for strategy in STRATEGIES
        for n, item in enumerate(split(path, source, report, strategy))
    ]
    if rows:
        db.execute(insert(Chunk).on_conflict_do_nothing(), rows)


def read(engine, key, index, strategy):
    with Session(engine) as db:
        file = db.get(File, (key, index))
        if file is None:
            return None
        source = file.source
        query = (
            select(Chunk)
            .where(
                Chunk.run_id == key,
                Chunk.position == index,
                Chunk.strategy == strategy,
                Chunk.version == VERSION,
            )
            .order_by(Chunk.ordinal)
        )
        items = []
        for row in db.scalars(query):
            d = row.details
            items.append(
                dict(d, ordinal=row.ordinal, content=source[d["begin"] : d["stop"]])
            )
        return {
            "path": file.path,
            "run_id": key,
            "position": index,
            "version": VERSION,
            "strategy": strategy,
            "encoding": ENCODING,
            "limit": LIMIT,
            "max_overlap": OVERLAP,
            "items": items,
            "complete": bool(items) or not source,
        }


def backfill():
    from app.database import snapshots

    engine = snapshots.engine()
    with Session(engine) as db:
        files = db.execute(select(File.run_id, File.position, File.path)).all()
    for key, index, path in files:
        data = snapshots.source(key, index, True)
        if data:
            with Session(engine) as db, db.begin():
                store(db, key, index, path, data["source"], data["report"])
    return len(files)


if __name__ == "__main__":
    print("Files processed:", backfill())
