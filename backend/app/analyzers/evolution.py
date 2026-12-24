"""Compare imported scope by stable path, never by a snapshot-local file ID."""

from collections import Counter, defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analyzers.dependencies import build_graph
from app.database import snapshots
from app.models.snapshot import File, ImportRecord, Metric, Run, Symbol


def measures(values):
    definitions = sum(values.get(k, 0) for k in ("classes", "functions", "methods"))
    return {
        **values,
        "definitions": definitions,
        "coverage": 100 * values["documented"] / definitions
        if definitions and "documented" in values
        else None,
    }


def timeline(key):
    with Session(snapshots.engine()) as db:
        current = db.get(Run, key)
        if not current:
            return None
        rows = db.execute(
            select(Run.id, Run.revision, Run.created_at, Metric.name, Metric.value)
            .outerjoin(Metric, Metric.run_id == Run.id)
            .where(Run.repository == current.repository, Run.status == "ready")
            .order_by(Run.created_at, Run.id)
        )
        points = {}
        for rid, commit, date, name, value in rows:
            point = points.setdefault(
                rid, {"id": rid, "commit": commit, "date": date, "metrics": {}}
            )
            if name:
                point["metrics"][name] = value
        for point in points.values():
            point["metrics"] = measures(point["metrics"])
        return {"repository": current.repository, "points": list(points.values())}


def load(db, run):
    key = run.id
    files = {f.path: f for f in db.scalars(select(File).where(File.run_id == key))}
    paths = {f.position: path for path, f in files.items()}
    rows = [(f.position, f.path, f.details) for f in files.values()]
    imports = db.execute(
        select(ImportRecord.position, ImportRecord.details).where(
            ImportRecord.run_id == key
        )
    ).all()
    graph = build_graph(rows, imports)
    edges = {(paths[e["source"]], paths[e["target"]]) for e in graph["edges"]}
    cycles = {tuple(sorted(paths[i] for i in group)) for group in graph["cycles"]}
    symbols = defaultdict(list)
    for pos, d in db.execute(
        select(Symbol.position, Symbol.details).where(Symbol.run_id == key)
    ):
        if d.get("qualified") and "complexity" in d:
            symbols[paths[pos], d["qualified"], d["kind"]].append(d["complexity"])
    metrics = measures(
        dict(
            db.execute(
                select(Metric.name, Metric.value).where(Metric.run_id == key)
            ).all()
        )
    )
    skipped = {s["path"] for s in run.details.get("skipped", [])}
    metrics.update(
        files=len(files),
        lines=sum(f.details.get("lines", 0) for f in files.values()),
        edges=len(edges),
        cycles=len(cycles),
        skipped=len(skipped),
    )
    return {
        "files": files,
        "edges": edges,
        "cycles": cycles,
        "symbols": symbols,
        "skipped": skipped,
        "incoming": Counter(b for _, b in edges),
        "outgoing": Counter(a for a, _ in edges),
        "snapshot": {
            "id": key,
            "commit": run.revision,
            "date": run.created_at,
            "metrics": metrics,
        },
    }


def difference(a, b):
    return {"added": sorted(b - a), "removed": sorted(a - b)}


def classify(path, left, right, a, b):
    if left is None:
        return "scope" if path in a["skipped"] else "added"
    if right is None:
        return "scope" if path in b["skipped"] else "removed"
    old, new = left.details.get("sha"), right.details.get("sha")
    same = old == new if old and new else left.source == right.source
    return "unchanged" if same else "modified"


def compare(base, target):
    with Session(snapshots.engine()) as db:
        left, right = db.get(Run, base), db.get(Run, target)
        if left is None or right is None:
            return None
        if left.status != "ready" or right.status != "ready":
            return "pending"
        if base == target or left.repository != right.repository:
            return "invalid"
        a, b = load(db, left), load(db, right)
        files = []
        for path in sorted(a["files"].keys() | b["files"].keys()):
            old, new = a["files"].get(path), b["files"].get(path)
            files.append(
                {
                    "path": path,
                    "status": classify(path, old, new, a, b),
                    "before": old.details.get("lines") if old else None,
                    "after": new.details.get("lines") if new else None,
                    "incoming": [a["incoming"][path], b["incoming"][path]],
                    "outgoing": [a["outgoing"][path], b["outgoing"][path]],
                }
            )
        changes = []
        ambiguous = 0
        for key in sorted(a["symbols"].keys() & b["symbols"].keys()):
            x, y = a["symbols"][key], b["symbols"][key]
            if len(x) != 1 or len(y) != 1:
                ambiguous += 1
            elif x != y:
                changes.append(
                    {
                        "path": key[0],
                        "name": key[1],
                        "kind": key[2],
                        "before": x[0],
                        "after": y[0],
                        "delta": y[0] - x[0],
                    }
                )
        return {
            "repository": left.repository,
            "base": a["snapshot"],
            "target": b["snapshot"],
            "counts": Counter(f["status"] for f in files),
            "files": files,
            "complexity": sorted(changes, key=lambda x: -x["delta"]),
            "ambiguous": ambiguous,
            "edges": difference(a["edges"], b["edges"]),
            "cycles": difference(a["cycles"], b["cycles"]),
        }
