import { Benchmark } from "./Benchmark";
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
      <Benchmark />
      <section className="panel pad">
        <h2>Earlier generation comparison · M10</h2>
        <p>Separate recorded sample from the same pinned revision.</p>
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
