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
  query: string;
  context?: string;
  answer: string;
  sources: Source[];
  reason?: string;
  model?: string;
};
type Focus = { source: Source; previous: string };
type Props = {
  id: string;
  size: string;
  busy: boolean;
  open: (index: number, path: string, span: Source) => void;
};

const reasons: Record<string, string> = {
  no_candidates: "No relevant passages passed the retrieval threshold.",
  context_limit: "The passage did not fit the model context.",
  model_abstained: "The model could not answer from this evidence.",
  citation_check: "The answer had invalid references.",
  unsupported_number: "A number was missing from the cited evidence.",
  unsupported_identifier: "An identifier was missing from the cited evidence.",
  format: "The model returned an invalid response.",
  output_limit: "The response was cut short.",
};

export function AskRepository({ id, busy, open, size }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [focus, setFocus] = useState<Focus>();
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const key = "devlens:assistant:v1:" + id;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(saved)) setTurns(saved.slice(0, 8));
    } catch {
      setWarning("Saved turns could not be loaded.");
    }
    return () => active.current?.abort();
  }, [key]);

  function save(next: Turn[]) {
    setTurns(next);
    setFocus(undefined);
    setWarning("");
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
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
    setError("");
    setProgress("Checking evidence and generating locally…");
    try {
      while (!controller.signal.aborted) {
        const response = await fetch("/api/v1/analysis/" + id + "/ask", {
          method: "POST",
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
        save(
          [{ ...data, query, context: focus?.previous }, ...turns].slice(0, 8),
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
        {!!turns.length && (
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
        This browser keeps the last eight turns and excerpts per snapshot.
        Choose a citation to ask a follow-up.
      </p>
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
          {error}
        </p>
      )}
      <div className="max-h-[34rem] overflow-auto">
        {turns.map((turn, i) => (
          <article
            key={turn.query + i}
            className="space-y-3 py-4 border-t border-slate-700"
          >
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
