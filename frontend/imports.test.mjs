import assert from "node:assert/strict";
import { analyzeImports } from "./web/imports.ts";

function inspect(path, text, paths = []) {
  const { relations, warnings } = analyzeImports([
    { id: 0, path, text },
    ...paths.map((p, i) => ({ id: i + 1, path: p, text: "" })),
  ]);
  assert.deepEqual(warnings, []);
  return relations.map((r) => [
    r.name,
    r.line,
    r.target?.path ?? null,
    r.dynamic,
  ]);
}
const audit = inspect(
  "main.py",
  `import numpy as np
import os, sys
from pathlib import Path
import re  # regex
# import fake
s = """
import imaginary
"""`,
);
assert.deepEqual(
  audit.map((r) => r.slice(0, 2)),
  [
    ["numpy", 1],
    ["os", 2],
    ["sys", 2],
    ["pathlib", 3],
    ["re", 4],
  ],
);
const py = inspect(
  "pkg/sub/a.py",
  `from ..tools import (
   read as reader, # note
   write,
)
from . import helpers as h, missing
import a.b as ab, c
`,
  [
    "pkg/tools.py",
    "pkg/sub/helpers.py",
    "a/b/__init__.py",
    "c.py",
    "c/__init__.py",
  ],
);
assert.deepEqual(
  py.map((r) => r.slice(0, 3)),
  [
    ["..tools", 1, "pkg/tools.py"],
    [".helpers", 5, "pkg/sub/helpers.py"],
    [".missing", 5, null],
    ["a.b", 6, "a/b/__init__.py"],
    ["c", 6, null],
  ],
);
const ts = inspect(
  "src/home.tsx",
  `import type {Foo} from "./types"
import {
  thing
} from "../shared"
export * from "./api"
import "react"
const x = require("node:path")
const a=import("./lazy")
const b=import(path)
const c=require("./"+path)
// import "fake"
const label = "require('ignore')"
const element=<main>test</main>
`,
  ["src/types.ts", "shared/index.ts", "src/api.ts", "src/lazy.tsx"],
);
assert.deepEqual(ts, [
  ["./types", 1, "src/types.ts", false],
  ["../shared", 2, "shared/index.ts", false],
  ["./api", 5, "src/api.ts", false],
  ["react", 6, null, false],
  ["node:path", 7, null, false],
  ["./lazy", 8, "src/lazy.tsx", false],
  ["import(…)", 9, null, true],
  ["require(…)", 10, null, true],
]);
assert.equal(
  inspect("pkg/main.cjs", 'const x=require("./dep")', [
    "pkg/dep.js",
    "pkg/dep.ts",
  ])[0][2],
  null,
);
assert.equal(
  inspect("main.mjs", 'import "./foo.js"', ["foo.js"])[0][2],
  "foo.js",
);
assert.equal(inspect("index.js", 'import "./missing.js"', [])[0][2], null);
assert.equal(
  inspect("mod.ts", 'import type {X} from "./foo"', ["foo.ts"])[0][2],
  "foo.ts",
);
assert.deepEqual(
  analyzeImports([{ id: 0, path: "broken.py", text: "from ... import (" }])
    .warnings,
  ["broken.py"],
);
const nested = [
  "backend/pyproject.toml",
  "backend/app/store.py",
  "backend/src/utils.py",
  "other/pyproject.toml",
  "other/app/store.py",
];
assert.deepEqual(
  inspect(
    "backend/app/main.py",
    "from app.store import find\nimport utils",
    nested,
  ).map((r) => r[2]),
  ["backend/app/store.py", "backend/src/utils.py"],
);
assert.equal(
  inspect("backend/app/main.py", "import utils", [...nested, "utils.py"])[0][2],
  null,
);
console.log(
  "Import tests passed: audit, relative packages, ambiguity, JS/TS, computed imports, syntax warnings",
);
