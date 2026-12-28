// Exercise a running DevLens workspace with an existing Python snapshot.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    for (const width of [1440, 390, 360, 768]) {
      const p = await browser.newPage({
        viewport: { width, height: width > 600 ? 970 : 844 },
      });
      const errors = [];
      p.on("pageerror", (error) => errors.push(error.message));
      p.setDefaultTimeout(15000);
      await p.goto("http://127.0.0.1:3000");
      const button = (name) => p.getByRole("button", { name, exact: true });
      const goto = async (label) => {
        if (width < 981) await button("Open navigation").click();
        await p
          .getByRole("navigation")
          .getByRole("button", { name: label, exact: true })
          .click();
        await p
          .locator("nav [aria-current]")
          .filter({ hasText: label })
          .waitFor({ state: "attached" });
      };
      const check = async (label) => {
        await p.waitForTimeout(150);
        const overflow = await p.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        assert.ok(overflow <= 1, label + " overflow " + overflow);
        console.log(width, label);
      };
      await p.getByRole("heading", { name: /Find your way/ }).waitFor();
      await button("routes.py").click();
      await p.getByText("Follow the import", { exact: true }).waitFor();
      await check("Homepage");
      if (process.env.DEVLENS_CAPTURE)
        await p.screenshot({
          path: path.join(
            process.env.DEVLENS_CAPTURE,
            "home-" + width + ".png",
          ),
          fullPage: true,
        });
      await p.goto("http://127.0.0.1:3000/#dashboard");
      await p.locator(".mapNode:visible").first().waitFor();
      const summary = p.getByRole("region", { name: "Project summary" });
      await summary.getByText("Likely entry").waitFor();
      assert.equal(await summary.locator(".facts29 button").count(), 4);
      await summary.getByText("Explore reading order").click();
      await p.getByLabel("Python analysis").waitFor();
      await p.goBack();
      await summary.waitFor();
      await p.locator(".mapNode:visible").first().waitFor();
      await check("Dashboard");
      if (width < 981) {
        const trigger = button("Open navigation");
        await trigger.focus();
        await p.keyboard.press("Enter");
        const dialog = p.getByRole("dialog", { name: "Workspace menu" });
        await dialog.waitFor();
        const close = button("Close navigation");
        await p.waitForFunction(() =>
          document.activeElement?.classList.contains("drawerClose31"),
        );
        assert.equal(
          await p.locator(".stage").evaluate((el) => el.inert),
          true,
        );
        await p.keyboard.press("Shift+Tab");
        assert.equal(
          await dialog.evaluate((el) => el.contains(document.activeElement)),
          true,
        );
        await p.keyboard.press("Tab");
        assert.ok(await close.evaluate((el) => el === document.activeElement));
        await p.keyboard.press("Escape");
        await p.waitForFunction(() =>
          document.activeElement?.classList.contains("hamb"),
        );
        await trigger.click();
        await close.waitFor();
        await p.setViewportSize({ width: 1100, height: 800 });
        await dialog.waitFor({ state: "hidden" });
        await p.waitForFunction(() => !document.querySelector(".stage").inert);
        await p.setViewportSize({ width, height: width > 600 ? 970 : 844 });
        await check("Keyboard, drawer dismissal and resize");
      }
      if (process.env.DEVLENS_CAPTURE)
        await p.screenshot({
          path: path.join(
            process.env.DEVLENS_CAPTURE,
            "dashboard-" + width + ".png",
          ),
          fullPage: true,
        });
      await p.locator(".fileRow").first().click();
      await p.getByLabel("Chunk explorer").waitFor();
      await p.getByLabel("Filter files").fill(".py");
      const reader = p.locator(".reader30:visible").first();
      await reader.getByLabel("Find in file").fill("xyz-no-such-token-30");
      await reader.getByText("No results").waitFor();
      await reader.getByLabel("Find in file").fill("");
      await reader.getByLabel("Select line 1", { exact: true }).click();
      await p.locator("#localSelection").waitFor();
      assert.match(p.url(), /&start=1&end=1/);
      await check("Line selection and file search");
      await p.goBack();
      await p.getByLabel("Chunk explorer").waitFor();
      await check("Code explorer");
      const sourceURL = p.url();
      assert.match(sourceURL, /#code-explorer\?snapshot=.+&file=/);
      await p.reload();
      await p.getByLabel("Chunk explorer").waitFor();
      assert.equal(p.url(), sourceURL);
      await p.goBack();
      await p.locator(".mapNode:visible").first().waitFor();
      await p.goForward();
      await p.getByLabel("Chunk explorer").waitFor();
      const fresh = await browser.newPage();
      fresh.setDefaultTimeout(12000);
      await fresh.addInitScript(() =>
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new Error("denied");
          },
        }),
      );
      await fresh.goto(sourceURL);
      await fresh.getByLabel("Chunk explorer").waitFor();
      await fresh.goto(sourceURL.replace(/file=[^&]+/, "file=missing.py"));
      await fresh
        .getByRole("alert")
        .filter({ hasText: "selected file is unavailable" })
        .waitFor();
      await fresh.getByLabel("Filter files").waitFor();
      await fresh.goto("http://127.0.0.1:3000/#code-explorer?snapshot=expired");
      await fresh
        .getByRole("alert")
        .filter({ hasText: "Could not restore" })
        .waitFor();
      assert.equal(await fresh.getByLabel("Chunk explorer").count(), 0);
      await fresh.close();
      await check(
        "Source restore, history, denied storage and expired snapshot",
      );
      await goto("Overview");
      await p.getByLabel("Python analysis").waitFor();
      await p.locator(".study .citation").first().waitFor();
      await p.locator(".trace26").getByText("Architecture & setup").waitFor();
      await p.locator(".trace26 select").waitFor();
      await check("Overview");
      const lesson = p.getByRole("region", { name: "Guided learning" });
      await lesson.getByText("Start walkthrough").click();
      await lesson.getByText("Show hint").click();
      const task = await lesson.locator("h3").innerText();
      await lesson.locator(".citation").first().click();
      await p.getByLabel("Chunk explorer").waitFor();
      await p.locator("#localSelection").waitFor();
      const selectedLine = await p.locator("#localSelection").innerText();
      const second = await browser.newPage();
      await second.goto(p.url());
      await second.locator("#localSelection").waitFor({ timeout: 12000 });
      assert.equal(
        await second.locator("#localSelection").innerText(),
        selectedLine,
      );
      await second.close();
      await goto("Overview");
      await lesson.locator("h3").waitFor();
      assert.equal(await lesson.locator("h3").innerText(), task);
      await lesson.getByText("Skip guide").click();
      await lesson.getByText("Show guided learning").waitFor();
      await check("Guided learning and source return");
      await button("Health Analytics").click();
      await p.getByLabel("Repository health").waitFor();
      const baseline = p.getByLabel("Health baseline");
      if (await baseline.inputValue())
        await p.locator(".healthDelta").waitFor();
      await check("Health Analytics");
      if (process.env.DEVLENS_CAPTURE)
        await p.screenshot({
          path: path.join(
            process.env.DEVLENS_CAPTURE,
            "health-" + width + ".png",
          ),
          fullPage: true,
        });
      if (await baseline.inputValue()) {
        await baseline.selectOption("");
        assert.equal(await p.locator(".healthDelta").count(), 0);
      }
      const filter = p.getByLabel("Filter debt files");
      await filter.fill("no-such-file-146720");
      assert.equal(await p.locator(".debtList button").count(), 0);
      await filter.fill("");
      if (await p.locator(".debtList button").count()) {
        await p.locator(".debtList button").first().click();
        await p.getByLabel("Chunk explorer").waitFor();
        await goto("Overview");
        await button("Health Analytics").click();
      }
      await button("Open code review").click();
      await p.locator(".reviewHint").waitFor();
      await goto("Compare");
      const banner = p.locator(".compareBanner");
      await banner.or(p.getByText("One more snapshot needed")).waitFor();
      await check("Compare");
      if (await banner.isVisible()) {
        if (process.env.DEVLENS_CAPTURE)
          await p.screenshot({
            path: path.join(
              process.env.DEVLENS_CAPTURE,
              "comparison-" + width + ".png",
            ),
            fullPage: true,
          });
        const download = async (name) => {
          const event = p.waitForEvent("download");
          await button(name).click();
          return require("node:fs").readFileSync(
            await (await event).path(),
            "utf8",
          );
        };
        const report = JSON.parse(await download("JSON"));
        assert.equal(
          report.base.id,
          await p.getByLabel("Base snapshot").inputValue(),
        );
        assert.ok((await download("Report")).includes("METRICS"));
        await p.getByLabel("File change").selectOption("modified");
        assert.equal(
          await p.locator("td.modified").count(),
          report.counts.modified || 0,
        );
        await p
          .getByLabel("Filter comparison paths")
          .fill("unlikely-path-does-not-exist");
        assert.equal(await p.locator("td.modified").count(), 0);
        for (const name of ["Quality", "Dependencies"]) {
          await p.locator(".switches").getByRole("button", { name }).click();
          await check("Compare " + name);
        }
        await p.getByLabel("Trend metric").selectOption("coverage");
        await button("Swap snapshots").click();
        await banner.waitFor();
        const reverse = JSON.parse(await download("JSON"));
        assert.equal(reverse.target.id, report.base.id);
        assert.deepEqual(reverse.edges.removed, report.edges.added);
        assert.equal(reverse.counts.removed || 0, report.counts.added || 0);
      }
      await goto("Code review");
      await p.locator(".reviewHint").waitFor();
      await check("Code review");
      if (process.env.DEVLENS_CAPTURE)
        await p.screenshot({
          path: path.join(
            process.env.DEVLENS_CAPTURE,
            "review-" + width + ".png",
          ),
        });
      const exportReview = async (name) => {
        const event = p.waitForEvent("download");
        await button(name).click();
        return require("node:fs").readFileSync(
          await (await event).path(),
          "utf8",
        );
      };
      const review = JSON.parse(await exportReview("JSON"));
      assert.ok((await exportReview("Report")).includes(review.repository));
      if (review.findings.length) {
        const first = review.findings[0];
        await p.getByLabel("Review rule").selectOption(first.rule);
        await p.getByLabel("Search findings").fill(first.path);
        assert.ok(
          (await p.locator(".finding").first().innerText()).includes(
            first.evidence,
          ),
        );
        if (width === 1440 && process.env.DEVLENS_TEST_AI && first.name) {
          await button("Explain with AI").first().click();
          await p.locator(".reviewAI").first().waitFor({ timeout: 180000 });
          const msg = await p.locator(".reviewAI").first().innerText();
          console.log(msg.slice(0, 200));
          assert.match(msg, /Lines |Insufficient evidence/);
        }
        await p.locator(".sourceLink").first().click();
        await p.getByLabel("Chunk explorer").waitFor();
      }
      await goto("Live Preview");
      await p.getByText("Setup diagnosis", { exact: true }).waitFor();
      assert.equal(await p.locator(".viewer option[value='']").count(), 0);
      if (await p.locator(".viewer select").count()) {
        assert.ok(await p.locator(".viewer select").inputValue());
      } else {
        await p.getByText("Preview unavailable", { exact: true }).waitFor();
        assert.equal(await button("Start preview").count(), 0);
      }
      await check("Snapshot-only preview");
      await button("Run self-test").click();
      await p.getByText("Self-test passed").waitFor();
      await check("JavaScript sandbox");
      if (process.env.DEVLENS_CAPTURE)
        await p.screenshot({
          path: path.join(
            process.env.DEVLENS_CAPTURE,
            "sandbox-" + width + ".png",
          ),
        });
      await check("Setup diagnosis");
      if (process.env.DEVLENS_CAPTURE)
        await p.screenshot({
          path: path.join(
            process.env.DEVLENS_CAPTURE,
            "setup-" + width + ".png",
          ),
          fullPage: true,
        });
      if (await p.locator(".setup16 details").count()) {
        await p.locator(".setup16 details summary").first().click();
        await check("Declared packages");
        await p.locator(".setup16 details summary").nth(1).click();
        if (await p.locator(".setup16 .sourceLink:visible").count()) {
          await p.locator(".setup16 .sourceLink:visible").first().click();
          await p.getByLabel("Chunk explorer").waitFor();
        }
      }
      await goto("Architecture");
      await p.getByLabel("Graph view").waitFor();
      await check("Dependency Graph");
      const captureGuide = async (name) => {
        await p.getByLabel("Starting module").waitFor();
        await check(name);
        if (process.env.DEVLENS_CAPTURE)
          await p.screenshot({
            path: path.join(
              process.env.DEVLENS_CAPTURE,
              name + "-" + width + ".png",
            ),
          });
      };
      await button("Module Relationships").click();
      await captureGuide("relationships");
      await button("Execution Flow").click();
      await captureGuide("flow");
      const picker = p.getByLabel("Starting module");
      const option = picker.locator("option").last();
      const chosen = await option.innerText();
      const key = await option.getAttribute("value");
      await picker.selectOption(key);
      await p.waitForFunction(
        (x) =>
          document
            .querySelector(".guide15 li .file15")
            ?.textContent.includes(x),
        chosen,
      );
      await goto("Overview");
      await button("Reading Order").click();
      await captureGuide("reading");
      const names = await p.locator(".guide15 li .file15").allTextContents();
      assert.equal(names.length, new Set(names).size);
      assert.equal(names.length, (await picker.locator("option").count()) - 1);
      await p.locator(".guide15 .evidence15").first().click();
      await p.getByLabel("Chunk explorer").waitFor();
      await goto("AI assistant");
      await p.getByLabel("Repository question").waitFor();
      await check("AI assistant");
      await goto("Evaluation");
      await p.getByLabel("Generation report").selectOption("0.5B");
      await p.getByText(/4 of 5 answerable/).waitFor();
      await check("Evaluation");
      await goto("Settings");
      await p.getByLabel("Source text size").selectOption("15");
      await p.reload();
      await p.waitForFunction(
        () =>
          document.querySelector(".sample") &&
          getComputedStyle(document.querySelector(".sample")).fontSize ===
            "15px",
      );
      await check("Settings");
      await goto("Import");
      await p.getByLabel("GitHub repository URL").waitFor();
      await check("Import");
      await goto("History");
      await p.getByText("Open snapshot →").first().waitFor();
      await check("History");
      await p.getByText("Open snapshot →").first().click();
      await p.locator(".stats").waitFor();
      await goto("Search");
      await p.getByLabel("Search code").fill("parse Python");
      await check("Search");
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
