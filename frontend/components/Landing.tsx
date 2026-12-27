"use client";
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
const trace = [
  [
    "main.py",
    "Application entry",
    "Starts the API and registers routes.",
    "from routes import router",
    "app.include_router(router)",
  ],
  [
    "routes.py",
    "Request handler",
    "Sends a project ID to the database layer.",
    "from store import get_project",
    "return get_project(project_id)",
  ],
  [
    "store.py",
    "Data access",
    "Returns a saved project by its ID.",
    "def get_project(project_id):",
    "    return db.get(Project, project_id)",
  ],
];
export function Landing({
  hosted = false,
  go,
  submit,
  busy,
  ready,
  error,
}: {
  hosted?: boolean;
  go: (s: string) => void;
  submit: (e: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
  ready: boolean;
  error: string;
}) {
  const [step, pick] = useState(1);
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
          <small>Repository intelligence</small>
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
              aria-label="Public repository URL"
              placeholder="https://github.com/owner/repo"
            />
            <button disabled={busy}>
              Analyze <ArrowRight size={18} />
            </button>
          </form>
          <div className="homeNote">
            Public repositories only ·{" "}
            {hosted
              ? "Your browser reads up to 40 files directly from GitHub. AI and saved history are local only."
              : "Analysis runs on this computer."}
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="trace">
          <div className="traceTitle">
            <Network size={19} />
            Import path <span>Interactive example</span>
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
          <div className="traceCode">
            <small>0{step + 1} / 03</small>
            <h3>{trace[step][1]}</h3>
            <p>{trace[step][2]}</p>
            <pre>
              {trace[step].slice(3).map((l, i) => (
                <div key={l}>
                  <span>{i + 1}</span>
                  {l}
                </div>
              ))}
            </pre>
          </div>
          <footer>
            Choose a file to explore its role.
            <button aria-label="Next file" onClick={() => pick((step + 1) % 3)}>
              <ArrowRight size={18} />
            </button>
          </footer>
        </div>
      </section>
      <section className="homeTasks">
        {(hosted
          ? [
              [
                Network,
                "Follow imports",
                "Find possible Python and JavaScript imports and jump to the source.",
                "Overview",
              ],
              [
                CheckCheck,
                "Check setup",
                "Identify manifests and possible runtime requirements.",
                "Overview",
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
