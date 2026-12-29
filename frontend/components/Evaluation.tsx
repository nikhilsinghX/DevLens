import { useState } from "react";
import large from "../../docs/learning-notes/10-large.json";
import small from "../../docs/learning-notes/10-small.json";

export function Evaluation() {
  const [size, set] = useState("1.5B");
  const data = size === "1.5B" ? large : small;
  const live = data.cases.filter((c) => c.status);
  const positive = live.filter((c) => c.path);
  return (
    <>
      <section className="panel pad">
        <h2>Retrieval benchmark</h2>
        <p>
          Recorded evaluation · No live inference or questions from this
          workspace.
        </p>
        <p>
          Saved DevLens benchmark · revision {data.revision.slice(0, 8)} ·{" "}
          {data.passages} passages · 12 labeled questions. These results are
          independent of the open repository.
        </p>
        {(["hit@1", "hit@5", "mrr@5"] as const).map((key) => (
          <div className="meter" key={key}>
            <b>{key.toUpperCase()}</b>
            {(["semantic", "hybrid"] as const).map((mode) => {
              const n = data.summary[mode][key];
              return (
                <div key={mode}>
                  {mode}
                  <div>
                    <div
                      style={{
                        width: n * 100 + "%",
                        background: mode === "hybrid" ? "#53d5bc" : "#e2aeae",
                      }}
                    />
                  </div>
                  {key === "mrr@5" ? n.toFixed(3) : (n * 100).toFixed(1) + "%"}
                </div>
              );
            })}
          </div>
        ))}
      </section>
      <section className="panel pad">
        <label className="setting">
          Generation report
          <select value={size} onChange={(e) => set(e.target.value)}>
            <option>1.5B</option>
            <option>0.5B</option>
          </select>
        </label>
        <p>
          {positive.filter((c) => c.anchor_cited).length} of {positive.length}{" "}
          answerable cases cited the target. A citation alone cannot confirm
          factual accuracy.
        </p>
        {live.map((c) => (
          <details key={c.question} className="report">
            <summary>
              {c.question} · {c.status}
            </summary>
            <p>Recorded response · {c.answer}</p>
            <small>
              {c.seconds} s · {c.attempts} attempts · {c.reason || "Generated"}{" "}
              · {c.split} set
            </small>
            {c.cited?.map(([path, a, b], i) => (
              <div key={i}>
                {path} · L{a}–{b}
              </div>
            ))}
          </details>
        ))}
      </section>
    </>
  );
}
