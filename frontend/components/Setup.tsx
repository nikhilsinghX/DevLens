"use client";
import { useEffect, useState } from "react";
import { Preview } from "./Preview";
import { Sandbox } from "./Sandbox";
import { PackageSearch, ArrowUpRight } from "lucide-react";
type Project = {
  directory: string;
  languages: string[];
  technologies: string[];
  managers: string[];
  runtimes: string[];
  scripts: string[];
  commands: string[];
  dependencies: string[];
  variables: string[];
  evidence: string[];
  markers: string[];
  issues: string[];
  candidate: string;
};
type Props = {
  inactive?: boolean;
  id: string;
  files: { id: number; path: string }[];
  open: (
    index: number,
    path: string,
    span?: { start: number; end: number },
  ) => void;
};
export function Setup({ id, files, open, inactive }: Props) {
  const [data, save] = useState<{ projects: Project[]; skipped: number }>();
  const [error, fail] = useState(false);
  const [version, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    fetch("/api/v1/analysis/" + id + "/setup", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        if (!c.signal.aborted) save(d);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [id, version]);
  if (error)
    return (
      <p role="alert">
        Setup diagnosis unavailable.{" "}
        <button className="secondary" onClick={() => retry(version + 1)}>
          Retry
        </button>
      </p>
    );
  if (!data) return <p role="status">Reading project manifests…</p>;
  return (
    <div className="setup16">
      <Preview
        files={files}
        open={open}
        read={async (f) => {
          const res = await fetch("/api/v1/analysis/" + id + "/files/" + f.id);
          if (!res.ok)
            throw Error("Snapshot file unavailable. Reimport the repository.");
          return (await res.json()).source;
        }}
      />
      {!inactive && <Sandbox key={id} id={id} files={files} />}
      <section className="panel pad">
        <h2>
          <PackageSearch />
          Setup diagnosis
        </h2>
        <p>
          Read-only snapshot · {data.projects.length} project folders ·{" "}
          {data.skipped} skipped paths
        </p>
        <p>
          Full builds are disabled. Commands are inferred for review only.
          Inspect scripts and configuration before running unfamiliar code.
        </p>
      </section>
      {!data.projects.length && (
        <p className="panel pad">
          No supported Python, JavaScript or HTML setup found. Check skipped
          paths or import a newer snapshot.
        </p>
      )}
      {data.projects.map((p) => (
        <section key={p.directory} className="panel pad">
          <div className="healthHead">
            <h2>{p.directory === "." ? "Repository root" : p.directory}</h2>
            <b>{p.candidate}</b>
          </div>
          <div className="key15">
            {[...p.languages, ...p.technologies].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          <dl>
            {[
              ["Runtime", p.runtimes],
              ["Package manager", p.managers],
              ["Script names", p.scripts],
              ["Startup candidates", p.commands],
              ["Variable references", p.variables],
            ].map(([label, values]) => (
              <div key={String(label)}>
                <dt>{label}</dt>
                <dd>
                  {(values as string[]).length
                    ? (values as string[]).map((x) => <code key={x}>{x}</code>)
                    : "Not detected"}
                </dd>
              </div>
            ))}
          </dl>
          {p.issues.length > 0 && (
            <div className="notice16">
              <strong>Check before launch</strong>
              <ul>
                {p.issues.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          <details>
            <summary>Declared packages ({p.dependencies.length})</summary>
            <p>{p.dependencies.join(" · ") || "No package names detected."}</p>
          </details>
          <details>
            <summary>Source evidence and file markers</summary>
            {p.evidence.map((path) => {
              const f = files.find((x) => x.path === path);
              return (
                f && (
                  <button
                    className="sourceLink"
                    key={path}
                    onClick={() => open(f.id, path)}
                  >
                    {path} <ArrowUpRight size={14} />
                  </button>
                )
              );
            })}
            {p.markers.map((name) => (
              <p key={name}>{name} · filename only</p>
            ))}
            {!p.evidence.length && !p.markers.length && (
              <p>Source extensions only.</p>
            )}
          </details>
        </section>
      ))}
    </div>
  );
}
