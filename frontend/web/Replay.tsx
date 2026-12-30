import { Benchmark } from "../components/Benchmark";
import { useState } from "react";
import { RankDetails } from "../components/RankDetails";
import { demo } from "./example";

// Captured with backend/record_demo.py. Never use these as a fallback for a live request.
const runs = [
  {
    label: "Hybrid · exact symbol",
    query: "trail",
    path: "routes.py",
    end: 2,
    signals: {
      score: 0.51327741146,
      ranking: 1.16327741146,
      keyword_gain: 0.35,
      symbol_gain: 0.3,
      symbol_terms: ["trail"],
      line_matches: [1, 2].map((line) => ({ line, terms: ["trail"] })),
    },
    score: "Rank score 1.163",
    question: "What does trail() return?",
    answer: "trail() returns 'River trail' [1]",
  },
  {
    label: "Semantic · concept",
    query: "directions for a walk along the river",
    path: "index.html",
    end: 13,
    signals: { score: 0.6374219656 },
    score: "Cosine 0.637",
    question: "Where does the river trail start?",
    answer: "The river trail starts at the old bridge. [1]",
  },
];
export function Replay({
  open,
}: {
  open: (id: number, start: number, end: number) => void;
}) {
  const [choice, pick] = useState(0);
  const run = runs[choice];
  const file = demo.files.find((f) => f.path === run.path)!;
  return (
    <>
      <section className="replay36" aria-label="Recorded search and assistant">
        <small>Recorded replay · Weekend walks only</small>
        <h2>From a search to a cited answer</h2>
        <p>
          Two saved MiniLM searches and Qwen2.5-Coder 1.5B replies. No live AI
          runs here. Use the local workspace for your own questions.
        </p>
        <div>
          {runs.map((r, i) => (
            <button
              key={r.path}
              aria-pressed={choice === i}
              onClick={() => pick(i)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div aria-live="polite" key={choice}>
          <article>
            <strong>1 · Search</strong>
            <p>{run.query}</p>
            <small>{run.score} · Top passage</small>
            <RankDetails hit={run.signals} jump={(n) => open(file.id, n, n)} />
          </article>
          <article>
            <strong>2 · Ask about the passage</strong>
            <p>{run.question}</p>
            <p>{run.answer}</p>
          </article>
          <article>
            <strong>3 · Inspect the citation</strong>
            <button onClick={() => open(file.id, 1, run.end)}>
              [1] {file.path} · L1–{run.end} ↗
            </button>
            <details>
              <summary>Read passage</summary>
              <pre>{file.text.split("\n").slice(0, run.end).join("\n")}</pre>
            </details>
          </article>
        </div>
        <details className="example37">
          <summary>Review example · Documentation</summary>
          <p>
            Sample only · 0 of 1 Python functions documented. The public
            function trail() has no docstring. Its name alone does not tell a
            reader what it returns.
          </p>
          <p>
            Low priority · Add a docstring describing the returned walk name.
            Run the check again and verify the description against the return
            value. The rule checks for text, not its accuracy.
          </p>
          <button
            onClick={() =>
              open(demo.files.find((f) => f.path === "routes.py")!.id, 1, 2)
            }
          >
            Open review evidence · routes.py L1–2 ↗
          </button>
        </details>
      </section>
      <Benchmark />
    </>
  );
}
