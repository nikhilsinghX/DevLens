"use client";
import { Brief } from "./Brief";
import { useEffect, useState } from "react";
import type { FileData } from "../web/github";
import type { GuideMemory } from "./Walkthrough";
import { StudyGuide } from "./StudyGuide";

export function LocalGuide({
  search,
  summary,
  repository,
  memory,
  id,
  files,
  open,
}: {
  search?: () => void;
  repository?: string;
  summary?: (s: string) => void;
  memory: GuideMemory;
  id: string;
  files: { id: number; path: string }[];
  open: (
    id: number,
    path: string,
    span: { start: number; end: number },
  ) => void;
}) {
  const [snapshot, set] = useState<{ files: FileData[]; partial: boolean }>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    async function load() {
      const res = await fetch("/api/v1/analysis/" + id + "/overview-files", {
        signal: c.signal,
        cache: "no-store",
      });
      if (!res.ok) throw Error();
      const data: {
        files: { path: string; text: string }[];
        partial: boolean;
      } = await res.json();
      const sources = new Map(data.files.map((f) => [f.path, f.text]));
      const rows = files.map((f) => {
        const text = sources.get(f.path);
        if (text === undefined) throw Error();
        return { id: f.id, path: f.path, text };
      });
      if (!c.signal.aborted) set({ files: rows, partial: data.partial });
    }
    load().catch(() => {
      if (!c.signal.aborted) fail(true);
    });
    return () => c.abort();
  }, [attempt, id, files]);
  if (failed)
    return (
      <p role="alert">
        Could not load overview.{" "}
        <button onClick={() => retry((n) => n + 1)}>Retry overview</button>
      </p>
    );
  if (!snapshot) return <p role="status">Preparing reading order…</p>;
  if (summary)
    return (
      <Brief
        {...snapshot}
        go={(to) =>
          summary(to === "Live" || to === "Setup" ? "Live Preview" : "Overview")
        }
        open={(key, line) => {
          const target = files.find((f) => f.id === key);
          if (target) open(key, target.path, { start: line, end: line });
        }}
      />
    );
  return (
    <StudyGuide
      search={search}
      identity={
        repository ? { repo: repository, rev: id, local: true } : undefined
      }
      memory={memory}
      {...snapshot}
      open={(key, line) => {
        const f = files.find((f) => f.id === key);
        if (f) open(key, f.path, { start: line, end: line });
      }}
    />
  );
}
