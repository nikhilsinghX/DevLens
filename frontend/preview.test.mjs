import { createServer } from "vite";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
const { example } = await vite.ssrLoadModule("/web/example.ts");
const { renderPage } = await vite.ssrLoadModule("/components/Preview.tsx");
await vite.close();
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(5000);
  await p.route("https://fixture.invalid/", (r) =>
    r.fulfill({ contentType: "text/html", body: "<main></main>" }),
  );
  await p.goto("https://fixture.invalid/");
  const hits = [];
  await p.route("**/*", (route) => {
    hits.push(route.request().url());
    return route.abort();
  });
  await p.setContent('<iframe sandbox="allow-scripts"></iframe>');
  const frame = p.frameLocator("iframe");
  const times = [];
  let bytes = 0;
  for (const [source, expected] of [
    [
      example,
      [
        ["h1", 5],
        ["summary", 6],
      ],
    ],
    [
      '<link rel="stylesheet" href="site.css">\n<section>\n<p>Linked</p>\n</section>',
      [["p", 3]],
    ],
    [
      '<meta http-equiv="refresh" content="0;url=https://example.invalid"><script>parent.postMessage("escaped","*")</script><iframe src="https://example.invalid"></iframe><style>button{background:url(https://example.invalid/x)}</style>\n<button onclick="parent.postMessage(123,\' *\')">Test</button>'.replace(
        "' *'",
        "'*'",
      ),
      [["button", 2]],
    ],
  ]) {
    const start = performance.now();
    const result = await renderPage(
      source,
      "index.html",
      [{ id: 1, path: "site.css" }],
      async () => "p{color:rgb(1,2,3)}",
    );
    bytes = Math.max(bytes, Buffer.byteLength(result.doc));
    await p.evaluate((doc) => {
      window.messages = [];
      window.onmessage = (e) => window.messages.push(e.data);
      document.querySelector("iframe").srcdoc = doc;
    }, result.doc);
    await frame.locator(expected[0][0]).first().waitFor();
    times.push(Math.round(performance.now() - start));
    assert.equal(await frame.locator("script").count(), 1);
    assert.equal(
      await frame.locator("[onclick],iframe,meta[http-equiv=refresh]").count(),
      0,
    );
    for (const [tag, line] of expected) {
      const el = frame.locator(tag).first();
      if (tag === "p")
        assert.equal(
          await el.evaluate((e) => getComputedStyle(e).color),
          "rgb(1, 2, 3)",
        );
      await el.click();
      await p.waitForFunction(() => window.messages.length);
      const msg = await p.evaluate(() => window.messages.shift());
      assert.equal(msg.session, result.nonce);
      assert.equal(result.ranges[msg.index].start, line);
      assert.equal(result.ranges[msg.index].tag, tag);
    }
  }
  assert.deepEqual(hits, []);
  for (const bad of [
    '<div id="root"></div><script src="main.js"></script>',
    "x".repeat(250001),
    "<div>".repeat(100) + "big",
    "<p>x</p>".repeat(4000),
  ])
    await assert.rejects(renderPage(bad, "index.html", [], async () => ""));
  assert.ok((await renderPage(example, "index.html", [], async () => "")).doc);
  console.log({
    times,
    bytes,
    hits,
    mappings: 4,
    rejections: 4,
    recovered: true,
  });
} finally {
  await browser.close();
}
