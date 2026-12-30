import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(20000);
  const base = "http://127.0.0.1:3000/";
  const list = await (
    await p.request.get(base + "api/v1/repositories?limit=100")
  ).json();
  const snapshot = list.items.find((r) => r.status === "ready")?.analysis_id;
  assert.ok(snapshot, "Requires a ready local snapshot");
  const status = "**/api/v1/analysis/" + snapshot + "/status";
  const url = base + "#code-explorer?snapshot=" + snapshot;
  await p.goto(url);
  await p.getByLabel("Filter files").waitFor();
  await p.locator(".files30 [aria-pressed]").first().click();
  await p.locator(".reader30").waitFor();
  const selected = p.url();
  const unavailable = p
    .getByRole("alert")
    .filter({ hasText: "Could not restore" });
  await p.route(status, (r) =>
    r.fulfill({ status: 410, json: { detail: "Expired snapshot" } }),
  );
  await p.goBack();
  await unavailable.waitFor();
  assert.equal(await p.locator(".reader30").count(), 0);
  await p.goForward();
  await unavailable.waitFor();
  await p.reload();
  await unavailable.waitFor();
  assert.equal(await p.locator(".reader30").count(), 0);
  await p.unroute(status);
  await p.reload();
  await p.locator(".reader30").waitFor();
  assert.equal(p.url(), selected);
  await p.route(status, (r) =>
    r.fulfill({ json: { analysis_id: "other", status: "ready" } }),
  );
  await p.goBack();
  await unavailable.waitFor();
  assert.equal(await p.locator(".reader30").count(), 0);
  console.log(
    "Local cached expiry, history, reload, recovery and mismatched identity passed",
  );
} finally {
  await browser.close();
}
