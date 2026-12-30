"use client";
import { useCompatibility } from "./Compatibility";
import { useState, type FormEvent } from "react";
import {
  ScanSearch,
  ArrowRight,
  GitBranch,
  FileCode2,
  Network,
  MessageSquareText,
  MonitorPlay,
  CheckCheck,
  ArrowUpRight,
} from "lucide-react";
import { Library } from "./Library";
import { LocalWalk } from "./WalkMap";
import { demo } from "../web/example";
const trace = [
  [
    "main.py",
    "Find the entry",
    "The Python example imports trail to generate the HTML page.",
    1,
  ],
  [
    "routes.py",
    "Follow the import",
    "The imported function returns a trail name.",
    1,
  ],
  [
    "index.html",
    "Inspect the heading",
    "This generated static page can be previewed without running Python.",
    4,
  ],
] as const;
export function Landing({
  hosted = false,
  recovery,
  edited,
  go,
  submit,
  busy,
  ready,
  error,
}: {
  hosted?: boolean;
  recovery?: React.ReactNode;
  edited?: () => void;
  go: (s: string) => void;
  submit: (e: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  ready: boolean;
  error: string;
}) {
  const check = useCompatibility(!hosted, busy);
  const [walk, toggleWalk] = useState(false);
  const [step, pick] = useState(0);
  const [path, title, description, start] = trace[step];
  const lines = demo.files
    .find((f) => f.path === path)!
    .text.split("\n")
    .slice(start - 1, start + 1);
  return (
    <main className="landing">
      <header>
        <strong>
          <ScanSearch />
          DevLens
        </strong>
        <a href="https://github.com/nikhilsinghX/DevLens">
          GitHub <ArrowUpRight size={15} />
        </a>
        <button onClick={() => go(ready ? "Dashboard" : "Import")}>
          {hosted ? "Try example" : "Open workspace"} <ArrowRight size={16} />
        </button>
      </header>
      <section className="landingHero">
        <div>
          <small>
            {hosted ? "Browser edition" : "Local workspace"} · Repository
            intelligence
          </small>
          <h1>
            Find your way through <em>unfamiliar code.</em>
          </h1>
          <p>
            {hosted
              ? "Paste a public GitHub link to explore imports, check setup files and trace a static preview back to its HTML. No installation required."
              : "Paste a public GitHub link to map dependencies, find where a Python project starts and ask questions with answers linked to the source."}
          </p>
          <form
            onSubmit={(e) => {
              submit(e);
              if (!hosted) go("Import");
            }}
          >
            <GitBranch size={20} />
            <input
              type="url"
              required
              name="url"
              value={check.url}
              readOnly={hosted && busy}
              onChange={(e) => {
                check.change(e.target.value);
                edited?.();
              }}
              aria-label="Public repository URL"
              placeholder="https://github.com/owner/repo"
            />
            <button disabled={busy}>
              Analyze <ArrowRight size={18} />
            </button>
          </form>
          {check.panel}
          <div className="homeNote">
            Public repositories only ·{" "}
            {hosted
              ? "Your browser reads up to 40 files directly from GitHub. The reading library stays in this browser. Live AI requires the local workspace."
              : "Analysis runs on this computer."}
          </div>
          {error && <p role="alert">{error}</p>}
          {recovery}
        </div>
        <div className="trace">
          <div className="traceTitle">
            <Network size={19} />
            Weekend walks <span>Sample project</span>
          </div>
          <div className="traceNodes">
            {trace.map(([name], i) => (
              <button
                key={name}
                aria-pressed={step === i}
                onClick={() => pick(i)}
              >
                <FileCode2 size={19} />
                {name}
              </button>
            ))}
          </div>
          <div className="traceCode" aria-live="polite">
            <small>0{step + 1} / 03</small>
            <h3>{title}</h3>
            <p>{description}</p>
            <pre>
              {lines.map((l, i) => (
                <div key={l}>
                  <span>{i + start}</span>
                  {l}
                </div>
              ))}
            </pre>
          </div>
          <footer>
            {hosted ? (
              <button disabled={busy} onClick={() => go(path)}>
                Open sample source <ArrowUpRight size={16} />
              </button>
            ) : (
              <button aria-expanded={walk} onClick={() => toggleWalk(!walk)}>
                {walk ? "Close sample" : "Try sample preview"}
              </button>
            )}
            <button aria-label="Next file" onClick={() => pick((step + 1) % 3)}>
              {step === 2 ? "Restart" : "Next"} <ArrowRight size={18} />
            </button>
          </footer>
        </div>
      </section>
      <Library local={!hosted} />
      {!hosted && walk && <LocalWalk />}
      <h2 className="tasks29">
        {hosted
          ? "Explore the sample project"
          : ready
            ? "Continue in your workspace"
            : "Import a repository to explore these tools"}
      </h2>
      <section className="homeTasks">
        {(hosted
          ? [
              [
                Network,
                "Follow imports",
                "Find possible Python and JavaScript imports and jump to the source.",
                "Imports",
              ],
              [
                CheckCheck,
                "Check setup",
                "Identify manifests and possible runtime requirements.",
                "Setup",
              ],
              [
                MonitorPlay,
                "Preview HTML",
                "Explore supported static pages without running project scripts.",
                "Live",
              ],
              [
                MessageSquareText,
                "Inspect elements",
                "Click a rendered element to reveal its original HTML.",
                "Live",
              ],
            ]
          : [
              [
                Network,
                "Trace the architecture",
                "Follow imports from a suggested entry point and open the exact lines behind each link.",
                "Architecture",
              ],
              [
                MessageSquareText,
                "Ask about the code",
                "Find relevant passages and check the evidence behind an explanation.",
                "AI assistant",
              ],
              [
                CheckCheck,
                "Review a change",
                "Compare two imports and see where complexity, documentation or dependencies changed.",
                "Compare",
              ],
              [
                MonitorPlay,
                "Check the setup",
                "Inspect runtime requirements and run supported JavaScript modules.",
                "Live Preview",
              ],
            ]
        ).map(([Icon, title, body, to]) => {
          const Glyph = Icon as typeof Network;
          return (
            <button
              key={String(title)}
              onClick={() => go(hosted || ready ? String(to) : "Import")}
            >
              <Glyph />
              <h3>
                {String(title)} <ArrowUpRight size={16} />
              </h3>
              <p>{String(body)}</p>
            </button>
          );
        })}
      </section>
      <footer className="homeFoot">
        DevLens{" "}
        <span>
          Source evidence first · Review suggestions before making changes
        </span>
      </footer>
    </main>
  );
}
