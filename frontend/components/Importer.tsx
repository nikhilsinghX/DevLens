"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
  type FormEvent,
} from "react";

import { Landing } from "./Landing";
import { Setup } from "./Setup";
import { Architecture } from "./Architecture";
import { History } from "./History";
import { AskRepository } from "./AskRepository";
import { VectorSearch } from "./VectorSearch";
import { ChunkExplorer } from "./ChunkExplorer";
import { Metrics, Structure, type OpenFile, type Summary } from "./Structure";
import {
  ClipboardCheck,
  GitCompareArrows,
  MonitorPlay,
  LayoutDashboard,
  FolderPlus,
  History as HistoryIcon,
  ChartNoAxesColumn,
  Files,
  Workflow,
  Search,
  Sparkles,
  FlaskConical,
  Settings,
  ScanSearch,
  FolderGit2,
  ChevronsUpDown,
  HardDrive,
  Menu,
  ChevronRight,
  Plus,
  ArrowRight,
} from "lucide-react";
import { LocalGuide } from "./LocalGuide";
import { Overview } from "./Overview";
import { Review } from "./Review";
import { Comparison } from "./Comparison";
import { Dashboard } from "./Dashboard";
import { Evaluation } from "./Evaluation";
export type Run = {
  summary?: Summary;
  analysis_id: string;
  repository: string;
  status: string;
  branch?: string;
  commit?: string;
  total?: number;
  selected?: number;
  processed: number;
  error?: string;
  files: {
    id: number;
    path: string;
    lines: number;
    bytes: number;
    analysis?: string;
  }[];
  skipped: { path: string; reason: string }[];
};

async function request(path: string, options?: RequestInit) {
  const response = await fetch("/api/v1/" + path, {
    cache: "no-store",
    ...options,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Use https://github.com/owner/repository",
    );
  }
  return data;
}

const navigation = [
  ["Dashboard", LayoutDashboard],
  ["Import", FolderPlus],
  ["History", HistoryIcon],
  ["Overview", ChartNoAxesColumn],
  ["Live Preview", MonitorPlay],
  ["Code explorer", Files],
  ["Architecture", Workflow],
  ["Compare", GitCompareArrows],
  ["Code review", ClipboardCheck],
  ["Search", Search],
  ["AI assistant", Sparkles],
  ["Evaluation", FlaskConical],
  ["Settings", Settings],
] as const;
const groups: Record<number, string> = {
  0: "Workspace",
  3: "Repository",
  8: "Intelligence",
  12: "Preferences",
};
const slug = (s: string) => s.toLowerCase().replaceAll(" ", "-");

export default function Importer({
  children,
  connected,
}: {
  children: ReactNode;
  connected: boolean;
}) {
  const [run, setRun] = useState<Run>();
  const guideMemory = useMemo(() => ({}), [run?.analysis_id]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<
    OpenFile & { id: number; span?: { start: number; end: number } }
  >();

  const [version, setVersion] = useState(0);

  const [view, show] = useState("Home");
  const [menu, toggle] = useState(false);
  const [filter, find] = useState("");
  const [runtime, configure] = useState<{
    default: string;
    installed: string[];
  }>();
  const [model, choose] = useState("");
  const [font, resize] = useState("13");
  const [notice, warn] = useState("");
  const [visited, visit] = useState<string[]>([]);
  const [loading, load] = useState(true);
  function go(next: string) {
    toggle(false);
    if (run?.status === "ready") setError("");
    if (location.hash !== "#" + slug(next)) location.hash = slug(next);
    show(next);
    window.scrollTo(0, 0);
  }
  function save(key: string, value: string) {
    try {
      localStorage.setItem("devlens:" + key, value);
    } catch {
      warn("Settings apply to this tab only.");
    }
  }
  useEffect(() => {
    function sync() {
      const next =
        navigation.find(
          ([label]) =>
            slug(label) ===
            (location.hash === "#dependencies"
              ? "architecture"
              : location.hash.slice(1)),
        )?.[0] || "Home";
      show(next);
      toggle(false);
      window.scrollTo(0, 0);
    }
    sync();
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") toggle(false);
      if ((event.ctrlKey || event.metaKey) && event.key === "k") {
        event.preventDefault();
        go("Search");
      }
    }
    window.addEventListener("hashchange", sync);
    window.addEventListener("keydown", keyboard);
    let alive = true;
    let saved = "";
    try {
      saved = localStorage.getItem("devlens:snapshot") || "";
      const selected = localStorage.getItem("devlens:model");
      if (selected === "0.5b" || selected === "1.5b") choose(selected);
      const size = localStorage.getItem("devlens:font");
      if (size && ["12", "13", "15", "17"].includes(size)) resize(size);
    } catch {
      warn("Browser storage unavailable.");
    }
    request("runtime")
      .then((data) => {
        if (alive) configure(data);
      })
      .catch(() => {});
    request("repositories?limit=100")
      .then(async (page) => {
        const ready = page.items.filter((x: Run) => x.status === "ready");
        const id =
          ready.find((x: Run) => x.analysis_id === saved)?.analysis_id ||
          ready[0]?.analysis_id;
        if (id) {
          const data = await request("analysis/" + id + "/status");
          if (alive) setRun(data);
        }
      })
      .catch(() => {
        if (alive)
          setError(
            "Could not load saved snapshots. Check the API and PostgreSQL.",
          );
      })
      .finally(() => {
        if (alive) load(false);
      });
    return () => {
      alive = false;
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("keydown", keyboard);
    };
  }, []);
  useEffect(() => {
    if (run?.status === "ready") save("snapshot", run.analysis_id);
    find("");
    visit([]);
  }, [run?.analysis_id, run?.status]);
  useEffect(() => {
    if (view === "Search" || view === "AI assistant")
      visit((old) => (old.includes(view) ? old : [...old, view]));
    if (view === "Search")
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLInputElement>('[aria-label="Search code"]')
          ?.focus(),
      );
  }, [view, run?.analysis_id, run?.status]);

  async function reopen(id: string) {
    setBusy(true);
    setError("");
    setFile(undefined);
    setRun(undefined);
    try {
      setRun(await request("analysis/" + id + "/status"));
      go("Dashboard");
    } catch {
      setError(
        "Unable to reopen snapshot. Check PostgreSQL and refresh history.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = new FormData(event.currentTarget).get("url");
    setBusy(true);
    setError("");
    try {
      const job = await request("repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      setFile(undefined);
      setRun(undefined);
      for (;;) {
        const next: Run = await request(
          "analysis/" + job.analysis_id + "/status",
        );
        setRun(next);
        if (next.status === "ready" || next.status === "failed") {
          if (next.status === "ready") go("Dashboard");
          setVersion((v) => v + 1);
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "Check that the API is running on port 8000.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function open(
    id: number,
    path: string,
    span?: { start: number; end: number },
  ) {
    if (!run || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await request(
        "analysis/" + run.analysis_id + "/files/" + id + "?structure=true",
      );
      setFile({ id, path, source: data.source, report: data.report, span });
      go("Code explorer");
    } catch {
      setError("Could not load this file. Import the repository again.");
    } finally {
      setBusy(false);
    }
  }

  const ready = run?.status === "ready";
  const locked = busy || loading;
  const repoViews = [
    "Dashboard",
    "Overview",
    "Code review",
    "Live Preview",
    "Compare",
    "Code explorer",
    "Architecture",
    "AI assistant",
    "Search",
  ];
  const visible =
    run?.files.filter((f) =>
      f.path.toLowerCase().includes(filter.toLowerCase()),
    ) || [];
  const status = run && !ready && (
    <div role="status" className="progress">
      <b>
        {run.repository} · {run.status}
      </b>
      {run.status === "analyzing" && run.summary && (
        <p>
          {run.summary.parsed + run.summary.errors} / {run.summary.python_files}{" "}
          Python files checked
        </p>
      )}
      {run.status === "downloading" && (
        <p>
          {run.processed} / {run.selected} files checked
        </p>
      )}
      {run.error && <p role="alert">{run.error}</p>}
    </div>
  );
  if (view === "Home")
    return (
      <Landing
        go={go}
        submit={submit}
        busy={busy || loading}
        ready={ready}
        error={error}
      />
    );
  return (
    <div
      className="shell"
      style={{ "--code-size": font + "px" } as CSSProperties}
    >
      {menu && (
        <button
          className="shade"
          aria-label="Close navigation"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={menu ? "rail expanded" : "rail"}>
        <button className="brand" onClick={() => go("Home")}>
          <span>
            <ScanSearch />
          </span>
          DevLens
        </button>
        <button className="repoPicker" onClick={() => go("History")}>
          <FolderGit2 />
          <span>
            {ready ? run.repository.split("/").pop() : "Choose snapshot"}
            <small>
              {ready ? run.commit?.slice(0, 8) : "Analysis history"}
            </small>
          </span>
          <ChevronsUpDown />
        </button>
        <nav aria-label="Workspace">
          {navigation.map(([label, Icon], i) => (
            <Fragment key={label}>
              {groups[i] && <p>{groups[i]}</p>}
              <button
                aria-current={view === label ? "page" : undefined}
                onClick={() => go(label)}
              >
                <Icon />
                {label}
              </button>
            </Fragment>
          ))}
        </nav>
        <div className="local">
          <HardDrive />
          <span>
            Local workspace<small>DevLens v1.0</small>
          </span>
        </div>
      </aside>
      <div className="stage">
        <header className="bar">
          <button
            className="hamb"
            aria-label="Open navigation"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <span>Workspace</span>
            <ChevronRight />
            {view}
          </div>
          <button
            className="quick"
            onClick={() => go("Search")}
            aria-label="Search repository"
          >
            <Search />
            <span>Search code</span>
            <kbd>Ctrl K</kbd>
          </button>
          <span className={connected ? "connection" : "connection offline"}>
            {connected ? "API connected" : "API offline"}
          </span>
          <button className="primary" onClick={() => go("Import")}>
            <Plus />
            Import<span>repository</span>
          </button>
        </header>
        <main className="workspace">
          {view !== "Dashboard" && (
            <div className="hero">
              <div>
                <h1>{view === "Import" ? "Import repository" : view}</h1>
                {ready && repoViews.includes(view) && (
                  <p>
                    {run.repository} · {run.commit?.slice(0, 8)}
                  </p>
                )}
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="progress text-rose-300">
              {error}
            </p>
          )}
          {status}
          {loading && <p role="status">Loading workspace…</p>}
          {!loading && !ready && repoViews.includes(view) && !busy && (
            <section className="panel pad">
              <h2>Explore a repository</h2>
              <p>Import a public GitHub project or open a saved snapshot.</p>
              <div className="flex flex-wrap gap-3">
                <button className="primary" onClick={() => go("Import")}>
                  Import repository
                </button>
                <button className="secondary" onClick={() => go("History")}>
                  Open history
                </button>
              </div>
            </section>
          )}
          {view === "Import" && (
            <>
              <section className="panel pad">
                <h2>
                  <FolderGit2 />
                  Public GitHub repository
                </h2>
                <form onSubmit={submit} className="flex gap-3 flex-wrap">
                  <input
                    aria-label="GitHub repository URL"
                    placeholder="https://github.com/owner/repository"
                    name="url"
                    type="url"
                    required
                    maxLength={256}
                    className="grow min-w-0"
                  />
                  <button className="primary" disabled={locked}>
                    {busy ? "Working…" : "Start analysis"}
                    <ArrowRight />
                  </button>
                </form>
                <p>
                  Python, JS/TS, HTML, package.json, runtime pins, Markdown, TXT
                  and TOML · 200 files maximum · 5 MB total · Saved in local
                  PostgreSQL
                </p>
              </section>
              <details className="panel pad">
                <summary>Try the bundled Python example</summary>
                {children}
              </details>
            </>
          )}
          {view === "History" && (
            <History
              key={version}
              active={run?.analysis_id}
              busy={locked}
              reopen={reopen}
            />
          )}
          {view === "Settings" && (
            <section className="panel pad">
              <h2>
                <Settings />
                Workspace preferences
              </h2>
              <label className="setting">
                Assistant model
                <select
                  value={model}
                  onChange={(e) => {
                    choose(e.target.value);
                    save("model", e.target.value);
                  }}
                >
                  <option value="">Server default {runtime?.default}</option>
                  {runtime?.installed.map((size) => (
                    <option value={size} key={size}>
                      Qwen2.5-Coder · {size}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                {runtime
                  ? "Installed weights are verified on first use. Changing models can slow the next answer."
                  : "Model information unavailable. Check FastAPI."}
              </p>
              <label className="setting">
                Source text size
                <select
                  value={font}
                  onChange={(e) => {
                    resize(e.target.value);
                    save("font", e.target.value);
                  }}
                >
                  {["12", "13", "15", "17"].map((x) => (
                    <option key={x} value={x}>
                      {x} px
                    </option>
                  ))}
                </select>
              </label>
              <pre className="sample">
                def analyze(source):{"\n"} return ast.parse(source)
              </pre>
              <p>
                Preferences are saved in this browser. Clear conversation
                history in AI assistant for each snapshot.
              </p>
              {notice && <p role="alert">{notice}</p>}
            </section>
          )}
          {view === "Evaluation" && <Evaluation />}
          {ready && (
            <>
              {view === "Dashboard" && (
                <Dashboard
                  key={run.analysis_id}
                  run={run}
                  go={go}
                  open={open}
                />
              )}
              {view === "Code review" && (
                <Review
                  key={run.analysis_id}
                  id={run.analysis_id}
                  size={model}
                  open={open}
                />
              )}
              {view === "Compare" && (
                <Comparison
                  key={run.analysis_id}
                  id={run.analysis_id}
                  go={go}
                />
              )}
              {view === "Overview" && (
                <Overview
                  key={run.analysis_id}
                  id={run.analysis_id}
                  files={run.files}
                  open={open}
                  go={go}
                >
                  <LocalGuide
                    memory={guideMemory}
                    key={run.analysis_id}
                    id={run.analysis_id}
                    files={run.files}
                    open={open}
                  />
                  <section className="panel pad">
                    <h2>Repository analysis</h2>
                    <p>
                      {run.total} entries · {run.files.length} imported ·{" "}
                      {run.skipped.length} skipped
                    </p>
                    {run.summary && <Metrics summary={run.summary} />}
                    <details>
                      <summary>Skipped paths ({run.skipped.length})</summary>
                      <ul className="max-h-80 overflow-auto">
                        {run.skipped.map((x) => (
                          <li className="break-all py-1" key={x.path}>
                            {x.path} · {x.reason}
                          </li>
                        ))}
                      </ul>
                    </details>
                  </section>
                </Overview>
              )}
              {(view === "AI assistant" ||
                visited.includes("AI assistant")) && (
                <div hidden={view !== "AI assistant"}>
                  <AskRepository
                    key={run.analysis_id}
                    size={model}
                    id={run.analysis_id}
                    busy={busy}
                    open={open}
                  />
                </div>
              )}
              {(view === "Search" || visited.includes("Search")) && (
                <div hidden={view !== "Search"}>
                  <VectorSearch
                    key={run.analysis_id}
                    id={run.analysis_id}
                    busy={busy}
                    open={open}
                  />
                </div>
              )}
              {view === "Live Preview" && (
                <Setup
                  key={run.analysis_id}
                  id={run.analysis_id}
                  files={run.files}
                  open={open}
                />
              )}
              {view === "Architecture" && (
                <Architecture
                  key={run.analysis_id}
                  id={run.analysis_id}
                  busy={busy}
                  open={open}
                />
              )}
              {view === "Code explorer" && (
                <section className="panel explorer">
                  <div className="tree">
                    <input
                      aria-label="Filter files"
                      value={filter}
                      placeholder="Filter files…"
                      onChange={(e) => find(e.target.value)}
                    />
                    {visible.map((f) => (
                      <button
                        key={f.id}
                        disabled={busy}
                        aria-pressed={file?.path === f.path}
                        onClick={() => open(f.id, f.path)}
                      >
                        {f.path}
                        <small>
                          {f.lines} lines · {f.bytes} bytes
                          {f.analysis === "error" && " · Analysis error"}
                        </small>
                      </button>
                    ))}
                    {!visible.length && (
                      <p className="p-3">No matching files</p>
                    )}
                  </div>
                  <div className="p-4 min-w-0">
                    {file ? (
                      <>
                        <ChunkExplorer
                          key={file.id}
                          run={run.analysis_id}
                          index={file.id}
                          highlight={(span) => setFile({ ...file, span })}
                        />
                        <Structure
                          key={file.path}
                          file={file}
                          initial={file.span}
                        />
                      </>
                    ) : (
                      <div className="empty">
                        <Files />
                        Select a file to inspect its source and chunks.
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
