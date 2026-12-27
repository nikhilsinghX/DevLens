import React, { useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "../components/Landing";
import { Preview, example } from "../components/Preview";
import { analyze, type Snapshot } from "./github";
import "../app/globals.css";
import "./style.css";
const demo: Snapshot = {
  name: "Example / Weekend walks",
  sha: "example",
  total: 3,
  partial: false,
  files: [
    { id: 0, path: "index.html", text: example },
    {
      id: 1,
      path: "main.py",
      text: "from routes import trail\nprint(trail())",
    },
    {
      id: 2,
      path: "routes.py",
      text: 'def trail():\n    return "River trail"',
    },
  ],
};
function App() {
  const [project, set] = useState<Snapshot>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [id, pick] = useState(0);
  const [line, highlight] = useState(0);
  const [query, filter] = useState("");
  const active = useRef<AbortController | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const url = String(new FormData(e.currentTarget).get("url"));
    const c = new AbortController();
    active.current = c;
    wait(true);
    fail("");
    const timer = setTimeout(() => c.abort(), 45000);
    try {
      const result = await analyze(url, c.signal);
      pick(result.files[0].id);
      set(result);
    } catch (err) {
      fail(
        c.signal.aborted
          ? "Import stopped. Try a smaller repository."
          : err instanceof Error
            ? err.message
            : "GitHub unavailable.",
      );
    } finally {
      clearTimeout(timer);
      wait(false);
    }
  }
  if (!project)
    return (
      <>
        <Landing
          hosted
          go={(to) => {
            if (!busy) {
              pick(0);
              set(demo);
              requestAnimationFrame(() =>
                document.getElementById(to)?.scrollIntoView(),
              );
            }
          }}
          submit={submit}
          busy={busy}
          ready={false}
          error={error}
        />
        {busy && (
          <button
            className="cancelImport"
            onClick={() => active.current?.abort()}
          >
            Reading GitHub… Cancel
          </button>
        )}
      </>
    );
  const { files } = project;
  const file = files.find((f) => f.id === id)!;
  function show(n: number, start = 1) {
    pick(n);
    highlight(start);
    requestAnimationFrame(() =>
      document
        .getElementById("sourceLine")
        ?.scrollIntoView({ block: "center" }),
    );
  }
  const imports = files
    .filter((f) => /\.[jt]sx?$|\.py$/.test(f.path))
    .flatMap((f) =>
      Array.from(
        f.text.matchAll(
          /^[ \t]*(?:from\s+([.\w]+)\s+import|import\s+([.\w]+)\s*$|import[^;\n]*?['"]([^'"]+)['"])/gm,
        ),
        (m) => ({
          file: f,
          name: m[1] || m[2] || m[3],
          line: f.text.slice(0, m.index).split("\n").length,
        }),
      ).slice(0, 30),
    );
  const setup = files.filter((f) =>
    /package\.json|requirements\.txt|pyproject\.toml|index\.html$/i.test(
      f.path,
    ),
  );
  return (
    <main className="publicApp">
      <header>
        <button
          onClick={() => {
            set(undefined);
            filter("");
            highlight(0);
            fail("");
          }}
        >
          ← DevLens / New repository
        </button>
        <a href="https://github.com/nikhilsinghX/DevLens">
          AI & history · local only ↗
        </a>
      </header>
      <h1>{project.name}</h1>
      <p>
        {project.sha === "HEAD"
          ? "GitHub API limit · unpinned default branch · " +
            files.length +
            " of 10 common paths available"
          : project.sha.slice(0, 9) +
            " · " +
            files.length +
            " of " +
            project.total +
            " eligible files loaded"}{" "}
        {project.partial ? "· Partial snapshot" : ""} ·{" "}
        {files
          .reduce((n, f) => n + f.text.split("\n").length, 0)
          .toLocaleString()}{" "}
        lines
      </p>
      <nav>
        {["Overview", "Live preview", "Source"].map((s) => (
          <a key={s} href={"#" + s.split(" ")[0]}>
            {s}
          </a>
        ))}
      </nav>
      <section id="Overview">
        <h2>Setup clues</h2>
        {!setup.length && "No recognized manifest in this selection."}
        {setup.map((f) => (
          <button key={f.id} onClick={() => show(f.id)}>
            {f.path} ·{" "}
            {f.path.endsWith("json")
              ? "Node"
              : f.path.endsWith("html")
                ? "HTML"
                : "Python"}
          </button>
        ))}
        <h2>Import trail</h2>
        <p>
          Possible Python and JavaScript imports. Select a match to check the
          line.
        </p>
        <div className="trail">
          {!imports.length && "No matching imports."}
          {imports.slice(0, 60).map((m, i) => (
            <button key={i} onClick={() => show(m.file.id, m.line)}>
              {m.file.path}:{m.line} → {m.name}
            </button>
          ))}
        </div>
      </section>
      <div id="Live">
        <Preview
          files={files}
          read={async (f) => files.find((a) => a.id === f.id)!.text}
          open={(n, _, span) => show(n, span.start)}
        />
      </div>
      <section id="Source">
        <h2>Source explorer</h2>
        <div className="sources">
          <aside>
            <input
              placeholder="Filter paths"
              aria-label="Filter paths"
              value={query}
              onChange={(e) => filter(e.target.value)}
            />
            {files
              .filter((f) => f.path.toLowerCase().includes(query.toLowerCase()))
              .map((f) => (
                <button
                  aria-pressed={id === f.id}
                  key={f.id}
                  onClick={() => show(f.id)}
                >
                  {f.path}
                </button>
              ))}
          </aside>
          <div>
            <strong>{file.path}</strong>
            <pre>
              {file.text.split("\n").map((s, i) => (
                <div key={i} id={line === i + 1 ? "sourceLine" : undefined}>
                  <span>{i + 1}</span>
                  {s}
                </div>
              ))}
            </pre>
          </div>
        </div>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
