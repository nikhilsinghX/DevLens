"""Explainable reading paths over the saved Python import graph."""

from collections import defaultdict, deque
from pathlib import PurePosixPath

from app.analyzers.dependencies import build_graph


def describe(files, imports, start=None):
    rows = []
    guards = {}
    for key, path, meta, header in files:
        guards[key] = (header or {}).get("entry_points", [])
        rows.append(
            (
                key,
                path,
                {
                    **meta,
                    "analysis": (header or {}).get("status", meta.get("analysis")),
                },
            )
        )
    graph = build_graph(rows, imports)
    nodes = {n["id"]: n for n in graph["nodes"]}
    if start is not None and start not in nodes:
        return None
    links = defaultdict(list)
    edges = []
    for e in graph["edges"]:
        source, target = e["source"], e["target"]
        record = min(e["evidence"], key=lambda r: r["start"])
        link = {
            "source": source,
            "target": target,
            "start": record["start"],
            "end": record["end"],
            "scope": record["scope"],
            "count": len(e["evidence"]),
        }
        links[source].append(link)
        edges.append(link)
    cycles = {i for group in graph["cycles"] for i in group}

    def rank(i):
        node = nodes[i]
        path = PurePosixPath(node["path"])
        test = (
            bool({"test", "tests"} & set(path.parts))
            or path.name.startswith("test_")
            or path.name.endswith("_test.py")
        )
        hint = path.name in {
            "__main__.py",
            "main.py",
            "app.py",
            "manage.py",
            "asgi.py",
            "wsgi.py",
        }
        node.update(guards=guards[i], hint=hint, test=test, cycle=i in cycles)
        return (
            node["parse_error"],
            test,
            not hint,
            not bool(guards[i]),
            -node["out_degree"],
            -node["in_degree"],
            node["path"],
        )

    roots = sorted(nodes, key=rank)
    if start is not None:
        roots.remove(start)
        roots.insert(0, start)
    seen = set()
    order = []
    for root in roots:
        if root in seen:
            continue
        seen.add(root)
        queue = deque([(root, 0, None)])
        while queue:
            i, depth, via = queue.popleft()
            node = nodes[i]
            order.append(
                {
                    k: node[k]
                    for k in (
                        "id",
                        "path",
                        "parse_error",
                        "in_degree",
                        "out_degree",
                        "guards",
                        "hint",
                        "test",
                        "cycle",
                    )
                }
                | {"depth": depth, "root": root, "via": via}
            )
            for edge in sorted(
                links[i], key=lambda e: (e["start"], nodes[e["target"]]["path"])
            ):
                j = edge["target"]
                if j not in seen:
                    seen.add(j)
                    queue.append((j, depth + 1, edge))
    return {
        "order": order,
        "edges": edges,
        "unmatched": len(graph["unmatched"]),
        "cycles": len(graph["cycles"]),
    }
