import data from "../../docs/learning-notes/38-results.json";

const source = (path: string, line: number) =>
  "https://github.com/nikhilsinghX/DevLens/blob/" +
  data.revision +
  "/" +
  path +
  "#L" +
  line;
const modes = ["semantic", "hybrid"] as const;
export function Benchmark() {
  const rows = data.retrieval;
  const held = data.holdout;
  const positives = held.filter((r) => r.path);
  const controls = held.filter((r) => !r.path);
  const answered = positives.filter((r) => r.status === "answered");
  const supported = answered.filter(
    (r) =>
      r.anchor_cited &&
      r.expected &&
      r.answer
        .toLowerCase()
        .split(/[^a-z0-9-]+/)
        .includes(r.expected),
  );
  return (
    <section className="bench38" aria-label="Benchmark evidence">
      <small>Recorded benchmark · DevLens {data.revision.slice(0, 8)}</small>
      <h2>How often did search find the right code?</h2>
      <p>
        {rows.length} labeled questions · {data.passages} Python passages ·
        MiniLM. These results describe one fixed repository, independent of the
        open project.
      </p>
      <div className="scores38">
        <strong>Metric</strong>
        <strong>Semantic</strong>
        <strong>Hybrid</strong>
        {(["hit@1", "hit@5", "mrr", "mrr@5"] as const).map((k) => (
          <div key={k}>
            <span>{k.toUpperCase()}</span>
            {modes.map((m) => (
              <b key={m}>
                {k.startsWith("hit")
                  ? rows.filter((r) => r[m] <= (k === "hit@1" ? 1 : 5)).length +
                    " / " +
                    rows.length
                  : data.summary[m][k].toFixed(3)}
              </b>
            ))}
          </div>
        ))}
      </div>
      <p>
        Hit counts require the labeled file and line. MRR averages reciprocal
        ranks, so earlier hits score higher. MRR@5 gives zero beyond fifth
        place.
      </p>
      <details>
        <summary>Inspect ranks and misses ({rows.length})</summary>
        {rows.map((r) => (
          <article key={r.question}>
            <strong>{r.question}</strong>
            <p>
              Semantic #{r.semantic} · Hybrid #{r.hybrid}
              {Math.max(r.semantic, r.hybrid) > 5 ? " · Outside top five" : ""}
            </p>
            <a href={source(r.path, r.line)}>
              {r.path} · L{r.line} ↗
            </a>
          </article>
        ))}
      </details>
      <h3>Did the answers match the evidence?</h3>
      <p>
        Six separate questions · Qwen2.5-Coder 1.5B with hybrid retrieval. Of{" "}
        {positives.length} answerable questions, {answered.length} received
        answers and {positives.length - answered.length} were declined.{" "}
        {supported.length} of {answered.length} answers included both the
        expected value and the target citation.{" "}
        {controls.filter((r) => r.status === "insufficient").length} of{" "}
        {controls.length} unrelated questions were declined.
      </p>
      <p>
        Small, hand-written sample. This check can miss paraphrases or accept
        misleading wording. Inspect each answer before drawing conclusions.
      </p>
      <details>
        <summary>Inspect answers and refusals ({held.length})</summary>
        {held.map((r) => (
          <article key={r.question}>
            <strong>{r.question}</strong>
            <p>
              {r.status === "answered"
                ? supported.includes(r)
                  ? "Passed value and citation check"
                  : "Failed value or citation check"
                : "Declined · " + r.reason}{" "}
              · {r.answer}
            </p>
            {r.path && r.line ? (
              <a href={source(r.path, r.line)}>
                Expected {r.expected} · {r.path} L{r.line} ↗
              </a>
            ) : (
              <span>No repository answer expected</span>
            )}
            {r.cited.map(([path, a, b], i) => (
              <p key={i}>
                <a href={source(String(path), Number(a))}>
                  Cited {path} L{a}–{b} ↗
                </a>
              </p>
            ))}
          </article>
        ))}
      </details>
      <a href="https://github.com/nikhilsinghX/DevLens/blob/main/docs/learning-notes/38-evaluation.md">
        Method, raw results and reproduction steps ↗
      </a>
    </section>
  );
}
