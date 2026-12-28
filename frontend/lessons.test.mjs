import assert from "node:assert/strict";
import { lessons, choices } from "./web/lessons.ts";
import { analyzeImports } from "./web/imports.ts";
import { overview } from "./web/overview.ts";
import { example } from "./web/example.ts";
function course(input, scope = "") {
  const files = Object.entries(input).map(([path, text], id) => ({
    path,
    text,
    id,
  }));
  const info = analyzeImports(files);
  const steps = lessons(files, scope, overview(files, info, scope), info);
  for (const step of steps) {
    assert.ok(step.hint && step.reason && step.concept);
    const buttons = choices(step);
    assert.ok(buttons.length > 1 && buttons.includes(step.correct));
    assert.equal(new Set(buttons).size, buttons.length);
    for (const { file, line } of step.proof) {
      assert.ok(file.path.startsWith(scope));
      assert.ok(line >= 1 && line <= file.text.split("\n").length);
    }
  }
  return steps;
}
const demo = course({
  "main.py": "from routes import trail",
  "routes.py": "def trail(): pass",
  "index.html": example,
});
assert.deepEqual(
  demo.map((s) => s.correct),
  ["main.py", "main.py references routes", "Line 5"],
);
assert.deepEqual(
  demo[1].proof.map((p) => p.file.path),
  ["main.py", "routes.py"],
);
assert.equal(demo[2].offset, example.indexOf("<h1>"));
const mixed = {
  "api/main.py": "from fastapi import FastAPI\nimport sqlite3",
  "api/helpers.py": "import sys",
  "ui/src/main.tsx": "import React from 'react'",
  "ui/index.html": '<div id="root"></div><script src="main.tsx"></script>',
};
const api = course(mixed, "api/");
assert.ok(api.some((s) => s.title === "Discover FastAPI"));
assert.ok(api.some((s) => s.title === "Discover SQLite"));
assert.equal(api[1].proof.length, 1);
const client = course(mixed, "ui/");
assert.ok(client.some((s) => s.title === "Discover React"));
assert.ok(!client.some((s) => s.tag || s.title.includes("FastAPI")));
assert.equal(
  course({ "package.json": '{"dependencies":{"vue":"3"}}' })[0].correct,
  "A package declaration",
);
assert.equal(
  course({ "README.md": "# Some notes" })[0].correct,
  "No confirmed starting file",
);
assert.deepEqual(course({ "empty.md": "" }), []);
const html = course({
  "index.html":
    "<script>'<button>Hidden</button>'</script>\n<button>First</button><button>Second</button>",
});
assert.equal(html.at(-1).correct, "Line 2");
assert.match(html.at(-1).question, /First/);
console.log(
  "Guided lessons passed: entry, dependency direction, citations, technology evidence, isolation, HTML and sparse inputs",
);
