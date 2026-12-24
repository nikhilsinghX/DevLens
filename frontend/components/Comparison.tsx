"use client";
import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Download,
  TrendingUp,
  GitCompareArrows,
} from "lucide-react";
import {
  type Point,
  type Report,
  delta,
  download,
  labels,
  revision,
  value,
} from "../lib/comparison";

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch("/api/v1/analysis/" + path, {
    signal,
    cache: "no-store",
  });
  if (!response.ok)
    throw Error(
      "Could not load comparison data. Check the API and saved snapshots.",
    );
  return response.json();
}

function Trend({
  points,
  base,
  target,
}: {
  points: Point[];
  base: string;
  target: string;
}) {
  const [metric, set] = useState("definitions");
  const top = Math.max(1, ...points.map((p) => p.metrics[metric] ?? 0));
  return (
    <section className="panel pad">
      <div className="setting">
        <h2>
          <TrendingUp />
          Import history
        </h2>
        <select
          aria-label="Trend metric"
          value={metric}
          onChange={(e) => set(e.target.value)}
        >
          {[
            "definitions",
            "functions",
            "methods",
            "classes",
            "coverage",
            "peak_complexity",
            "imports",
            "errors",
          ].map((k) => (
            <option key={k} value={k}>
              {labels[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="trendList">
        {points.map((p) => (
          <div key={p.id} className="trendBar">
            <span title={p.commit || p.id}>
              {revision(p)}
              <small>{new Date(p.date).toLocaleDateString()}</small>
            </span>
            <div>
              <div
                style={{
                  width: (100 * (p.metrics[metric] ?? 0)) / top + "%",
                  background:
                    p.id === target
                      ? "#53d5bc"
                      : p.id === base
                        ? "#a491ff"
                        : "#657995",
                }}
              />
            </div>
            <b>{value(p.metrics[metric], metric)}</b>
          </div>
        ))}
      </div>
      <small>
        Oldest import first · Violet marks the base and mint marks the target.
        Import order can differ from Git history.
      </small>
    </section>
  );
}

function Details({ report: r }: { report: Report }) {
  const [tab, pick] = useState("Files");
  const [filter, set] = useState("changed");
  const [text, search] = useState("");
  const files = r.files.filter(
    (f) =>
      (filter === "all" ||
        (filter === "changed"
          ? f.status !== "unchanged"
          : f.status === filter)) &&
      f.path.toLowerCase().includes(text.toLowerCase()),
  );
  const degree = (n: number[]) => n[1] - n[0];
  const connected = r.files
    .filter((f) => degree(f.incoming) || degree(f.outgoing))
    .sort(
      (x, y) =>
        degree(y.incoming) - degree(x.incoming) ||
        degree(y.outgoing) - degree(x.outgoing),
    );
  const a = r.base.metrics,
    b = r.target.metrics;
  const counts = ["added", "modified", "removed", "unchanged", "scope"];
  return (
    <section className="panel evolution">
      <div className="switches">
        {["Files", "Quality", "Dependencies"].map((k) => (
          <button key={k} aria-pressed={tab === k} onClick={() => pick(k)}>
            {k}
          </button>
        ))}
      </div>
      {tab === "Files" && (
        <>
          <div className="compareTools">
            <input
              placeholder="Filter paths…"
              aria-label="Filter comparison paths"
              value={text}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="File change"
              value={filter}
              onChange={(e) => set(e.target.value)}
            >
              <option value="changed">Changes only</option>
              <option value="all">All paths</option>
              {counts.map((k) => (
                <option key={k} value={k}>
                  {k === "scope" ? "Scope change" : k} ({r.counts[k] || 0})
                </option>
              ))}
            </select>
          </div>
          <div className="compareScroll">
            <table>
              <thead>
                <tr>
                  <th>Path</th>
                  <th>Status</th>
                  <th>Base lines</th>
                  <th>Target lines</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.path}>
                    <td>{f.path}</td>
                    <td className={f.status}>{f.status}</td>
                    <td>{value(f.before)}</td>
                    <td>{value(f.after)}</td>
                    <td>
                      {f.status === "scope"
                        ? "—"
                        : delta(f.before ?? 0, f.after ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!files.length && <p>No paths match this filter.</p>}
          <p>
            Imported paths only. Scope means skipped on one side. A rename
            appears as a removal and an addition. Net counts lines, including
            text and blanks.
          </p>
        </>
      )}
      {tab === "Quality" && (
        <>
          <div className="compareScroll">
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Base</th>
                  <th>Target</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(labels).map((k) => (
                  <tr key={k}>
                    <td>{labels[k]}</td>
                    <td>{value(a[k], k)}</td>
                    <td>{value(b[k], k)}</td>
                    <td>{delta(a[k], b[k], k)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Coverage counts definitions with docstrings. Changes use percentage
            points (pp). A dash means unavailable.
          </p>
          <h3>Decision score changes</h3>
          <p>
            Only unique matches by file, kind and qualified name. {r.ambiguous}{" "}
            ambiguous matches excluded. New functions can affect the overall
            peak.
          </p>
          {r.complexity.length ? (
            r.complexity.map((c) => (
              <div
                className="changeLine"
                key={JSON.stringify([c.path, c.name, c.kind])}
              >
                <span>
                  {c.path} · <b>{c.name}</b>
                </span>
                <b>
                  {c.before} → {c.after} ({delta(c.before, c.after)})
                </b>
              </div>
            ))
          ) : (
            <p>No score changes in matched functions or methods.</p>
          )}
        </>
      )}
      {tab === "Dependencies" && (
        <>
          <h3>
            Cycle groups · {a.cycles} → {b.cycles}
          </h3>
          <p>
            Static import relationships. A group lists mutually reachable
            modules. Inspect the imports before diagnosing a runtime issue.
          </p>
          {(["added", "removed"] as const).map((k) => (
            <div key={k}>
              {r.cycles[k].map((g) => (
                <div className="changeLine" key={JSON.stringify(g)}>
                  <span className={k}>{k}</span>
                  <span>{g.join(" · ")}</span>
                </div>
              ))}
              <details>
                <summary>
                  {r.edges[k].length} {k} links
                </summary>
                {r.edges[k].map((e) => (
                  <p key={JSON.stringify(e)}>{e.join(" → ")}</p>
                ))}
              </details>
            </div>
          ))}
          <h3>Changed connections</h3>
          <div className="compareScroll">
            <table>
              <thead>
                <tr>
                  <th>Module</th>
                  <th>Imported by</th>
                  <th>Imports</th>
                </tr>
              </thead>
              <tbody>
                {connected.map((f) => (
                  <tr key={f.path}>
                    <td>{f.path}</td>
                    <td>{f.incoming.join(" → ")}</td>
                    <td>{f.outgoing.join(" → ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!connected.length && <p>No degree changes.</p>}
        </>
      )}
    </section>
  );
}

export function Comparison({
  id,
  go,
}: {
  id: string;
  go: (s: string) => void;
}) {
  const [points, history] = useState<Point[]>();
  const [pair, select] = useState(["", id]);
  const [base, target] = pair;
  const [data, save] = useState<Report>();
  const [error, fail] = useState("");
  const [version, retry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    fail("");
    read<{ points: Point[] }>(id + "/evolution", ctrl.signal)
      .then(({ points: list }) => {
        if (ctrl.signal.aborted) return;
        history(list);
        const i = list.findIndex((p) => p.id === id);
        if (i > 0) select([list[i - 1].id, id]);
        else if (list.length > 1) select([list[0].id, list[1].id]);
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          fail("History unavailable. Check FastAPI and PostgreSQL.");
      });
    return () => ctrl.abort();
  }, [id, version]);
  useEffect(() => {
    if (!base || !target) return;
    const ctrl = new AbortController();
    fail("");
    read<Report>(target + "/compare/" + base, ctrl.signal)
      .then((r) => {
        if (!ctrl.signal.aborted) save(r);
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          fail("Comparison unavailable. Refresh the saved versions.");
      });
    return () => ctrl.abort();
  }, [base, target, version]);
  if (error)
    return (
      <div role="alert" className="progress">
        {error}
        <button className="secondary" onClick={() => retry(version + 1)}>
          Retry
        </button>
      </div>
    );
  if (!points) return <p role="status">Loading imports…</p>;
  if (points.length < 2)
    return (
      <section className="panel pad">
        <h2>One more snapshot needed</h2>
        <p>
          Import this repository again after a change to compare revisions. Only
          completed analyses of the same repository appear here.
        </p>
        <button className="primary" onClick={() => go("Import")}>
          Import repository
        </button>
      </section>
    );
  const report =
    data?.base.id === base && data.target.id === target ? data : null;
  function picker(index: number) {
    return (
      <label>
        {index ? "Target" : "Base"}
        <select
          aria-label={index ? "Target snapshot" : "Base snapshot"}
          value={pair[index]}
          onChange={(e) =>
            select(index ? [base, e.target.value] : [e.target.value, target])
          }
        >
          {points!.map((p, i) => (
            <option key={p.id} value={p.id} disabled={pair[1 - index] === p.id}>
              {revision(p)} · {new Date(p.date).toLocaleString()} · #{i + 1}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <section className="panel comparePair">
        {picker(0)}
        <button
          className="secondary"
          aria-label="Swap snapshots"
          onClick={() => select([target, base])}
        >
          <ArrowRightLeft />
        </button>
        {picker(1)}
      </section>
      {!report ? (
        <p role="status">Comparing snapshots…</p>
      ) : (
        <>
          <div className="stats">
            {["files", "definitions", "coverage", "edges"].map((k) => {
              const a = report.base.metrics[k],
                b = report.target.metrics[k];
              return (
                <div key={k} className="panel stat">
                  <span>
                    <small>{labels[k]}</small>
                    <b>{value(b, k)}</b>
                    <small>
                      {value(a, k)} → {value(b, k)} · {delta(a, b, k)}
                    </small>
                  </span>
                </div>
              );
            })}
          </div>
          <div className="compareBanner">
            <GitCompareArrows />
            <b>
              {report.counts.added || 0} added · {report.counts.modified || 0}{" "}
              modified · {report.counts.removed || 0} removed
            </b>
            <button
              className="secondary"
              onClick={() => download(report, points, false)}
            >
              <Download />
              Report
            </button>
            <button
              className="secondary"
              onClick={() => download(report, points, true)}
            >
              <Download />
              JSON
            </button>
          </div>
          {report.base.commit &&
            report.base.commit === report.target.commit && (
              <p className="progress">These imports share the same commit.</p>
            )}
          {!!(report.base.metrics.errors || report.target.metrics.errors) && (
            <p className="progress">
              Parse errors may affect definition counts, complexity and
              dependencies.
            </p>
          )}
          <Details key={base + target} report={report} />
          <Trend points={points} base={base} target={target} />
        </>
      )}
    </>
  );
}
