"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Guide } from "./Architecture";
import { Activity, ArrowUpRight } from "lucide-react";
import { revision, type Point } from "../lib/comparison";
type Metric = {
  label: string;
  passed: number;
  total: number;
  percent: number | null;
};
type Health = {
  index: number | null;
  metrics: Metric[];
  parsed: number;
  python_files: number;
  skipped: number;
  distribution: Record<string, number>;
  findings: number;
  files: {
    path: string;
    points: number;
    rules: Record<string, number>;
    counts: Record<string, number>;
  }[];
};
type Props = {
  id: string;
  go: (name: string) => void;
  open: (position: number, path: string) => void;
  files: { id: number; path: string }[];
};
async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch("/api/v1/analysis/" + path, {
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw Error();
  return response.json();
}
function change(n: number | null, b: number | null | undefined, units: string) {
  if (n == null || b == null) return "—";
  const d = n - b;
  return (d > 0 ? "+" : "") + d.toFixed(2) + units;
}
export function Overview({
  children,
  ...props
}: Props & { children: ReactNode }) {
  const [active, set] = useState("Repository Summary");
  return (
    <>
      <div className="switches overviewTabs">
        {["Repository Summary", "Health Analytics", "Reading Order"].map(
          (name) => (
            <button
              key={name}
              aria-pressed={active === name}
              onClick={() => set(name)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      {active === "Reading Order" ? (
        <Guide id={props.id} open={props.open} />
      ) : active === "Health Analytics" ? (
        <Analytics {...props} />
      ) : (
        children
      )}{" "}
    </>
  );
}
function Analytics({ id, open, go, files }: Props) {
  const [data, save] = useState<Health>();
  const [history, list] = useState<Point[]>([]);
  const [base, select] = useState("");
  const [prior, compare] = useState<Health>();
  const [error, fail] = useState(false);
  const [baselineError, warn] = useState(false);
  const [version, retry] = useState(0);
  const [query, search] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    Promise.all([
      read<Health>(id + "/health", c.signal),
      read<{ points: Point[] }>(id + "/evolution", c.signal),
    ])
      .then(([r, h]) => {
        if (c.signal.aborted) return;
        save(r);
        list(h.points);
        select(h.points[h.points.findIndex((x) => x.id === id) - 1]?.id || "");
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [id, version]);
  useEffect(() => {
    if (!base) return;
    const c = new AbortController();
    read<Health>(base + "/health", c.signal)
      .then((r) => {
        if (!c.signal.aborted) compare(r);
      })
      .catch(() => {
        if (!c.signal.aborted) warn(true);
      });
    return () => c.abort();
  }, [base]);
  if (error)
    return (
      <p role="alert">
        Health data unavailable.{" "}
        <button className="secondary" onClick={() => retry(version + 1)}>
          Retry
        </button>
      </p>
    );
  if (!data) return <p role="status">Measuring repository health…</p>;
  const matches = data.files.filter((f) =>
    f.path.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const total = Object.values(data.distribution).reduce((a, b) => a + b, 0);
  return (
    <div className="healthGrid" aria-label="Repository health">
      <section className="panel pad">
        <div className="healthHead">
          <h2>
            <Activity /> Health index
          </h2>
          <label>
            Compare with{" "}
            <select
              aria-label="Health baseline"
              value={base}
              onChange={(e) => {
                compare(undefined);
                warn(false);
                select(e.target.value);
              }}
            >
              <option value="">No baseline</option>
              {history
                .filter((x) => x.id !== id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {revision(x)} · {new Date(x.date).toLocaleString()}
                  </option>
                ))}
            </select>
          </label>
        </div>
        {base && !prior && (
          <p role="status">
            {baselineError
              ? "Baseline unavailable. Select another import."
              : "Loading baseline…"}
          </p>
        )}
        <div className="healthColumns">
          <div className="scoreBlock">
            <strong>{data.index?.toFixed(2) ?? "N/A"}</strong> / 100
            {prior && (
              <p className="healthDelta">
                {change(data.index, prior.index, " points")} vs baseline
              </p>
            )}
            <p>
              {data.parsed} / {data.python_files} Python files parsed ·{" "}
              {data.skipped} skipped paths
            </p>
            {data.index == null && (
              <p>
                Index requires complete parsing and four measurable indicators.
              </p>
            )}
          </div>
          <div>
            {data.metrics.map((m, i) => (
              <div className="healthMeasure" key={m.label}>
                <div>
                  <span>{m.label}</span>
                  <b>
                    {m.percent == null ? "N/A" : m.percent.toFixed(2) + "%"}
                  </b>
                </div>
                <div className="meter14">
                  <i style={{ width: (m.percent ?? 0) + "%" }} />
                </div>
                <div>
                  <span>
                    {m.passed} of {m.total}
                  </span>
                  {prior && (
                    <span>
                      {change(m.percent, prior.metrics[i].percent, " pp")}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <details>
          <summary>How the index works</summary>
          <p>
            Each rate contributes 25%. Documentation includes classes, methods
            and functions. Decision score and length cover callables. The cycle
            measure counts parsed files outside detected local cycles. Skipped
            paths are excluded. The default baseline is the previous import.
            Changes use unrounded rates in percentage points (pp). Different
            import scopes can affect comparisons.
          </p>
        </details>
      </section>
      <section className="panel pad">
        <h2>Decision score distribution</h2>
        {total ? (
          <>
            <div className="meter14 bands">
              {Object.entries(data.distribution).map(([k, n]) => (
                <i key={k} style={{ width: (100 * n) / total + "%" }} />
              ))}
            </div>
            <div className="bandKeys">
              {Object.entries(data.distribution).map(([k, n]) => (
                <span key={k}>
                  Score {k} · <b>{n}</b>
                </span>
              ))}
            </div>
          </>
        ) : (
          <p>No scored callables.</p>
        )}
      </section>
      <section className="panel pad">
        <div className="healthHead">
          <h2>Technical debt · {data.findings} findings</h2>
          <button className="secondary" onClick={() => go("Code review")}>
            Open code review <ArrowUpRight size={15} />
          </button>
        </div>
        <p>
          Review points per file · High × 3, Medium × 2, Low × 1. Cycles count
          against each member. Points indicate inspection priority, not repair
          time.
        </p>
        <input
          aria-label="Filter debt files"
          placeholder="Filter files…"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="debtList">
          {matches.map((f) => (
            <div key={f.path}>
              <div>
                <button
                  className="sourceLink"
                  onClick={() => {
                    const file = files.find((x) => x.path === f.path);
                    if (file) open(file.id, file.path);
                  }}
                >
                  {f.path} ↗
                </button>
                <p>
                  {Object.entries(f.rules)
                    .map(([r, n]) => r + " " + n)
                    .join(" · ")}
                </p>
              </div>
              <b>{f.points} pts</b>
            </div>
          ))}
        </div>
        {!matches.length && (
          <p>
            {data.files.length
              ? "No matching files."
              : "No flagged files in this scope."}
          </p>
        )}
      </section>
    </div>
  );
}
