"use client";
import { useEffect, useRef, useState } from "react";
import { ListChecks } from "lucide-react";
import { sampleProject, type FileData } from "../web/github";
import { renderPage } from "./Preview";

type State = "Supported" | "Partial" | "Unavailable" | "Unknown";
type Finding = { state: State; reason: string; next: string };
export type Compatibility = {
  source: Finding;
  preview: Finding;
  caption: string;
};
type Input = {
  paths: string[];
  partial: boolean;
  files?: FileData[];
  sample?: string;
  limited?: boolean;
};

export async function assess({
  paths,
  partial,
  files,
  sample,
  limited,
}: Input): Promise<Compatibility> {
  const early = !files;
  const source: Finding = {
    state: paths.length
      ? partial
        ? "Partial"
        : "Supported"
      : partial
        ? "Unknown"
        : "Unavailable",
    reason: paths.length
      ? paths.length +
        (early ? " eligible file paths found." : " files loaded.") +
        (limited
          ? " GitHub limited discovery to common paths."
          : partial
            ? " Coverage is incomplete."
            : "")
      : partial
        ? "File discovery was incomplete."
        : "No eligible text files found.",
    next: paths.length
      ? early
        ? "Analyze to confirm readable files."
        : partial
          ? "Review import coverage."
          : "Explore the reading order."
      : "Check access and supported file types.",
  };
  const pages = paths
    .filter((p) => /\.html$/i.test(p))
    .sort(
      (a, b) =>
        Number(!a.endsWith("index.html")) - Number(!b.endsWith("index.html")),
    );
  const path = pages[0];
  const result = (
    state: State,
    reason: string,
    next: string,
    caption: string,
  ): Compatibility => ({ source, preview: { state, reason, next }, caption });
  const app = paths.some((p) =>
    /\.[jt]sx$|(^|\/)(vite|next)\.config\./i.test(p),
  );
  const server = paths.some((p) => /\.py$/i.test(p));
  if (!path) {
    if (partial)
      return result(
        "Unknown",
        "No HTML in the partial selection.",
        "Retry discovery or check the project files.",
        "No HTML loaded",
      );
    if (app)
      return result(
        "Unavailable",
        "Frontend source found without a static page. Builds are disabled.",
        "Use a pre-rendered HTML export.",
        "No HTML loaded",
      );
    return result(
      "Unavailable",
      server
        ? "Python files found without HTML. Servers stay off."
        : "No eligible HTML page found.",
      "Explore source or provide a static HTML export.",
      "No HTML loaded",
    );
  }
  const text = files?.find((f) => f.path === path)?.text ?? sample;
  if (text === undefined)
    return result(
      "Unknown",
      "Could not read " + path + ".",
      "Retry or check file access.",
      "Preview unverified",
    );
  try {
    const page = await renderPage(
      text,
      path,
      files ?? [],
      async (item) => files!.find((f) => f.id === item.id)!.text,
    );
    const missing = page.logs.some((line) =>
      /Stylesheet|too large/i.test(line),
    );
    if (page.scripts || missing)
      return result(
        "Partial",
        path +
          " has static content. " +
          (page.scripts
            ? "Scripts and event handlers stay off."
            : "Some styles could not be checked."),
        early
          ? "Analyze to inspect the static version."
          : "Open Live preview for static content only.",
        "Static HTML available",
      );
    return result(
      "Supported",
      path + " contains readable static HTML.",
      early
        ? "Analyze to confirm this page."
        : "Open Live preview to inspect it.",
      "Static HTML available",
    );
  } catch {
    if (pages.length > 1)
      return result(
        "Unknown",
        path + " could not be rendered. Other pages remain unchecked.",
        "Choose another HTML entry in Live preview.",
        "Check other HTML pages",
      );
    if (partial)
      return result(
        "Unknown",
        "The checked page cannot render and coverage is incomplete.",
        "Check the remaining files or try a static export.",
        "Static preview unavailable",
      );
    return result(
      "Unavailable",
      app || /<script\b/i.test(text)
        ? path +
            " has no usable static preview. Scripts and builds are disabled."
        : path + " failed the static content check.",
      "Use a pre-rendered HTML page or explore the source.",
      "Static preview unavailable",
    );
  }
}

export function Report({
  result,
  title,
}: {
  result: Compatibility;
  title: string;
}) {
  return (
    <div
      className="compat32"
      role="region"
      aria-label="Repository compatibility"
    >
      <h3>{title}</h3>
      {(
        [
          ["Source analysis", result.source],
          ["Static preview", result.preview],
        ] as const
      ).map(([label, item]) => (
        <div key={label}>
          <strong>
            {label} <span data-state={item.state}>{item.state}</span>
          </strong>
          <p>
            {item.reason} {item.next}
          </p>
        </div>
      ))}
      <small>Static HTML and CSS only. No app builds or servers.</small>
    </div>
  );
}

export function useCompatibility(local: boolean, busy: boolean) {
  const [url, edit] = useState("");
  const [pending, wait] = useState(false);
  const [result, show] = useState<{ title: string; report: Compatibility }>();
  const [error, fail] = useState("");
  const active = useRef<AbortController | null>(null);
  function reset() {
    active.current?.abort();
    active.current = null;
    wait(false);
    show(undefined);
    fail("");
  }
  useEffect(
    () => () => {
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  useEffect(() => {
    if (busy) reset();
  }, [busy]);
  async function check() {
    reset();
    const controller = new AbortController();
    active.current = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    wait(true);
    try {
      const sample = await sampleProject(url, controller.signal, local);
      const report = await assess(sample);
      if (active.current !== controller) return;
      controller.signal.throwIfAborted();
      show({
        title: "Estimate · " + sample.name + " · " + sample.sha.slice(0, 8),
        report,
      });
    } catch (err) {
      if (active.current === controller)
        fail(
          controller.signal.aborted
            ? "Check timed out. Retry the check."
            : err instanceof Error &&
                !(err instanceof TypeError || err instanceof SyntaxError)
              ? err.message
              : "GitHub is unavailable. Retry later.",
        );
    } finally {
      clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        wait(false);
      }
    }
  }
  return {
    url,
    change: (value: string) => {
      reset();
      edit(value);
    },
    panel: (
      <div className="check32">
        <button type="button" disabled={busy} onClick={pending ? reset : check}>
          <ListChecks size={17} />
          {pending ? "Cancel check" : "Check compatibility"}
        </button>
        <small>Optional · Reads GitHub paths and up to one HTML file.</small>
        <div aria-live="polite">
          {pending && "Checking the default branch…"}
          {error && (
            <p role="status">
              <strong>Compatibility unknown.</strong> {error}
            </p>
          )}
          {result && <Report title={result.title} result={result.report} />}
        </div>
      </div>
    ),
  };
}
