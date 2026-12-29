"use client";
import { resumeGuide, lessonFor, type Identity } from "./Library";
import { Walkthrough, type GuideMemory } from "./Walkthrough";
import { TracePanel } from "./TracePanel";
import { useEffect, useState, useMemo } from "react";
import type { FileData } from "../web/github";
import { analyzeImports } from "../web/imports";
import { folders, overview, type Evidence } from "../web/overview";

export function StudyGuide({
  search,
  identity,
  memory,
  files,
  analysis,
  open,
  partial,
}: {
  search?: () => void;
  identity?: Identity;
  memory?: GuideMemory;
  files: FileData[];
  analysis?: ReturnType<typeof analyzeImports>;
  open: (id: number, line: number) => void;
  partial: boolean;
}) {
  const roots = useMemo(() => folders(files), [files]);
  const selection = useMemo(
    () => JSON.stringify(files.map((f) => f.path).sort()),
    [files],
  );
  const [scope, choose] = useState(() => {
    const row = lessonFor(identity);
    const saved =
      memory?.scope ?? (row?.selection === selection ? row.scope : "");
    return saved && roots.includes(saved) ? saved : "";
  });
  useEffect(() => {
    function resume() {
      const row = lessonFor(identity);
      if (
        row?.selection === selection &&
        row.scope !== undefined &&
        (!row.scope || roots.includes(row.scope))
      )
        choose(row.scope);
    }
    window.addEventListener(resumeGuide, resume);
    return () => window.removeEventListener(resumeGuide, resume);
  }, [identity, selection, roots]);
  const data = useMemo(
    () => analysis ?? analyzeImports(files),
    [files, analysis],
  );
  const report = useMemo(
    () => overview(files, data, scope),
    [files, data, scope],
  );
  function source({ file, line, label }: Evidence) {
    return (
      <button
        type="button"
        className="citation"
        key={file.path + line + label}
        onClick={() => open(file.id, line)}
      >
        {label && <b>{label} · </b>}
        {file.path}:{line}
      </button>
    );
  }
  const unknown = "Unknown from loaded files";
  return (
    <section className="study" aria-label="Repository overview">
      <header>
        <h2>Repository overview</h2>
        {roots.length > 0 && (
          <select
            aria-label="Project folder"
            value={scope}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All loaded folders</option>
            {roots.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        )}
      </header>
      {partial && (
        <p className="caution">
          Partial snapshot · Missing files can change these suggestions.
        </p>
      )}
      {!scope && roots.length > 0 && (
        <p>Select a project folder to narrow the evidence and reading order.</p>
      )}
      {search && (
        <div className="flow36">
          <button onClick={search}>Search this snapshot</button>
          <span>
            Find a symbol or concept, then ask about a passage. Your guide stays
            here.
          </span>
        </div>
      )}
      <Walkthrough
        selection={selection}
        identity={identity}
        key={"lesson:" + scope}
        memory={memory}
        files={files}
        scope={scope}
        report={report}
        analysis={data}
        open={open}
      />
      <div className="studyGrid">
        <div>
          <h3>Project description</h3>
          {report.purpose ? (
            <>
              <blockquote>{report.purpose.label}</blockquote>
              {source({ ...report.purpose, label: "Author’s notes" })}
            </>
          ) : (
            <p>
              {unknown}. No clear description in this folder’s README or
              manifest.
            </p>
          )}
          <h3>Languages by loaded file count</h3>
          {!report.distribution.length ? (
            <p>{unknown}</p>
          ) : (
            <>
              <p>
                {report.primary
                  ? "Most files · " + report.primary
                  : "Tie · No single leading language"}
              </p>
              {report.distribution.map(([lang, list]) => (
                <details key={lang}>
                  <summary>
                    {lang} · {list.length}
                  </summary>
                  {list.map((file) => source({ file, line: 1, label: "" }))}
                </details>
              ))}
            </>
          )}
          <h3 id="Stack">Frameworks & libraries</h3>
          {report.stack.length ? report.stack.map(source) : <p>{unknown}</p>}
          <h3>Database clues</h3>
          {report.db.length ? report.db.map(source) : <p>{unknown}</p>}
          <p>
            Imports and package declarations show references. They cannot
            confirm a running service.
          </p>
          {report.warnings.length > 0 && (
            <details>
              <summary>Parsing warnings · {report.warnings.length}</summary>
              {report.warnings.join(", ")}
            </details>
          )}
        </div>
        <div>
          <h3 id="Reading">Suggested reading order</h3>
          <p>
            {report.entries.length > 1
              ? "Several possible starting files. Explore them separately."
              : report.entries.length
                ? "Start with context, then check the entry candidate."
                : "Entry point unknown from loaded files."}
          </p>
          <ol>
            {report.steps.map((step) => (
              <li key={step.file.path}>
                <strong>{step.label}</strong>
                <p>{step.why}</p>
                {source({ ...step, label: "" })}
                {step.origin && source(step.origin)}
              </li>
            ))}
          </ol>
          {!report.steps.length && (
            <p>Open the file list to explore the available source.</p>
          )}
          {report.entries.length > 4 && (
            <details>
              <summary>All entry candidates · {report.entries.length}</summary>
              {report.entries.map(source)}
            </details>
          )}
        </div>
      </div>
      <TracePanel
        key={scope}
        files={files}
        scope={scope}
        analysis={data}
        open={open}
      />
    </section>
  );
}
