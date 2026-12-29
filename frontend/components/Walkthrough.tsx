"use client";
import { useLayoutEffect, useState, useEffect, useRef, useMemo } from "react";
import type { FileData } from "../web/github";
import type { analyzeImports } from "../web/imports";
import type { overview } from "../web/overview";
import { choices, lessons } from "../web/lessons";
import { learn, lessonFor, resetGuide, type Identity } from "./Library";
import { Preview } from "./Preview";

export type Progress = {
  index: number;
  solved: number[];
  retry: number[];
  hints: number[];
  skipped: number[];
};
export type GuideMemory = { scope?: string; progress?: Progress };
const initial: Progress = {
  index: -1,
  solved: [],
  retry: [],
  hints: [],
  skipped: [],
};
type Props = {
  selection: string;
  identity?: Identity;
  files: FileData[];
  scope: string;
  report: ReturnType<typeof overview>;
  analysis: ReturnType<typeof analyzeImports>;
  open: (id: number, line: number) => void;
  memory?: GuideMemory;
};
export function Walkthrough({
  selection,
  identity,
  files,
  scope,
  report,
  analysis,
  open,
  memory,
}: Props) {
  const steps = useMemo(
    () => lessons(files, scope, report, analysis),
    [files, scope, report, analysis],
  );
  const shape = JSON.stringify(
    steps.map((s) => [s.title, s.proof.map((p) => [p.file.path, p.line])]),
  );
  const [progress, change] = useState<Progress>(() => {
    const row = lessonFor(identity);
    if (
      row?.scope === scope &&
      row.selection === selection &&
      row.shape === shape &&
      row.total === steps.length &&
      row.progress
    )
      return row.progress;
    return memory?.scope === scope && memory.progress
      ? memory.progress
      : initial;
  });
  function set(next: Progress) {
    change(next);
    if (identity) learn(identity, scope, selection, shape, next, steps.length);
  }

  const [miss, error] = useState(false);
  const [preview, display] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { index, solved, retry, hints, skipped } = progress;
  useEffect(() => {
    if (memory) {
      memory.scope = scope;
      memory.progress = progress;
    }
  }, [memory, progress, scope]);
  useEffect(() => {
    function clear() {
      change(initial);
      error(false);
      display(false);
    }
    window.addEventListener(resetGuide, clear);
    return () => window.removeEventListener(resetGuide, clear);
  }, []);
  const step = steps[index];
  const done = solved.includes(index);
  const moving = useRef(false);
  useLayoutEffect(() => {
    if (!moving.current) return;
    moving.current = false;
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, [index]);
  function move(n: number, reset = false, skip = false) {
    error(false);
    display(false);
    set({
      ...(reset ? initial : progress),
      index: n,
      ...(skip ? { skipped: [...new Set([...skipped, index])] } : {}),
    });
    moving.current = true;
  }
  function answer(correct: boolean) {
    if (done) return;
    error(!correct);
    if (correct)
      set({
        ...progress,
        solved: [...solved, index],
        skipped: skipped.filter((i) => i !== index),
      });
    else set({ ...progress, retry: [...new Set([...retry, index])] });
  }
  function content() {
    if (index === -2)
      return (
        <button onClick={() => move(0, true)}>Show guided learning</button>
      );
    if (index < 0)
      return (
        <>
          <strong>New to this project?</strong>
          <p>
            Practice reading this repository with short questions and source
            links.{" "}
            {identity
              ? "This browser remembers the last practiced folder for this revision. Skipping or closing clears its progress."
              : "Progress is temporary for this unpinned revision."}
          </p>
          <button className="learnPrimary" onClick={() => move(0, true)}>
            Start walkthrough
          </button>
          <button onClick={() => move(-2, true)}>Skip guide</button>
        </>
      );
    if (!step)
      return (
        <>
          <strong>
            {steps.length
              ? "Walkthrough review"
              : "No readable files in this selection"}
          </strong>
          {steps.length > 0 && (
            <>
              <p>
                {solved.length} of {steps.length} checks solved ·{" "}
                {skipped.length} skipped · {hints.length} hints used ·{" "}
                {retry.length} checks needed a retry
              </p>
              {steps.map((s, i) => (
                <button key={i} onClick={() => move(i)}>
                  {solved.includes(i) ? "✓ " : "Review · "}
                  {s.title}
                </button>
              ))}
              <h3>Try it without hints</h3>
              {steps.map((s, i) => (
                <p key={i}>
                  <b>
                    {s.proof[0].file.path}:{s.proof[0].line}
                  </b>{" "}
                  ·{" "}
                  {s.tag
                    ? "Find this element in the HTML. Predict which text would change if you edited it."
                    : s.title === "Explain a dependency"
                      ? "Explain which module this file uses. What could break if the import disappeared?"
                      : s.title === "Find a starting file"
                        ? "Show the clue that makes this file a starting candidate. How would you confirm it?"
                        : "Explain what the line tells you and one thing it cannot prove."}
                </p>
              ))}
              <p>
                These are self-checks. DevLens only scores the questions above.
              </p>
              <button className="learnPrimary" onClick={() => move(0, true)}>
                Restart walkthrough
              </button>
            </>
          )}
          <button onClick={() => move(-2, true)}>Close guide</button>
        </>
      );
    const point = step.proof[0];
    const options = choices(step);
    const lines = point.file.text.split("\n");
    const sample = step.tag
      ? options
          .map((x) => Number(x.slice(5)))
          .filter(Number.isInteger)
          .sort((a, b) => a - b)
      : [point.line];
    return (
      <>
        <div className="learningTop">
          <span>
            Practice {index + 1} / {steps.length}
          </span>
          <button onClick={() => move(-2, true)}>Skip guide</button>
        </div>
        <progress
          aria-label="Checks solved"
          value={solved.length}
          max={steps.length}
        />
        <h3>{step.title}</h3>
        <p>{step.concept}</p>
        <strong>{step.question}</strong>
        {step.tag && (
          <p>
            Choose a source line below or click the matching element in the
            practice preview.
          </p>
        )}
        <pre>
          {sample.map((n) => n + "  " + lines[n - 1]?.slice(0, 260)).join("\n")}
        </pre>
        <div className="options27">
          {options.map((option) => (
            <button
              key={option}
              disabled={done}
              className={done && option === step.correct ? "right27" : ""}
              onClick={() => answer(option === step.correct)}
            >
              {option}
            </button>
          ))}
        </div>
        <p role="status">
          {done
            ? "Correct. " + step.reason
            : miss
              ? "Try again. " + step.hint
              : ""}
        </p>
        {!done && (
          <button
            onClick={() =>
              set({
                ...progress,
                hints: hints.includes(index) ? hints : [...hints, index],
              })
            }
          >
            Show hint
          </button>
        )}
        {!done && !miss && hints.includes(index) && <p>{step.hint}</p>}
        {(step.title !== "Find a starting file" ||
          done ||
          miss ||
          hints.includes(index)) &&
          step.proof.map(({ file, line }, i) => (
            <button
              key={i}
              className="citation"
              onClick={() => open(file.id, line)}
            >
              View source · {file.path}:{line}
            </button>
          ))}
        {step.tag && (
          <>
            <button onClick={() => display(!preview)}>
              {preview ? "Hide practice preview" : "Show practice preview"}
            </button>
            {preview && (
              <Preview
                files={files.filter(
                  (f) => f === point.file || f.path.endsWith(".css"),
                )}
                read={async (f) => files.find((a) => a.id === f.id)!.text}
                open={(id, _, range) => open(id, range.start)}
                practice={(range) =>
                  answer(range.offset === step.offset && range.tag === step.tag)
                }
              />
            )}
          </>
        )}
        <div className="learningTop">
          {index > 0 && (
            <button onClick={() => move(index - 1)}>Previous</button>
          )}
          <button
            className={done ? "learnPrimary" : ""}
            onClick={() => move(index + 1, false, !done)}
          >
            {!done
              ? "Skip question"
              : index + 1 === steps.length
                ? "Review results"
                : "Next concept"}
          </button>
        </div>
      </>
    );
  }
  return (
    <div
      id="walkthrough"
      ref={box}
      className="learning27"
      role="region"
      aria-label="Guided learning"
      tabIndex={-1}
    >
      {content()}
    </div>
  );
}
