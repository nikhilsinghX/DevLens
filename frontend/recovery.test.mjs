import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

const site = process.env.SITE || "http://127.0.0.1:4182";
const server = process.env.SITE
  ? null
  : await preview({
      root: "web",
      preview: { host: "127.0.0.1", port: 4182, strictPort: true },
    });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
try {
  const p = await browser.newPage({
    viewport: { width: Number(process.env.AUDIT_WIDTH || 390), height: 900 },
  });
  p.setDefaultTimeout(20000);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const status = (text) =>
    p.locator(".progress41").filter({ hasText: text }).waitFor();
  const alert = (text) =>
    p.getByRole("alert").filter({ hasText: text }).waitFor();
  const sha = "a".repeat(40);
  let heads = 0,
    slow = true;
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  await p.addInitScript(() => {
    const original = window.setTimeout;
    window.setTimeout = (fn, ms, ...args) => {
      if (ms === 45000) window.triggerDeadline = fn;
      return original(fn, ms, ...args);
    };
  });
  await p.route("https://api.github.com/**", async (r) => {
    if (r.request().url().endsWith("/commits/HEAD")) {
      heads++;
      return r.fulfill({ json: { sha } });
    }
    assert.ok(r.request().url().includes(sha));
    return r.fulfill({
      json: {
        tree: ["main.py", "index.html"].map((path) => ({
          path,
          type: "blob",
          size: 10,
          mode: "100644",
        })),
        truncated: false,
      },
    });
  });
  await p.route("https://raw.githubusercontent.com/**", async (r) => {
    const url = r.request().url();
    assert.ok(url.includes(sha));
    if (slow && url.endsWith("index.html")) return;
    await r.fulfill({
      body: url.endsWith("main.py") ? "answer = 1" : "<p>one</p>",
    });
  });
  await p.goto(site, { timeout: 60000 });
  await p.locator("input[name=url]").fill("https://github.com/demo/recovery");
  await click("Analyze");
  await status(/1 of 2 checked.*1 loaded/);
  assert.equal(await p.locator("progress").getAttribute("value"), "1");
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  if (process.env.CAPTURE41)
    await p.screenshot({ path: "../.local/m41-progress.png" });
  await click("Cancel");
  await alert(/Import stopped/);
  await click("Retry import");
  await status(/1 of 2 checked/);
  await p.evaluate(() => window.triggerDeadline());
  await alert(/timed out after 45 seconds/);
  await click("Retry import");
  await status(/1 of 2 checked/);
  await p.context().setOffline(true);
  await alert(/offline/);
  await p.context().setOffline(false);
  slow = false;
  await click("Retry import");
  await p.locator(".brief29").waitFor();
  assert.equal(heads, 1);
  assert.equal(await p.locator(".reader30").count(), 0);
  await p.getByRole("link", { name: "Source", exact: true }).click();
  await p.locator(".reader30").filter({ hasText: "one" }).waitFor();
  await p.getByRole("button", { name: "Select line 1", exact: true }).click();
  await p.getByRole("link", { name: "Summary", exact: true }).click();
  await p.getByRole("link", { name: "Source", exact: true }).click();
  await p.locator("#sourceLine").waitFor();
  for (let i = 0; i < 2; i++) {
    await click("← DevLens / New repository");
    await p.locator("input[name=url]").fill("https://github.com/demo/recovery");
    await click("Analyze");
    await p.locator(".brief29").waitFor();
    assert.equal(await p.locator(".reader30").count(), 0);
  }
  assert.equal(heads, 3);
  assert.deepEqual(errors, []);
  console.log(
    "Progress counts, cancel, deadline, offline recovery, pinned retry and repeated launches passed",
  );
} finally {
  await browser.close();
  await server?.close();
}
