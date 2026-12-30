"use client";
import { Library, resetGuide, resumeGuide } from "./Library";
import { useCompatibility } from "./Compatibility";

import {
  Fragment,
  useRef,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
  type FormEvent,
} from "react";

import { link, route, navigate, listen, position } from "./navigation";
import { FileTree } from "./FileTree";
import { Landing } from "./Landing";
import { lineLabel } from "./Preview";
import { Setup } from "./Setup";
import { Architecture } from "./Architecture";
import { History } from "./History";
import {
  AskRepository,
  type PromptTarget,
  type Passage,
} from "./AskRepository";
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
  X,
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
  const [epoch, reset] = useState(0);
  useEffect(() => {
    const clear = () => reset((n) => n + 1);
    window.addEventListener(resetGuide, clear);
    window.addEventListener(resumeGuide, clear);
    return () => {
      window.removeEventListener(resetGuide, clear);
      window.removeEventListener(resumeGuide, clear);
    };
  }, []);
  const guideMemory = useMemo(() => ({}), [run?.analysis_id, epoch]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<
    OpenFile & { id: number; span?: { start: number; end: number } }
  >();

  const [version, setVersion] = useState(0);

  const [view, show] = useState("Home");
  const [menu, toggle] = useState(false);
  const rail = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLElement>(null);
  const beforeMenu = useRef(view);
  useEffect(() => {
    if (!menu) return;
    const drawer = rail.current!;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawer.querySelector<HTMLButtonElement>(".drawerClose31")?.focus();
    const desktop = matchMedia("(min-width:981px)");
    function resized() {
      if (desktop.matches) toggle(false);
    }
    function trap(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      const controls = drawer.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      );
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    desktop.addEventListener("change", resized);
    drawer.addEventListener("keydown", trap);
    return () => {
      drawer.removeEventListener("keydown", trap);
      desktop.removeEventListener("change", resized);
      document.body.style.overflow = old;
      const destination =
        desktop.matches || beforeMenu.current !== latestView.current
          ? content.current
          : opener.current;
      destination?.focus({ preventScroll: true });
    };
  }, [menu]);
  const latestView = useRef(view);
  latestView.current = view;
  const [filter, find] = useState("");
  const [runtime, configure] = useState<{
    default: string;
    installed: string[];
  }>();
  const [model, choose] = useState("");
  const [font, resize] = useState("13");
  const [notice, warn] = useState("");
  const [previewRun, rememberPreview] = useState("");
  useEffect(() => {
    if (
      view === "Code explorer" &&
      previewRun &&
      previewRun === run?.analysis_id
    )
      document.getElementById("return42")?.focus();
  }, [view, previewRun, run?.analysis_id]);
  const [visited, visit] = useState<string[]>([]);
  const [loading, load] = useState(true);
  const submitting = useRef(false);
  const generation = useRef(0);
  const latest = useRef({ run, file });
  latest.current = { run, file };
  function address(
    next: string,
    snapshot = latest.current.run,
    selected = latest.current.file,
  ) {
    const span = selected?.span;
    return link(slug(next), {
      snapshot: snapshot?.status === "ready" ? snapshot.analysis_id : "",
      file: selected?.path || "",
      start: span ? String(span.start) : "",
      end: span ? String(span.end) : "",
    });
  }
  function go(next: string) {
    // Landing submits the import before switching to its progress view.
    if (next !== "Import" || !submitting.current) {
      generation.current++;
      setBusy(false);
      load(false);
    }
    toggle(false);
    if (latest.current.run?.status === "ready") setError("");
    navigate(address(next));
    show(next);
    position();
  }
  function chooseRange(span: { start: number; end: number }) {
    if (!file) return;
    const selected = { ...file, span };
    navigate(address("Code explorer", run, selected));
    setFile(selected);
  }
  function save(key: string, value: string) {
    try {
      localStorage.setItem("devlens:" + key, value);
    } catch {
      warn("Settings apply to this tab only.");
    }
  }
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if (event.key === "Escape") toggle(false);
      if ((event.ctrlKey || event.metaKey) && event.key === "k") {
        event.preventDefault();
        go("Search");
      }
    }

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
    const stop = listen(async () => {
      const ticket = ++generation.current;
      const { view: raw, params } = route();
      const key = raw === "dependencies" ? "architecture" : raw;
      const next =
        !key || key === "home"
          ? "Home"
          : navigation.find(([label]) => slug(label) === key)?.[0];
      show(next ?? "History");
      toggle(false);
      setError("");
      setBusy(false);
      load(true);
      const previous = latest.current;
      const explicit = params.get("snapshot");
      const path = params.get("file");
      let restored: Run | undefined;
      if (explicit && explicit !== previous.run?.analysis_id) setRun(undefined);
      find("");
      setFile(undefined);
      try {
        if (!next)
          throw Error(
            "Unknown workspace link. Choose a view or reopen a snapshot.",
          );
        if (
          (path && !explicit) ||
          (!path && (params.has("start") || params.has("end")))
        )
          throw Error("Incomplete source link. Select a snapshot and a file.");
        let id = explicit ?? previous.run?.analysis_id ?? saved;
        if (explicit !== null && !/^[a-zA-Z0-9_-]{1,128}$/.test(explicit))
          throw Error(
            "Invalid snapshot link. Open History to choose a snapshot.",
          );
        if (!id) {
          const page = await request("repositories?limit=100");
          id = page.items.find((x: Run) => x.status === "ready")?.analysis_id;
        }
        if (ticket !== generation.current) return;
        if (!id) {
          setRun(undefined);
          position(undefined, true);
          return;
        }
        if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id))
          throw Error("Invalid saved snapshot. Choose a snapshot in History.");
        // A history entry can outlive the server-side snapshot.
        const data: Run = await request("analysis/" + id + "/status");
        if (ticket !== generation.current) return;
        if (data.analysis_id !== id || data.status !== "ready")
          throw Error(
            "Snapshot unavailable or not ready. Check History or import again.",
          );
        restored = data;
        setRun(data);
        if (!explicit && raw)
          navigate(link(slug(next), { snapshot: id }), true);
        if (path) {
          const target = data.files.find((f) => f.path === path);
          if (!target)
            throw Error(
              "The selected file is unavailable. Choose another file in Code explorer.",
            );
          const result = await request(
            "analysis/" + id + "/files/" + target.id + "?structure=true",
          );
          if (ticket !== generation.current) return;
          const start = Number(params.get("start")),
            end = Number(params.get("end"));
          if (params.has("start") || params.has("end")) {
            if (
              !Number.isSafeInteger(start) ||
              !Number.isSafeInteger(end) ||
              start < 1 ||
              end < start ||
              end > result.source.split("\n").length
            )
              throw Error(
                "The selected lines are unavailable. Reopen the file in Code explorer.",
              );
          }
          setFile({
            id: target.id,
            path,
            source: result.source,
            report: result.report,
            span: start ? { start, end } : undefined,
          });
        }
        position(
          next === "Code explorer" && params.has("start")
            ? "localSelection"
            : undefined,
          true,
        );
      } catch (err) {
        if (ticket !== generation.current) return;
        setRun(restored);
        setError(
          "Could not restore this workspace. " +
            (err instanceof Error ? err.message : "") +
            " Open History or import again.",
        );
        position();
      } finally {
        if (ticket === generation.current) load(false);
      }
    });
    return () => {
      generation.current++;
      stop();
      alive = false;
      window.removeEventListener("keydown", keyboard);
    };
  }, []);
  useEffect(() => {
    if (run?.status === "ready") save("snapshot", run.analysis_id);
    find("");
    visit([]);
    rememberPreview("");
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
    const ticket = ++generation.current;
    load(false);
    setBusy(true);
    setError("");
    setFile(undefined);
    setRun(undefined);
    try {
      const data = await request("analysis/" + id + "/status");
      if (ticket !== generation.current) return;
      if (data.analysis_id !== id || data.status !== "ready")
        throw Error("Snapshot unavailable.");
      setRun(data);
      navigate(link("dashboard", { snapshot: id }));
      show("Dashboard");
      position();
    } catch {
      if (ticket !== generation.current) return;
      setError(
        "Unable to reopen snapshot. Check PostgreSQL and refresh history.",
      );
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitting.current = true;
    const url = String(new FormData(event.currentTarget).get("url"));
    check.change(url);
    const ticket = ++generation.current;
    load(false);
    setBusy(true);
    setError("");
    try {
      const job = await request("repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (ticket !== generation.current) return;
      setFile(undefined);
      setRun(undefined);
      for (;;) {
        const next: Run = await request(
          "analysis/" + job.analysis_id + "/status",
        );
        if (ticket !== generation.current) return;
        if (next.analysis_id !== job.analysis_id)
          throw Error("Snapshot identity changed. Retry the import.");
        setRun(next);
        if (next.status === "ready" || next.status === "failed") {
          if (next.status === "ready") {
            navigate(link("dashboard", { snapshot: next.analysis_id }));
            show("Dashboard");
            position();
          }
          setVersion((v) => v + 1);
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch (e) {
      if (ticket !== generation.current) return;
      setError(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "Check that the API is running on port 8000.",
      );
    } finally {
      submitting.current = false;
      if (ticket === generation.current) setBusy(false);
    }
  }

  async function open(
    id: number,
    path: string,
    span?: { start: number; end: number },
  ) {
    if (
      !run ||
      busy ||
      loading ||
      !run.files.some((f) => f.id === id && f.path === path)
    )
      return;
    const ticket = ++generation.current;
    load(false);
    setBusy(true);
    setError("");
    try {
      const data = await request(
        "analysis/" + run.analysis_id + "/files/" + id + "?structure=true",
      );
      if (ticket !== generation.current) return;
      if (
        span &&
        (!Number.isSafeInteger(span.start) ||
          !Number.isSafeInteger(span.end) ||
          span.start < 1 ||
          span.end < span.start ||
          span.end > data.source.split("\n").length)
      )
        throw Error("Invalid range");
      const selected = {
        id,
        path,
        source: data.source,
        report: data.report,
        span,
      };
      rememberPreview(view === "Live Preview" ? run.analysis_id : "");

      navigate(address("Code explorer", run, selected));
      setFile(selected);
      find("");
      show("Code explorer");
      toggle(false);
      if (!span) position();
    } catch {
      if (ticket !== generation.current) return;
      setError("Could not load this file. Import the repository again.");
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }

  const [target, send] = useState<PromptTarget>();
  useEffect(() => send(undefined), [run?.analysis_id]);
  function discuss(source: Passage) {
    if (!run || busy) return;
    send({ run: run.analysis_id, source });
    go("AI assistant");
  }
  const ready = run?.status === "ready";
  const locked = busy || loading;
  const check = useCompatibility(true, locked);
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
  async function cancelImport(id: string) {
    const ticket = generation.current;
    try {
      await request("analysis/" + id + "/cancel", { method: "POST" });
    } catch (e) {
      if (ticket === generation.current)
        setError(
          e instanceof Error ? e.message : "Check import status in History.",
        );
    }
  }
  const status = run && !ready && (
    <div role="status" aria-atomic="true" className="progress">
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
      {busy &&
        ["resolving", "listing", "downloading", "analyzing"].includes(
          run.status,
        ) && (
          <button
            className="secondary"
            onClick={() => cancelImport(run.analysis_id)}
          >
            Cancel import
          </button>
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
          tabIndex={-1}
          aria-hidden="true"
          aria-label="Close navigation"
          onClick={() => toggle(false)}
        />
      )}
      {!menu && (
        <button className="skip31" onClick={() => content.current?.focus()}>
          Skip to workspace
        </button>
      )}
      <aside
        id="workspaceMenu"
        ref={rail}
        role={menu ? "dialog" : undefined}
        aria-modal={menu || undefined}
        aria-label={menu ? "Workspace menu" : undefined}
        className={menu ? "rail expanded" : "rail"}
      >
        {menu && (
          <button className="drawerClose31" onClick={() => toggle(false)}>
            <X size={18} />
            Close navigation
          </button>
        )}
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
      <div className="stage" inert={menu}>
        <header className="bar">
          <button
            className="hamb"
            ref={opener}
            aria-controls="workspaceMenu"
            aria-label="Open navigation"
            aria-expanded={menu}
            onClick={() => {
              beforeMenu.current = view;
              toggle(true);
            }}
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
        <main
          className="workspace"
          ref={content}
          tabIndex={-1}
          aria-label={view}
        >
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
          {ready && !loading && repoViews.includes(view) && (
            <Library
              local
              current={{
                repo: run.repository,
                rev: run.analysis_id,
                local: true,
              }}
              span={
                view === "Code explorer" && file
                  ? {
                      file: file.path,
                      start: file.span?.start ?? 1,
                      end: file.span?.end ?? 1,
                    }
                  : undefined
              }
            />
          )}
          {ready &&
            ["Search", "AI assistant", "Code explorer"].includes(view) && (
              <div className="flow36">
                <button onClick={() => go("Overview")}>
                  Return to guided learning
                </button>
                {view !== "Search" && (
                  <button onClick={() => go("Search")}>
                    Find related code
                  </button>
                )}
              </div>
            )}
          {status}
          {notice && view !== "Settings" && <p role="status">{notice}</p>}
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
                    value={check.url}
                    onChange={(e) => check.change(e.target.value)}
                    type="url"
                    required
                    maxLength={256}
                    className="grow min-w-0"
                  />
                  <button className="primary" disabled={locked}>
                    {busy
                      ? "Working…"
                      : run?.status === "failed"
                        ? "Retry analysis"
                        : "Start analysis"}
                    <ArrowRight />
                  </button>
                </form>
                {check.panel}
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
                  files={run.files}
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
                    search={() => go("Search")}
                    memory={guideMemory}
                    repository={run.repository}
                    key={run.analysis_id + ":" + epoch}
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
                    target={target}
                    consume={() => send(undefined)}
                    repository={run.repository}
                    revision={run.commit}
                    files={run.files}
                    skipped={run.skipped.length}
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
                    skipped={run.skipped.length}
                    ask={discuss}
                    key={run.analysis_id}
                    id={run.analysis_id}
                    busy={busy}
                    open={open}
                  />
                </div>
              )}
              {(view === "Live Preview" ||
                (view === "Code explorer" &&
                  previewRun === run.analysis_id)) && (
                <div hidden={view !== "Live Preview"}>
                  <Setup
                    inactive={view !== "Live Preview"}
                    key={run.analysis_id}
                    id={run.analysis_id}
                    files={run.files}
                    open={open}
                  />
                </div>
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
                  {previewRun === run.analysis_id && file && (
                    <div className="back42">
                      <button
                        className="secondary"
                        id="return42"
                        aria-describedby="where42"
                        onClick={() => {
                          go("Live Preview");
                          requestAnimationFrame(() =>
                            requestAnimationFrame(() => {
                              const target =
                                document.querySelector<HTMLElement>(
                                  ".setup16 .inspect42 select",
                                ) ??
                                document.querySelector<HTMLElement>(
                                  ".setup16 .viewer button",
                                );
                              target?.focus();
                              target?.scrollIntoView({ block: "center" });
                            }),
                          );
                        }}
                      >
                        Return to preview
                      </button>
                      <span id="where42">
                        {file.path}{" "}
                        {file.span &&
                          " · lines " +
                            file.span.start +
                            " to " +
                            file.span.end}
                      </span>
                    </div>
                  )}
                  <FileTree
                    label="Filter files"
                    files={run.files}
                    active={file?.path}
                    filter={filter}
                    change={find}
                    busy={busy}
                    open={(f) => open(f.id, f.path)}
                  />
                  <div className="p-4 min-w-0">
                    {file ? (
                      <>
                        <ChunkExplorer
                          initial={file.span}
                          ask={(c) =>
                            discuss({
                              ...c,
                              path: file.path,
                              position: file.id,
                            })
                          }
                          key={run.analysis_id + ":" + file.id}
                          run={run.analysis_id}
                          index={file.id}
                          highlight={chooseRange}
                        />
                        <Structure
                          key={run.analysis_id + ":" + file.path}
                          file={file}
                          initial={file.span}
                          onRange={chooseRange}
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
