"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { RankDetails } from "./RankDetails";
import type { Passage } from "./AskRepository";
type Hit = {
  keyword_gain?: number;
  symbol_gain?: number;
  line_matches?: { line: number; terms: string[] }[];
  path_terms?: string[];
  symbol_terms?: string[];
  path: string;
  position: number;
  ordinal: number;
  start: number;
  end: number;
  content: string;
  score: number;
  ranking?: number;
  matched?: string[];
  symbol_match?: boolean;
  qualified: string | null;
};
type Props = {
  skipped: number;
  ask: (hit: Passage) => void;
  id: string;
  busy: boolean;
  open: (id: number, path: string, span: Hit) => void;
};

export function VectorSearch({ skipped, id, busy, open, ask }: Props) {
  const [mode, setMode] = useState("hybrid");
  const [submitted, remember] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query")).trim();
    if (!query || pending) return;
    const controller = new AbortController();
    active.current = controller;
    remember(query);
    setPending(true);
    setHits([]);
    setMessage("Checking local embeddings…");
    try {
      while (!controller.signal.aborted) {
        const response = await fetch("/api/v1/analysis/" + id + "/search", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, mode }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => null);
        if (!data)
          throw Error("Local search unavailable. Check the API and retry.");
        if (!response.ok)
          throw new Error(
            typeof data.detail === "string" ? data.detail : "Search failed.",
          );
        if (data.remaining) {
          setMessage(
            "Indexing locally · " +
              (data.total - data.remaining) +
              " / " +
              data.total,
          );
          continue;
        }
        setHits(data.items);
        setMessage(
          data.total
            ? data.items.length +
                " matches from " +
                data.total +
                " chunks · " +
                (mode === "hybrid" ? "hybrid ranking" : "cosine similarity")
            : "No searchable chunks.",
        );
        break;
      }
    } catch (error) {
      setMessage(
        controller.signal.aborted
          ? "Stopped. Saved batches will be reused."
          : error instanceof Error
            ? error.message
            : "Search unavailable.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-label="Semantic search"
      className="my-5 p-5 rounded-xl bg-slate-900 border border-slate-700"
    >
      <h2 className="font-semibold">
        Semantic search <small className="text-teal-300"> · Local MiniLM</small>
      </h2>
      <p className="text-sm text-slate-400">
        Use Hybrid for a symbol or Semantic only for a concept. Open a result to
        inspect the code or ask about its exact passage. First search indexes
        this snapshot on your CPU.
      </p>
      <form className="flex flex-wrap gap-3 my-3" onSubmit={submit}>
        <select
          aria-label="Retrieval mode"
          disabled={pending}
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setHits([]);
            setMessage("");
          }}
          className="rounded-lg bg-slate-800 px-3"
        >
          <option value="hybrid">Hybrid · meaning + keywords</option>
          <option value="semantic">Semantic only</option>
        </select>
        <input
          name="query"
          aria-label="Search code"
          required
          maxLength={500}
          disabled={pending}
          placeholder="Where are Python functions parsed?"
          className="flex-1 min-w-0 bg-slate-950 p-3 rounded-lg"
        />
        {pending ? (
          <button type="button" onClick={() => active.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="submit" className="bg-emerald-700 px-4 rounded-lg">
            Search
          </button>
        )}
      </form>
      <p role="status" className="text-sm text-slate-400">
        {message}
      </p>
      {!!hits.length && (
        <p className="break-words">
          Results for “{submitted}” · Scores rank passages, not answer
          confidence.
        </p>
      )}
      {!!hits.length && (
        <p className="reviewHint">
          Only indexed passages in this snapshot are ranked. {skipped} paths
          skipped. The top results may omit other relevant code.
        </p>
      )}
      {hits.map((hit) => (
        <article key={hit.position + ":" + hit.ordinal}>
          <button
            disabled={busy}
            className="block w-full text-left mt-3 p-3 rounded-lg bg-slate-950 hover:ring-1 ring-emerald-400"
            onClick={() => open(hit.position, hit.path, hit)}
          >
            <span className="float-right text-teal-300">
              {hit.ranking === undefined ? "Cosine " : "Rank score "}
              {(hit.ranking ?? hit.score).toFixed(3)}
            </span>
            <span className="break-all">
              {hit.path} · L{hit.start}–{hit.end} {hit.qualified}
            </span>
            {hit.ranking !== undefined && (
              <small className="block text-emerald-300 break-words">
                Cosine {hit.score.toFixed(3)}{" "}
                {hit.symbol_match && " · exact symbol"}
                {!!hit.matched?.length &&
                  " · terms: " + hit.matched.slice(0, 6).join(", ")}
              </small>
            )}
            <code className="block truncate text-xs text-slate-400">
              {hit.content.trim().slice(0, 180)}
            </code>
          </button>
          <RankDetails
            hit={hit}
            jump={(n) =>
              open(hit.position, hit.path, { ...hit, start: n, end: n })
            }
          />
          <button className="action36" disabled={busy} onClick={() => ask(hit)}>
            Ask about result
          </button>
        </article>
      ))}
    </section>
  );
}
