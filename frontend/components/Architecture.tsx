"use client";
import { useState, useEffect } from "react";
import { ArrowUpRight, GitBranch } from "lucide-react";
import DependencyGraph from "./DependencyGraph";
type Props = {
  id: string;
  busy: boolean;
  open: (
    id: number,
    path: string,
    span?: { start: number; end: number },
  ) => void;
};
type Edge = {
  source: number;
  target: number;
  start: number;
  end: number;
  scope: string;
  count: number;
};
type Step = {
  id: number;
  path: string;
  hint: boolean;
  cycle: boolean;
  test: boolean;
  parse_error: boolean;
  guards: number[];
  depth: number;
  root: number;
  via: Edge | null;
  in_degree: number;
  out_degree: number;
};
type Data = { order: Step[]; edges: Edge[]; cycles: number; unmatched: number };
export function Architecture(props: Props) {
  const [tab, set] = useState("Dependency Graph");
  return (
    <>
      <div className="switches overviewTabs">
        {["Dependency Graph", "Module Relationships", "Execution Flow"].map(
          (name) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => set(name)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      {tab === "Dependency Graph" ? (
        <DependencyGraph {...props} />
      ) : (
        <Guide {...props} mode={tab} />
      )}
    </>
  );
}
export function Guide({
  id,
  open,
  mode = "Reading Order",
}: Pick<Props, "id" | "open"> & { mode?: string }) {
  const [data, save] = useState<Data>();
  const [start, select] = useState("");
  const [error, fail] = useState(false);
  const [version, retry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    fail(false);
    save(undefined);
    fetch(
      "/api/v1/analysis/" +
        id +
        "/architecture" +
        (start ? "?start=" + start : ""),
      { signal: ctrl.signal },
    )
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        if (!ctrl.signal.aborted) save(d);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [id, start, version]);
  if (error)
    return (
      <p role="alert">
        Architecture unavailable.{" "}
        <button className="secondary" onClick={() => retry(version + 1)}>
          Retry
        </button>{" "}
        <button onClick={() => select("")}>Reset start</button>
      </p>
    );
  if (!data) return <p role="status">Tracing local imports…</p>;
  const { order, edges } = data;
  if (!order.length)
    return (
      <p className="panel pad">No imported Python modules in this snapshot.</p>
    );
  const root = order[0];
  const nodes = new Map(order.map((n) => [n.id, n]));
  const flow = mode === "Execution Flow",
    relations = mode === "Module Relationships";
  const steps = flow ? order.filter((n) => n.root === root.id) : order;
  const explain = (n: Step) =>
    n.parse_error
      ? "Parse failed · links may be incomplete"
      : n.id === root.id && start
        ? "Selected starting file"
        : n.hint
          ? "Suggested by filename"
          : n.guards.length
            ? "Contains a main guard"
            : n.test
              ? "Test file"
              : "Additional module · ranked by local links";
  const file = (n: Step) => (
    <button className="sourceLink file15" onClick={() => open(n.id, n.path)}>
      {n.path} <ArrowUpRight size={14} />
    </button>
  );
  const evidence = (e: Edge) => {
    const parent = nodes.get(e.source)!;
    return (
      <button
        className="sourceLink evidence15"
        onClick={() =>
          open(parent.id, parent.path, { start: e.start, end: e.end })
        }
      >
        Import at {parent.path}:{e.start}
        {e.scope ? " in " + e.scope : ""}
        {e.count > 1 ? " · first of " + e.count : ""}
      </button>
    );
  };
  const tags = (n: Step) => (
    <>
      {n.cycle && <span className="cycle15">In cycle</span>}
      {n.guards.map((line) => (
        <button
          className="sourceLink guard15"
          key={line}
          onClick={() => open(n.id, n.path, { start: line, end: line })}
        >
          Main guard · L{line}
        </button>
      ))}
      {n.parse_error && <span className="cycle15">Parse error</span>}
    </>
  );
  return (
    <section className="panel pad guide15">
      <div className="healthHead">
        <h2>
          <GitBranch />
          {mode}
        </h2>
        <label>
          {relations ? "Focus module" : "Start from"}
          <select
            aria-label="Starting module"
            value={start}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Suggested · {start ? "Reset" : root.path}</option>
            {[...order]
              .sort((a, b) => a.path.localeCompare(b.path))
              .map((n) => (
                <option key={n.id} value={n.id}>
                  {n.path}
                </option>
              ))}
          </select>
        </label>
      </div>
      <p>
        {relations
          ? "Arrows follow resolved local Python imports. Select an import to inspect its declaration."
          : flow
            ? "Possible paths through static imports. Each hop follows one observed link. This view cannot determine runtime call order."
            : "Suggested reading order. Read the starting file, then its direct imports, then deeper dependencies. New groups cover remaining files."}
      </p>
      <div className="key15">
        <span>{order.length} modules</span>
        <span>{edges.length} local links</span>
        <span>{data.cycles} cycle groups</span>
        <span>{data.unmatched} nonlocal or unresolved imports</span>
      </div>
      {relations ? (
        <>
          <div className="focus15">
            {file(root)} {tags(root)}
            <p>{explain(root)}</p>
          </div>
          <div className="sides15">
            {[true, false].map((out) => {
              const links = edges.filter((e) =>
                out ? e.source === root.id : e.target === root.id,
              );
              return (
                <div key={String(out)}>
                  <h3>
                    {out ? "Imports →" : "← Imported by"} · {links.length}
                  </h3>
                  {!links.length && <p>No resolved links in this direction.</p>}
                  {links.map((e) => {
                    const other = nodes.get(out ? e.target : e.source)!;
                    return (
                      <article key={other.id}>
                        {file(other)}
                        {tags(other)}
                        <br />
                        {evidence(e)}
                      </article>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <p>
            {steps.length} of {order.length} modules · One visit per file.
            Import lines show the first path found. Select any filename to open
            its source.
          </p>
          <ol>
            {steps.map((n, i) => (
              <li
                key={n.id}
                style={{ marginLeft: flow ? Math.min(n.depth, 5) * 12 : 0 }}
              >
                <span className="number15">{i + 1}</span>
                <div>
                  <small>
                    {n.depth ? "Hop " + n.depth : "Start"} · {n.out_degree}{" "}
                    imports · {n.in_degree} importers
                  </small>
                  <div>
                    {file(n)} {tags(n)}
                  </div>
                  {n.via ? evidence(n.via) : <p>{explain(n)}</p>}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
