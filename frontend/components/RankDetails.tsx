type Signals = {
  score: number;
  ranking?: number;
  keyword_gain?: number;
  symbol_gain?: number;
  path_terms?: string[];
  symbol_terms?: string[];
  line_matches?: { line: number; terms: string[] }[];
};

export function RankDetails({
  hit,
  jump,
}: {
  hit: Signals;
  jump: (n: number) => void;
}) {
  const hybrid = hit.ranking !== undefined;
  const parts =
    hybrid && hit.keyword_gain !== undefined && hit.symbol_gain !== undefined;
  return (
    <details className="rank37">
      <summary>Why this result?</summary>
      <p>
        {hybrid
          ? "Hybrid ranking combines meaning, keyword overlap and exact symbol matches."
          : "Semantic search uses vector similarity alone. The passage can match even if it uses different words."}
      </p>
      <dl>
        <div>
          <dt>Cosine similarity</dt>
          <dd>{hit.score.toFixed(3)}</dd>
        </div>
        {parts && (
          <>
            <div>
              <dt>Keyword contribution</dt>
              <dd>+{hit.keyword_gain!.toFixed(3)}</dd>
            </div>
            <div>
              <dt>Exact symbol bonus</dt>
              <dd>+{hit.symbol_gain!.toFixed(3)}</dd>
            </div>
            <div>
              <dt>Rank score</dt>
              <dd>{hit.ranking!.toFixed(3)}</dd>
            </div>
          </>
        )}
      </dl>
      {parts && (
        <p>
          Keyword weight is 0.35 × BM25 relative to the strongest keyword match.
          An exact symbol adds 0.30. Values are rounded.
        </p>
      )}
      {hybrid && !parts && (
        <p>Contribution details unavailable for this response.</p>
      )}
      {!!hit.path_terms?.length && (
        <p>In the path · {hit.path_terms.join(", ")}</p>
      )}
      {!!hit.symbol_terms?.length && (
        <p>In the symbol · {hit.symbol_terms.join(", ")}</p>
      )}
      {hit.line_matches?.length ? (
        <div className="terms37">
          <strong>Matched terms in source</strong>
          {hit.line_matches.map((m) => (
            <button key={m.line} onClick={() => jump(m.line)}>
              Line {m.line} · {m.terms.join(", ")} ↗
            </button>
          ))}
        </div>
      ) : parts ? (
        <p>
          No query terms matched the passage text. Check path, symbol and
          similarity signals.
        </p>
      ) : null}
      <p>
        Scores order passages within this search. They do not measure factual
        confidence. Inspect the source before relying on it.
      </p>
    </details>
  );
}
