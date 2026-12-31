"""Extract explicit Python values only from retrieved code. Never execute it."""

import ast
import re
from textwrap import dedent


def literals(tree):
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Assign)
            and len(node.targets) == 1
            and isinstance(node.targets[0], ast.Name)
        ):
            yield node.targets[0].id, node.value
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name):
            yield node.target.id, node.value
        elif isinstance(node, ast.keyword) and node.arg:
            yield node.arg, node.value
        elif (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Attribute)
            and node.args
            and node.func.attr in {"encode", "decode"}
        ):
            yield node.func.attr, node.args[0]


def lookup(query, hits):
    if not re.match(r"(?i)^(what|which)\b", query.strip()):
        return None
    words = set(re.findall(r"\w+", query))
    if not words.intersection(
        {"value", "encoding", "set", "constant", "pass", "argument", "default"}
    ):
        return None
    codecs = words.intersection({"encode", "decode"}) if "encoding" in words else set()
    subject = re.search(r"\bdoes\s+([A-Za-z_]\w*)\s+(?:use|pass)\b", query)
    matches = {}
    for hit in hits:
        if not hit["path"].endswith(".py"):
            continue
        if subject:
            symbol = (hit.get("qualified") or "").split(".")[-1]
            if symbol != subject[1] and not re.search(
                r"(?m)^\s*(?:async )?def " + re.escape(subject[1]) + r"\(",
                hit["content"],
            ):
                continue
        try:
            tree = ast.parse(dedent(hit["content"]))
        except (SyntaxError, ValueError, RecursionError):
            continue
        for name, node in literals(tree):
            if (
                name not in words
                or len(name) < 3
                or name
                in {
                    "value",
                    "constant",
                    "default",
                    "pass",
                    "set",
                    "argument",
                    "does",
                    "the",
                    "use",
                    "for",
                    "encoding",
                }
            ):
                continue
            if codecs and name not in codecs:
                continue
            if name in {"decode", "encode"} and "encoding" not in words:
                continue
            if not isinstance(node, ast.Constant) or type(node.value) not in (
                str,
                int,
                float,
                bool,
            ):
                continue
            value = str(node.value)
            if (
                not re.fullmatch(r"[\w./:+-]{1,64}", value)
                or value not in hit["content"]
            ):
                continue
            matches[(name, value)] = hit
    if not matches:
        if codecs:
            return {
                "status": "insufficient",
                "reason": "missing_literal",
                "answer": "No explicit encoding was verified in the retrieved calls.",
                "sources": [],
            }
        return None
    if len(matches) > 1:
        return {
            "status": "insufficient",
            "reason": "ambiguous_literal",
            "answer": "Multiple literal values match. Select a narrower passage.",
            "sources": [],
        }
    (name, value), hit = next(iter(matches.items()))
    return {
        "status": "answered",
        "answer": f"The retrieved code uses `{value}` for `{name}`. [1]",
        "sources": [dict(hit, id=1)],
        "method": "source_literal",
        "attempts": 0,
    }
