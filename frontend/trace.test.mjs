import assert from "node:assert/strict";
import { analyzeImports } from "./web/imports.ts";
import { trace } from "./web/trace.ts";
function inspect(input, folder = "") {
  const files = Object.entries(input).map(([path, text], id) => ({
    id,
    path,
    text,
  }));
  const analysis = analyzeImports(files);
  const result = trace(files, analysis, folder);
  for (const point of [
    ...result.notes,
    ...analysis.routes,
    ...analysis.requests,
    ...result.edges,
  ]) {
    assert.ok(
      point.line >= 1 && point.line <= point.file.text.split("\n").length,
    );
  }
  return result;
}
const api = `from fastapi import FastAPI
from .routes import get_items
api = FastAPI()
@api.get("/items")
def items(): return get_items()`;
const input = {
  "backend/app/main.py": api,
  "backend/app/routes.py": "from .main import api",
  "backend/pyproject.toml":
    '[project]\nrequires-python=">=3.11"\ndependencies=["fastapi","uvicorn"]',
  "web/src/app.tsx": `import {client} from "./client"
fetch("/items?limit=10")
axios.post("/items",{})
fetch(path)
fetch("/items",{method:"POST"})
// fetch("/comment")
const template='fetch("/fake")'`,
  "web/src/client.ts": "export const client=1",
  "web/package.json": JSON.stringify({
    packageManager: "pnpm@9",
    engines: { node: ">=20" },
    dependencies: { react: "19" },
    scripts: { dev: "EXAMPLE_UNTRUSTED_CONTENT" },
  }),
};
const all = inspect(input);
assert.equal(all.edges.length, 3);
assert.equal(all.calls.length, 2);
assert.equal(all.calls[0].client.line, 2);
assert.equal(all.calls[0].client.route, "/items");
assert.equal(all.calls[0].servers[0].line, 4);
assert.equal(all.calls[1].servers.length, 0);
const notes = all.notes.map((n) => n.body).join("\n");
for (const expected of [
  "python -m uvicorn app.main:api",
  "pnpm install",
  "pnpm run dev",
  ">=3.11",
  ">=20",
  "fastapi, uvicorn",
])
  assert.ok(notes.includes(expected), notes);
assert.ok(!notes.includes("EXAMPLE_UNTRUSTED_CONTENT"));
assert.equal(inspect(input, "backend/").calls.length, 1);
assert.equal(inspect(input, "web/").edges.length, 1);
assert.equal(
  inspect({ ...input, "second/main.py": api }).calls[0].servers.length,
  2,
);
assert.equal(
  inspect({ "index.html": "<main>Static</main>" }).notes[0].title,
  "Browser preview",
);
assert.equal(inspect({ "package.json": "{" }).notes[0].title, "Setup unknown");
const lib = inspect({
  "package.json": '{"dependencies":{"unknown-ui":"1"}}',
  "web.ts": "fetch(url)",
});
assert.ok(lib.notes.some((n) => n.body.includes("No supported start")));
assert.equal(lib.calls.length, 0);
const flask = inspect({
  "app.py": "from flask import Flask\nserver = Flask(__name__)",
  "requirements.txt": "# info\nflask>=3",
});
assert.ok(
  flask.notes.some((n) => n.body.includes("flask --app app:server run")),
);
assert.ok(flask.notes.some((n) => n.body.includes("pip install -r")));
assert.ok(
  inspect({ "tool.py": 'if __name__ == "__main__": print(1)' }).notes.some(
    (n) => n.body.includes("python tool.py"),
  ),
);
assert.ok(
  !inspect({ "fake.py": "app = FastAPI()" }).notes.some((n) =>
    n.body.includes("uvicorn"),
  ),
);
console.log(
  "M26 passed: API path and method, ambiguity, cycles, scopes, Python, Node, static and unsupported setup",
);
