"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Source = {
  id: number;
  path: string;
  position: number;
  ordinal: number;
  start: number;
  end: number;
  content: string;
};
type Turn = {
  status: "answered" | "insufficient";
  scope: {
    run_id: string;
    repository: string;
    revision: string | null;
    inference: string;
    skipped: number;
    loaded: number;
  };
  archived?: boolean;
  query: string;
  context?: string;
  answer: string;
  sources: Source[];
  reason?: string;
  model?: string;
};
export type Passage = Omit<Source, "id">;
export type PromptTarget = { run: string; source: Passage };
type Focus = { source: Passage; previous?: string };
type Props = {
  target?: PromptTarget;
  consume: () => void;
  repository: string;
  revision?: string;
  skipped: number;
  files: { id: number; path: string; lines: number }[];
  id: string;
  size: string;
  busy: boolean;
  open: (index: number, path: string, span: Source) => void;
};

const reasons: Record<string, string> = {
  unrelated:
    "The question did not match verified passages. Try a name from the loaded files.",
  unsupported_claim:
    "The references did not support the generated text. Try a narrower question.",
  no_candidates: "No relevant passages passed the retrieval threshold.",
  context_limit: "The passage did not fit the model context.",
  model_abstained: "The model could not answer from this evidence.",
  citation_check: "The answer had invalid references.",
  unsupported_number: "A number was missing from the cited evidence.",
  unsupported_identifier: "An identifier was missing from the cited evidence.",
  format: "The model returned an invalid response.",
  output_limit: "The response was cut short.",
};

function matches(turn: Turn, props: Props) {
  const scope = turn?.scope;
  if (
    !scope ||
    scope.run_id !== props.id ||
    scope.repository !== props.repository ||
    scope.revision !== (props.revision ?? null) ||
    scope.inference !== "local" ||
    scope.loaded !== props.files.length ||
    scope.skipped !== props.skipped
  )
    return false;
  if (
    typeof turn.answer !== "string" ||
    !turn.answer.trim() ||
    !Array.isArray(turn.sources) ||
    turn.sources.length > 3 ||
    (turn.context !== undefined && typeof turn.context !== "string") ||
    (turn.reason !== undefined && typeof turn.reason !== "string")
  )
    return false;
  if (turn.status === "insufficient") return turn.sources.length === 0;
  return (
    turn.status === "answered" &&
    turn.sources.length > 0 &&
    [...turn.answer.matchAll(/\[(\d+)\]/g)].every((m) =>
      turn.sources.some((s) => s?.id === Number(m[1])),
    ) &&
    new Set(turn.sources.map((s) => s?.id)).size === turn.sources.length &&
    turn.sources.every(
      (s) =>
        s &&
        Number.isInteger(s.id) &&
        s.id >= 1 &&
        s.id <= 3 &&
        turn.answer.includes("[" + s.id + "]") &&
        typeof s.content === "string" &&
        s.content.trim() &&
        Number.isInteger(s.ordinal) &&
        s.ordinal >= 0 &&
        Number.isInteger(s.start) &&
        Number.isInteger(s.end) &&
        s.start > 0 &&
        s.end >= s.start &&
        props.files.some(
          (f) => f.id === s.position && f.path === s.path && f.lines >= s.end,
        ),
    )
  );
}
export function AskRepository(props: Props) {
  const { id, busy, open, size, repository, revision, files, skipped } = props;
  const [hiddenHistory, hide] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [focus, setFocus] = useState<Focus>();
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const key = "devlens:assistant:v1:" + id;

  useEffect(() => {
    const controller = new AbortController();
    const cache = new Map<
      number,
      Promise<{ run_id: string; path: string; items: Source[] }>
    >();
    async function verify(s: Source) {
      const pos = s.position;
      if (!cache.has(pos))
        cache.set(
          pos,
          fetch("/api/v1/analysis/" + id + "/files/" + pos + "/chunks", {
            signal: controller.signal,
            cache: "no-store",
          }).then((r) => {
            if (!r.ok) throw Error();
            return r.json();
          }),
        );
      const file = await cache.get(pos)!;
      return (
        file.run_id === id &&
        file.path === s.path &&
        file.items.some(
          (c) =>
            c.ordinal === s.ordinal &&
            c.start === s.start &&
            c.end === s.end &&
            c.content === s.content,
        )
      );
    }
    async function restore() {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      if (!Array.isArray(saved)) throw Error();
      const valid: Turn[] = [];
      for (const t of saved.slice(0, 8)) {
        if (
          matches(t, props) &&
          typeof t.query === "string" &&
          (await Promise.all(t.sources.map(verify))).every(Boolean)
        )
          valid.push({ ...t, archived: true });
      }
      if (!controller.signal.aborted && !active.current) {
        setTurns(valid);
        hide(valid.length !== saved.length);
      }
    }
    setProgress("Checking saved evidence…");
    restore()
      .catch(() => {
        if (!controller.signal.aborted) {
          hide(true);
          setWarning("Saved turns could not be verified.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setProgress("");
      });
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [key]);

  useEffect(() => {
    const target = props.target;
    if (!target || target.run !== id || progress) return;
    setFocus(target);
    setError("");
    if (input.current) {
      input.current.value = "";
      input.current.focus();
    }
    props.consume();
  }, [props.target, progress, id]);
  function save(next: Turn[]) {
    setTurns(next);
    setFocus(undefined);
    setWarning("");
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      hide(false);
    } catch {
      setWarning(
        "Browser storage unavailable. This change only affects the open page.",
      );
    }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = input.current?.value.trim();
    if (!query || progress) return;
    const controller = new AbortController();
    active.current = controller;
    const ref = focus && {
      run_id: id,
      position: focus.source.position,
      ordinal: focus.source.ordinal,
      previous: focus.previous,
    };
    setTurns((old) => old.map((t) => ({ ...t, archived: true })));
    setError("");
    setProgress("Checking evidence and generating locally…");
    try {
      while (!controller.signal.aborted) {
        const response = await fetch("/api/v1/analysis/" + id + "/ask", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, focus: ref, size: size || undefined }),
          signal: controller.signal,
        });
        if (!response.ok) {
          const problem = await response.json().catch(() => null);
          throw new Error(
            typeof problem?.detail === "string"
              ? problem.detail
              : "Check the local API and retry.",
          );
        }
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (data.status === "indexing") {
          setProgress(
            "Indexing " +
              (data.total - data.remaining) +
              " / " +
              data.total +
              " · then generating locally…",
          );
          continue;
        }
        if (!matches(data, props))
          throw new Error(
            "The answer or citations could not be verified for this snapshot. Reopen it and retry.",
          );
        save(
          [
            { ...data, archived: false, query, context: focus?.previous },
            ...turns.map((t) => ({ ...t, archived: true })),
          ].slice(0, 8),
        );
        if (input.current) input.current.value = "";
        break;
      }
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "Answer unavailable.");
    } finally {
      setProgress("");
    }
  }

  return (
    <section
      aria-label="Ask this repository"
      className="my-5 p-5 rounded-xl border border-emerald-700 bg-slate-900"
    >
      <div className="flex flex-wrap gap-3 justify-between">
        <h2 className="font-semibold">
          Ask this repository{" "}
          <small className="text-teal-300"> · Local Qwen2.5-Coder {size}</small>
        </h2>
        {(!!turns.length || hiddenHistory) && (
          <button
            disabled={!!progress}
            className="text-sm text-slate-300"
            onClick={() => save([])}
          >
            Clear history
          </button>
        )}
      </div>
      <p className="text-sm text-slate-400">
        {repository} · {revision?.slice(0, 9) || "Revision unknown"} · Snapshot{" "}
        {id.slice(0, 9)} · {files.length} loaded files
      </p>
      <p className="text-sm text-slate-300 my-2">
        Retrieval and Qwen inference run on your local server. Questions and
        selected passages go to that server. This browser stores up to eight
        questions, replies and source excerpts per snapshot. Clear history
        removes them here.
      </p>
      {skipped > 0 && (
        <p className="text-sm text-amber-300">
          Partial import · {skipped} entries skipped. Missing evidence cannot
          establish that a feature is absent.
        </p>
      )}
      {hiddenHistory && (
        <p role="status">
          Older or mismatched history hidden. A new answer replaces hidden
          entries. Clear history to remove stored entries.
        </p>
      )}
      <small>
        Inspect citations before relying on an answer. Saved replies are labeled
        separately.
      </small>
      {focus && (
        <div className="mt-3 text-sm text-teal-300 break-all">
          Focused on {focus.source.path} · L{focus.source.start}–
          {focus.source.end}
          <button
            disabled={!!progress}
            onClick={() => setFocus(undefined)}
            className="ml-3 underline"
          >
            Use whole snapshot
          </button>
          <details>
            <summary>Inspect selected passage</summary>
            <pre className="overflow-auto max-h-48 text-xs">
              {focus.source.content}
            </pre>
          </details>
        </div>
      )}
      <form onSubmit={ask} className="flex gap-3 my-4 flex-wrap">
        <input
          ref={input}
          name="query"
          aria-label="Repository question"
          placeholder={
            focus
              ? "What does it return?"
              : "How does describe parse Python code?"
          }
          required
          maxLength={500}
          disabled={!!progress}
          className="flex-1 min-w-0 rounded-lg p-3 bg-slate-950"
        />
        <button
          disabled={!!progress}
          className="rounded-lg bg-emerald-700 px-5 disabled:opacity-50"
        >
          Ask
        </button>
      </form>
      <div role="status" className="text-sm text-teal-300">
        {progress}
      </div>
      {warning && <p className="text-amber-300">{warning}</p>}
      {error && (
        <p role="alert" className="text-rose-300">
          {error} No new answer was saved.
        </p>
      )}
      <div className="max-h-[34rem] overflow-auto">
        {turns.map((turn, i) => (
          <article
            key={turn.query + i}
            className="space-y-3 py-4 border-t border-slate-700"
          >
            <small className="block text-teal-300">
              {turn.archived
                ? "Saved history · no new inference"
                : turn.status === "insufficient"
                  ? "Insufficient evidence"
                  : "Local response"}{" "}
              · {turn.scope.revision?.slice(0, 9) || id.slice(0, 9)}
            </small>
            {turn.context && (
              <p className="text-xs text-emerald-300 break-words">
                Following up on “{turn.context}”
              </p>
            )}
            <strong className="break-words">{turn.query}</strong>
            <p className="whitespace-pre-wrap break-words">{turn.answer}</p>
            {turn.reason && (
              <small className="text-amber-300">{reasons[turn.reason]}</small>
            )}
            {turn.sources.map((s) => (
              <div key={s.id} className="rounded-lg bg-slate-950 p-3">
                <button
                  disabled={busy}
                  className="text-left text-teal-300 break-all hover:underline"
                  onClick={() => open(s.position, s.path, s)}
                >
                  [{s.id}] {s.path} · L{s.start}–{s.end}
                </button>
                <button
                  disabled={!!progress}
                  className="block text-sm text-emerald-300 py-1"
                  onClick={() => {
                    setFocus({ source: s, previous: turn.query });
                    input.current?.focus();
                  }}
                >
                  Ask about this passage
                </button>
                <details>
                  <summary className="text-sm text-slate-400 cursor-pointer">
                    View evidence
                  </summary>
                  <pre className="overflow-auto max-h-56 text-xs py-2">
                    {s.content}
                  </pre>
                </details>
              </div>
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}
