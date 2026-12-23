"""Read the structure of a bundled Python sample without executing it."""

import ast


def describe(source: str) -> dict:
    tree = ast.parse(source)
    nodes = list(ast.walk(tree))
    return {
        "lines": len(source.splitlines()),
        "functions": sorted(
            node.name
            for node in nodes
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        ),
        "classes": sum(isinstance(node, ast.ClassDef) for node in nodes),
    }
