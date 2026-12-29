"""Evidence-first review of saved Python snapshots."""

from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analyzers.evolution import load
from app.analyzers.health import summarize
from app.database import snapshots
from app.models.snapshot import File, Run, Symbol

PRIORITIES = ("High", "Medium", "Low")
DECISIONS = 10
LENGTH = 60


def review(key, health=False):
    with Session(snapshots.engine()) as db:
        run = db.get(Run, key)
        if not run:
            return None
        if run.status != "ready":
            return "pending"
        data = load(db, run)
        files = data["files"]
        paths = {f.position: p for p, f in files.items()}
        findings = []

        def add(rule, priority, path, evidence, why, action, check, s=None, related=()):
            s = s or {}
            findings.append(
                {
                    "rule": rule,
                    "priority": priority,
                    "path": path,
                    "position": files[path].position,
                    "name": s.get("qualified"),
                    "start": s.get("definition"),
                    "end": s.get("end"),
                    "evidence": evidence,
                    "why": why,
                    "action": action,
                    "check": check,
                    "related": list(related),
                }
            )

        stats = Counter()
        analyzed = 0
        for path, report in db.execute(
            select(File.path, File.report).where(File.run_id == key)
        ):
            if report and report.get("status") == "ok":
                analyzed += 1
            elif report and report.get("status") == "error":
                line = report.get("line")
                add(
                    "Analysis gap",
                    "High",
                    path,
                    "Python analysis failed.",
                    "This file may be missing definitions and import links.",
                    "Check syntax, Python version and parser limits before interpreting the remaining results.",
                    "Reimport and confirm the file parses.",
                    {"definition": line, "end": line},
                )

        for pos, s in db.execute(
            select(Symbol.position, Symbol.details).where(Symbol.run_id == key)
        ):
            path = paths[pos]
            score = s.get("complexity", 0)
            stats["definitions"] += 1
            stats["docs"] += int(bool(s.get("docstring")))
            if s["kind"] != "class":
                stats["calls"] += 1
                if "complexity" in s:
                    stats[
                        "simple"
                        if score < 5
                        else "moderate"
                        if score < DECISIONS
                        else "complex"
                    ] += 1
            if score >= DECISIONS:
                add(
                    "Complexity",
                    "High",
                    path,
                    f"Decision score {score} meets the review threshold of {DECISIONS}.",
                    "Several control paths can hide untested combinations.",
                    "Separate one independent decision into a named helper, or use a guard clause where it clarifies the flow.",
                    "Compare outputs on normal, boundary and error inputs before and after the edit.",
                    s,
                )
            length = s["end"] - s["definition"] + 1
            if s["kind"] != "class" and length >= LENGTH:
                stats["long"] += 1
                add(
                    "Length",
                    "Medium",
                    path,
                    f"Callable spans {length} lines (threshold {LENGTH}).",
                    "Long spans can mix responsibilities. Comments and nested definitions also count.",
                    "Look for a self-contained stage with clear inputs and outputs. Keep the function intact if splitting obscures its purpose.",
                    "Run characterization tests and check side effects in order.",
                    s,
                )
            parts = s["qualified"].split(".")
            if (
                len(parts) == (2 if s["kind"] == "method" else 1)
                and all(not p.startswith("_") for p in parts)
                and not (s.get("docstring") or "").strip()
            ):
                add(
                    "Documentation",
                    "Low",
                    path,
                    f"Public-looking {s['kind']} has no nonempty docstring.",
                    "Callers must infer the contract from implementation details.",
                    "Document the purpose and any important inputs, return values, exceptions or side effects.",
                    "Check the description against callers and confirm coverage after reimport.",
                    s,
                )

        for group in data["cycles"]:
            add(
                "Import cycle",
                "Medium",
                group[0],
                f"{len(group)} mutually reachable modules.",
                "Initialization order can matter. A static cycle alone does not prove a runtime failure.",
                "Inspect import timing in each member. Consider moving shared definitions into an independent module.",
                "Check imports in both orders in the project's own trusted test environment and compare the graph again.",
                related=group,
            )

        findings.sort(
            key=lambda f: (
                PRIORITIES.index(f["priority"]),
                f["path"],
                f["start"] or 0,
                f["rule"],
            )
        )
        report = {
            "repository": run.repository,
            "commit": run.revision,
            "analyzed": analyzed,
            "skipped": len(data["skipped"]),
            "counts": Counter(f["priority"] for f in findings),
            "findings": findings,
        }
        summary = summarize(
            report,
            stats,
            sum(p.lower().endswith(".py") for p in paths.values()),
            DECISIONS,
            LENGTH,
        )
        if health:
            return summary
        report["python_files"] = summary["python_files"]
        report["indicators"] = [
            dict(metric, rule=rule)
            for metric, rule in zip(
                summary["metrics"],
                ("Documentation", "Complexity", "Length", "Import cycle"),
                strict=True,
            )
        ]
        return report
