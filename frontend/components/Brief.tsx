"use client";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Code2,
  MonitorPlay,
  Layers3,
  Wrench,
} from "lucide-react";
import { overview } from "../web/overview";
import { analyzeImports } from "../web/imports";
import { trace } from "../web/trace";
import type { FileData } from "../web/github";
import { renderPage } from "./Preview";

export function Brief({
  files,
  partial,
  analysis,
  open,
  go,
}: {
  files: FileData[];
  partial: boolean;
  analysis?: ReturnType<typeof analyzeImports>;
  open: (id: number, line: number) => void;
  go: (view: string) => void;
}) {
  const { report, notes, pages } = useMemo(() => {
    const data = analysis ?? analyzeImports(files);
    return {
      report: overview(files, data, ""),
      notes: trace(files, data, "").notes,
      pages: files
        .filter((f) => /\.html$/i.test(f.path))
        .sort(
          (a, b) =>
            Number(!a.path.endsWith("index.html")) -
            Number(!b.path.endsWith("index.html")),
        ),
    };
  }, [files, analysis]);
  const [preview, status] = useState("Checking HTML…");
  useEffect(() => {
    let stale = false;
    const page = pages[0];
    if (!page) {
      status("No HTML loaded");
      return;
    }
    status("Checking HTML…");
    // Reuse the preview parser without mounting a frame or starting a session.
    renderPage(
      page.text,
      page.path,
      files,
      async (f) => files.find((x) => x.id === f.id)!.text,
    ).then(
      () => {
        if (!stale) status("Static HTML available");
      },
      () => {
        if (!stale)
          status(
            pages.length > 1
              ? "Check other HTML pages"
              : "Static preview unavailable",
          );
      },
    );
    return () => {
      stale = true;
    };
  }, [pages, files]);
  const entry = report.entries[0],
    purpose = report.purpose;
  const stack = Array.from(
    new Set(
      [...report.stack, ...report.db]
        .map((x) => x.label.split(" · ")[0])
        .concat(report.distribution.map(([lang]) => lang)),
    ),
  );
  const issues = notes.flatMap((note) => {
    const message =
      note.title === "Setup unknown"
        ? "Unreadable metadata"
        : note.title === "Python start unknown"
          ? "Python start unconfirmed"
          : note.body.startsWith("Unknown package manager")
            ? "Unknown package manager"
            : note.body.startsWith("No supported start")
              ? "Start command unconfirmed"
              : /version unknown/i.test(note.body)
                ? note.title + " version unknown"
                : "";
    return message ? [{ ...note, message }] : [];
  });
  const issue = issues.find((x) => x.title === "Setup unknown") ?? issues[0];
  const setup =
    issue?.message ??
    (notes.length ? "Review setup clues" : "No setup clues found");
  return (
    <section className="brief29" aria-label="Project summary">
      <div className="briefHead">
        <span>Project purpose</span>
        <small>{partial ? "Partial snapshot" : "Loaded files"}</small>
      </div>
      <h2>{purpose?.label || "No clear description in the loaded files."}</h2>
      <div className="facts29">
        <button
          onClick={() =>
            entry ? open(entry.file.id, entry.line) : go("Overview")
          }
        >
          <span>
            <Code2 />
            Likely entry
          </span>
          <strong>{entry?.file.path || "Entry unknown"}</strong>
          {report.entries.length > 1 ? (
            <small>{report.entries.length} candidates</small>
          ) : null}
        </button>
        <button onClick={() => go("Stack")}>
          <span>
            <Layers3 />
            Stack clues
          </span>
          <strong>{stack.slice(0, 4).join(" · ") || "Unknown"}</strong>
        </button>
        <button onClick={() => go("Live")}>
          <span>
            <MonitorPlay />
            Preview
          </span>
          <strong aria-live="polite">{preview}</strong>
          {pages[0] && <small>{pages[0].path}</small>}
        </button>
        <button
          onClick={() =>
            issue ? open(issue.file.id, issue.line) : go("Setup")
          }
        >
          <span>
            <Wrench />
            Setup
          </span>
          <strong className={issue ? "attention29" : ""}>{setup}</strong>
          <small>{issue?.file.path || "Environment unverified"}</small>
        </button>
      </div>
      <div className="actions29">
        <button onClick={() => go("Reading")}>
          Explore reading order <ArrowUpRight />
        </button>
        {purpose && (
          <button onClick={() => open(purpose.file.id, purpose.line)}>
            Read description source <ArrowUpRight />
          </button>
        )}
      </div>
    </section>
  );
}
