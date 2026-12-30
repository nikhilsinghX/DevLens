import { CodeReader } from "../components/CodeReader";
import { FileTree } from "../components/FileTree";
import {
  link,
  route,
  navigate,
  position,
  listen,
} from "../components/navigation";
import React, { useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Landing } from "../components/Landing";
import { Brief } from "../components/Brief";
import { Library } from "../components/Library";
import { WalkMap } from "../components/WalkMap";
import { Replay } from "./Replay";
import { demo } from "./example";
import { analyzeImports } from "./imports";
import { Preview, lineLabel } from "../components/Preview";
import { analyze, type Snapshot, type ImportProgress } from "./github";
import "../app/globals.css";
import "./style.css";
import "../components/study.css";
import { StudyGuide } from "../components/StudyGuide";
const guideSections = ["walkthrough", "Reading", "Stack", "Setup"];
function App() {
  const [fromPreview, rememberPreview] = useState(false);
  const [panel, display] = useState("project");
  const destination = useRef<HTMLDivElement>(null);
  const [project, set] = useState<Snapshot>();
  const [progress, report] = useState<ImportProgress>({
    stage: "Preparing import",
  });
  const [retry, offer] = useState<() => void>();
  const [guideReady, mountGuide] = useState(false);
  const [readerReady, mountReader] = useState(false);
  const headingRequested = useRef(false);
  React.useLayoutEffect(() => {
    if (headingRequested.current)
      document.getElementById("repo42")?.focus({ preventScroll: true });
    headingRequested.current = false;
  }, [project]);
  React.useLayoutEffect(() => {
    if (fromPreview && panel === "Source")
      document.getElementById("return42")?.focus();
  }, [fromPreview, panel]);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [id, pick] = useState(0);
  const [revision, refresh] = useState(0);
  const [line, highlight] = useState(0);
  const [end, finish] = useState(0);
  const [query, filter] = useState("");
  const active = useRef<AbortController | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const url = String(new FormData(e.currentTarget).get("url"));
    await load(url);
  }
  const current = useRef<Snapshot | undefined>(undefined);
  const [missing, problem] = useState("");
  function address(
    item: Snapshot,
    view: string,
    path = "",
    start = 0,
    last = start,
  ) {
    return link(view, {
      repo: item === demo ? "demo" : item.name,
      rev: item.sha,
      file: path,
      line: start ? String(start) : "",
      end: last > start ? String(last) : "",
    });
  }
  function apply(
    item: Snapshot,
    view: string,
    path = "",
    start = 0,
    restore = false,
    last = start,
  ) {
    rememberPreview(false);
    const selected = path
      ? item.files.find((f) => f.path === path)
      : item.files[0];
    const valid =
      selected &&
      Number.isSafeInteger(start) &&
      start >= 0 &&
      Number.isSafeInteger(last) &&
      last >= start &&
      (start > 0 || last === 0) &&
      last <= selected.text.split("\n").length;
    if (!valid)
      problem(
        "This file or line is unavailable in the loaded snapshot. Check import coverage or select another file.",
      );
    if (!restore) navigate(address(item, view, path, start));
    if (current.current !== item) {
      mountReader(view === "Source");
      mountGuide(false);
      refresh((n) => n + 1);
      expand(60);
    }
    if (view === "Source") mountReader(true);
    if (view === "Overview" || guideSections.includes(view)) mountGuide(true);
    display(guideSections.includes(view) ? "Overview" : view);
    current.current = item;
    set(item);
    headingRequested.current = !restore && view === "project";
    filter("");
    pick(valid ? selected.id : -1);
    highlight(valid ? start : 0);
    finish(valid ? last : 0);
    position(
      valid
        ? view === "Source" && start
          ? "sourceLine"
          : !guideSections.includes(view)
            ? undefined
            : view
        : "missing",
      restore && !!valid,
    );
  }
  function clear() {
    current.current = undefined;
    set(undefined);
    fail("");
    problem("");
    filter("");
    highlight(0);
  }
  async function load(
    url: string,
    restore?: {
      rev: string;
      view: string;
      path: string;
      start: number;
      last: number;
    },
    retryRevision?: string,
  ) {
    if (active.current) return;
    const c = new AbortController();
    active.current = c;
    wait(true);
    offer(undefined);
    fail("");
    let pin = restore?.rev ?? retryRevision;
    let frame = 0;
    const offline = () => c.abort("offline");
    window.addEventListener("offline", offline);
    const timer = setTimeout(() => c.abort("timeout"), 45000);
    try {
      if (!navigator.onLine) {
        offline();
        c.signal.throwIfAborted();
      }
      const result = await analyze(url, c.signal, pin, (update) => {
        if (active.current === c) {
          pin = update.sha ?? pin;
          // Several downloads can finish within one frame. Paint only the latest count.
          cancelAnimationFrame(frame);
          if (update.checked === undefined) report(update);
          else
            frame = requestAnimationFrame(() => {
              if (active.current === c) report(update);
            });
        }
      });
      if (active.current !== c) return;
      if (c.signal.aborted) throw Error();
      if (restore)
        apply(
          result,
          restore.view,
          restore.path,
          restore.start,
          true,
          restore.last,
        );
      else {
        problem("");
        apply(result, "project");
      }
    } catch (err) {
      if (active.current !== c) return;
      offer(() => () => void load(url, restore, pin));
      const message = c.signal.aborted
        ? c.signal.reason === "offline"
          ? "You are offline. Reconnect and retry."
          : c.signal.reason === "timeout"
            ? "Import timed out after 45 seconds. Retry or choose a smaller repository."
            : "Import stopped. Retry when ready."
        : err instanceof Error
          ? err.message
          : "GitHub unavailable.";
      fail(
        restore
          ? "Could not restore " +
              url +
              " at " +
              restore.rev.slice(0, 9) +
              ". " +
              message +
              " Retry the link or analyze the repository again."
          : message,
      );
      if (restore) position();
    } finally {
      window.removeEventListener("offline", offline);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      if (active.current === c) {
        active.current = null;
        wait(false);
      }
    }
  }
  function abandonRequest() {
    const pending = active.current;
    if (!pending) return;
    active.current = null;
    pending.abort();
    wait(false);
  }
  React.useEffect(
    () =>
      listen(() => {
        abandonRequest();
        fail("");
        problem("");
        const { view, params } = route();
        const name = params.get("repo"),
          rev = params.get("rev") || "",
          path = params.get("file") || "",
          start = Number(params.get("line") || 0),
          last = Number(params.get("end") ?? start);
        if (!view || view === "home") {
          clear();
          position(undefined, true);
          return;
        }
        const item = current.current;
        if (
          [
            "Overview",
            "Imports",
            "Live",
            "Source",
            ...guideSections,
            "project",
          ].includes(view) &&
          name &&
          (!params.has("line") || (path && start > 0)) &&
          (!params.has("end") || params.has("line"))
        ) {
          if (name === "demo" && rev === "example") {
            apply(demo, view, path, start, true, last);
            return;
          }
          if (
            item &&
            item.name === name &&
            item.sha === rev &&
            rev !== "HEAD"
          ) {
            apply(item, view, path, start, true, last);
            return;
          }
          if (/^[\w-]+\/[\w.-]+$/.test(name) && /^[a-f0-9]{40}$/.test(rev)) {
            clear();
            void load("https://github.com/" + name, {
              rev,
              view,
              path,
              start,
              last,
            });
            return;
          }
        }
        clear();
        fail(
          rev === "HEAD"
            ? "This unpinned snapshot of " +
                name +
                " cannot be restored reliably. Analyze the repository again."
            : "Incomplete or invalid workspace link. Open a repository to continue.",
        );
        position();
      }),
    [],
  );
  const analysis = React.useMemo(
    () => analyzeImports(project?.files ?? []),
    [project],
  );
  const { relations: imports, warnings } = analysis;
  const [shown, expand] = useState(60);
  const recovery = busy ? (
    <div className="progress41">
      <div role="status" aria-live="polite" aria-atomic="true">
        <strong>{progress.stage}</strong>
        {progress.total !== undefined && (
          <span>
            {" "}
            · {progress.checked} of {progress.total} checked · {progress.loaded}{" "}
            loaded
          </span>
        )}
      </div>
      <progress
        aria-label="Import progress"
        max={progress.total || 1}
        value={progress.checked}
      />
      <button type="button" onClick={() => active.current?.abort()}>
        Cancel
      </button>
    </div>
  ) : null;
  if (!project)
    return (
      <>
        <Landing
          hosted
          edited={() => {
            offer(undefined);
            fail("");
          }}
          recovery={
            recovery ??
            (error && retry ? (
              <button className="retry41" onClick={retry}>
                Retry import
              </button>
            ) : null)
          }
          go={(to) => {
            if (!busy) {
              fail("");
              const page = demo.files.find((f) => f.path === to);
              if (page)
                apply(
                  demo,
                  "Source",
                  page.path,
                  page.path === "index.html" ? 5 : 1,
                );
              else
                apply(
                  demo,
                  ["Live", "Overview", "Imports", "Setup"].includes(to)
                    ? to
                    : "project",
                );
            }
          }}
          submit={submit}
          busy={busy}
          ready={false}
          error={error}
        />
      </>
    );
  const { files } = project;
  const identity = {
    repo: project === demo ? "demo" : project.name,
    rev: project.sha,
  };
  const file = files.find((f) => f.id === id);
  function show(n: number, start = 1, last = start) {
    abandonRequest();
    if (
      query &&
      !files
        .find((f) => f.id === n)
        ?.path.toLowerCase()
        .includes(query.toLowerCase())
    )
      filter("");
    rememberPreview(panel === "Live");
    problem("");
    navigate(
      address(
        project!,
        "Source",
        files.find((f) => f.id === n)!.path,
        start,
        last,
      ),
    );
    mountReader(true);
    display("Source");
    pick(n);
    highlight(start);
    finish(last);
    position(panel === "Live" ? "return42" : "sourceLine");
  }
  function switchPanel(view: string) {
    abandonRequest();
    rememberPreview(false);
    problem("");
    if (view === "Source") mountReader(true);
    if (view === "Overview" || guideSections.includes(view)) mountGuide(true);
    navigate(address(project!, view, file?.path, line, end));
    display(guideSections.includes(view) ? "Overview" : view);
    position(
      view === "Source" && line
        ? "sourceLine"
        : guideSections.includes(view)
          ? view
          : undefined,
    );
  }
  function section(view: string, label: string) {
    const href = address(project!, view, file?.path, line, end);
    return (
      <a
        key={view}
        aria-current={panel === view ? "page" : undefined}
        className={view === "walkthrough" ? "returnGuide" : undefined}
        href={href}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          switchPanel(view);
        }}
      >
        {label}
      </a>
    );
  }
  const setup = files.filter((f) =>
    /package\.json|requirements\.txt|pyproject\.toml|index\.html$/i.test(
      f.path,
    ),
  );
  return (
    <main className="publicApp">
      <button className="skip31" onClick={() => destination.current?.focus()}>
        Skip to active view
      </button>
      <header>
        <button
          disabled={busy}
          onClick={() => {
            navigate("#home");
            clear();
            position();
          }}
        >
          ← DevLens / New repository
        </button>
        <a href="https://github.com/nikhilsinghX/DevLens">
          Local AI & snapshot history ↗
        </a>
      </header>
      <h1 id="repo42" tabIndex={-1} aria-describedby="coverage42">
        {project.name}
      </h1>
      <p id="coverage42">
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
      {missing && (
        <p id="missing" role="alert">
          {missing}
        </p>
      )}
      <nav aria-label="Repository views">
        {section("project", "Summary")}
        {section("Overview", "Overview")}
        {section("Imports", "Imports")}
        {section("Live", "Live preview")}
        {section("Source", "Source")}
      </nav>
      <div
        ref={destination}
        tabIndex={-1}
        role="group"
        aria-label={
          panel === "project"
            ? "Summary"
            : panel === "Live"
              ? "Live preview"
              : panel
        }
      >
        {project === demo && panel === "Source" && (
          <WalkMap open={show} preview={() => switchPanel("Live")} />
        )}
        <div hidden={panel !== "project"}>
          <Brief
            limited={project.coverage?.fallback}
            key={revision}
            files={files}
            partial={project.partial}
            analysis={analysis}
            open={show}
            go={switchPanel}
          />
        </div>
        <Library
          current={identity}
          span={
            panel === "Source" && file && !missing
              ? { file: file.path, start: line || 1, end: end || 1 }
              : undefined
          }
        />
        {project === demo && panel === "project" && (
          <WalkMap open={show} preview={() => switchPanel("Live")} />
        )}
        {project === demo && panel === "project" && <Replay open={show} />}
        <div id="Overview" hidden={panel !== "Overview"}>
          {project === demo && panel === "Overview" && <Replay open={show} />}
          {guideReady && (
            <StudyGuide
              identity={project.sha === "HEAD" ? undefined : identity}
              key={revision}
              files={files}
              analysis={analysis}
              open={show}
              partial={project.partial}
            />
          )}
        </div>
        {project.coverage && (
          <section className="coverage" hidden={panel !== "project"}>
            <h2>Import coverage</h2>
            {project.coverage.fallback && (
              <p>
                GitHub limited repository discovery. Only common paths were
                checked.{" "}
                {project.coverage.reset &&
                  "Retry after " + project.coverage.reset}
              </p>
            )}
            {project.coverage.throttled && (
              <p>
                GitHub limited file downloads. Retry this revision{" "}
                {project.coverage.reset
                  ? "after " + project.coverage.reset
                  : "later"}
                .
              </p>
            )}
            {project.coverage.truncated && (
              <p>
                GitHub returned an incomplete tree. Counts cover only the
                entries returned.
              </p>
            )}
            <p>
              {project.coverage.excluded} excluded by type, path or size ·{" "}
              {project.coverage.limited} skipped by file, byte or request limits
              · {project.coverage.failed} missing, unreadable or invalid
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
                  Some files may be missing. Setup and import clues are based
                  only on loaded files.
                </p>
                <button
                  disabled={busy}
                  onClick={() =>
                    load(
                      "https://github.com/" + project.name,
                      undefined,
                      project.sha,
                    )
                  }
                >
                  {busy ? "Retrying…" : "Retry import"}
                </button>
                {recovery}
                {error && (
                  <p role="alert">{error} Previous results retained.</p>
                )}
              </>
            )}
          </section>
        )}
        <section id="Imports" hidden={panel !== "Imports"}>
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
                  <span>
                    {m.dynamic ? "Dynamic · unresolved" : "Unresolved"}
                  </span>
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
        <div id="Live" hidden={panel !== "Live"}>
          <Preview
            key={revision}
            files={files}
            read={async (f) => files.find((a) => a.id === f.id)!.text}
            open={(n, _, span) => show(n, span.start, span.end)}
          />
        </div>
        {project === demo && panel === "Live" && <WalkMap open={show} />}
        <section id="Source" hidden={panel !== "Source"}>
          <h2>Source explorer</h2>
          {fromPreview && file && (
            <button
              id="return42"
              aria-describedby="where42"
              onClick={() => {
                switchPanel("Live");
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => {
                    const target =
                      document.querySelector<HTMLElement>(
                        "#Live .inspect42 select",
                      ) ??
                      document.querySelector<HTMLElement>(
                        "#Live .viewer button",
                      );
                    target?.focus();
                    target?.scrollIntoView({ block: "center" });
                  }),
                );
              }}
            >
              Return to preview
            </button>
          )}
          {fromPreview && file && (
            <p id="where42">
              {file.path} · {lineLabel(line, end)}
            </p>
          )}
          {section("walkthrough", "↑ Back to guided learning")}
          {readerReady && (
            <div className="sources">
              <FileTree
                key={revision}
                label="Filter paths"
                files={files}
                active={file?.path}
                filter={query}
                change={filter}
                open={(f) => show(f.id)}
                shown={panel === "Source"}
              />
              {file ? (
                <CodeReader
                  key={revision + ":" + file.path}
                  path={file.path}
                  source={file.text}
                  range={line ? { start: line, end } : undefined}
                  onRange={(span) => show(file.id, span.start, span.end)}
                />
              ) : (
                <p>Select a file from this snapshot.</p>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
