"use client";
import { useState } from "react";
import { ShieldCheck, Play } from "lucide-react";

const messages: Record<string, string> = {
  completed: "Completed",
  blocked:
    "Import blocked. Use explicit relative paths to saved .js or .mjs files.",
  failed: "Module failed. Check syntax, unsupported APIs and memory limits.",
  limit: "Guest execution budget reached.",
  timeout: "Worker stopped at the wall-time limit.",
  unsupported: "Unsupported entry or module path.",
  too_large: "Snapshot exceeds the 1 MB JavaScript budget.",
  busy: "Another module is running. Try again shortly.",
  unavailable: "Runner unavailable. Check Node 24 and the runner dependencies.",
};
type Result = { status: string; output?: string };
export function Sandbox({
  id,
  files,
}: {
  id: string;
  files: { path: string }[];
}) {
  const choices = files.filter((f) => /\.(m?js)$/.test(f.path));
  const [entry, pick] = useState("");
  const [busy, wait] = useState(false);
  const [result, show] = useState<Result>();
  async function run() {
    wait(true);
    show(undefined);
    try {
      const r = await fetch("/api/v1/analysis/" + id + "/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-DevLens-Run": "1" },
        body: JSON.stringify({ entry: entry || null }),
      });
      if (!r.ok) throw Error();
      const data: Result = await r.json();
      if (
        !entry &&
        data.status === "completed" &&
        data.output !== "42 undefined undefined\n"
      )
        throw Error();
      show(data);
    } catch {
      show({ status: "unavailable" });
    } finally {
      wait(false);
    }
  }
  return (
    <section className="panel pad sandbox17">
      <div className="healthHead">
        <h2>
          <ShieldCheck />
          JavaScript sandbox
        </h2>
        <b>Offline · WebAssembly</b>
      </div>
      <p>
        Run one ES module with relative imports from this snapshot. No browser,
        server, network or package installation.
      </p>
      <div className="sandboxRow">
        <select
          aria-label="Sandbox entry"
          disabled={busy}
          value={entry}
          onChange={(e) => {
            pick(e.target.value);
            show(undefined);
          }}
        >
          <option value="">Built-in self-test</option>
          {choices.map((f) => (
            <option key={f.path}>{f.path}</option>
          ))}
        </select>
        <button disabled={busy} className="primary" onClick={run}>
          <Play size={15} />
          {busy ? "Running…" : entry ? "Run module" : "Run self-test"}
        </button>
      </div>
      <p>
        {!choices.length ? "No .js or .mjs files in this snapshot. " : ""}8 MiB
        guest heap · 5 s worker timeout · 4,096 characters of output
      </p>
      <div role="status">
        {result && (
          <div className="result17">
            <strong>
              {!entry && result.status === "completed"
                ? "Self-test passed"
                : messages[result.status] || "Run unavailable"}
            </strong>
            {!entry && result.status === "completed" ? (
              <p>
                Local import returned 42. The guest had no process or fetch API.
              </p>
            ) : (
              result.status === "completed" && (
                <pre>{result.output || "No console output."}</pre>
              )
            )}
          </div>
        )}
      </div>
    </section>
  );
}
