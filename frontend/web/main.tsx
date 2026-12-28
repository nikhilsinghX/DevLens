import React, { useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "../components/Landing";
import { example } from "./example";
import { analyzeImports } from "./imports";
import { Preview } from "../components/Preview";
import { analyze, type Snapshot } from "./github";
import "../app/globals.css";
import "./style.css";
import "../components/study.css";
import { StudyGuide } from "../components/StudyGuide";
const demo: Snapshot = {
  name: "Example / Weekend walks",
  sha: "example",
  total: 4,
  partial: false,
  files: [
    { id: 0, path: "index.html", text: example },
    {
      id: 3,
      path: "README.md",
      text: "# Weekend walks\n\nExplore two walking trails on a static page. The separate Python example shows how a script imports a route name.",
    },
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
  const [revision, refresh] = useState(0);
  const [line, highlight] = useState(0);
  const [query, filter] = useState("");
  const active = useRef<AbortController | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const url = String(new FormData(e.currentTarget).get("url"));
    await load(url);
  }
  async function load(url: string) {
    if (active.current) return;
    const c = new AbortController();
    active.current = c;
    wait(true);
    fail("");
    const timer = setTimeout(() => c.abort(), 45000);
    try {
      const result = await analyze(url, c.signal);
      pick(result.files[0].id);
      filter("");
      highlight(0);
      refresh((n) => n + 1);
      expand(60);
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
      active.current = null;
      clearTimeout(timer);
      wait(false);
    }
  }
  const analysis = React.useMemo(
    () => analyzeImports(project?.files ?? []),
    [project],
  );
  const { relations: imports, warnings } = analysis;
  const [shown, expand] = useState(60);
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
    if (
      query &&
      !files
        .find((f) => f.id === n)
        ?.path.toLowerCase()
        .includes(query.toLowerCase())
    )
      filter("");
    pick(n);
    highlight(start);
    requestAnimationFrame(() =>
      document
        .getElementById("sourceLine")
        ?.scrollIntoView({ block: "center" }),
    );
  }
  const setup = files.filter((f) =>
    /package\.json|requirements\.txt|pyproject\.toml|index\.html$/i.test(
      f.path,
    ),
  );
  return (
    <main className="publicApp">
      <header>
        <button
          disabled={busy}
          onClick={() => {
            expand(60);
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
        {project.coverage?.fallback ? "GitHub API limit · " : ""}
        {project.sha === "HEAD"
          ? "Unpinned default branch"
          : project.sha.slice(0, 9)}{" "}
        · {files.length} of {project.total}{" "}
        {project.coverage?.fallback
          ? "common paths available · repository size unknown"
          : "eligible files loaded"}{" "}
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
      <div id="Overview">
        <StudyGuide
          key={revision}
          files={files}
          analysis={analysis}
          open={show}
          partial={project.partial}
        />
      </div>
      {project.coverage && (
        <section className="coverage">
          <h2>Import coverage</h2>
          {project.coverage.fallback && (
            <p>
              GitHub limited repository discovery. Only common paths were
              checked.{" "}
              {project.coverage.reset &&
                "Retry after " + project.coverage.reset}
            </p>
          )}
          {project.coverage.truncated && (
            <p>
              GitHub returned an incomplete tree. Counts cover only the entries
              returned.
            </p>
          )}
          <p>
            {project.coverage.excluded} excluded by type, path or size ·{" "}
            {project.coverage.limited} skipped by file or byte limit ·{" "}
            {project.coverage.failed} missing, unreadable or invalid
          </p>
          <details>
            <summary>
              Coverage by folder · {project.coverage.folders.length}
            </summary>
            <p>
              Loaded /{" "}
              {project.coverage.fallback ? "common paths" : "eligible files"}{" "}
              directly in each folder
            </p>
            <ul>
              {project.coverage.folders.map((f) => (
                <li key={f.path}>
                  {f.path} · {f.loaded}/{f.total}
                </li>
              ))}
            </ul>
          </details>
          {project.partial && (
            <>
              <p>
                Some files may be missing. Setup and import clues are based only
                on loaded files.
              </p>
              <button
                disabled={busy}
                onClick={() => load("https://github.com/" + project.name)}
              >
                {busy ? "Retrying…" : "Retry import"}
              </button>
              {busy && (
                <button onClick={() => active.current?.abort()}>Cancel</button>
              )}
              {error && <p role="alert">{error} Previous results retained.</p>}
            </>
          )}
        </section>
      )}
      <section>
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
          {imports.length} import references in loaded files. Choose a source
          line to inspect it. File matches are candidates only. Unresolved
          references may be external, built in or missing from this snapshot.
        </p>
        {warnings.length > 0 && (
          <details>
            <summary>
              Syntax warnings in {warnings.length} files · results may be
              incomplete
            </summary>
            {warnings.join(", ")}
          </details>
        )}
        <div className="trail">
          {!imports.length &&
            "No imports detected in the loaded files. Dependencies remain unknown."}
          {imports.slice(0, shown).map((m, i) => (
            <div key={i}>
              <button onClick={() => show(m.file.id, m.line)}>
                {m.file.path}:{m.line} → {m.name}
              </button>
              {m.target ? (
                <button onClick={() => show(m.target!.id)}>
                  Possible file · {m.target.path}
                </button>
              ) : (
                <span>{m.dynamic ? "Dynamic · unresolved" : "Unresolved"}</span>
              )}
            </div>
          ))}
          {imports.length > shown && (
            <button onClick={() => expand((n) => n + 60)}>
              Show more imports
            </button>
          )}
        </div>
      </section>
      <div id="Live">
        <Preview
          key={revision}
          files={files}
          read={async (f) => files.find((a) => a.id === f.id)!.text}
          open={(n, _, span) => show(n, span.start)}
        />
      </div>
      <section id="Source">
        <h2>Source explorer</h2>
        <a className="returnGuide" href="#walkthrough">
          ↑ Back to guided learning
        </a>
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
