import { preview } from "vite";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const local = process.env.LOCAL_WORKSPACE;
const url = local
  ? "http://127.0.0.1:3000"
  : process.env.SITE || "http://127.0.0.1:4188";
const server =
  local || process.env.SITE
    ? null
    : await preview({
        root: "web",
        preview: { host: "127.0.0.1", port: 4188, strictPort: true },
      });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
const sha = "a".repeat(40);
const html = "<main>Welcome</main>";
const script = "<script src='app.js'></script>";
try {
  for (const [name, files, expected, after] of [
    ["static", { "index.html": html }, "Supported", "Partial"],
    [
      "react",
      {
        "index.html": "<div id='root'></div>" + script,
        "src/App.tsx": "export default function App(){return null}",
      },
      "Unavailable",
    ],
    ["backend", { "main.py": "print(1)" }, "Unavailable"],
    [
      "style",
      {
        "index.html": '<link rel="stylesheet" href="style.css">' + html,
        "style.css": "main{color:red}",
      },
      "Partial",
      "Supported",
    ],
    ["limited", { "README.md": "# Read me" }, "Unknown"],
  ]) {
    const p = await browser.newPage({
      viewport: { width: Number(process.env.AUDIT_WIDTH || 360), height: 850 },
    });
    p.setDefaultTimeout(15000);
    p.setDefaultNavigationTimeout(60000);
    const raw = [];
    let requests = 0;
    await p.route("https://api.github.com/**", (r) => {
      requests++;
      if (
        name === "limited" &&
        (requests === 1 || !r.request().url().includes("/commits/"))
      )
        return r.fulfill({ status: 429, headers: { "retry-after": "60" } });
      return r.fulfill({
        json: r.request().url().includes("/commits/")
          ? { sha }
          : {
              tree: Object.keys(files).map((path) => ({
                path,
                type: "blob",
                mode: "100644",
                size: Buffer.byteLength(files[path]),
              })),
              truncated: false,
            },
      });
    });
    await p.route("https://raw.githubusercontent.com/**", (r) => {
      const path = new URL(r.request().url()).pathname;
      raw.push(path);
      const body = files[path.split("/").slice(4).join("/")];
      return r.fulfill(body ? { body } : { status: 404 });
    });
    await p.goto(url);
    const input = p.locator("input[name=url]");
    const link = "https://github.com/demo/" + name;
    await input.fill(link);
    assert.equal(requests, 0);
    const check = p.getByText("Check compatibility", { exact: true });
    await check.click();
    const verify = async (selector, states) => {
      const report = p.locator(selector + " .compat32");
      await report.waitFor();
      assert.deepEqual(
        await report.locator("[data-state]").allTextContents(),
        states,
      );
      assert.ok(
        await report.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      );
    };
    if (name === "limited") {
      await p.getByText(/Compatibility unknown/).waitFor();
      assert.match(
        await p.locator(".check32").innerText(),
        /rate limit reached. Retry/,
      );
    } else await verify(".check32", ["Supported", expected]);
    assert.deepEqual(
      raw,
      files["index.html"] ? ["/demo/" + name + "/" + sha + "/index.html"] : [],
    );
    assert.equal(await p.locator("iframe").count(), 0);
    await input.fill(link + "2");
    assert.equal(
      await p.locator(".check32 .compat32,.check32 [role=status]").count(),
      0,
    );
    await input.fill(link);
    if (local) {
      await p.goto(url + "/#import");
      await p.locator("form input[name=url]").waitFor();
    } else {
      if (name === "static") files["index.html"] += script;
      await p.getByRole("button", { name: "Analyze", exact: true }).click();
      await verify(".brief29", [
        name === "limited" ? "Partial" : "Supported",
        after ?? expected,
      ]);
    }
    console.log(name, "passed");
    await p.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
