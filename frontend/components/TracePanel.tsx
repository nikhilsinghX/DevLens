import { useMemo, useState } from "react";
import { trace, type Point } from "../web/trace";
import type { analyzeImports } from "../web/imports";
import type { FileData } from "../web/github";
type Props = {
  files: FileData[];
  scope: string;
  analysis: ReturnType<typeof analyzeImports>;
  open: (id: number, line: number) => void;
};
export function TracePanel({ files, scope, analysis, open }: Props) {
  const { edges, modules, notes, calls, root } = useMemo(
    () => trace(files, analysis, scope),
    [files, analysis, scope],
  );
  const [id, select] = useState(edges[0]?.file.id ?? modules[0]?.id);
  const focus = modules.find((f) => f.id === id);
  const before = edges.filter((e) => e.target === focus);
  const after = edges.filter((e) => e.file === focus);
  function link(p: Point, title = "") {
    return (
      <button
        className="citation"
        type="button"
        onClick={() => open(p.file.id, p.line)}
      >
        {title}
        {p.file.path}:{p.line}
      </button>
    );
  }
  return (
    <div className="trace26">
      <h2>Architecture & setup</h2>
      <p>
        Follow possible local imports in the selected folder. Static links
        cannot establish execution order.
      </p>
      {focus ? (
        <>
          <label>
            Explore a module{" "}
            <select
              aria-label="Explore a module"
              value={focus.id}
              onChange={(e) => select(Number(e.target.value))}
            >
              {modules.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.path}
                </option>
              ))}
            </select>
          </label>
          <div className="links26">
            {[
              { heading: "Imported by", items: before, incoming: true },
              { heading: "Imports", items: after, incoming: false },
            ].map(({ heading, items, incoming }) => (
              <div key={heading}>
                <h3>
                  {heading} · {items.length}
                </h3>
                {!items.length && (
                  <p>No matching local link in this selection.</p>
                )}
                {items.map((edge, i) => {
                  const next = incoming ? edge.file : edge.target!;
                  return (
                    <div key={i}>
                      <button
                        type="button"
                        className="hop26"
                        onClick={() => select(next.id)}
                      >
                        {incoming ? "← " : "→ "}
                        {next.path}
                      </button>
                      {link(edge, "Import at ")}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      ) : (
        <p>No supported modules in this selection.</p>
      )}
      <h3>Possible API connections</h3>
      <p>
        Compare literal HTTP methods and paths across folders. Proxies, prefixes
        and runtime settings can change the destination. No requests are sent.
      </p>
      {!calls.length && (
        <p>No supported request evidence for this selection.</p>
      )}
      {calls.map(({ client, servers }, i) => (
        <div className="route26" key={i}>
          <strong>
            {client.method} {client.route}
          </strong>
          {link(client, "Client · ")}
          {servers.length === 1 ? (
            link(servers[0], "Possible handler · ")
          ) : (
            <p>
              {servers.length
                ? "Multiple matching routes. Destination uncertain."
                : "No matching Python route found."}
            </p>
          )}
        </div>
      ))}
      <h3 id="Setup">Setup checklist</h3>
      <p>
        Suggestions only. Review the code, install scripts and required
        environment variables before using an isolated environment. DevLens
        never runs these commands.
      </p>
      {!notes.length && (
        <p>Setup unknown. Look for the README and project manifests.</p>
      )}
      <div className="steps26">
        {notes.map((n, i) => {
          const dir = n.file.path.endsWith(".py")
            ? root(n.file)
            : n.file.path.slice(0, n.file.path.lastIndexOf("/") + 1);
          return (
            <div key={i}>
              <strong>{n.title}</strong>
              <small>{dir || "Repository root"}</small>
              <p>{n.body}</p>
              {link(n)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
