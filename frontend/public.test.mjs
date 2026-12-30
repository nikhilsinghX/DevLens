import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const server = process.env.SITE
  ? null
  : await preview({
      root: "web",
      preview: { host: "127.0.0.1", port: 4177, strictPort: true },
    });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
const view = (page, name) =>
  page
    .getByRole("navigation", { name: "Repository views" })
    .getByRole("link", { name, exact: true })
    .click();
try {
  for (const width of [360, 390, 768, 1440]) {
    const p = await browser.newPage({
      viewport: { width, height: 890 },
      reducedMotion: width === 360 ? "reduce" : "no-preference",
    });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    p.setDefaultTimeout(10000);
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.testCopy = value;
          },
        },
      });
    });
    await p.clock.install();
    await p.goto(process.env.SITE || "http://127.0.0.1:4177");
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const fits = async () =>
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await p.getByText("Try example").waitFor();
    await fits();
    if (width === 360) {
      assert.equal(
        await p
          .locator(".landing form button")
          .evaluate((el) => getComputedStyle(el).transitionDuration),
        "0s",
      );
    }
    await click("routes.py");
    await p.getByText("Follow the import", { exact: true }).waitFor();
    await click("Open sample source");
    await p.locator("#sourceLine").filter({ hasText: "def trail" }).waitFor();
    const reader = p.locator(".reader30");
    const find = reader.getByLabel("Find in file");
    await reader.locator(".tok-keyword").first().waitFor();
    await p.getByText("Skip to active view").focus();
    await p.keyboard.press("Enter");
    assert.equal(
      await p.evaluate(() =>
        document.activeElement?.getAttribute("aria-label"),
      ),
      "Source",
    );
    const gutter = reader.locator(".row30 button");
    assert.equal(
      await reader.locator('.row30 button[tabindex="0"]').count(),
      1,
    );
    await gutter.first().focus();
    await p.keyboard.press("ArrowDown");
    assert.ok(
      await gutter.nth(1).evaluate((el) => el === document.activeElement),
    );
    await p.keyboard.press("Home");
    assert.ok(
      await gutter.first().evaluate((el) => el === document.activeElement),
    );
    if (width <= 768) {
      const sizes = await p
        .locator(".publicApp nav a,.tools30 button,.files30 button")
        .evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().height),
        );
      assert.ok(
        sizes.every((h) => h >= 44),
        JSON.stringify(sizes),
      );
    }
    await find.fill("TRAIL");
    await reader.getByText("1 / 2").waitFor();
    await click("Next match");
    await reader.getByText("2 / 2").waitFor();
    await find.press("Enter");
    await reader.getByText("1 / 2").waitFor();
    await find.fill("()");
    await reader.locator("mark").first().waitFor();
    await find.fill("");
    await click("Copy file");
    assert.equal(
      await p.evaluate(() => window.testCopy),
      'def trail():\n    return "River trail"',
    );
    await click("Copy selection");
    assert.equal(await p.evaluate(() => window.testCopy), "def trail():");
    await click("Extend");
    await click("Select line 2");
    assert.match(p.url(), /line=1&end=2/);
    assert.equal(await reader.locator(".selected30").count(), 2);
    await click("Fullscreen");
    await click("Exit fullscreen");
    await fits();
    await p.goBack();
    await reader.getByText("L1", { exact: true }).waitFor();
    await p.goBack();
    await click("Try example");
    const brief = p.getByRole("region", { name: "Project summary" });
    await brief.getByText("Static HTML available").waitFor();
    assert.match(await brief.innerText(), /Explore two walking trails/);
    assert.match(await brief.innerText(), /Python/);
    assert.match(await brief.innerText(), /Python start unconfirmed/);
    assert.equal(
      await p.locator(".study:visible,.viewer:visible,#Source:visible").count(),
      0,
    );
    await fits();
    assert.ok(
      await brief
        .locator(".facts29")
        .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
    );
    await brief.getByText("Stack clues").click();
    await p.locator("#Stack").waitFor();
    assert.match(p.url(), /#Stack\?/);
    await p.goBack();
    await brief.waitFor();
    await brief.locator(".facts29 button").first().click();
    await p.locator("#sourceLine").waitFor();
    await p.goBack();
    await brief.waitFor();
    await click("Explore reading order");
    const study = p.locator(".study");
    const tour = p.getByRole("region", { name: "Guided learning" });
    const choose = (label) =>
      tour.getByRole("button", { name: label, exact: true }).click();
    await choose("Skip guide");
    await choose("Show guided learning");
    await tour.getByText("Find a starting file").waitFor();
    assert.equal(await tour.locator(".citation").count(), 0);
    await choose("routes.py");
    await tour.getByText(/Try again/).waitFor();
    await choose("main.py");
    await choose("Next concept");
    await choose("Show hint");
    await choose("View source · routes.py:1");
    await p.locator("#sourceLine").filter({ hasText: "def trail" }).waitFor();
    assert.equal(await p.locator(".learning27").count(), 1);
    assert.equal(await tour.count(), 0);
    await p.getByText("Back to guided learning").click();
    await choose("main.py references routes");
    await choose("Next concept");
    await choose("Show practice preview");
    await choose("Launch practice preview");
    const practice = tour.frameLocator("iframe");
    await practice.locator("summary").first().click();
    await tour.getByText(/Try again/).waitFor();
    await practice.locator("h1").click();
    await tour.getByText(/Correct.*h1/).waitFor();
    await fits();
    await choose("Review results");
    await tour
      .getByText(/3 of 3 checks solved.*2 checks needed a retry/)
      .waitFor();
    await tour
      .getByText(/What could break if the import disappeared/)
      .waitFor();
    await choose("Restart walkthrough");
    await choose("Skip question");
    await choose("Skip question");
    await tour
      .getByRole("button", { name: "Line 5", exact: true })
      .press("Enter");
    await choose("Review results");
    await tour.getByText(/1 of 3 checks solved.*2 skipped/).waitFor();
    await choose("Review · Explain a dependency");
    await choose("Previous");
    await choose("Skip guide");
    console.log(
      width,
      "Guided entry, dependency, HTML click, keyboard choice, review, retry and skip passed",
    );

    await study
      .locator("blockquote")
      .filter({ hasText: "Explore two walking trails" })
      .waitFor();
    await study.getByRole("button", { name: "→ routes.py" }).click();
    await study.getByRole("button", { name: "← main.py" }).click();
    await study.getByRole("button", { name: "Import at main.py:1" }).click();
    await p.locator("#sourceLine").filter({ hasText: "from routes" }).waitFor();
    await view(p, "Overview");
    await study.locator("ol").getByText("routes.py:1", { exact: true }).click();
    await p.locator("#sourceLine").filter({ hasText: "def trail" }).waitFor();
    await view(p, "Overview");
    await study
      .locator("ol button")
      .filter({ hasText: "Import · main.py:1" })
      .click();
    await p.locator("#sourceLine").filter({ hasText: "from routes" }).waitFor();
    await fits();
    await p.getByLabel("Filter paths").fill("routes");
    assert.equal(await p.locator(".files30 button[aria-pressed]").count(), 1);
    await view(p, "Live preview");
    await click("Start preview");
    const frame = p.frameLocator("iframe");
    await frame.locator("summary").first().click();
    await frame.locator("details[open]").waitFor();
    await p
      .locator(".viewer article")
      .filter({ hasText: "summary · lines 6" })
      .waitFor();
    await p
      .locator(".viewer article")
      .getByText(/native browser behavior/)
      .waitFor();
    await click("Restart preview");
    await click("Mobile width");
    await click("Stop preview");
    assert.equal(await p.locator("iframe").count(), 0);
    await click("Start preview");
    await frame.locator("h1").click();
    await click("Open in Code explorer");
    await p
      .locator("#sourceLine")
      .filter({ hasText: "Weekend walks" })
      .waitFor();
    assert.equal(await p.getByLabel("Filter paths").inputValue(), "");
    await p
      .locator('.files30 [aria-pressed=true][aria-label="index.html"]')
      .waitFor();
    await reader.locator(".crumb30").getByText("index.html").waitFor();
    assert.ok((await reader.locator(".tok-tagName").count()) > 0);
    await click("Extend");
    await click("Select line 6");
    await p.goBack();
    await p
      .locator("#sourceLine")
      .filter({ hasText: "Weekend walks" })
      .waitFor();
    console.log(
      width,
      "Explorer syntax, literal search, copy, fullscreen, ranges and preview reveal passed",
    );
    await fits();
    await view(p, "Live preview");
    await p.clock.fastForward(301000);
    await p.getByText("Expired after five minutes.").waitFor();
    assert.equal(await p.locator("iframe").count(), 0);
    await click("← DevLens / New repository");
    const live = process.env.REAL && width === 1440;
    if (!live) {
      await p.route("https://api.github.com/**", (r) =>
        r.fulfill({
          json: r.request().url().includes("/commits/")
            ? { sha: "a".repeat(40) }
            : {
                tree: [
                  {
                    path: "index.html",
                    mode: "100644",
                    type: "blob",
                    size: 25,
                  },
                ],
              },
        }),
      );
      await p.route("https://raw.githubusercontent.com/**", (r) =>
        r.fulfill({ body: "<h1>Imported fixture</h1>" }),
      );
    }
    await p
      .locator("input[name=url]")
      .fill("https://github.com/octocat/octocat.github.io");
    await click("Analyze");
    await p
      .locator(".publicApp, [role=alert]")
      .first()
      .waitFor({ timeout: 50000 });
    if (await p.locator("[role=alert]").count())
      throw Error(await p.locator("[role=alert]").first().innerText());
    assert.equal(await p.locator(".walk33").count(), 0);
    if (!live)
      assert.doesNotMatch(
        await p.locator(".publicApp").innerText(),
        /Weekend walks|River trail|walks\.css/,
      );
    console.log(width, await p.locator(".publicApp>p").innerText());
    await view(p, "Live preview");
    await click("Start preview");
    await p.frameLocator("iframe").locator("body").waitFor();
    assert.equal(
      await p.locator('select[aria-label="HTML entry"] option').count(),
      1,
    );
    if (!live)
      assert.equal(await frame.locator("h1").innerText(), "Imported fixture");
    else {
      const body = await frame.locator("body").innerText();
      assert.match(body, /octocat/i);
      assert.doesNotMatch(body, /Weekend walks|Imported fixture/);
    }
    assert.equal(await p.getByText("Built-in example").count(), 0);
    await fits();
    assert.deepEqual(errors, []);
    await p.close();
  }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(8000);
  let mode = "empty";
  const sha = "c".repeat(40);
  let heads = 0;
  let release;
  const blocked = new Promise((resolve) => {
    release = resolve;
  });
  let started;
  const waiting = new Promise((resolve) => {
    started = resolve;
  });
  const blob = (path) => ({ path, size: 7, mode: "100644", type: "blob" });
  await page.route("https://api.github.com/**", (r) => {
    if (r.request().url().includes("/commits/")) heads++;
    if (mode === "slow") {
      started();
      return blocked.then(() => r.fulfill({ status: 500 })).catch(() => {});
    }
    if (mode === "partial" && !r.request().url().includes("/commits/"))
      return r.fulfill({
        json: {
          tree: ["main.py", "missing.py", "index.html", "bad.py"].map(
            (path) => ({
              ...blob(path),
              size: Buffer.byteLength(
                path === "main.py" ? "import missing" : "from ... import (",
              ),
            }),
          ),
        },
      });
    if (mode === "empty") return r.fulfill({ status: 409 });
    if (mode === "denied") return r.fulfill({ status: 403 });
    if (mode === "limited") return r.fulfill({ status: 429 });
    if (r.request().url().includes("/commits/"))
      return r.fulfill({ json: { sha } });
    if (mode === "treeLimit" || mode === "readme")
      return r.fulfill({ status: 429 });
    return r.fulfill({
      json: {
        truncated: true,
        tree: [
          "backend/pyproject.toml",
          "frontend/package.json",
          "backend/app/main.py",
          "frontend/src/main.tsx",
          ".env",
          "logo.png",
          ...Array.from({ length: 50 }, (_, i) => "docs/" + i + ".html"),
        ].map(blob),
      },
    });
  });
  await page.route("https://raw.githubusercontent.com/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (mode === "partial") {
      if (path.endsWith("missing.py")) return r.fulfill({ status: 404 });
      return r.fulfill({
        body: path.endsWith("main.py")
          ? "import missing"
          : path.endsWith("bad.py")
            ? "from ... import ("
            : "<p>short</p>",
      });
    }
    if (mode === "readme" && !path.endsWith("/README.md"))
      return r.fulfill({ status: 404 });
    return r.fulfill({ body: "fixture" });
  });
  await page.goto(process.env.SITE || "http://127.0.0.1:4177");
  await page
    .locator("input[name=url]")
    .fill("https://github.com/example/project");
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await button("Analyze");
  await page.getByText(/no commits yet/).waitFor();
  mode = "limited";
  await button("Analyze");
  await page
    .getByText(/rate limit reached/)
    .first()
    .waitFor();
  mode = "readme";
  await button("Analyze");
  await page.getByText(/1 of 24 common paths/).waitFor();
  await view(page, "Imports");
  await page.getByText(/Dependencies remain unknown/).waitFor();
  await view(page, "Live preview");
  await page.getByText("Preview unavailable", { exact: true }).waitFor();
  assert.equal(await page.getByText("Start preview").count(), 0);
  await view(page, "Summary");
  const before = heads;
  mode = "slow";
  await button("Retry import");
  await waiting;
  await button("Cancel");
  release();
  await page.getByText(/Import stopped/).waitFor();
  await page.getByText(/1 of 24 common paths/).waitFor();
  mode = "denied";
  await button("Retry import");
  await page.getByText(/Previous results retained/).waitFor();
  mode = "treeLimit";
  await button("Retry import");
  await page.getByText(/24 of 24 common paths/).waitFor();
  assert.match(await page.locator(".publicApp>p").innerText(), /ccccccccc/);
  assert.match(
    await page.locator(".trail").locator("..").innerText(),
    /backend\/pyproject.toml/,
  );
  mode = "partial";
  await button("Retry import");
  await page.getByText(/2 of 4 eligible/).waitFor();
  await view(page, "Imports");
  await page.getByText(/Syntax warnings in 1/).waitFor();
  await page.getByText("Unresolved", { exact: true }).first().waitFor();
  assert.equal(await page.getByText(/Possible file · missing.py/).count(), 0);
  await view(page, "Live preview");
  await page.getByText("Preview unavailable", { exact: true }).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  await view(page, "Summary");
  mode = "nested";
  await button("Retry import");
  await page.getByText(/40 of 54 eligible/).waitFor();
  assert.equal(heads, before, "Retry must keep the original revision");
  await page.getByText(/incomplete tree/).waitFor();
  await page.getByText(/2 excluded.*14 skipped/).waitFor();
  await page.locator(".coverage summary").click();
  for (const dir of ["frontend", "backend", "frontend/src", "backend/app"])
    await page.getByText(dir + " · 1/1", { exact: true }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "Intake checks passed: empty, README only, retry failure, pinned fallback, nested manifests, truncation and caps",
  );
  await page.unroute("https://api.github.com/**");
  await page.unroute("https://raw.githubusercontent.com/**");
  const fixture = {
    "main.py":
      "import numpy as np\nimport os, sys\nfrom pathlib import Path\nimport re # regex" +
      "\n# more code".repeat(80),
    "src/view.ts": 'import {a} from "./lib"',
    "src/lib.ts": "export const a=1",
  };
  await page.route("https://api.github.com/**", (r) =>
    r.fulfill({
      json: r.request().url().includes("/commits/")
        ? { sha }
        : {
            tree: Object.keys(fixture).map((path) => ({
              ...blob(path),
              size: Buffer.byteLength(fixture[path]),
            })),
          },
    }),
  );
  await page.route("https://raw.githubusercontent.com/**", (r) =>
    r.fulfill({
      body: fixture[
        r
          .request()
          .url()
          .split(sha + "/")[1]
      ],
    }),
  );
  async function reopen() {
    await button("← DevLens / New repository");
    await page
      .locator("input[name=url]")
      .fill("https://github.com/example/project");
    await button("Analyze");
    await page.locator(".brief29").waitFor();
  }
  await reopen();
  await view(page, "Live preview");
  await page.getByText("Preview unavailable", { exact: true }).waitFor();
  assert.equal(await page.locator(".viewer button,iframe").count(), 0);
  await view(page, "Imports");
  assert.equal(await page.locator(".trail span").count(), 5);
  await button("main.py:2 → sys");
  await page
    .locator("#sourceLine")
    .filter({ hasText: "import os, sys" })
    .waitFor();
  const exact = page.url();
  assert.match(
    exact,
    /#Source\?repo=example%2Fproject&rev=c{40}&file=main.py&line=2/,
  );
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    scrollTo(0, 300);
    document.querySelector("[data-source-pane]").scrollTop = 165;
  });
  await page.waitForTimeout(220);
  await page.reload();
  await page
    .locator("#sourceLine")
    .filter({ hasText: "import os, sys" })
    .waitFor();
  await page.waitForFunction(
    () =>
      Math.abs(scrollY - 300) < 3 &&
      Math.abs(document.querySelector("[data-source-pane]").scrollTop - 165) <
        3,
  );
  const tab = await browser.newPage();
  tab.setDefaultTimeout(8000);
  await tab.addInitScript(() => {
    for (const key of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, key, {
        get() {
          throw Error("denied");
        },
      });
  });
  const requests = [];
  await tab.route("https://api.github.com/**", (r) => {
    requests.push(r.request().url());
    return r.fulfill({
      json: {
        tree: Object.keys(fixture).map((path) => ({
          ...blob(path),
          size: Buffer.byteLength(fixture[path]),
        })),
      },
    });
  });
  await tab.route("https://raw.githubusercontent.com/**", (r) =>
    r.fulfill({
      body: fixture[
        r
          .request()
          .url()
          .split(sha + "/")[1]
      ],
    }),
  );
  await tab.goto(exact);
  await tab
    .locator("#sourceLine")
    .filter({ hasText: "import os, sys" })
    .waitFor();
  assert.ok(requests.length === 1 && requests[0].includes("/trees/" + sha));
  await tab.goto(exact.replace("file=main.py", "file=gone.py"));
  await tab.getByRole("alert").filter({ hasText: "unavailable" }).waitFor();
  assert.equal(await tab.locator("#sourceLine").count(), 0);
  await tab.goto(exact.replace(sha, "HEAD"));
  await tab.getByRole("alert").filter({ hasText: "unpinned" }).waitFor();
  await tab.route("https://api.github.com/**", (r) =>
    r.fulfill({ status: 404 }),
  );
  await tab.goto(exact);
  await tab
    .getByRole("alert")
    .filter({ hasText: "Could not restore" })
    .waitFor();
  await tab.close();
  await view(page, "Imports");
  await button("main.py:2 → sys");
  await page.locator("#sourceLine").waitFor();
  await view(page, "Imports");
  await button("Possible file · src/lib.ts");
  await page
    .locator("#sourceLine")
    .filter({ hasText: "export const a" })
    .waitFor();
  await page.goBack();
  await page.locator(".trail").waitFor();
  await page.goBack();
  await page
    .locator("#sourceLine")
    .filter({ hasText: "import os, sys" })
    .waitFor();
  await page.goForward();
  await page.locator(".trail").waitFor();
  await page.goForward();
  console.log(
    "Pinned source, reload scroll, fresh tab, storage denial, missing file/revision, history passed",
  );
  await page
    .locator("#sourceLine")
    .filter({ hasText: "export const a" })
    .waitFor();
  const files = page.locator(".files30");
  await files.getByRole("button", { name: "src", exact: true }).click();
  assert.equal(await files.locator("[aria-pressed=true]").count(), 0);
  await view(page, "Imports");
  await button("Possible file · src/lib.ts");
  await files.locator('[aria-pressed=true][aria-label="src/lib.ts"]').waitFor();
  await page
    .getByRole("button", { name: "Select line 1", exact: true })
    .click();
  await files.getByRole("button", { name: "main.py", exact: true }).click();
  await page
    .getByRole("button", { name: "Select line 3", exact: true })
    .click({ modifiers: ["Shift"] });
  await page.reload();
  await page.locator("#sourceLine").waitFor();
  assert.equal(await page.locator(".selected30").count(), 3);
  fixture["index.html"] = '<div id="root"></div><script src="app.js"></script>';
  fixture["docs/help.html"] = "<h1>Project help</h1>";
  await reopen();
  await page.locator(".brief29").getByText("Check other HTML pages").waitFor();
  await view(page, "Live preview");
  await button("Start preview");
  await page.getByText(/Preview unavailable.*static content/).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  await page.getByLabel("HTML entry").selectOption("docs/help.html");
  await button("Start preview");
  await page.frameLocator("iframe").getByText("Project help").click();
  await button("Open in Code explorer");
  await page
    .locator("#sourceLine")
    .filter({ hasText: "Project help" })
    .waitFor();
  await view(page, "Live preview");
  await page.getByLabel("HTML entry").selectOption("index.html");
  assert.equal(await page.locator("iframe,.viewer article").count(), 0);
  console.log(
    "Verified source and target links, absent HTML, JS-only entry, real HTML identity and selection reset",
  );
  for (const key of Object.keys(fixture)) delete fixture[key];
  Object.assign(fixture, {
    "api/main.py": "from fastapi import FastAPI\nimport sqlite3",
    "api/requirements.txt": "fastapi",
    "api/README.md": "# Walks\n\nProvides trail search for walkers.",
    "ui/package.json": JSON.stringify({
      description: "Maps the results.",
      dependencies: { react: "18" },
    }),
    "ui/main.tsx": "import React from 'react'",
  });
  await reopen();
  await page.locator(".brief29").getByText("No HTML loaded").waitFor();
  assert.match(await page.locator(".brief29").innerText(), /FastAPI/);
  await view(page, "Overview");
  const guide = page.locator(".study");
  await guide.getByText(/Several possible starting files/).waitFor();
  const select = guide.getByLabel("Project folder");
  await select.selectOption("api/");
  await guide.getByText(/Provides trail search/).waitFor();
  await guide.getByRole("button", { name: /SQLite/ }).click();
  await page
    .locator("#sourceLine")
    .filter({ hasText: "import sqlite3" })
    .waitFor();
  await view(page, "Overview");
  await guide.getByText("Start walkthrough").click();
  await guide.getByText("Skip question").click();
  await guide.getByText("Explain a dependency").waitFor();
  await select.selectOption("ui/");
  await guide.getByText("Start walkthrough").waitFor();
  assert.equal(await guide.getByText("Explain a dependency").count(), 0);
  await guide.getByText("Maps the results.").waitFor();
  assert.doesNotMatch(await guide.innerText(), /SQLite|FastAPI/);
  await guide.getByRole("button", { name: /React/ }).click();
  await page
    .locator("#sourceLine")
    .filter({ hasText: "import React" })
    .waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log("Reading order, folder changes and evidence navigation passed");
  Object.assign(fixture, {
    "api/main.py":
      "from fastapi import FastAPI\napp = FastAPI()\n@app.get('/walks')\ndef walks(): return []",
    "ui/main.tsx": "fetch('/walks')",
    "ui/package.json": JSON.stringify({
      engines: { node: ">=20" },
      scripts: { dev: "EXAMPLE_UNTRUSTED_CONTENT" },
    }),
    "ui/index.html":
      '<button onclick="ignored()">Walks</button>\n<script src="./main.tsx"></script>',
  });
  await reopen();
  await view(page, "Overview");
  const detail = page.locator(".trace26");
  await detail.getByText("GET /walks", { exact: true }).waitFor();
  await detail.getByText(/python -m uvicorn main:app/).waitFor();
  await detail.getByText(/npm run dev/).waitFor();
  assert.doesNotMatch(await detail.innerText(), /EXAMPLE_UNTRUSTED_CONTENT/);
  await detail.getByText("Possible handler · api/main.py:3").click();
  await page.locator("#sourceLine").filter({ hasText: "@app.get" }).waitFor();
  await view(page, "Overview");
  await detail.getByText("Client · ui/main.tsx:1").click();
  await page.locator("#sourceLine").filter({ hasText: "fetch(" }).waitFor();
  await view(page, "Live preview");
  await button("Start preview");
  await page.frameLocator("iframe").getByText("Walks").click();
  await page
    .locator(".viewer article")
    .getByText(/inline event attribute/)
    .waitFor();
  await page.getByText("Files referenced by this page").click();
  await button("Script · disabled · ui/main.tsx");
  await page.locator("#sourceLine").filter({ hasText: "fetch(" }).waitFor();
  await view(page, "Live preview");
  await button("ui/index.html:2");
  await page.locator("#sourceLine").filter({ hasText: "script src" }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "Architecture, setup, possible API match, HTML behavior and disabled script links passed",
  );
  await page.close();
} finally {
  await browser.close();
  await server?.close();
}
