import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";

const site = process.env.SITE || "http://127.0.0.1:4179";
const server = process.env.SITE
  ? null
  : await preview({
      root: "web",
      preview: { host: "127.0.0.1", port: 4179, strictPort: true },
    });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).click();
const view = (p, name) =>
  p
    .getByRole("navigation", { name: "Repository views" })
    .getByRole("link", { name, exact: true })
    .click();
const rev = (name) => name[0].repeat(40);
const url = (name, line = 2) =>
  site +
  "/#Source?repo=org%2F" +
  name +
  "&rev=" +
  rev(name) +
  "&file=main.py&line=" +
  line;
const library = (p) =>
  p.evaluate(() => localStorage.getItem("devlens:library:v1") || "");
const selected = (p, name) =>
  p.locator("#sourceLine").filter({ hasText: name }).waitFor();
const gate = () => {
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  return { release, ready };
};
try {
  const errors = [];
  const width = Number(process.env.AUDIT_WIDTH || 1440);
  const contexts = await Promise.all([
    browser.newContext({ viewport: { width, height: 900 } }),
    browser.newContext({ viewport: { width, height: 900 } }),
  ]);
  const [a, b] = await Promise.all(contexts.map((c) => c.newPage()));
  let pending,
    offline = false;
  const requests = [];
  for (const p of [a, b]) {
    p.setDefaultTimeout(15000);
    p.setDefaultNavigationTimeout(60000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("https://raw.githubusercontent.com/**", (r) => {
      const [, org, name, sha, file] = new URL(
        r.request().url(),
      ).pathname.split("/");
      requests.push([org, name, sha]);
      return r.fulfill({ body: files(name)[file] });
    });
    await p.route("https://api.github.com/**", async (r) => {
      const name = new URL(r.request().url()).pathname.split("/")[3];
      if (p === a && offline) return r.fulfill({ status: 404 });
      if (p === a && pending) {
        const locked = pending;
        pending = null;
        locked.start.release();
        await locked.end.ready;
      }
      return r
        .fulfill({
          json: {
            truncated: name === "alpha",
            tree: Object.entries(files(name)).map(([path, body]) => ({
              type: "blob",
              path,
              mode: "100644",
              size: Buffer.byteLength(body),
            })),
          },
        })
        .catch(() => {});
    });
  }
  function files(name) {
    return {
      "main.py": "# example\n" + name + " = 1\nprint(" + name + ")",
      "index.html":
        "<h1>" +
        name +
        '</h1><script>document.body.textContent="EXECUTED"</script><button onclick="this.textContent=123">Inspect</button>',
    };
  }
  await Promise.all([a.goto(url("alpha")), b.goto(url("beta"))]);
  await Promise.all([selected(a, "alpha"), selected(b, "beta")]);
  await button(a, "Save repository");
  await button(a, "Bookmark selection");
  await button(b, "Save repository");
  assert.match(await library(a), /alpha/);
  assert.match(await library(b), /beta/);
  assert.doesNotMatch(await library(b), /alpha/);
  assert.doesNotMatch(await library(a), /beta/);
  await button(a, "Extend");
  await button(a, "Select line 3");
  assert.equal(await a.locator(".selected30").count(), 2);
  await a.goBack();
  await selected(a, "alpha");
  await a.waitForFunction(
    () => document.querySelectorAll(".selected30").length === 1,
  );
  await a.goForward();
  await a.waitForFunction(
    () => document.querySelectorAll(".selected30").length === 2,
  );
  await a.reload();
  await selected(a, "alpha");
  assert.equal(await a.locator(".selected30").count(), 2);
  console.log("Independent libraries and selection history passed");
  await view(a, "Summary");
  const retry = (pending = { start: gate(), end: gate() });
  await button(a, "Retry import");
  await retry.start.ready;
  await view(a, "Source");
  retry.end.release();
  await selected(a, "alpha");
  await button(a, "Select line 1");
  await a.locator("#sourceLine").filter({ hasText: "example" }).waitFor();
  const old = (pending = { start: gate(), end: gate() });
  await a.goto(url("beta"));
  await old.start.ready;
  await a.goto(url("charlie"));
  await selected(a, "charlie");
  old.end.release();
  await view(a, "Imports");
  await view(a, "Source");
  await selected(a, "charlie");
  assert.doesNotMatch(await a.locator(".reader30").innerText(), /beta/);
  await selected(b, "beta");
  await a.goto(url("charlie", 99));
  await a.locator("#missing").waitFor();
  assert.equal(await a.locator(".reader30").count(), 0);
  await a.goto(url("charlie").replace("main.py", "gone.py"));
  await a.locator("#missing").waitFor();
  assert.equal(await a.locator(".reader30").count(), 0);
  assert.equal(await a.locator(".files30 [aria-pressed=true]").count(), 0);
  offline = true;
  await a.goto(url("alpha"));
  await a.getByRole("alert").filter({ hasText: "Could not restore" }).waitFor();
  await a.reload();
  await a.getByRole("alert").filter({ hasText: "Could not restore" }).waitFor();
  assert.equal(await a.locator(".publicApp").count(), 0);
  offline = false;
  await a.reload();
  await selected(a, "alpha");
  console.log(
    "Superseded retry, rapid switch, unavailable file and failed reload passed",
  );
  await view(a, "Live preview");
  await view(b, "Live preview");
  for (const [p, name] of [
    [a, "alpha"],
    [b, "beta"],
  ]) {
    await button(p, "Start preview");
    const frame = p.frameLocator("iframe");
    await frame.getByRole("heading", { name }).waitFor();
    await frame.getByText("Inspect", { exact: true }).click();
    await p.locator(".viewer article").waitFor();
    assert.equal(await frame.locator("button").innerText(), "Inspect");
    assert.equal(await frame.locator("[onclick]").count(), 0);
  }
  const nonce = () => a.locator("iframe").getAttribute("srcdoc");
  const first = await nonce();
  await button(a, "Restart preview");
  await a.frameLocator("iframe").getByText("alpha").waitFor();
  assert.notEqual(await nonce(), first);
  assert.equal(await a.locator(".viewer article").count(), 0);
  await button(a, "Stop preview");
  assert.equal(await a.locator("iframe").count(), 0);
  await button(a, "Start preview");
  await a.frameLocator("iframe").getByText("alpha").waitFor();
  // Advance only the page's wall clock, leaving the scheduled timer asleep.
  await a.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 301000;
    window.dispatchEvent(new Event("pageshow"));
    Date.now = now;
  });
  await a.getByText("Expired after five minutes.", { exact: true }).waitFor();
  assert.equal(await a.locator("iframe").count(), 0);
  await b.frameLocator("iframe").getByText("beta").waitFor();
  await b.locator(".viewer article").waitFor();
  await button(a, "Start preview");
  await a.frameLocator("iframe").getByText("alpha").waitFor();
  await a.goto(url("charlie"));
  await selected(a, "charlie");
  assert.equal(await a.locator("iframe").count(), 0);
  assert.ok(
    requests.length > 0 &&
      requests.every(([org, name, sha]) => org === "org" && sha === rev(name)),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Blocked scripts, independent previews, restart, expiry and cleanup passed",
  );
} finally {
  await browser.close();
  await server?.close();
}
