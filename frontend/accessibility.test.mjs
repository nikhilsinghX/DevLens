import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import { fileURLToPath } from "node:url";

// Bundle only inside the test process. No test code ships with the app.
async function readStatus(page, selector, expected) {
  if (!(await page.evaluate(() => !!window.guide42))) {
    const bundle = await build({
      configFile: false,
      logLevel: "error",
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      build: {
        write: false,
        lib: {
          entry: fileURLToPath(
            import.meta.resolve("@guidepup/virtual-screen-reader"),
          ),
          name: "guide42",
          formats: ["iife"],
        },
      },
    });
    await page.addScriptTag({ content: bundle[0].output[0].code });
  }
  const log = await page.locator(selector).evaluate(async (container) => {
    const reader = window.guide42.virtual;
    await reader.start({ container });
    try {
      for (
        let i = 0;
        i < 24 && (await reader.lastSpokenPhrase()) !== "end of status";
        i++
      )
        await reader.next();
      return await reader.spokenPhraseLog();
    } finally {
      await reader.stop();
    }
  });
  console.log("Virtual speech", log.join(" | "));
  assert.ok(log.join(" ").includes(expected));
}

const base = process.env.SITE || "http://127.0.0.1:4186";
const server = process.env.SITE
  ? null
  : await preview({
      root: "web",
      preview: { host: "127.0.0.1", port: 4186, strictPort: true },
    });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
const html = "<main>\n<h1>Forest map</h1>\n<p>Trail markers</p>\n</main>";
try {
  if (!process.env.LOCAL_WORKSPACE)
    for (const [width, touch] of [
      [1360, false],
      [360, true],
      [390, true],
      [768, true],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height: 880 },
        hasTouch: touch,
        isMobile: touch,
        forcedColors: touch ? "none" : "active",
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(20000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      const cdp = await p.context().newCDPSession(p);
      const tree = async () =>
        (await cdp.send("Accessibility.getFullAXTree")).nodes;
      const checkStatus = async (text) => {
        const nodes = await tree();
        const child = nodes.find(
          (n) => n.role.value === "StaticText" && n.name?.value.includes(text),
        );
        assert.ok(child, "Missing accessible text " + text);
        let parent = child;
        for (
          let depth = 0;
          parent && depth < 12 && parent.role.value !== "status";
          depth++
        )
          parent = nodes.find((n) => n.nodeId === parent.parentId);
        assert.ok(
          parent?.properties.some(
            (x) => x.name === "live" && x.value.value === "polite",
          ),
          "Missing polite announcement",
        );
        assert.ok(
          parent.properties.some(
            (x) => x.name === "atomic" && x.value.value === true,
          ),
        );
      };
      let raw;
      let release;
      const pending = new Promise((resolve) => {
        release = resolve;
      });
      await p.route("https://api.github.com/**", (r) =>
        r.fulfill({
          json: r.request().url().includes("/commits/")
            ? { sha: "a".repeat(40) }
            : {
                tree: [
                  {
                    type: "blob",
                    mode: "100644",
                    path: "index.html",
                    size: Buffer.byteLength(html),
                  },
                ],
              },
        }),
      );
      await p.route("https://raw.githubusercontent.com/**", async (r) => {
        raw = r;
        release();
      });
      const button = (name) => p.getByRole("button", { name, exact: true });
      const tabTo = async (target) => {
        await target.waitFor();
        for (let i = 0; i < 35; i++) {
          if (await target.evaluate((e) => e === document.activeElement)) {
            assert.ok(
              await target.evaluate(
                (e) =>
                  e.matches(":focus-visible") &&
                  getComputedStyle(e).outlineStyle !== "none" &&
                  parseFloat(getComputedStyle(e).outlineWidth) >= 2,
              ),
              "Focus ring missing on " + target,
            );
            return;
          }
          await p.keyboard.press("Tab");
        }
        throw Error("Tab could not reach " + target);
      };
      const activate = async (target) => {
        if (touch) {
          assert.ok((await target.boundingBox()).height >= 40);
          await target.tap();
        } else {
          await tabTo(target);
          await p.keyboard.press("Enter");
        }
      };
      console.log("starting", width);
      await p.goto(base, { timeout: 60000 });
      const input = p.getByRole("textbox", { name: "Public repository URL" });
      await input.waitFor();
      if (touch) await input.tap();
      else await tabTo(input);
      await p.keyboard.type("https://github.com/org/forest");
      await activate(button("Analyze"));
      await p.getByText("Downloading files", { exact: true }).waitFor();
      await pending;
      await checkStatus("Downloading files");
      if (!touch)
        await readStatus(p, ".progress41 [role=status]", "Downloading files");
      await raw.fulfill({ body: html });
      await p.locator("#repo42:focus").waitFor();
      assert.ok(
        (await tree()).some(
          (n) =>
            n.role.value === "heading" &&
            n.name.value === "org/forest" &&
            n.description?.value.includes("1 of 1"),
        ),
      );
      await activate(
        p.getByRole("link", { name: "Live preview", exact: true }),
      );
      await activate(button("Start preview"));
      const frame = p.frameLocator("#Live iframe");
      await frame.locator("h1").waitFor();
      const picker = p.getByRole("combobox", { name: "Inspect element" });
      if (touch) await frame.locator("h1").tap();
      else {
        await tabTo(picker);
        await p.keyboard.press("Home");
        await p.keyboard.press("ArrowDown");
        assert.equal(await picker.inputValue(), "1");
        await activate(button("Inspect"));
      }
      await frame.locator("h1[data-inspected]").waitFor();
      await checkStatus("Inspecting h1");
      if (!touch)
        await readStatus(
          p,
          "#Live .viewer [role=status][aria-atomic]",
          "Inspecting h1 in index.html, line 2.",
        );
      await p
        .getByText("Inspecting h1 in index.html, line 2.", { exact: true })
        .waitFor();
      assert.equal(await picker.inputValue(), "1");
      if (process.env.CAPTURE42 && width === 390) {
        await p.locator(".viewer").scrollIntoViewIfNeeded();
        await p
          .locator(".viewer")
          .screenshot({ path: "../.local/m42-preview.png" });
      }
      await activate(button("Open in Code explorer"));
      await p
        .locator("#sourceLine")
        .filter({ hasText: "Forest map" })
        .waitFor();
      await p.locator("#return42:focus").waitFor();
      assert.ok(
        (await tree()).some(
          (n) =>
            n.role.value === "button" &&
            n.name.value === "Return to preview" &&
            n.description?.value.includes("line 2"),
        ),
      );
      await activate(button("Return to preview"));
      await p.locator("#Live .inspect42 select:focus").waitFor();
      assert.equal(await picker.inputValue(), "1");
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      assert.deepEqual(errors, []);
      console.log(
        width,
        touch ? "Touch" : "Keyboard and forced colors",
        "import, live regions, inspection, source and focus return passed",
      );
      await p.close();
    }
  if (process.env.LOCAL_WORKSPACE) {
    const p = await browser.newPage();
    p.setDefaultTimeout(20000);
    const snapshot = {
      analysis_id: "fixture42",
      status: "ready",
      repository: "org/forest",
      files: [{ id: 0, path: "index.html", bytes: html.length, lines: 4 }],
      skipped: [],
      processed: 1,
    };
    await p.route("**/api/v1/analysis/fixture42/**", (r) => {
      const path = new URL(r.request().url()).pathname;
      return r.fulfill({
        json: path.endsWith("status")
          ? snapshot
          : path.endsWith("setup")
            ? { projects: [], skipped: 0 }
            : path.endsWith("chunks")
              ? { items: [] }
              : { source: html, report: null },
      });
    });
    await p.goto("http://127.0.0.1:3000/#live-preview?snapshot=fixture42");
    const key = async (name) => {
      const control = p.getByRole("button", { name, exact: true });
      await control.press("Enter");
    };
    await key("Start preview");
    const picker = p.getByRole("combobox", { name: "Inspect element" });
    await picker.press("End");
    await key("Inspect");
    await key("Open in Code explorer");
    await p
      .locator("#localSelection")
      .filter({ hasText: "Trail markers" })
      .waitFor();
    await p.locator("#return42:focus").waitFor();
    await p.keyboard.press("Enter");
    await p.locator(".setup16 .inspect42 select:focus").waitFor();
    assert.equal(await picker.inputValue(), "2");
    console.log("Local preview paragraph, source selection and return passed");
    await p.close();
  }
} catch (e) {
  console.error(e);
  throw e;
} finally {
  await browser.close();
  server?.httpServer.closeAllConnections();
  await server?.close();
}
