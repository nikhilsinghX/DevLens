import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { demo, stops } from "./web/example.ts";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  unlinkSync,
  rmdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Only run the two reviewed, bundled teaching files. Never execute imported files.
const dir = mkdtempSync(join(tmpdir(), "walks-"));
try {
  for (const name of ["main.py", "routes.py"])
    writeFileSync(
      join(dir, name),
      demo.files.find((f) => f.path === name).text,
    );
  execFileSync(
    process.platform === "win32"
      ? resolve("../backend/.venv/Scripts/python.exe")
      : "python3",
    ["-B", "main.py"],
    { cwd: dir, timeout: 5000 },
  );
  assert.equal(
    readFileSync(join(dir, "index.html"), "utf8").replaceAll("\r\n", "\n"),
    demo.files[0].text,
  );
  console.log("Generated HTML matches");
} finally {
  for (const name of ["main.py", "routes.py", "index.html"])
    try {
      unlinkSync(join(dir, name));
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
  rmdirSync(dir);
}
const local = process.env.LOCAL_WORKSPACE;
const server =
  local || process.env.SITE
    ? null
    : await preview({
        root: "web",
        preview: { host: "127.0.0.1", port: 4193, strictPort: true },
      });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
try {
  for (const width of [360, 1440]) {
    const p = await browser.newPage({ viewport: { width, height: 850 } });
    p.setDefaultTimeout(15000);
    p.setDefaultNavigationTimeout(60000);
    let requests = 0;
    await p.route(
      /^https:\/\/(api\.github\.com|raw\.githubusercontent\.com)\//,
      (r) => {
        requests++;
        return r.abort();
      },
    );
    await p.goto(
      local
        ? "http://127.0.0.1:3000"
        : process.env.SITE || "http://127.0.0.1:4193",
    );
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    await click(local ? "Try sample preview" : "Try example");
    if (!local) await click("Go to sample preview →");
    await click("Start preview");
    const frame = p.frameLocator('iframe[title="Static site preview"]');
    await frame.locator("summary").first().press("Enter");
    const card = frame.locator("details[open]");
    await card.waitFor();
    assert.equal(
      await card.evaluate((e) => getComputedStyle(e).backgroundColor),
      "rgb(211, 235, 205)",
    );
    await click("Open in Code explorer");
    const line = p.locator(local ? "#walkLine33" : "#sourceLine");
    await line.filter({ hasText: "River trail" }).waitFor();
    for (const { file, line: n } of stops) {
      assert.ok(n > 0);
      await p
        .locator(".walk33")
        .getByText(file.path + ":" + n, { exact: false })
        .click();
      await line
        .filter({ hasText: file.text.split("\n")[n - 1].trim() })
        .waitFor();
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    }
    if (local) {
      await click("Close sample");
      assert.equal(await p.locator(".local33").count(), 0);
    } else {
      await p.reload();
      await line.filter({ hasText: "details[open]" }).waitFor();
    }
    assert.equal(requests, 0);
    console.log(
      width,
      "preview, style, source, architecture and isolation passed",
    );
    await p.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
