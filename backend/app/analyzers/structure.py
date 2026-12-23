"""Extract Python structure without importing or executing the input."""

import ast
import json
import sys

MAX_RECORDS = 2000


class Decisions(ast.NodeVisitor):
    """Count decision points within a single callable, excluding nested definitions."""

    def __init__(self):
        self.score = 1

    def visit(self, node):
        if isinstance(
            node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)
        ):
            return
        if isinstance(
            node,
            (ast.If, ast.IfExp, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler),
        ):
            self.score += 1
        elif isinstance(node, ast.BoolOp):
            self.score += len(node.values) - 1
        elif isinstance(node, ast.comprehension):
            self.score += 1 + len(node.ifs)
        elif isinstance(node, ast.match_case):
            catch_all = (
                isinstance(node.pattern, ast.MatchAs) and node.pattern.pattern is None
            )
            self.score += int(not catch_all) + int(node.guard is not None)
        self.generic_visit(node)


def is_main_guard(node):
    if not isinstance(node, ast.If):
        return False
    test = node.test
    if (
        not isinstance(test, ast.Compare)
        or len(test.ops) != 1
        or not isinstance(test.ops[0], ast.Eq)
    ):
        return False
    left, right = test.left, test.comparators[0]
    if isinstance(left, ast.Constant):
        left, right = right, left
    return (
        isinstance(left, ast.Name)
        and left.id == "__name__"
        and isinstance(right, ast.Constant)
        and right.value == "__main__"
    )


class Inventory(ast.NodeVisitor):
    def __init__(self):
        self.stack = []
        self.symbols = []
        self.imports = []

    def scope(self):
        return ".".join(name for name, _ in self.stack)

    def check_size(self):
        if len(self.symbols) + len(self.imports) >= MAX_RECORDS:
            raise OverflowError

    def definition(self, node):
        self.check_size()
        kind = "class" if isinstance(node, ast.ClassDef) else "function"
        if kind == "function" and self.stack and self.stack[-1][1] == "class":
            kind = "method"
        self.stack.append((node.name, kind))
        record = {
            "kind": kind,
            "name": node.name,
            "qualified": self.scope(),
            "start": min([node.lineno] + [d.lineno for d in node.decorator_list]),
            "definition": node.lineno,
            "end": node.end_lineno,
            "decorators": [ast.unparse(d) for d in node.decorator_list],
            "docstring": ast.get_docstring(node),
            "type_parameters": [ast.unparse(p) for p in node.type_params],
        }
        if kind == "class":
            record["bases"] = [ast.unparse(b) for b in node.bases]
            record["keywords"] = [ast.unparse(k) for k in node.keywords]
        else:
            counter = Decisions()
            for statement in node.body:
                counter.visit(statement)
            record.update(
                parameters=ast.unparse(node.args),
                returns=ast.unparse(node.returns) if node.returns else None,
                is_async=isinstance(node, ast.AsyncFunctionDef),
                complexity=counter.score,
            )
        self.symbols.append(record)
        self.generic_visit(node)
        self.stack.pop()

    visit_ClassDef = definition
    visit_FunctionDef = definition
    visit_AsyncFunctionDef = definition

    def dependency(self, node):
        module = None
        if isinstance(node, ast.ImportFrom):
            module = "." * node.level + (node.module or "")
        for alias in node.names:
            self.check_size()
            self.imports.append(
                {
                    "module": module,
                    "name": alias.name,
                    "alias": alias.asname,
                    "scope": self.scope(),
                    "start": node.lineno,
                    "end": node.end_lineno,
                }
            )

    visit_Import = dependency
    visit_ImportFrom = dependency


def analyze(source: str) -> dict:
    try:
        tree = ast.parse(source)
        inventory = Inventory()
        inventory.visit(tree)
        return {
            "status": "ok",
            "docstring": ast.get_docstring(tree),
            "entry_points": [n.lineno for n in tree.body if is_main_guard(n)],
            "symbols": inventory.symbols,
            "imports": inventory.imports,
        }
    except SyntaxError as exc:
        return {
            "status": "error",
            "message": exc.msg,
            "line": exc.lineno,
            "column": exc.offset,
        }
    except (ValueError, RecursionError, OverflowError, MemoryError):
        return {"status": "error", "message": "Source exceeds parser limits."}


if __name__ == "__main__":
    report = analyze(sys.stdin.buffer.read().decode("utf-8"))
    # Escape lone surrogate values from Python string literals before JSON transport.
    payload = json.dumps(report, ensure_ascii=True)
    if len(payload) > 1_000_000:
        payload = json.dumps({"status": "error", "message": "Report exceeds 1 MB."})
    sys.stdout.write(payload)
