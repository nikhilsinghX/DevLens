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
    await click("Start preview");
    await p.frameLocator("iframe").locator("h1").click();
    await click("Open in Code explorer");
    await p
      .locator("#sourceLine")
      .filter({ hasText: "Weekend walks" })
      .waitFor();
    await fits();
    await p.clock.fastForward(301000);
    await p.getByText("Expired after five minutes.").waitFor();
    assert.equal(await p.locator("iframe").count(),0);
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
    await fits();
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
