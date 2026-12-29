"use client";
import { useState, useEffect } from "react";
import { link } from "./navigation";
import type { Progress } from "./Walkthrough";

export type Identity = { repo: string; rev: string; local?: boolean };
type Span = { file: string; start: number; end: number };
type LibraryItem = Identity & {
  kind: "recent" | "saved" | "bookmark" | "lesson";
  span?: Span;
  scope?: string;
  selection?: string;
  shape?: string;
  progress?: Progress;
  total?: number;
};
const key = "devlens:library:v1";
const change = "devlens-library";
export const resumeGuide = "devlens-resume-guide";
export const resetGuide = "devlens-reset-guide";
const kinds = ["recent", "saved", "bookmark", "lesson"] as const;
const labels = [
  "Recent projects",
  "Saved repositories",
  "Source bookmarks",
  "Learning progress",
];
const same = (a: Identity, b: Identity) =>
  a.repo === b.repo && a.rev === b.rev && !!a.local === !!b.local;
const validId = (r: Identity) =>
  (r.local === undefined || typeof r.local === "boolean") &&
  typeof r.repo === "string" &&
  !!r.repo &&
  typeof r.rev === "string" &&
  (r.local === true
    ? /^[\w-]{1,128}$/.test(r.rev)
    : r.repo === "demo"
      ? r.rev === "example"
      : /^[\w-]+\/[\w.-]+$/.test(r.repo) && /^[a-f0-9]{40}$/.test(r.rev));
function valid(r: LibraryItem) {
  if (!r || !validId(r) || !kinds.includes(r.kind)) return false;
  const s = r.span;
  if (s || r.kind === "bookmark")
    return (
      !!s &&
      typeof s.file === "string" &&
      !!s.file &&
      Number.isSafeInteger(s.start) &&
      s.start >= 1 &&
      Number.isSafeInteger(s.end) &&
      s.end >= s.start &&
      ["bookmark", "recent"].includes(r.kind)
    );
  if (r.kind !== "lesson") return true;
  const p = r.progress,
    n = r.total;
  return (
    typeof r.scope === "string" &&
    typeof r.selection === "string" &&
    typeof r.shape === "string" &&
    !!p &&
    !!n &&
    Number.isSafeInteger(n) &&
    n > 0 &&
    Number.isSafeInteger(p.index) &&
    p.index >= 0 &&
    p.index <= n &&
    [p.solved, p.skipped, p.retry, p.hints].every(
      (xs) =>
        Array.isArray(xs) &&
        xs.every((i) => Number.isInteger(i) && i >= 0 && i < n),
    )
  );
}
function read(): LibraryItem[] {
  const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(rows) || !rows.every(valid)) throw Error();
  return rows;
}
function update(edit: (rows: LibraryItem[]) => LibraryItem[], clear = false) {
  try {
    const rows = clear ? [] : edit(read());
    if (rows.length) localStorage.setItem(key, JSON.stringify(rows));
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event(change));
    return true;
  } catch {
    window.dispatchEvent(new Event(change + "-failed"));
    return false;
  }
}
function put(row: LibraryItem) {
  if (!valid(row)) return;
  update((rows) => {
    const rest = rows.filter(
      (r) =>
        !(
          r.kind === row.kind &&
          same(r, row) &&
          (r.kind !== "bookmark" ||
            JSON.stringify(r.span) === JSON.stringify(row.span))
        ),
    );
    if (row.kind === "recent") {
      let count = 0;
      return [row, ...rest.filter((r) => r.kind !== "recent" || ++count < 10)];
    }
    return [row, ...rest];
  });
}
export function lessonFor(id?: Identity) {
  try {
    return id && read().find((r) => r.kind === "lesson" && same(r, id));
  } catch {
    return undefined;
  }
}
export function learn(
  id: Identity,
  scope: string,
  selection: string,
  shape: string,
  progress: Progress,
  total: number,
) {
  if (progress.index < 0 || !total)
    update((rows) => rows.filter((r) => r.kind !== "lesson" || !same(r, id)));
  else put({ ...id, kind: "lesson", scope, selection, shape, progress, total });
}
function href(r: LibraryItem) {
  const s = r.span,
    lesson = r.kind === "lesson";
  return r.local
    ? link(s ? "code-explorer" : lesson ? "overview" : "dashboard", {
        snapshot: r.rev,
        file: s?.file ?? "",
        start: s ? String(s.start) : "",
        end: s ? String(s.end) : "",
      })
    : link(s ? "Source" : lesson ? "walkthrough" : "project", {
        repo: r.repo,
        rev: r.rev,
        file: s?.file ?? "",
        line: s ? String(s.start) : "",
        end: s && s.end > s.start ? String(s.end) : "",
      });
}
export function Library({
  current,
  span,
  local = false,
}: {
  current?: Identity;
  span?: Span;
  local?: boolean;
}) {
  const [items, set] = useState<LibraryItem[]>([]);
  const [error, warn] = useState(false);
  const [confirm, ask] = useState(false);
  const [notice, tell] = useState("");
  useEffect(() => {
    function sync() {
      try {
        set(read());
        warn(false);
      } catch {
        set([]);
        warn(true);
      }
    }
    function failed() {
      warn(true);
    }
    function storage(e: StorageEvent) {
      if (!e.key || e.key === key) {
        sync();
        if (!e.newValue) window.dispatchEvent(new Event(resetGuide));
      }
    }
    sync();
    window.addEventListener(change, sync);
    window.addEventListener(change + "-failed", failed);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(change, sync);
      window.removeEventListener(change + "-failed", failed);
      window.removeEventListener("storage", storage);
    };
  }, []);
  const repo = current?.repo,
    rev = current?.rev;
  const file = span?.file,
    start = span?.start,
    end = span?.end;
  useEffect(() => {
    if (!repo || !rev) return;
    const id = { repo, rev, local };
    if (!validId(id)) return;
    const previous = (() => {
      try {
        return read().find((r) => r.kind === "recent" && same(id, r))?.span;
      } catch {
        return undefined;
      }
    })();
    put({
      ...id,
      kind: "recent",
      span: file && start && end ? { file, start, end } : previous,
    });
  }, [repo, rev, local, file, start, end]);
  const rows = items.filter((r) => !!r.local === local);
  const saved =
    current && rows.find((r) => same(r, current) && r.kind === "saved");
  const marked =
    current &&
    span &&
    rows.find(
      (r) =>
        same(r, current) &&
        r.kind === "bookmark" &&
        r.span?.file === span.file &&
        r.span.start === span.start &&
        r.span.end === span.end,
    );
  function remove(row: LibraryItem) {
    if (
      update((all) =>
        all.filter((r) => JSON.stringify(r) !== JSON.stringify(row)),
      ) &&
      row.kind === "lesson" &&
      (!current || same(row, current))
    )
      window.dispatchEvent(new Event(resetGuide));
  }
  return (
    <section className="library34" aria-label="Reading library">
      {current &&
        (validId(current) ? (
          <>
            <button
              onClick={() =>
                saved ? remove(saved) : put({ ...current, kind: "saved" })
              }
            >
              {saved ? "Unsave repository" : "Save repository"}
            </button>
            {span && (
              <button
                onClick={() =>
                  marked
                    ? remove(marked)
                    : put({ ...current, kind: "bookmark", span })
                }
              >
                {marked ? "Remove bookmark" : "Bookmark selection"}
              </button>
            )}
          </>
        ) : (
          <small>
            Unpinned revision. Analyze again to save a reliable location.
          </small>
        ))}
      <details>
        <summary>Reading library · {rows.length}</summary>
        <p>
          On this browser only · Last 10 visits, saved revisions, file paths,
          lines and lesson progress. No source text. Opening a link requires its
          original revision or local snapshot.
        </p>
        {kinds.map((kind, i) => {
          const group = rows.filter((r) => r.kind === kind);
          return group.length ? (
            <section key={kind}>
              <h3>{labels[i]}</h3>
              {group.map((r) => (
                <div key={href(r)}>
                  <a
                    href={href(r)}
                    onClick={(e) => {
                      if (
                        r.kind === "lesson" &&
                        current &&
                        same(current, r) &&
                        !e.metaKey &&
                        !e.ctrlKey &&
                        !e.shiftKey &&
                        !e.altKey
                      )
                        window.dispatchEvent(new Event(resumeGuide));
                    }}
                  >
                    {r.repo === "demo" ? "Weekend walks · Sample" : r.repo} ·{" "}
                    {r.rev.slice(0, 9)}
                    {r.span &&
                      " · " +
                        r.span.file +
                        ":" +
                        r.span.start +
                        (r.span.end > r.span.start ? "–" + r.span.end : "")}
                    {r.progress &&
                      " · Resume " +
                        (r.scope || "guide") +
                        " · " +
                        r.progress.solved.length +
                        "/" +
                        r.total +
                        " solved"}
                  </a>
                  {current && current.repo === r.repo && !same(current, r) && (
                    <small>Different revision · opens the saved version</small>
                  )}
                  <button onClick={() => remove(r)}>Remove</button>
                </div>
              ))}
            </section>
          ) : null;
        })}
        {!rows.length && <p>No saved activity yet.</p>}
        <p>
          Clearing removes this browser’s reading library. Database snapshots,
          preferences and chats stay intact.
        </p>
        {confirm ? (
          <>
            <button
              onClick={() => {
                if (update(() => [], true)) {
                  window.dispatchEvent(new Event(resetGuide));
                  tell("Library cleared.");
                }
                ask(false);
              }}
            >
              Confirm clear
            </button>
            <button onClick={() => ask(false)}>Keep library</button>
          </>
        ) : (
          <button
            onClick={() => {
              tell("");
              ask(true);
            }}
          >
            Clear reading library
          </button>
        )}
        <span role="status">{notice}</span>
      </details>
      {error && (
        <p role="status">
          Library storage unavailable, full or damaged. Changes may not persist.
          Check browser permissions or clear the library.
        </p>
      )}
    </section>
  );
}
