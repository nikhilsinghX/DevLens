import assert from "node:assert/strict";
import { analyze, RateLimit, sampleProject } from "./web/github.ts";
import { analyzeImports } from "./web/imports.ts";

const link = "https://github.com/example/import";
const sha = "a".repeat(40);
const blob = (path, size) => ({ path, size, mode: "100644", type: "blob" });
const fetchOriginal = globalThis.fetch;
let requests = [];
function fixture(tree, raw, head = () => Response.json({ sha })) {
  requests = [];
  globalThis.fetch = async (url, { signal }) => {
    signal.throwIfAborted();
    requests.push(url);
    if (url.endsWith("/commits/HEAD")) return head();
    if (url.endsWith("/git/trees/" + sha + "?recursive=1"))
      return Response.json({ tree, truncated: false });
    const prefix =
      "https://raw.githubusercontent.com/example/import/" + sha + "/";
    if (!url.startsWith(prefix)) throw Error("Unexpected revision");
    return raw(url.slice(prefix.length), signal);
  };
}
const load = (controller = new AbortController(), pin) =>
  analyze(link, controller.signal, pin);
try {
  for (const status of [403, 429]) {
    fixture(
      [],
      null,
      () => new Response(null, { status, headers: { "retry-after": "60" } }),
    );
    await assert.rejects(load(), RateLimit);
    assert.equal(requests.length, 1);
  }
  const main = "from . import missing\nimport os\n";
  const broken = "from ... import (";
  fixture(
    [
      blob("main.py", main.length),
      blob("broken.py", broken.length),
      blob("index.html", 100),
      blob("missing.py", 2),
      blob("large.py", 200001),
      blob("bad.py", 1),
    ],
    (path) => {
      if (path === "missing.py") return new Response(null, { status: 404 });
      if (path === "bad.py") return new Response(new Uint8Array([255]));
      return new Response(
        path === "main.py"
          ? main
          : path === "broken.py"
            ? broken
            : "<p>partial</p>",
      );
    },
  );
  const partial = await load();
  assert.deepEqual(
    partial.files.map((f) => f.path),
    ["main.py", "broken.py"],
  );
  assert.equal(partial.coverage.failed, 3);
  assert.equal(partial.coverage.excluded, 1);
  assert.equal(partial.partial, true);
  assert.equal(
    (await sampleProject(link, new AbortController().signal, false)).sample,
    undefined,
  );
  const analysis = analyzeImports(partial.files);
  assert.deepEqual(analysis.warnings, ["broken.py"]);
  assert.ok(analysis.relations.some((r) => r.name === ".missing" && !r.target));
  assert.ok(analysis.relations.some((r) => r.name === "os" && !r.target));
  for (const [n, size, limit] of [
    [41, 1, 40],
    [11, 200000, 10],
  ]) {
    fixture(
      Array.from({ length: n }, (_, i) => blob(i + ".md", size)),
      () => new Response("x".repeat(size)),
    );
    const capped = await load();
    assert.equal(capped.files.length, limit);
    assert.equal(capped.coverage.limited, 1);
    assert.equal(requests.length, limit + 2);
  }
  const many = Array.from({ length: 15 }, (_, i) => blob(i + ".py", 1));
  fixture(many, (path) =>
    path === "0.py"
      ? new Response(null, { status: 429, headers: { "retry-after": "90" } })
      : new Response("x"),
  );
  const limited = await load();
  assert.equal(limited.coverage.throttled, true);
  assert.ok(limited.coverage.reset);
  assert.equal(limited.files.length, 4);
  assert.equal(limited.coverage.limited, 10);
  assert.equal(requests.length, 7);
  const c = new AbortController();
  fixture(
    many,
    (_, signal) =>
      new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
        queueMicrotask(() => c.abort());
      }),
  );
  await assert.rejects(load(c), { name: "AbortError" });
  assert.equal(requests.length, 7);
  fixture(many, () => new Response("z"));
  const retry = await load(new AbortController(), sha);
  assert.equal(retry.partial, false);
  assert.equal(retry.files.length, 15);
  assert.ok(retry.files.every((f) => f.text === "z"));
  assert.ok(requests.every((url) => url.includes(sha)));
  console.log(
    "Pinned retry, cancellation, throttling, partial source, syntax and caps passed",
  );
} finally {
  globalThis.fetch = fetchOriginal;
}

if (process.env.REAL) {
  const revision = "3a9796cf19902af0f7e677391b340f1ae4128433";
  const snapshot = await analyze(
    "https://github.com/octocat/octocat.github.io",
    AbortSignal.timeout(30000),
    revision,
  );
  assert.equal(snapshot.sha, revision);
  assert.equal(snapshot.partial, false);
  assert.equal(snapshot.files.length, 5);
  assert.ok(
    snapshot.files.some(
      (f) => f.path === "index.html" && /<html/i.test(f.text),
    ),
  );
  assert.deepEqual(analyzeImports(snapshot.files).warnings, []);
  console.log("Real public snapshot verified", revision);
}
