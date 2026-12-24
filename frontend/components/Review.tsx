"use client";
import { useState, useEffect } from "react";
import { Download, ArrowUpRight, Sparkles } from "lucide-react";
type Finding = {
  rule: string;
  priority: string;
  path: string;
  name: string | null;
  position: number;
  start: number | null;
  end: number | null;
  evidence: string;
  why: string;
  action: string;
  check: string;
  related: string[];
};
type Report = {
  repository: string;
  commit: string | null;
  analyzed: number;
  skipped: number;
  counts: Record<string, number>;
  findings: Finding[];
};
type Props = {
  id: string;
  size: string;
  open: (
    index: number,
    path: string,
    span?: { start: number; end: number },
  ) => void;
};
function download(r: Report, json: boolean) {
  const text = [
    r.repository,
    r.commit,
    "Analyzed: " + r.analyzed + " · Skipped paths: " + r.skipped,
    ...r.findings.map((f) =>
      [
        "",
        f.priority + " · " + f.rule,
        f.path + (f.start ? ":" + f.start + "-" + f.end : ""),
        f.name,
        ...f.related,
        f.evidence,
        f.why,
        "Action: " + f.action,
        "Verify: " + f.check,
      ]
        .filter((x) => x !== null)
        .join("\n"),
    ),
  ].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([json ? JSON.stringify(r, null, 2) : text], {
      type: json ? "application/json" : "text/plain;charset=utf-8",
    }),
  );
  a.download =
    "review-" +
    (r.commit || "snapshot").slice(0, 8) +
    (json ? ".json" : ".txt");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function read(url: string, options?: RequestInit) {
  const res = await fetch(url, options);
  if (!res.ok) throw Error();
  return res.json();
}
function Insight({ id, size, f }: { id: string; size: string; f: Finding }) {
  const [message, set] = useState("");
  const [busy, wait] = useState(false);
  async function explain() {
    wait(true);
    set("");
    try {
      const base = "/api/v1/analysis/" + id;
      const data = await read(
        base + "/files/" + f.position + "/chunks?strategy=structure",
      );
      const item = data.items.find(
        (x: { start: number; end: number; blank: boolean }) =>
          !x.blank && x.start <= f.start! && x.end >= f.start!,
      );
      if (!item) throw Error();
      const result = await read(base + "/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          size: size || undefined,
          focus: {
            run_id: id,
            position: f.position,
            ordinal: item.ordinal,
            previous: f.evidence,
          },
          query:
            "Explain what this code does and identify one behavior to preserve when reviewing it. Use only the supplied passage.",
        }),
      });
      set(
        result.status === "answered" && result.sources?.length
          ? "Lines " + item.start + "–" + item.end + " · " + result.answer
          : "Insufficient evidence for a local explanation.",
      );
    } catch {
      set("Local explanation unavailable. Check the model and saved chunks.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button className="secondary" disabled={busy} onClick={explain}>
        <Sparkles />
        {busy ? "Reading passage…" : "Explain with AI"}
      </button>
      {message && (
        <p role="status" className="reviewAI">
          Local AI · {message}
        </p>
      )}
    </>
  );
}
export function Review({ id, size, open }: Props) {
  const [data, set] = useState<Report>();
  const [error, fail] = useState(false);
  const [version, retry] = useState(0);
  const [priority, filter] = useState("All");
  const [query, search] = useState("");
  const [rule, pick] = useState("All");
  const [limit, show] = useState(10);
  useEffect(() => {
    const ctrl = new AbortController();
    fail(false);
    read("/api/v1/analysis/" + id + "/review", { signal: ctrl.signal })
      .then((r) => {
        if (!ctrl.signal.aborted) set(r);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [id, version]);
  if (error)
    return (
      <p role="alert">
        Review unavailable.{" "}
        <button className="secondary" onClick={() => retry(version + 1)}>
          Retry
        </button>
      </p>
    );
  if (!data) return <p role="status">Reviewing saved Python analysis…</p>;
  const rows = data.findings.filter(
    (f) =>
      (priority === "All" || f.priority === priority) &&
      (rule === "All" || f.rule === rule) &&
      [f.path, f.name, ...f.related]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="review">
      <div className="compareBanner">
        <b>
          {data.analyzed} analyzed Python files · {data.skipped} skipped paths
        </b>
        <button className="secondary" onClick={() => download(data, false)}>
          <Download />
          Report
        </button>
        <button className="secondary" onClick={() => download(data, true)}>
          <Download />
          JSON
        </button>
      </div>
      <div className="stats">
        {["All", "High", "Medium", "Low"].map((p) => (
          <button
            key={p}
            className="panel stat"
            aria-pressed={priority === p}
            onClick={() => {
              filter(p);
              show(10);
            }}
          >
            <span>
              {p === "All" ? "All findings" : p + " priority"}
              <strong>
                {p === "All" ? data.findings.length : data.counts[p] || 0}
              </strong>
            </span>
          </button>
        ))}
      </div>
      <section className="panel evolution">
        <div className="compareTools">
          <input
            aria-label="Search findings"
            placeholder="Find a file or symbol…"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              show(10);
            }}
          />
          <select
            aria-label="Review rule"
            value={rule}
            onChange={(e) => {
              pick(e.target.value);
              show(10);
            }}
          >
            <option value="All">All rules</option>
            {Array.from(new Set(data.findings.map((f) => f.rule))).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <p className="reviewHint">
          {rows.length} results · Priorities guide manual review. Exports
          include all findings. Verify AI suggestions against the cited passage.
        </p>
        {!rows.length && (
          <p>
            {!data.analyzed
              ? "No successfully analyzed Python files."
              : data.findings.length
                ? "No findings match these filters."
                : "No review rules triggered for analyzed files."}
          </p>
        )}
        {rows.slice(0, limit).map((f) => (
          <article key={data.findings.indexOf(f)} className="finding">
            <div>
              <b data-level={f.priority}>{f.priority}</b> {f.rule}
            </div>
            <h3>{f.name || f.path}</h3>
            <button
              className="sourceLink"
              onClick={() =>
                open(
                  f.position,
                  f.path,
                  f.start && f.end ? { start: f.start, end: f.end } : undefined,
                )
              }
            >
              {f.path}
              {f.start ? ":" + f.start + "–" + f.end : ""}{" "}
              <ArrowUpRight size={15} />
            </button>
            {f.related.length > 0 && (
              <p>Cycle members · {f.related.join(" · ")}</p>
            )}
            <p>
              {f.evidence} {f.why}
            </p>
            <div className="reviewSteps">
              <div>
                <strong>Recommendation</strong>
                {f.action}
              </div>
              <div>
                <strong>How to verify</strong>
                {f.check}
              </div>
            </div>
            {f.name && f.start && <Insight id={id} size={size} f={f} />}
          </article>
        ))}
        {rows.length > limit && (
          <button className="secondary" onClick={() => show(limit + 10)}>
            Show more findings
          </button>
        )}
      </section>
    </div>
  );
}
