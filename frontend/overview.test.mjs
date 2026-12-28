import assert from "node:assert/strict";
import { overview, folders } from "./web/overview.ts";
import { analyzeImports } from "./web/imports.ts";
function report(sources, scope = "") {
  const files = Object.entries(sources).map(([path, text], i) => ({
    id: 2 * i + 1,
    path,
    text,
  }));
  const result = overview(files, analyzeImports(files), scope);
  for (const item of [
    result.purpose,
    ...result.db,
    ...result.stack,
    ...result.entries,
    ...result.steps,
    ...result.steps.map((s) => s.origin),
  ].filter(Boolean)) {
    assert.ok(item.label);
    assert.ok(item.file.path.startsWith(scope));
    assert.ok(item.line >= 1 && item.line <= item.file.text.split("\n").length);
  }
  assert.ok(result.steps.every((s) => s.why));
  assert.equal(
    new Set(result.steps.map((s) => s.file.path)).size,
    result.steps.length,
  );
  return result;
}
const api = {
  "README.md": "# Forecast\n\nServes weather forecasts to hikers.",
  "main.py":
    "from fastapi import FastAPI\nfrom routes import forecast\napp = FastAPI()",
  "routes.py": "import sqlite3\ndef forecast(): pass",
  "requirements.txt": "fastapi",
};
const a = report(api);
assert.equal(a.purpose.line, 3);
assert.equal(a.primary, "Python");
assert.equal(a.stack[0].label, "FastAPI · import");
assert.equal(a.db[0].label, "SQLite · import");
assert.deepEqual(
  a.steps.map((s) => s.file.path),
  ["README.md", "requirements.txt", "main.py", "routes.py"],
);
assert.equal(a.steps[3].origin.line, 2);
const ui = {
  "package.json": JSON.stringify(
    {
      description: "Draw walking routes on a map.",
      dependencies: { react: "18" },
      main: "./src/main.tsx",
    },
    null,
    2,
  ),
  "src/main.tsx": "import {Map} from './map'",
  "src/map.tsx": "export const Map=()=> <div />",
  "index.html": "<main>Map</main>",
};
const b = report(ui);
assert.equal(b.purpose.line, 2);
assert.equal(b.stack[0].label, "React · declared");
assert.equal(b.stack[0].line, 4);
assert.equal(b.primary, "TypeScript");
assert.equal(b.db.length, 0);
assert.equal(b.entries[0].file.path, "src/main.tsx");
assert.equal(b.steps[2].file.path, "src/map.tsx");
const nested = Object.fromEntries(
  [
    ["api", api],
    ["client", ui],
  ].flatMap(([dir, map]) =>
    Object.entries(map).map(([k, v]) => [dir + "/" + k, v]),
  ),
);
assert.deepEqual(folders(Object.keys(nested).map((path) => ({ path }))), [
  "api/",
  "client/",
]);
const multi = report(nested);
assert.equal(multi.purpose, undefined);
assert.equal(multi.primary, undefined);
assert.ok(multi.entries.length > 1);
assert.deepEqual(report(nested, "client/").db, []);
assert.equal(report(nested, "api/").stack.length, 1);
assert.equal(
  report(nested, "client/").purpose.file.path,
  "client/package.json",
);
const unknown = report({
  "README.md":
    "# Placeholder\n\n![badge](image)\n\n## Setup\nInstall all the things",
  "tests/main.py": "import fastapi",
  "package.json": "{broken",
});
assert.equal(unknown.purpose, undefined);
assert.deepEqual(unknown.stack, []);
assert.deepEqual(unknown.entries, []);
assert.deepEqual(unknown.warnings, ["package.json"]);
const toml = report({
  "pyproject.toml":
    '[project]\ndescription="Reports road closures"\ndependencies = [\n  "psycopg[binary]",\n  "fastapi>=0.1"\n]',
});
assert.equal(toml.db[0].line, 4);
assert.equal(toml.stack[0].line, 5);
assert.equal(toml.purpose.line, 2);
assert.equal(
  report({ "main.py": "from fastapi import thing", "fastapi.py": "thing = 1" })
    .stack.length,
  0,
);
assert.equal(report({ "notes.md": "Unrelated" }).steps.length, 0);
console.log(
  "Overview checks passed: Python API, frontend, split monorepo, evidence, ties, malformed metadata and sparse input",
);

assert.equal(
  report({
    "README.md": "Explore public GitHub repositories. Start with Try example.",
  }).purpose.label,
  "Explore public GitHub repositories.",
);
