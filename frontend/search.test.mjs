import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
const local = process.env.LOCAL_WORKSPACE;
const server =
  local || process.env.SITE
    ? null
    : await preview({
        root: "web",
        preview: { host: "127.0.0.1", port: 4196, strictPort: true },
      });
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: "msedge" },
);
try {
  const p = await browser.newPage({
    viewport: { width: Number(process.env.AUDIT_WIDTH || 390), height: 880 },
  });
  p.setDefaultTimeout(local ? 120000 : 30000);
  p.setDefaultNavigationTimeout(60000);
  const button = (name, el = p) =>
    el.getByRole("button", { name, exact: true });
  const click = (name, el) => button(name, el).click();
  const fits = async () =>
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  if (!local) {
    const calls = [];
    await p.route(
      /\/(ask|search)(\?|$)|githubusercontent\.com|api\.github\.com/,
      (r) => {
        calls.push(r.request().url());
        return r.abort();
      },
    );
    await p.goto(process.env.SITE || "http://127.0.0.1:4196");
    await click("Try example");
    const replay = p.getByRole("region", {
      name: "Recorded search and assistant",
    });
    await replay.getByText(/Recorded replay/).waitFor();
    const evidence = p.getByRole("region", { name: "Benchmark evidence" });
    await evidence.getByText(/Inspect ranks and misses/).click();
    assert.equal(
      await evidence.locator("details").first().locator("article").count(),
      12,
    );
    assert.match(await evidence.innerText(), /Semantic #37 · Hybrid #5/);
    await evidence.getByText(/Inspect answers and refusals/).click();
    assert.equal(
      await evidence.locator("details").last().locator("article").count(),
      6,
    );
    assert.match(await evidence.innerText(), /1 of 2 answers/);
    assert.match(await evidence.innerText(), /Failed value or citation check/);
    assert.match(
      await evidence.getByText(/Expected utf-8-sig/).getAttribute("href"),
      /93bcea9b.*ingestion.py#L152$/,
    );
    await fits();
    assert.match(await replay.innerText(), /No live AI/);
    assert.equal(await p.getByLabel("Repository question").count(), 0);
    await fits();
    await replay.locator(".rank37 summary").click();
    assert.deepEqual(await replay.locator("dd").allTextContents(), [
      "0.513",
      "+0.350",
      "+0.300",
      "1.163",
    ]);
    await fits();
    await replay.locator(".terms37 button").last().click();
    await p.locator("#sourceLine").filter({ hasText: "River trail" }).waitFor();
    assert.equal(await p.locator(".selected30").count(), 1);
    await p.getByRole("link", { name: "Overview", exact: true }).click();
    await replay.locator(".example37 summary").click();
    await replay.locator(".example37 button").click();
    await p.locator("#sourceLine").filter({ hasText: "def trail" }).waitFor();
    assert.equal(await p.locator(".selected30").count(), 2);
    await p.getByRole("link", { name: "Overview", exact: true }).click();
    await click("[1] routes.py · L1–2 ↗", replay);
    await p.locator("#sourceLine").filter({ hasText: "def trail" }).waitFor();
    await p.getByRole("link", { name: "Overview", exact: true }).click();
    await click("Semantic · concept", replay);
    await replay.getByText(/starts at the old bridge/).waitFor();
    await replay.locator(".rank37 summary").click();
    assert.deepEqual(await replay.locator("dd").allTextContents(), ["0.637"]);
    await click("[1] index.html · L1–13 ↗", replay);
    await p.locator("#sourceLine").filter({ hasText: "doctype" }).waitFor();
    assert.equal(await p.locator(".selected30").count(), 13);
    assert.deepEqual(calls, []);
    console.log(
      "Two demo recordings, labels, ranges and zero live requests passed",
    );
  } else {
    const base = "http://127.0.0.1:3000";
    const api = base + "/api/v1";
    const list = await (
      await p.request.get(api + "/repositories?limit=100")
    ).json();
    const run = list.items.find(
      (r) => r.status === "ready" && r.commit?.startsWith("cb943a90"),
    );
    assert.ok(
      run,
      "This integration case needs the saved DevLens cb943a90 snapshot",
    );
    const id = run.analysis_id;
    await p.goto(base + "/#overview?snapshot=" + id);
    await p.goto(base + "/#code-review?snapshot=" + id);
    const metric = p
      .locator(".health37 button")
      .filter({ hasText: "Complexity" });
    await metric.click({ timeout: 15000 });
    const finding = p.locator(".finding").first();
    assert.match(await finding.innerText(), /Complexity/);
    assert.ok(await finding.locator(".reviewSteps").isVisible());
    await fits();
    const link = finding.locator(".sourceLink").first();
    const [, start, end] = (await link.innerText()).match(/:(\d+)–(\d+)/);
    await link.click();
    await p.locator("#localSelection").waitFor({ timeout: 15000 });
    assert.equal(
      await p.locator(".selected30").count(),
      Number(end) - Number(start) + 1,
    );
    assert.equal(
      new URLSearchParams(p.url().split("?")[1]).get("start"),
      start,
    );
    await p.goto(base + "/#overview?snapshot=" + id);
    const guide = p.locator("#walkthrough");
    await click("Start walkthrough", guide);
    const lesson = await guide.locator("h3").innerText();
    await click("Search this snapshot");
    const search = p.getByRole("region", { name: "Semantic search" });
    const assistant = p.getByRole("region", { name: "Ask this repository" });
    const find = async (q) => {
      await p.getByLabel("Search code").fill(q);
      await click("Search", search);
      await search.locator("article").first().waitFor();
    };
    async function ask(q) {
      await p.getByLabel("Repository question").fill(q);
      const res = p
        .waitForResponse(
          (r) => r.url().endsWith("/ask") && r.request().method() === "POST",
        )
        .then((r) => r.json());
      await click("Ask", assistant);
      const data = await res;
      console.log(q, data.status, data.answer, data.reason);
      assert.equal(data.status, "answered");
      assert.equal(data.scope.run_id, id);
      await assistant.getByText(/Local response/).waitFor();
      return data;
    }
    await find("model");
    const top = search.locator("article").first();
    assert.match(await top.innerText(), /exact symbol/);
    await fits();
    await top.locator(".rank37 summary").click();
    const [cos, keyword, bonus, rank] = (
      await top.locator("dd").allTextContents()
    ).map(Number);
    assert.equal(bonus, 0.3);
    assert.ok(Math.abs(cos + keyword + bonus - rank) < 0.002);
    await fits();
    await click("Ask about result", top);
    await assistant.getByText(/Focused on backend\/app\/ai\/rag.py/).waitFor();
    const answer = await ask("What value does model pass for n_gpu_layers?");
    assert.match(answer.answer, /\b0\b/);
    await assistant
      .locator("article")
      .first()
      .getByText(/rag.py · L45/)
      .click();
    const chunks = p.getByLabel("Chunk explorer");
    await chunks.getByText(/6 of /).waitFor();
    assert.match(await chunks.locator("pre").innerText(), /n_gpu_layers/);
    await click("Ask about chunk", chunks);
    await assistant.getByText(/Focused on backend\/app\/ai\/rag.py/).waitFor();
    await click("Find related code");
    await p.getByLabel("Retrieval mode").selectOption("semantic");
    await find("calculate similarity between query vectors and embeddings");
    assert.match(await top.innerText(), /07-embeddings/);
    await click("Ask about result", top);
    await assistant.getByText(/Focused on docs/).waitFor();
    const concept = await ask("What is an embedding?");
    assert.match(concept.answer, /number|vector/i);
    await p.route("**/ask", (r) =>
      r.fulfill({
        status: 503,
        json: { detail: "Local generation unavailable." },
      }),
    );
    await p.getByLabel("Repository question").fill("Explain again");
    await click("Ask", assistant);
    await assistant.getByText(/No new answer was saved/).waitFor();
    assert.equal(await assistant.getByText(/Local response/).count(), 0);
    await click("Find related code");
    await p.route("**/search", (r) =>
      r.fulfill({ status: 503, json: { detail: "Search offline" } }),
    );
    await click("Search", search);
    await search.getByText("Search offline").waitFor();
    assert.equal(await search.locator("article").count(), 0);
    await click("Return to guided learning");
    await guide.locator("h3").waitFor();
    assert.equal(await guide.locator("h3").innerText(), lesson);
    console.log(
      "Real search, Qwen, chunk, citations, outages and guide return passed",
    );
  }
} finally {
  await browser.close();
  await server?.close();
}
