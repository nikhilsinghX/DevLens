import { createRequire } from "node:module";
const load = createRequire(
  new URL("../frontend/package.json", import.meta.url),
);
const { preview } = load("vite");
const { chromium } = load("playwright-core");
import { mkdir } from "node:fs/promises";
const dir = "../docs/screens/";
await mkdir(dir, { recursive: true });
const server = await preview({
  root: "web",
  preview: { host: "127.0.0.1", port: 4199, strictPort: true },
});
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:4199\/)/, (r) => r.abort());
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  async function shot(name) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
      await new Promise(requestAnimationFrame);
    });
    const focus =
      name === "source" ? ".reader30" : name === "preview" ? ".viewer" : null;
    if (focus) {
      await page
        .locator(focus)
        .first()
        .evaluate((e) =>
          window.scrollTo(
            0,
            window.scrollY + e.getBoundingClientRect().top - 24,
          ),
        );
    }
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: dir + name + ".png",
      animations: "disabled",
    });
  }
  await page.goto("http://127.0.0.1:4199/");
  await page.getByText("Try example").waitFor();
  await shot("home");
  await click("Try example");
  await page.getByText("Go to sample preview →").waitFor();
  await shot("overview");
  await click("Go to sample preview →");
  await click("Start preview");
  await page
    .frameLocator('iframe[title="Static site preview"]')
    .locator("summary")
    .first()
    .press("Enter");
  await page.frameLocator("iframe").locator("details[open]").waitFor();
  await shot("preview");
  await click("Open in Code explorer");
  await page
    .locator("#sourceLine")
    .filter({ hasText: "River trail" })
    .waitFor();
  await shot("source");
} finally {
  await browser.close();
  await server.close();
}
