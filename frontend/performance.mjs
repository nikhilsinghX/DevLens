import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

const server = await preview({
  root: "web",
  preview: { host: "127.0.0.1", port: 4181, strictPort: true },
});
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
const median = (values) =>
  values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
try {
  console.log(browser.version());
  for (const [count, size, maxMs, maxMiB] of [
    [4, 5000, 200, 2],
    [40, 49000, 450, 7],
  ]) {
    const samples = [];
    for (let i = 0; i < 6; i++) {
      const p = await browser.newPage({
        viewport: { width: 1360, height: 900 },
      });
      const cdp = await p.context().newCDPSession(p);
      await p.addInitScript(
        ({ count, size }) => {
          const files = Array.from({ length: count }, (_, i) => ({
            path: i ? "docs/" + i + ".md" : "main.py",
            type: "blob",
            mode: "100644",
            size,
          }));
          const original = window.fetch;
          window.fetch = async (input, options) => {
            const url = String(input);
            if (
              !url.startsWith("https://api.github.com/") &&
              !url.startsWith("https://raw.githubusercontent.com/")
            )
              return original(input, options);
            await new Promise((resolve) => setTimeout(resolve, 20));
            if (url.includes("/commits/"))
              return Response.json({ sha: "a".repeat(40) });
            if (url.includes("/git/trees/"))
              return Response.json({ tree: files, truncated: false });
            const line = url.endsWith("main.py")
              ? "value = 1\n"
              : "# section\n";
            return new Response(line.repeat(size / line.length));
          };
        },
        { count, size },
      );
      await p.goto("http://127.0.0.1:4181");
      await p
        .locator("input[name=url]")
        .fill("https://github.com/sample/bench");
      const heap = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        return (await cdp.send("Runtime.getHeapUsage")).usedSize;
      };
      const before = await heap();
      const elapsed = await p.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const timer = setTimeout(
              () => reject(Error("Summary did not open")),
              60000,
            );
            const start = performance.now();
            const observer = new MutationObserver(() => {
              if (!document.querySelector(".brief29")) return;
              clearTimeout(timer);
              observer.disconnect();
              requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                  resolve(Math.round(performance.now() - start)),
                ),
              );
            });
            observer.observe(document.body, { childList: true, subtree: true });
            document.querySelector("input[name=url]").form.requestSubmit();
          }),
      );
      const memory = +(((await heap()) - before) / 1048576).toFixed(2);
      assert.match(
        await p.locator(".publicApp>p").innerText(),
        new RegExp(count + " of " + count + " eligible"),
      );
      if (i) samples.push([elapsed, memory]);
      await p.close();
    }
    const ms = median(samples.map((s) => s[0]));
    const MiB = median(samples.map((s) => s[1]));
    const passed = ms <= maxMs && MiB <= maxMiB;
    console.log(
      JSON.stringify({ count, size, samples, ms, MiB, maxMs, maxMiB, passed }),
    );
    if (process.argv.includes("--check") && !passed) process.exitCode = 1;
  }
} finally {
  await browser.close();
  await server.close();
}
