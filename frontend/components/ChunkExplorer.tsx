"use client";

import { useState, useEffect } from "react";

type Chunk = {
  ordinal: number;
  start: number;
  end: number;
  tokens: number;
  overlap: number;
  part: number;
  kind: string;
  qualified: string | null;
  content: string;
  blank: boolean;
};
type Props = {
  ask: (chunk: Chunk) => void;
  initial?: { start: number; end: number };
  run: string;
  index: number;
  highlight: (chunk: Chunk) => void;
};

export function ChunkExplorer({ run, index, highlight, ask, initial }: Props) {
  const [strategy, setStrategy] = useState("structure");
  const [items, setItems] = useState<Chunk[]>();
  const [error, setError] = useState(false);
  const [at, select] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const url =
      "/api/v1/analysis/" +
      run +
      "/files/" +
      index +
      "/chunks?strategy=" +
      strategy;
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) setItems(data.items);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [run, index, strategy]);

  useEffect(() => {
    if (!items || !initial || strategy !== "structure") return;
    const exact = items.findIndex(
      (c) => c.start === initial.start && c.end === initial.end,
    );
    const n =
      exact >= 0
        ? exact
        : items.findIndex(
            (c) => c.start <= initial.start && c.end >= initial.start,
          );
    if (n >= 0) select(n);
  }, [items, initial?.start, initial?.end, strategy]);
  const chunk = items?.[at];
  return (
    <section
      aria-label="Chunk explorer"
      className="rounded-xl border border-emerald-800 bg-slate-950 p-4 mb-5 text-sm space-y-3"
    >
      <div className="flex flex-wrap justify-between gap-2">
        <strong>Chunk explorer</strong>
        <select
          aria-label="Chunk strategy"
          className="bg-slate-800 rounded px-2"
          value={strategy}
          onChange={(e) => {
            setItems(undefined);
            select(0);
            setError(false);
            setStrategy(e.target.value);
          }}
        >
          <option value="structure">Code-aware</option>
          <option value="fixed">Fixed windows</option>
        </select>
      </div>
      <div aria-live="polite" className="text-emerald-300">
        {error
          ? "Chunks unavailable."
          : !items
            ? "Loading chunks…"
            : !chunk
              ? "Empty file"
              : at +
                1 +
                " of " +
                items.length +
                " · " +
                chunk.tokens +
                " tokens · " +
                chunk.overlap +
                " overlap"}
      </div>
      {chunk && items && (
        <>
          <select
            aria-label="Choose chunk"
            className="w-full bg-slate-800 p-2 rounded"
            value={at}
            onChange={(e) => select(Number(e.target.value))}
          >
            {items.map((c, i) => (
              <option key={i} value={i}>
                {i + 1}. {c.blank ? "Whitespace" : c.qualified || c.kind} · L
                {c.start}–{c.end} · part {c.part}
              </option>
            ))}
          </select>
          {strategy === "structure" && !chunk.blank ? (
            <button className="action36" onClick={() => ask(chunk)}>
              Ask about chunk
            </button>
          ) : (
            <p>Choose a nonblank code-aware chunk to ask a question.</p>
          )}
          <pre
            key={at}
            className="max-h-52 overflow-auto text-xs text-slate-200"
          >
            {chunk.content}
          </pre>
          <div className="flex justify-between flex-wrap gap-2 text-emerald-300">
            <button
              disabled={!at}
              className="disabled:opacity-40"
              onClick={() => select(at - 1)}
            >
              Previous
            </button>
            <button onClick={() => highlight(chunk)}>
              Show lines {chunk.start}–{chunk.end}
            </button>
            <button
              disabled={at === items.length - 1}
              className="disabled:opacity-40"
              onClick={() => select(at + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}
