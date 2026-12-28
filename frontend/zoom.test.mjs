// Exercise real browser zoom in a new, isolated Chromium profile.
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  realpathSync,
} from "node:fs";
import { join, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
import { preview } from "vite";

const temp = realpathSync(tmpdir());
const profile = mkdtempSync(join(temp, "devlens-zoom-"));
const level = Math.log(2) / Math.log(1.2);
let context, server;
try {
  mkdirSync(join(profile, "Default"));
  writeFileSync(
    join(profile, "Default", "Preferences"),
    JSON.stringify({
      partition: { default_zoom_level: { x: level } },
      default_zoom_level: level,
    }),
  );
  if (!process.env.SITE)
    server = await preview({
      root: "web",
      preview: { host: "127.0.0.1", port: 4188, strictPort: true },
    });
  const site = process.env.SITE || "http://127.0.0.1:4188";
  context = await chromium.launchPersistentContext(profile, {
    channel: "msedge",
    viewport: null,
    reducedMotion: "reduce",
    args: ["--window-size=1440,1000"],
  });
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  for (const width of [360, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: 940 });
    const check = async (label) => {
      const metrics = await p.evaluate(() => ({
        width: innerWidth,
        overflow: document.documentElement.scrollWidth - innerWidth,
        clipped: [...document.querySelectorAll("button,a,select,summary")]
          .filter(
            (el) =>
              el.offsetWidth &&
              el.clientWidth &&
              el.scrollWidth > el.clientWidth + 2 &&
              !el.closest("pre, .compareScroll"),
          )
          .map((el) => el.textContent.slice(0, 40)),
      }));
      assert.equal(
        metrics.width,
        width / 2,
        "Expected actual 200% browser zoom",
      );
      assert.ok(metrics.overflow <= 1, label + " " + JSON.stringify(metrics));
      assert.deepEqual(
        metrics.clipped,
        [],
        label + " clipped controls at " + width,
      );
    };
    await p.goto(site);
    await p.getByText("Try example").waitFor();
    await check("Landing");
    await p.getByText("Try example").click();
    await p.locator(".brief29").waitFor();
    await check("Summary");
    for (const name of ["Overview", "Imports", "Live preview", "Source"]) {
      await p
        .getByRole("navigation", { name: "Repository views" })
        .getByRole("link", { name, exact: true })
        .click();
      await check(name);
    }
    if (process.env.LOCAL_WORKSPACE) {
      await p.goto("http://127.0.0.1:3000/#dashboard");
      await p.locator(".brief29").waitFor();
      await check("Local dashboard");
      await p.getByRole("button", { name: "Open navigation" }).click();
      await p.getByRole("dialog").waitFor();
      await check("Local drawer");
      await p.keyboard.press("Escape");
      await p.locator(".fileRow").first().click();
      await p.locator(".reader30").waitFor();
      await check("Local explorer");
    }
    console.log(
      "200% zoom",
      width,
      "→",
      width / 2,
      "CSS pixels",
      process.env.LOCAL_WORKSPACE ? "public and local" : "public",
    );
  }
} finally {
  await context?.close();
  await server?.close();
  // Remove only the unique test profile created above.
  if (
    dirname(profile) === temp &&
    /^devlens-zoom-[a-z0-9]{6}$/i.test(basename(profile)) &&
    realpathSync(profile) === profile
  )
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
