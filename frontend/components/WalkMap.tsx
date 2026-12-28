"use client";
import { useState } from "react";
import { demo, stops } from "../web/example";
import { Preview } from "./Preview";

export function WalkMap({
  open,
  preview,
}: {
  open: (id: number, line: number) => void;
  preview?: () => void;
}) {
  return (
    <section className="walk33" aria-label="Sample architecture">
      <small>Sample project · Bundled files · No GitHub required</small>
      <h2>Trace the River trail card</h2>
      <p>
        Start the preview, expand River trail and choose Open in Code explorer.
        Follow the files below to see how the page was made.
      </p>
      {preview && (
        <button className="visit33" onClick={preview}>
          Go to sample preview →
        </button>
      )}
      <ol>
        {stops.map(({ file, line, title, note }, i) => (
          <li key={file.id}>
            <strong>
              0{i + 1} · {title}
            </strong>
            <button onClick={() => open(file.id, line)}>
              {file.path}:{line} ↗
            </button>
            <p>{note}</p>
          </li>
        ))}
      </ol>
      <small>
        Build time · routes.py → main.py → index.html
        <br />
        Browser · index.html + walks.css. Python stays off.
      </small>
    </section>
  );
}

export function LocalWalk() {
  const [target, set] = useState<{ id: number; line: number }>();
  const file = target && demo.files.find((f) => f.id === target.id);
  function open(id: number, line: number) {
    set({ id, line });
    requestAnimationFrame(() => document.getElementById("walkLine33")?.focus());
  }
  return (
    <div className="local33">
      <Preview
        files={demo.files}
        read={async (f) => demo.files.find((x) => x.id === f.id)!.text}
        open={(id, _, span) => open(id, span.start)}
      />
      <WalkMap open={open} />
      {file && target && (
        <section aria-label="Sample source">
          <h3>
            {file.path} · Line {target.line}
          </h3>
          <pre>
            {file.text.split("\n").map((row, i) =>
              i + 1 === target.line ? (
                <mark id="walkLine33" tabIndex={-1} key={i}>
                  {i + 1} {row}
                  {"\n"}
                </mark>
              ) : (
                <span key={i}>
                  {i + 1} {row}
                  {"\n"}
                </span>
              ),
            )}
          </pre>
        </section>
      )}
    </div>
  );
}
