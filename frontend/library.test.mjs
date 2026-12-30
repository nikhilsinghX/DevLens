import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const local = process.env.LOCAL_WORKSPACE;
const server =
  local || process.env.SITE
    ? null
    : await preview({
        root: "web",
        preview: { host: "127.0.0.1", port: 4194, strictPort: true },
      });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
const site = local
  ? "http://127.0.0.1:3000"
  : process.env.SITE || "http://127.0.0.1:4194";
try {
  const p = await browser.newPage({
    viewport: { width: Number(process.env.AUDIT_WIDTH || 360), height: 840 },
  });
  p.setDefaultTimeout(16000);
  p.setDefaultNavigationTimeout(60000);
  const key = "devlens:library:v1";
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const library = p.locator(".library34");
  const expand = async () => {
    await library.waitFor();
    if (!(await library.locator("details").evaluate((e) => e.open)))
      await library.locator("summary").click();
  };
  const group = (title) =>
    library.locator("section").filter({ hasText: title });
  const storage = () => p.evaluate((k) => localStorage.getItem(k), key);
  const a = "a".repeat(40),
    b = "b".repeat(40);
  let sha = a,
    missing = false;
  const requests = [];
  await p.route("https://api.github.com/**", (r) => {
    const url = r.request().url();
    requests.push(url);
    return r.fulfill({
      json: url.includes("/commits/")
        ? { sha }
        : {
            tree: [
              {
                type: "blob",
                size: 46,
                path: missing ? "other.py" : "main.py",
                mode: "100644",
              },
            ],
          },
    });
  });
  await p.route("https://raw.githubusercontent.com/**", (r) =>
    r.fulfill({
      body:
        "print('private fixture')\nprint('" +
        (r.request().url().includes(a) ? "old" : "new") +
        "')\nprint(3)",
    }),
  );
  await p.goto(site + (local ? "/#dashboard" : ""));
  const load = async () => {
    await p.locator("input[name=url]").fill("https://github.com/example/learn");
    await click("Analyze");
    await p.locator(".brief29").waitFor();
  };
  const home = () => click("← DevLens / New repository");
  if (local) {
    await p.locator(".fileRow").first().click();
    await p.getByLabel("Select line 1", { exact: true }).click();
  } else {
    await load();
    await p.getByRole("link", { name: "Source", exact: true }).click();
    await click("Select line 2");
    await click("Extend");
    await click("Select line 3");
  }
  await click("Save repository");
  await click("Bookmark selection");
  await expand();
  assert.equal(await group("Saved repositories").locator("a").count(), 1);
  const bookmark = group("Source bookmarks").locator("a");
  const hash = await bookmark.getAttribute("href");
  assert.ok(hash.includes(local ? "start=1&end=1" : "line=2&end=3"));
  assert.doesNotMatch(await storage(), /private fixture/);
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await p.reload();
  await expand();
  await bookmark.waitFor();
  if (local) {
    await p.goto(site + "/#dashboard");
    await expand();
    await bookmark.click();
    await p.locator("#localSelection").waitFor();
    assert.ok(p.url().endsWith(hash));
    await p.goto(site + "/#overview");
    const guide = p.locator("#walkthrough");
    await guide.getByText("Start walkthrough").click();
    await guide.getByText("Show hint").click();
    const hint = await guide.locator("button + p").innerText();
    assert.ok(hint.trim());
    const title = await guide.locator("h3").innerText();
    await p.reload();
    await guide.locator("h3").waitFor();
    assert.equal(await guide.locator("h3").innerText(), title);
    assert.equal(await guide.locator("button + p").innerText(), hint);
    console.log("Local snapshot, range and lesson restored");
  } else {
    await home();
    sha = b;
    await load();
    await expand();
    await group("Source bookmarks")
      .getByText(/Different revision/)
      .waitFor();
    requests.length = 0;
    await bookmark.click();
    await p.locator("#sourceLine").filter({ hasText: "old" }).waitFor();
    assert.equal(await p.locator(".selected30").count(), 2);
    assert.ok(
      requests.some((x) => x.includes(a)) &&
        !requests.some((x) => x.includes("/commits/")),
    );
    await home();
    missing = true;
    await expand();
    await bookmark.click();
    await p.locator("#missing").waitFor();
    assert.equal(await p.locator("#sourceLine").count(), 0);
    console.log("Pinned range, changed revision and missing path passed");
    await home();
    await click("Try example");
    await p.getByRole("link", { name: "Overview", exact: true }).click();
    const guide = p.locator("#walkthrough");
    const answer = (name) =>
      guide.getByRole("button", { name, exact: true }).click();
    await answer("Start walkthrough");
    await answer("main.py");
    await answer("Next concept");
    await answer("Show hint");
    await home();
    await p.reload();
    await expand();
    await group("Learning progress")
      .getByText(/1\/3 solved/)
      .click();
    await guide.getByText("Practice 2 / 3").waitFor();
    assert.equal(await guide.locator("progress").getAttribute("value"), "1");
    console.log("Learning progress and step restored");
  }
  await expand();
  await group("Source bookmarks")
    .getByRole("button", { name: "Remove" })
    .click();
  assert.equal(await group("Source bookmarks").count(), 0);
  await p.evaluate(() => localStorage.setItem("unrelated", "safe"));
  await click("Clear reading library");
  await click("Keep library");
  assert.ok(await storage());
  await click("Clear reading library");
  await click("Confirm clear");
  await library.getByText("Library cleared.").waitFor();
  assert.equal(await storage(), null);
  assert.equal(
    await p.evaluate(() => localStorage.getItem("unrelated")),
    "safe",
  );
  if (!local) {
    await p.locator("#walkthrough").getByText("Start walkthrough").waitFor();
    await home();
    await p.evaluate((k) => localStorage.setItem(k, "{"), key);
    await p.reload();
    await library.getByText(/Library storage unavailable/).waitFor();
    await expand();
    await click("Clear reading library");
    await click("Confirm clear");
    assert.equal(await storage(), null);
  }
  console.log("Delete, cancel, clear and storage isolation passed");
} finally {
  await browser.close();
  await server?.close();
}
