import { LocalGuide } from "./LocalGuide";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  FileCode2,
  Braces,
  Box,
  Layers3,
  Network,
  GitBranch,
  GitCommitHorizontal,
  Sparkles,
  CodeXml,
} from "lucide-react";
import type { Run } from "./Importer";

type Node = { id: number; path: string; in_degree: number; out_degree: number };
type Graph = { nodes: Node[]; edges: { source: number; target: number }[] };
type Open = (
  id: number,
  path: string,
  span?: { start: number; end: number },
) => void;
const fmt = (n: number) => n.toLocaleString("en-US");
const name = (path: string) => path.split("/").pop()!;
const colors = ["#e2aeae", "#53d5bc", "#69b7fa", "#ffbc81", "#ee91c7"];

function MapPreview({ id, open }: { id: string; open: Open }) {
  const [graph, set] = useState<Graph>();
  const [error, fail] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/v1/analysis/" + id + "/graph", { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [id]);
  if (!graph?.edges.length)
    return (
      <div className="empty">
        {error
          ? "Graph unavailable"
          : graph
            ? "No local imports detected"
            : "Mapping imports…"}
      </div>
    );
  const nodes = [...graph.nodes].sort(
    (a, b) => b.in_degree - a.in_degree || b.out_degree - a.out_degree,
  );
  const hub = nodes[0];
  const incoming = nodes
    .filter((n) =>
      graph.edges.some((e) => e.source === n.id && e.target === hub.id),
    )
    .slice(0, 4);
  const outgoing = nodes
    .filter((n) =>
      graph.edges.some((e) => e.target === n.id && e.source === hub.id),
    )
    .slice(0, 4);
  const card = (n: Node, x: number, y: number, color: string, key: string) => (
    <g
      key={key}
      transform={"translate(" + x + " " + y + ")"}
      className="mapNode"
      role="button"
      tabIndex={0}
      aria-label={"Inspect " + n.path}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open(n.id, n.path);
        }
      }}
      onClick={() => open(n.id, n.path)}
    >
      <title>{n.path}</title>
      <rect
        x="-76"
        y="-18"
        height="36"
        width="152"
        rx="9"
        fill={n === hub ? "#6b2727" : "#2d1e1e"}
        stroke={color}
        strokeOpacity={n === hub ? 1 : 0.52}
      />
      <circle cx="-60" r="4" fill={color} />
      <text
        x="-49"
        y="4"
        fill="#f7f5f5"
        fontSize="12"
        fontFamily="Consolas,monospace"
      >
        {name(n.path).length > 16
          ? name(n.path).slice(0, 13) + "…"
          : name(n.path)}
      </text>
    </g>
  );
  const column = (list: Node[], left: boolean) =>
    list.map((n, i) => {
      const y = 114 + (i - (list.length - 1) / 2) * 55;
      const color = left ? colors[0] : colors[1];
      return (
        <g key={i}>
          <path
            d={
              left
                ? "M170 " + y + " C230 " + y + " 186 114 234 114"
                : "M386 114 C434 114 390 " + y + " 450 " + y
            }
            fill="none"
            stroke={color}
            opacity=".8"
            strokeWidth="1.6"
            markerEnd={left ? "url(#in)" : "url(#out)"}
          />
          {card(n, left ? 94 : 526, y, color, String(i))}
        </g>
      );
    });
  const vertical = (list: Node[], top: boolean) =>
    list.slice(0, 2).map((n, i) => {
      const x = list.length === 1 ? 170 : 87 + i * 166;
      const y = top ? 32 : 208;
      return (
        <g key={i}>
          <path
            d={
              top
                ? "M" + x + " 51 C" + x + " 87 170 65 170 101"
                : "M170 139 C170 175 " + x + " 153 " + x + " 189"
            }
            fill="none"
            stroke={colors[top ? 0 : 1]}
            strokeWidth="1.6"
            markerEnd={top ? "url(#mobileIn)" : "url(#mobileOut)"}
          />
          {card(n, x, y, colors[top ? 0 : 1], String(i))}
        </g>
      );
    });
  return (
    <>
      <div className="mapCanvas">
        <svg
          className="mobileMap"
          viewBox="0 0 340 240"
          aria-label="Sample of module connections"
        >
          <defs>
            {["mobileIn", "mobileOut"].map((k, i) => (
              <marker
                key={k}
                id={k}
                markerWidth="6"
                markerHeight="6"
                refX="5"
                refY="3"
                orient="auto"
              >
                <path d="M0 0 L6 3 L0 6Z" fill={colors[i]} />
              </marker>
            ))}
          </defs>
          {vertical(incoming, true)}
          {vertical(outgoing, false)}
          {card(hub, 170, 120, colors[0], "focus")}
        </svg>
        <svg
          className="wideMap"
          viewBox="0 0 620 228"
          aria-label="Most imported module and a sample of direct connections"
        >
          <defs>
            {["in", "out"].map((k, i) => (
              <marker
                key={k}
                id={k}
                markerWidth="6"
                markerHeight="6"
                refX="5"
                refY="3"
                orient="auto"
              >
                <path d="M0 0 L6 3 L0 6Z" fill={colors[i]} />
              </marker>
            ))}
          </defs>
          {column(incoming, true)}
          {column(outgoing, false)}
          {card(hub, 310, 114, colors[0], "center")}
        </svg>
      </div>
      <div className="legend">
        <span>
          <i />
          Imported by {hub.in_degree}
        </span>
        <span>
          <i style={{ background: colors[1] }} />
          Imports {hub.out_degree}
        </span>
        <span>{graph.edges.length} total links</span>
      </div>
    </>
  );
}

export function Dashboard({
  run,
  go,
  open,
}: {
  run: Run;
  go: (s: string) => void;
  open: Open;
}) {
  const files = run.files;
  const s = run.summary;
  const lines = files.reduce((a, f) => a + f.lines, 0);
  const types = new Map<string, number>();
  for (const f of files) {
    const ext = f.path.split(".").pop()!.toLowerCase();
    const label =
      (
        { py: "Python", md: "Markdown", toml: "TOML", txt: "Text" } as Record<
          string,
          string
        >
      )[ext] || "Other";
    types.set(label, (types.get(label) || 0) + 1);
  }
  const groups = [...types].sort((a, b) => b[1] - a[1]);
  const cards = [
    {
      label: "Imported files",
      value: files.length,
      icon: FileCode2,
      to: "Code explorer",
    },
    {
      label: "Lines of code & text",
      value: lines,
      icon: CodeXml,
      to: "Overview",
    },
    { label: "Functions", value: s?.functions, icon: Braces, to: "Overview" },
    { label: "Classes", value: s?.classes, icon: Box, to: "Overview" },
  ];
  return (
    <>
      <div className="hero">
        <div>
          <h1>{run.repository}</h1>
          <div className="meta">
            <span>
              <GitBranch />
              {run.branch || "Default"}
            </span>
            <span>
              <GitCommitHorizontal />
              {run.commit?.slice(0, 8)}
            </span>
            <span className="ready">Analyzed</span>
          </div>
        </div>
        <button className="secondary" onClick={() => go("AI assistant")}>
          <Sparkles />
          Ask DevLens
        </button>
      </div>
      <LocalGuide
        summary={go}
        id={run.analysis_id}
        files={files}
        open={open}
        memory={{}}
      />
      <div className="taskStrip">
        {["Architecture", "Code review", "Live Preview"].map((n) => (
          <button key={n} onClick={() => go(n)}>
            {n}
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
      <div className="stats">
        {cards.map(({ label, value, icon: Icon, to }, i) => (
          <button key={label} onClick={() => go(to)} className="panel stat">
            <span
              className="tile"
              style={{ color: colors[i], background: colors[i] + "18" }}
            >
              <Icon />
            </span>
            <span>
              <small>{label}</small>
              <b>{value === undefined ? "—" : fmt(value)}</b>
            </span>
          </button>
        ))}
      </div>
      <div className="charts">
        <section className="panel">
          <div className="panelHead">
            <h2>
              <Network />
              Dependency map
            </h2>
            <button onClick={() => go("Architecture")}>
              Full graph <ArrowUpRight />
            </button>
          </div>
          <MapPreview id={run.analysis_id} open={open} />
        </section>
        <section className="panel">
          <div className="panelHead">
            <h2>
              <Layers3 />
              File types
            </h2>
          </div>
          <div className="typeDonut">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              {groups.map(([key, n], i) => {
                const pct = (n * 100) / files.length;
                return (
                  <circle
                    key={key}
                    cx="60"
                    cy="60"
                    r="49"
                    fill="none"
                    stroke={colors[i]}
                    strokeWidth="13"
                    pathLength="100"
                    strokeDasharray={
                      Math.max(0.2, pct - (groups.length === 1 ? 0 : 0.7)) +
                      " 100"
                    }
                    strokeDashoffset={
                      -groups
                        .slice(0, i)
                        .reduce((a, g) => a + (100 * g[1]) / files.length, 0)
                    }
                  />
                );
              })}
            </svg>
            <b>{files.length}</b>
            <small>files</small>
          </div>
          <div className="breakdown">
            {groups.map(([label, n], i) => (
              <div key={label}>
                <i style={{ background: colors[i] }} />
                {label}
                <b>{n}</b>
                <small>{((100 * n) / files.length).toFixed(1)}%</small>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="panelHead">
          <h2>
            <FileCode2 />
            Largest files
          </h2>
          <button onClick={() => go("Code explorer")}>
            Browse files <ArrowUpRight />
          </button>
        </div>
        {[...files]
          .sort((a, b) => b.lines - a.lines)
          .slice(0, 5)
          .map((f) => (
            <button
              className="fileRow"
              key={f.id}
              onClick={() => open(f.id, f.path)}
            >
              <FileCode2 />
              <span title={f.path}>
                <span className="directory">
                  {f.path.slice(0, -name(f.path).length)}
                </span>
                {name(f.path)}
              </span>
              <small>{fmt(f.lines)} lines</small>
              <ChevronRight />
            </button>
          ))}
        {!files.length && <p className="empty">No files imported.</p>}
      </section>
    </>
  );
}
