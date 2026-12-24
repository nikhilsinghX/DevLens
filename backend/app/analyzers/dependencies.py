"""Build a deterministic file-level graph from one immutable snapshot."""

import sys
from collections import defaultdict
from pathlib import PurePosixPath

import networkx as nx


def module_path(path):
    parts = PurePosixPath(path).with_suffix("").parts
    return parts[:-1] if parts[-1] == "__init__" else parts


def module_index(files):
    """Index absolute names at the repo root and common Python source roots."""
    index = defaultdict(set)
    for key, path in files.items():
        parts = module_path(path)
        for i in range(len(parts)):
            if (i == 0 or parts[i - 1] in {"src", "backend"}) and all(
                x.isidentifier() for x in parts[i:]
            ):
                index[parts[i:]].add(key)
    return index


def resolve(path, record, index, physical):
    module = record["module"]
    name = record["name"]
    raw = module if module is not None else name
    dots = len(raw) - len(raw.lstrip("."))
    tail = tuple(raw[dots:].split(".")) if raw[dots:] else ()
    if dots:
        package = PurePosixPath(path).parts[:-1]
        if dots > len(package) or any(p in ("backend", "src") for p in package[-dots:]):
            return None, "invalid relative level"
        tail = package[: len(package) - dots + 1] + tail
        index = physical
    # A from-import can name a submodule or an attribute of the base module.
    candidates = []
    if module is not None and name != "*":
        candidates.append((*tail, name))
    candidates.append(tail)
    for candidate in candidates:
        matches = index.get(candidate, set())
        if len(matches) > 1:
            return None, "ambiguous"
        if matches:
            return next(iter(matches)), None
    if dots:
        return None, "unresolved relative"
    if tail and tail[0] in sys.stdlib_module_names:
        return None, "standard library"
    return None, "external or missing"


def ranks(graph):
    """Unweighted PageRank with uniform dangling redistribution, no SciPy required."""
    n = len(graph)
    if not n:
        return {}
    alpha = 0.85
    scores = dict.fromkeys(graph, 1 / n)
    for _ in range(150):
        sinks = sum(scores[k] for k in graph if not graph.out_degree(k))
        updated = dict.fromkeys(graph, (1 - alpha + alpha * sinks) / n)
        for u in graph:
            if graph.out_degree(u):
                share = alpha * scores[u] / graph.out_degree(u)
                for v in graph[u]:
                    updated[v] += share
        if sum(abs(scores[k] - updated[k]) for k in graph) < 1e-9:
            return updated
        scores = updated
    return scores


def build_graph(rows, imports):
    files = {key: path for key, path, _ in rows if path.lower().endswith(".py")}
    failed = {key for key, _, details in rows if details.get("analysis") == "error"}
    index = module_index(files)
    physical = defaultdict(set)
    graph = nx.DiGraph()
    for key, path in files.items():
        graph.add_node(key)
        physical[module_path(path)].add(key)
    unmatched = []
    for src, record in imports:
        if src not in files or src in failed:
            continue
        dest, reason = resolve(files[src], record, index, physical)
        if dest is None:
            unmatched.append({"source": src, "reason": reason, "record": record})
            continue
        if not graph.has_edge(src, dest):
            graph.add_edge(src, dest, evidence=[])
        graph[src][dest]["evidence"].append(record)

    components = sorted(
        sorted(group) for group in nx.strongly_connected_components(graph)
    )
    cycles = [
        group
        for group in components
        if len(group) > 1 or graph.has_edge(group[0], group[0])
    ]
    dag = nx.condensation(graph, scc=components)
    layers = {}
    for depth, generation in enumerate(nx.topological_generations(dag)):
        for component in generation:
            for key in components[component]:
                layers[key] = depth
    scores = ranks(graph)
    nodes = []
    for key, path in files.items():
        nodes.append(
            {
                "id": key,
                "path": path,
                "layer": layers[key],
                "parse_error": key in failed,
                "in_degree": graph.in_degree(key),
                "out_degree": graph.out_degree(key),
                "pagerank": round(scores[key], 9),
                "bfs": list(nx.bfs_tree(graph, key))[1:],
                "dfs": list(nx.dfs_preorder_nodes(graph, key))[1:],
                "impact": sorted(nx.ancestors(graph, key)),
            }
        )
    return {
        "nodes": nodes,
        "edges": [
            {"source": u, "target": v, **data} for u, v, data in graph.edges(data=True)
        ],
        "cycles": cycles,
        "unmatched": unmatched,
    }
