"""Read project metadata as data. Never invoke scripts or expose environment values."""

import json
import re
import tomllib
from collections import defaultdict
from pathlib import PurePosixPath

LOCKS = {
    "package-lock.json": "npm",
    "npm-shrinkwrap.json": "npm",
    "pnpm-lock.yaml": "pnpm",
    "yarn.lock": "yarn",
    "bun.lock": "bun",
    "bun.lockb": "bun",
    "uv.lock": "uv",
    "poetry.lock": "poetry",
}
MANIFESTS = {"package.json", "pyproject.toml", "requirements.txt", "index.html"}
WEB = (".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs")
ENV = re.compile(
    r"""(?:os\.environ\[\s*["']|os\.(?:getenv|environ\.get)\(\s*["']|(?:process|import\.meta)\.env\.)([A-Za-z_]\w{0,99})"""
)
STACK = {
    "fastapi": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "streamlit": "Streamlit",
    "react": "React",
    "vite": "Vite",
    "next": "Next.js",
    "vue": "Vue",
    "express": "Express",
    "svelte": "Svelte",
    "nuxt": "Nuxt",
    "@angular/core": "Angular",
    "psycopg": "PostgreSQL driver",
    "pg": "PostgreSQL driver",
    "pymongo": "MongoDB driver",
    "mongoose": "MongoDB driver",
}


def mapping(x):
    return x if isinstance(x, dict) else {}


def version(x):
    return (
        x.strip()
        if isinstance(x, str)
        and re.fullmatch(r"[0-9vVxX.*~^<>=, |+-]{1,64}", x.strip())
        else None
    )


def component(root, files, markers):
    deps = set()
    scripts = set()
    issues = []
    variable_names = set()
    evidence = []
    runtimes = []
    commands = []
    py_entry = []
    guards = []
    managers = {LOCKS[x] for x in markers if x in LOCKS}
    node = "package.json" in files
    python = bool({"requirements.txt", "pyproject.toml"} & files.keys())
    static = "index.html" in files
    engine = None
    py_version = None
    for name in sorted(files):
        path, body = files[name]
        if name in MANIFESTS or name in {".nvmrc", ".python-version"}:
            evidence.append(path)
        if name.endswith((".py", *WEB, ".html")):
            names = ENV.findall(body)
            if names:
                evidence.append(path)
            variable_names.update(names)
        if name.endswith(".py"):
            python = True
            mod = name[:-3].replace("/", ".")
            if all(x.isidentifier() for x in mod.split(".")) and mod.isascii():
                match = re.search(
                    r"(?m)^([a-zA-Z_]\w*)\s*=\s*(FastAPI|Flask)\s*\(", body
                )
                if match:
                    app, kind = match.groups()
                    py_entry.append(
                        "python -m uvicorn " + mod + ":" + app
                        if kind == "FastAPI"
                        else "python -m flask --app " + mod + ":" + app + " run"
                    )
                    evidence.append(path)
                elif name == "manage.py" and "django" in body:
                    py_entry.append("python manage.py runserver")
                    evidence.append(path)
                elif re.search(
                    r"""(?m)^if\s+__name__\s*==\s*['"]__main__['"]\s*:""", body
                ):
                    guards.append("python -m " + mod)
                    evidence.append(path)
        if name == "package.json":
            try:
                pkg = json.loads(body)
                if not isinstance(pkg, dict):
                    raise TypeError
                for field in ("dependencies", "devDependencies", "peerDependencies"):
                    if field in pkg and not isinstance(pkg[field], dict):
                        issues.append("Invalid dependency section in package.json.")
                    deps.update(mapping(pkg.get(field)))
                scripts = {
                    k
                    for k, v in mapping(pkg.get("scripts")).items()
                    if isinstance(v, str)
                    and v.strip()
                    and k in {"dev", "start", "serve", "build", "preview"}
                }
                engine = version(mapping(pkg.get("engines")).get("node"))
                if "packageManager" in pkg:
                    pm = str(pkg["packageManager"]).split("@")[0]
                    if pm in {"npm", "pnpm", "yarn", "bun"}:
                        managers.add(pm)
                    else:
                        issues.append("Unrecognized packageManager field.")
            except (TypeError, ValueError, RecursionError):
                issues.append("Invalid package.json. Check the JSON structure.")
        if name in {"pyproject.toml", "requirements.txt"}:
            if name == "requirements.txt":
                lines = body.splitlines()
            else:
                try:
                    doc = tomllib.loads(body)
                    project = mapping(doc.get("project"))
                    py_version = version(project.get("requires-python"))
                    lines = project.get("dependencies", [])
                    if not isinstance(lines, list):
                        issues.append("Invalid project.dependencies list.")
                        lines = []
                    poetry = mapping(mapping(doc.get("tool")).get("poetry"))
                    if poetry:
                        managers.add("poetry")
                        items = mapping(poetry.get("dependencies"))
                        lines = lines + [key for key in items if key != "python"]
                        py_version = py_version or version(items.get("python"))
                except (TypeError, ValueError, RecursionError):
                    issues.append("Invalid pyproject.toml. Check the TOML structure.")
                    lines = []
            for line in lines:
                m = (
                    re.match(
                        r"^\s*([a-zA-Z0-9_][a-zA-Z0-9_.-]*)(?=[\s\[<=>~!;@]|$)", line
                    )
                    if isinstance(line, str)
                    else None
                )
                if m:
                    deps.add(m[1].lower())
    deps = {
        d for d in deps if re.fullmatch(r"(?:@[\w.-]+/)?[\w.-]+", d) and len(d) <= 120
    }
    js = managers - {"uv", "poetry"}
    py = managers - js
    if node:
        if len(js) > 1:
            issues.append(
                "Conflicting JavaScript package managers. Check lockfiles and packageManager."
            )
        elif not js:
            issues.append(
                "No JavaScript package manager declared. Confirm the intended tool."
            )
        if not scripts.intersection({"dev", "start", "serve"}):
            issues.append("No dev, start or serve script found.")
        elif len(js) == 1:
            commands.extend(
                next(iter(js)) + " run " + s
                for s in ("dev", "start", "serve")
                if s in scripts
            )
        engine = engine or version(files.get(".nvmrc", ("", None))[1])
        runtimes.append("Node.js " + (engine or "· version unspecified"))
    if python:
        py_version = py_version or version(files.get(".python-version", ("", None))[1])
        runtimes.append("Python " + (py_version or "· version unspecified"))
        if not {"requirements.txt", "pyproject.toml"} & files.keys():
            issues.append("No Python dependency manifest found here.")
        elif not py and "requirements.txt" in files:
            managers.add("pip (requirements)")
        if len(py) > 1:
            issues.append("Conflicting Python lockfiles or managers.")
        py_entry = py_entry or guards
        if not py_entry:
            issues.append(
                "Python startup target unknown. Check the project documentation."
            )
        elif len(py_entry) > 1:
            issues.append(
                "Multiple Python startup candidates. Confirm the intended module."
            )
        commands.extend(py_entry)
    if not static and node and "vite" in deps:
        issues.append(
            "No index.html at the Vite project root. Check custom entry configuration."
        )
    if static:
        runtimes.append("Browser · index.html")
    if not node and (js or any(n.endswith(WEB) for n in files)) and not static:
        issues.append("No imported package.json or index.html for these web sources.")
    if variable_names:
        issues.append(
            "Check referenced variable names. Required status and local values are unknown."
        )
    if (
        any(cmd.startswith("python -m uvicorn ") for cmd in py_entry)
        and "uvicorn" not in deps
    ):
        issues.append(
            "FastAPI entry found. Confirm Uvicorn is available in the environment."
        )
    for m in sorted(markers & MANIFESTS):
        issues.append(
            m + " skipped. Check import exclusions and reimport if appropriate."
        )
    if not node and not python and not static:
        issues.append("No supported launch target detected.")
    if static and not js and not node and not python and not issues:
        candidate = "Static HTML candidate"
    elif (
        node
        and not python
        and static
        and "vite" in deps
        and "dev" in scripts
        and not issues
    ):
        candidate = "Vite candidate"
    else:
        candidate = "Manual review"
    languages = sorted(
        {
            lang
            for n in files
            for suffix, lang in [
                ((".py",), "Python"),
                ((".ts", ".tsx"), "TypeScript"),
                ((".js", ".jsx", ".mjs", ".cjs"), "JavaScript"),
                ((".html",), "HTML"),
            ]
            if n.endswith(suffix)
        }
    )
    return {
        "languages": languages,
        "directory": root or ".",
        "runtimes": runtimes,
        "managers": sorted(managers),
        "dependencies": sorted(deps),
        "scripts": sorted(scripts),
        "commands": commands,
        "technologies": sorted({STACK[d] for d in deps if d in STACK}),
        "variables": sorted(variable_names),
        "issues": issues,
        "evidence": sorted(set(evidence)),
        "markers": sorted(markers),
        "candidate": candidate,
    }


def diagnose(rows, skipped):
    files = dict(rows)
    markers = {
        s["path"]
        for s in skipped
        if s["reason"] == "Unsupported format"
        and PurePosixPath(s["path"]).name in LOCKS
    }
    markers.update(
        s["path"]
        for s in skipped
        if s["reason"] not in {"Excluded path", "Link or submodule"}
        and PurePosixPath(s["path"]).name in MANIFESTS
    )
    available = files.keys() | markers
    roots = {
        p.rpartition("/")[0]
        for p in available
        if p.rpartition("/")[2] in MANIFESTS | LOCKS.keys()
    }
    for folder in sorted(roots):
        if (
            folder
            and folder + "/index.html" in files
            and not any(
                folder + "/" + m in available
                for m in (MANIFESTS - {"index.html"}) | LOCKS.keys()
            )
        ) and any(
            str(parent / "package.json") in files
            for parent in PurePosixPath(folder).parents
        ):
            roots.remove(folder)
    groups = defaultdict(dict)
    hints = defaultdict(set)
    for path in available:
        folder = path.rpartition("/")[0]
        while folder and folder not in roots:
            folder = folder.rpartition("/")[0]
        name = path[len(folder) + 1 :] if folder else path
        if path in markers:
            hints[folder].add(name)
        elif (
            name in MANIFESTS
            or name.endswith((".py", *WEB, ".html"))
            or name in {".nvmrc", ".python-version"}
        ):
            groups[folder][name] = (path, files[path])
    return {
        "projects": [
            component(root, groups[root], hints[root])
            for root in sorted(groups.keys() | hints.keys())
        ],
        "skipped": len(skipped),
    }
