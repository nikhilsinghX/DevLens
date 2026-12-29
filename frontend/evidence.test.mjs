import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 850 } });
  p.setDefaultTimeout(25000);
  const base = "http://127.0.0.1:3000";
  const api = base + "/api/v1";
  const list = await (
    await p.request.get(api + "/repositories?limit=100")
  ).json();
  const ready = list.items.filter((r) => r.status === "ready");
  assert.ok(ready.length >= 2, "Use two ready local snapshots");
  const [first, second] = ready;
  const id = first.analysis_id;
  const url = api + "/analysis/" + id;
  const meta = await (await p.request.get(url + "/status")).json();
  const file = meta.files.find((f) => f.lines > 1);
  const chunks = await (
    await p.request.get(url + "/files/" + file.id + "/chunks")
  ).json();
  const passage = chunks.items.find((c) => !c.blank);
  const source = { ...passage, path: file.path, position: file.id, id: 1 };
  const scope = {
    run_id: id,
    repository: meta.repository,
    revision: meta.commit ?? null,
    inference: "local",
    loaded: meta.files.length,
    skipped: meta.skipped.length,
  };
  const key = "devlens:assistant:v1:" + id;
  const snapshot = (r) => base + "/#ai-assistant?snapshot=" + r.analysis_id;
  let mode = "ok";
  const sample = {
    answer: "Controlled test response [1]",
    status: "answered",
    sources: [source],
    scope,
  };
  await p.route("**/ask", async (route) => {
    if (mode === "offline")
      return route.fulfill({
        status: 503,
        json: { detail: "Local generation unavailable." },
      });
    if (mode === "wrong")
      return route.fulfill({
        json: { ...sample, scope: { ...scope, revision: "wrong" } },
      });
    return route.fulfill({ json: sample });
  });
  const assistant = p.getByRole("region", { name: "Ask this repository" });
  const ask = async () => {
    await p.getByLabel("Repository question").fill("Explain this file");
    await assistant.getByRole("button", { name: "Ask", exact: true }).click();
  };
  await p.goto(snapshot(first));
  await assistant.getByText(/Retrieval and Qwen inference/).waitFor();
  if (scope.skipped) await assistant.getByText(/Partial import/).waitFor();
  await ask();
  await assistant.getByText(/Local response/).waitFor();
  await p.reload();
  await assistant.getByText(/Saved history/).waitFor();
  mode = "offline";
  await ask();
  await assistant.getByText(/No new answer was saved/).waitFor();
  assert.equal(await assistant.getByText(/Local response/).count(), 0);
  assert.equal(await assistant.locator("article").count(), 1);
  mode = "wrong";
  await ask();
  await assistant
    .getByText(/could not be verified for this snapshot/)
    .waitFor();
  assert.equal(await assistant.locator("article").count(), 1);
  await p.goto(snapshot(second));
  await assistant
    .getByText(new RegExp(second.analysis_id.slice(0, 9)))
    .waitFor();
  assert.equal(
    await assistant.getByText(/Controlled test response/).count(),
    0,
  );
  await p.evaluate((k) => {
    const turns = JSON.parse(localStorage.getItem(k));
    turns[0].sources[0].content = "forged excerpt";
    localStorage.setItem(k, JSON.stringify(turns));
  }, key);
  await p.goto(snapshot(first));
  await assistant.getByText(/mismatched history hidden/).waitFor();
  assert.equal(await assistant.locator("article").count(), 0);
  await assistant.getByRole("button", { name: "Clear history" }).click();
  assert.equal(await p.evaluate((k) => localStorage.getItem(k), key), null);
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  console.log(
    "Local assistant passed: scope, history, outage, revision switch, modified excerpt, deletion and mobile fit",
  );
} finally {
  await browser.close();
}
