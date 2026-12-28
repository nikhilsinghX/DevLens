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
try {
  for (const width of [390, 1440]) {
    const p = await browser.newPage({ viewport: { width, height: 890 } });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    p.setDefaultTimeout(10000);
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
    await click("Try example");
    const study = p.locator(".study");
    await study
      .locator("blockquote")
      .filter({ hasText: "Explore two walking trails" })
      .waitFor();
    await study.getByRole("button", { name: "→ routes.py" }).click();
    await study.getByRole("button", { name: "← main.py" }).click();
    await study.getByRole("button", { name: "Import at main.py:1" }).click();
    await p.locator("#sourceLine").filter({ hasText: "from routes" }).waitFor();
    await study.locator("ol").getByText("routes.py:1", { exact: true }).click();
    await p.locator("#sourceLine").filter({ hasText: "def trail" }).waitFor();
    await study
      .locator("ol button")
      .filter({ hasText: "Import · main.py:1" })
      .click();
    await p.locator("#sourceLine").filter({ hasText: "from routes" }).waitFor();
    await fits();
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
    await fits();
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
                    size: 26,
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
    console.log(width, await p.locator(".publicApp>p").innerText());
    await click("Start preview");
    await p.frameLocator("iframe").locator("body").waitFor();
    assert.equal(await p.locator(".viewer option").count(), 1);
    if (!live)
      assert.equal(await frame.locator("h1").innerText(), "Imported fixture");
    assert.equal(await p.getByText("Built-in example").count(), 0);
    await fits();
    assert.deepEqual(errors, []);
    await p.close();
  }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(8000);
  let mode = "empty";
  const sha = "c".repeat(40);
  const blob = (path) => ({ path, size: 100, mode: "100644", type: "blob" });
  await page.route("https://api.github.com/**", (r) => {
    if (mode === "empty") return r.fulfill({ status: 409 });
    if (mode === "denied") return r.fulfill({ status: 403 });
    if (mode === "limited") return r.fulfill({ status: 429 });
    if (r.request().url().includes("/commits/"))
      return r.fulfill({ json: { sha } });
    if (mode === "treeLimit") return r.fulfill({ status: 429 });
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
    if (mode === "limited" && !path.endsWith("/README.md"))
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
  await page.getByText(/1 of 24 common paths/).waitFor();
  await page.getByText(/Dependencies remain unknown/).waitFor();
  await page.getByText("Preview unavailable", { exact: true }).waitFor();
  assert.equal(await page.getByText("Start preview").count(), 0);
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
  mode = "nested";
  await button("Retry import");
  await page.getByText(/40 of 54 eligible/).waitFor();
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
      "import numpy as np\nimport os, sys\nfrom pathlib import Path\nimport re # regex",
    "src/view.ts": 'import {a} from "./lib"',
    "src/lib.ts": "export const a=1",
  };
  await page.route("https://api.github.com/**", (r) =>
    r.fulfill({
      json: r.request().url().includes("/commits/")
        ? { sha }
        : { tree: Object.keys(fixture).map(blob) },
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
    await page.locator(".trail").waitFor();
  }
  await reopen();
  await page.getByText("Preview unavailable", { exact: true }).waitFor();
  assert.equal(await page.locator(".viewer button,iframe").count(), 0);
  assert.equal(await page.locator(".trail span").count(), 5);
  await button("main.py:2 → sys");
  await page
    .locator("#sourceLine")
    .filter({ hasText: "import os, sys" })
    .waitFor();
  await button("Possible file · src/lib.ts");
  await page
    .locator("#sourceLine")
    .filter({ hasText: "export const a" })
    .waitFor();
  fixture["index.html"] = '<div id="root"></div><script src="app.js"></script>';
  fixture["docs/help.html"] = "<h1>Project help</h1>";
  await reopen();
  await button("Start preview");
  await page.getByText(/Preview unavailable.*static content/).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  await page.locator(".viewer select").selectOption("docs/help.html");
  await button("Start preview");
  await page.frameLocator("iframe").getByText("Project help").click();
  await button("Open in Code explorer");
  await page
    .locator("#sourceLine")
    .filter({ hasText: "Project help" })
    .waitFor();
  await page.locator(".viewer select").selectOption("index.html");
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
  await select.selectOption("ui/");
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
  const detail = page.locator(".trace26");
  await detail.getByText("GET /walks", { exact: true }).waitFor();
  await detail.getByText(/python -m uvicorn main:app/).waitFor();
  await detail.getByText(/npm run dev/).waitFor();
  assert.doesNotMatch(await detail.innerText(), /EXAMPLE_UNTRUSTED_CONTENT/);
  await detail.getByText("Possible handler · api/main.py:3").click();
  await page.locator("#sourceLine").filter({ hasText: "@app.get" }).waitFor();
  await detail.getByText("Client · ui/main.tsx:1").click();
  await page.locator("#sourceLine").filter({ hasText: "fetch(" }).waitFor();
  await button("Start preview");
  await page.frameLocator("iframe").getByText("Walks").click();
  await page
    .locator(".viewer article")
    .getByText(/inline event attribute/)
    .waitFor();
  await page.getByText("Files referenced by this page").click();
  await button("Script · disabled · ui/main.tsx");
  await page.locator("#sourceLine").filter({ hasText: "fetch(" }).waitFor();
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
