"""Store one completed run atomically. Keep heavy source and reports off list queries."""

from functools import lru_cache

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.database.chunks import store
from app.database.connection import connect
from app.models.snapshot import File, ImportRecord, Metric, Repository, Run, Symbol


@lru_cache(maxsize=1)
def engine():
    return connect()


def health():
    with Session(engine()) as db:
        db.execute(select(Run.id).limit(1))
        vector = db.scalar(
            text(
                "SELECT EXISTS (SELECT FROM pg_available_extensions WHERE name='vector')"
            )
        )
        enabled = db.scalar(
            text("SELECT EXISTS (SELECT FROM pg_extension WHERE extname='vector')")
        )
        return {
            "storage": "postgresql",
            "vector_available": vector,
            "vector_enabled": enabled,
        }


def save(state, sources):
    key = state["analysis_id"]
    name = state["repository"].lower()
    details = {
        k: v
        for k, v in state.items()
        if k not in {"analysis_id", "files", "summary", "_reports", "status", "commit"}
    }
    with Session(engine()) as db, db.begin():
        db.execute(insert(Repository).values(name=name).on_conflict_do_nothing())
        db.add(
            Run(
                id=key,
                repository=name,
                revision=state.get("commit"),
                status=state["status"],
                details=details,
            )
        )
        db.flush()
        if state["status"] != "ready":
            return
        if len(sources) != len(state["files"]):
            raise ValueError("Incomplete snapshot")
        for metric, value in state.get("summary", {}).items():
            db.add(Metric(run_id=key, name=metric, value=value))
        for i, meta in enumerate(state["files"]):
            if meta["id"] != i:
                raise ValueError("Incorrect file index")
            report = state.get("_reports", {}).get(i)
            header = (
                None
                if report is None
                else {
                    k: v for k, v in report.items() if k not in ("symbols", "imports")
                }
            )
            db.add(
                File(
                    run_id=key,
                    position=i,
                    path=meta["path"],
                    source=sources[i],
                    details={k: v for k, v in meta.items() if k not in ("path", "id")},
                    report=header,
                )
            )
        db.flush()
        for i, source in enumerate(sources):
            store(
                db,
                key,
                i,
                state["files"][i]["path"],
                source,
                state.get("_reports", {}).get(i),
            )
        for i, report in state.get("_reports", {}).items():
            for field, model in (("symbols", Symbol), ("imports", ImportRecord)):
                rows = [
                    {"run_id": key, "position": i, "ordinal": n, "details": value}
                    for n, value in enumerate(report.get(field, []))
                ]
                if rows:
                    db.execute(insert(model), rows)


def history(limit, offset):
    with Session(engine()) as db:
        query = (
            select(Run.id, Run.repository, Run.revision, Run.status, Run.created_at)
            .order_by(Run.created_at.desc(), Run.id.desc())
            .offset(offset)
            .limit(limit + 1)
        )
        rows = db.execute(query).all()
        return {
            "items": [
                {
                    "analysis_id": r.id,
                    "repository": r.repository,
                    "commit": r.revision,
                    "status": r.status,
                    "created_at": r.created_at,
                }
                for r in rows[:limit]
            ],
            "more": len(rows) > limit,
        }


def status(key):
    with Session(engine()) as db:
        run = db.get(Run, key)
        if run is None:
            return None
        result = dict(run.details, analysis_id=key, status=run.status, files=[])
        if run.revision:
            result["commit"] = run.revision
        if run.status == "ready":
            result["summary"] = dict(
                db.execute(
                    select(Metric.name, Metric.value).where(Metric.run_id == key)
                ).all()
            )
            files = db.scalars(
                select(File).where(File.run_id == key).order_by(File.position)
            )
            result["files"] = [
                dict(f.details, id=f.position, path=f.path) for f in files
            ]
        return result


def source(key, index, structure):
    with Session(engine()) as db:
        file = db.get(File, (key, index))
        if file is None:
            return None
        result = {"source": file.source}
        if structure:
            report = file.report
            if report and report["status"] == "ok":
                for field, model in (("symbols", Symbol), ("imports", ImportRecord)):
                    query = (
                        select(model.details)
                        .where(model.run_id == key, model.position == index)
                        .order_by(model.ordinal)
                    )
                    report[field] = list(db.scalars(query))
            result["report"] = report
        return result


def graph_inputs(key, headers=False):
    """Only metadata and import declarations. Never load the source column."""
    with Session(engine()) as db:
        state = db.scalar(select(Run.status).where(Run.id == key))
        if state != "ready":
            return state, [], []
        files = db.execute(
            select(
                File.position,
                File.path,
                File.details,
                *([File.report] if headers else []),
            )
            .where(File.run_id == key)
            .order_by(File.position)
        ).all()
        imports = db.execute(
            select(ImportRecord.position, ImportRecord.details)
            .where(ImportRecord.run_id == key)
            .order_by(ImportRecord.position, ImportRecord.ordinal)
        ).all()
        return state, files, imports


def setup_inputs(key):
    with Session(engine()) as db:
        run = db.get(Run, key)
        if not run or run.status != "ready":
            return run.status if run else None, [], []
        rows = db.execute(
            select(File.path, File.source).where(File.run_id == key)
        ).all()
        return run.status, rows, run.details.get("skipped", [])
