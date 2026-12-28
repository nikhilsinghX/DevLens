import { parse, type DefaultTreeAdapterMap } from "parse5";
import type { FileData } from "./github";
import type { analyzeImports } from "./imports";
import type { overview } from "./overview";

type Point = { file: FileData; line: number };
export type Lesson = {
  title: string;
  concept: string;
  question: string;
  correct: string;
  other: string[];
  hint: string;
  reason: string;
  proof: Point[];
  tag?: string;
  offset?: number;
};
type Report = ReturnType<typeof overview>;
type Analysis = ReturnType<typeof analyzeImports>;
const explanations = new Map(
  Object.entries({
    Vue: "A Vue component connects a template with state. Find a component and check which values it renders.",
    Svelte:
      "A Svelte component compiles markup and state into a view. Look for an imported component.",
    Angular:
      "Components connect templates to TypeScript classes. Look for a component decorator and its template.",
    NestJS:
      "Controllers handle requests and delegate work to services. Find the controller for a route.",
    Nuxt: "Nuxt uses Vue components and file-based routes. Look for a page and its data requests.",
    Starlette:
      "A route maps a URL pattern to an endpoint. Follow the endpoint to its response.",
    MySQL:
      "A MySQL client can send SQL statements to a server. Look for a query and how its result is used.",
    React:
      "Components group rendering logic and interface markup. Look for a function returning JSX.",
    "Next.js":
      "Routes connect a URL to a page or handler. Check the app or pages folder for the matching file.",
    FastAPI:
      "A route decorator connects an HTTP method and path to a Python function. Look for a decorator above a function.",
    Flask:
      "A route associates a URL with a Python view. Find the route decorator and read the return value.",
    Django:
      "URL patterns dispatch requests to views. Look for urls.py and follow the referenced view.",
    Express:
      "A router sends a request to a handler. Look for the method, path and callback.",
    SQLite:
      "SQLite can store relational data in a local file. Look for a connection and a query.",
    PostgreSQL:
      "A database client can send SQL queries to PostgreSQL. Look for where the application opens a connection.",
    MongoDB:
      "MongoDB groups documents into collections. Look for the collection used by a query.",
    Redis:
      "Redis stores values by key. Check how a key is read and whether it expires.",
  }),
);
function uiTask(file: FileData): Lesson | undefined {
  if (file.text.length > 250000) return;
  const pending: DefaultTreeAdapterMap["node"][] = [
    parse(file.text, { sourceCodeLocationInfo: true }),
  ];
  let seen = 0;
  while (pending.length && ++seen < 6000) {
    const node = pending.pop()!;
    if ("tagName" in node) {
      if (
        [
          "script",
          "style",
          "template",
          "noscript",
          "head",
          "svg",
          "iframe",
        ].includes(node.tagName)
      )
        continue;
      const tag = node.tagName;
      const line = node.sourceCodeLocation?.startLine;
      const label =
        node.childNodes.length === 1 && "value" in node.childNodes[0]
          ? node.childNodes[0].value.trim().replace(/\s+/g, " ")
          : "";
      if (
        line &&
        label &&
        label.length <= 95 &&
        /^(h[1-6]|button|summary|p)$/.test(tag)
      ) {
        const alternatives = file.text
          .split("\n")
          .flatMap((s, i) =>
            i + 1 !== line && s.trim() && !s.includes(label)
              ? ["Line " + (i + 1)]
              : [],
          )
          .slice(0, 2);
        return {
          title: "Locate a UI element",
          concept:
            "HTML tags describe the structure of a page. The opening tag is the starting point for inspecting a visible element.",
          question: "Where does “" + label + "” begin in " + file.path + "?",
          correct: "Line " + line,
          other: alternatives.length
            ? alternatives
            : ["Only in a server response"],
          hint:
            "Look for the opening <" +
            tag +
            "> tag. You can also start the practice preview and click the text.",
          reason:
            "The <" +
            tag +
            "> element begins on line " +
            line +
            ". That identifies the markup. Its JavaScript behavior would need separate evidence.",
          proof: [{ file, line }],
          tag,
          offset: node.sourceCodeLocation?.startOffset,
        };
      }
    }
    if ("childNodes" in node)
      for (let i = node.childNodes.length - 1; i >= 0; i--)
        pending.push(node.childNodes[i]);
  }
}
export function lessons(
  files: FileData[],
  scope: string,
  report: Report,
  analysis: Analysis,
) {
  const local = files.filter((f) => f.path.startsWith(scope) && f.text.trim());
  const eligible = new Set(local.map((f) => f.id));
  const steps: Lesson[] = [];
  const edges = analysis.relations.filter(
    (r) => eligible.has(r.file.id) && !r.dynamic,
  );
  const edge =
    edges.find(
      (r) => r.target && eligible.has(r.target.id) && r.target !== r.file,
    ) ?? edges[0];
  const entries = report.entries.filter((e) => eligible.has(e.file.id));
  const entry = entries.find((e) => e.file === edge?.file) ?? entries[0];
  if (entry) {
    const others = local
      .filter((f) => !report.entries.some((e) => e.file === f))
      .map((f) => f.path)
      .slice(0, 2);
    steps.push({
      title: "Find a starting file",
      concept:
        "An entry point is where a program or part of it can start. A repository may contain several applications.",
      question:
        "Which file is a likely starting point for this " +
        (entry.file.path.endsWith(".py")
          ? "Python example"
          : entry.file.path.endsWith(".html")
            ? "HTML page"
            : "module") +
        "?",
      correct: entry.file.path,
      other: others.length ? others : ["No entry clue is available"],
      hint: entry.why,
      reason:
        entry.why + " Check the launch instructions to confirm this candidate.",
      proof: [entry, ...(entry.origin ? [entry.origin] : [])],
    });
  }
  if (edge) {
    const target =
      edge.target && eligible.has(edge.target.id) ? edge.target : undefined;
    steps.push({
      title: "Explain a dependency",
      concept:
        "An import lets one file refer to code provided by another module. The importing file depends on that module.",
      question:
        "What does the reference to “" +
        edge.name +
        "” in " +
        edge.file.path +
        " tell you?",
      correct: edge.file.path + " references " + edge.name,
      other: [
        edge.name + " must import " + edge.file.path,
        "This proves the module ran successfully",
      ],
      hint: "Read the import in the source excerpt. Which file contains that line?",
      reason: target
        ? "The loaded file " +
          target.path +
          " is a possible implementation. Open both files and explain which one uses the other."
        : "No unique local target is available here. The module may be external or outside the loaded selection.",
      proof: [edge, ...(target ? [{ file: target, line: 1 }] : [])],
    });
  }
  for (const item of [report.stack[0], report.db[0]]) {
    if (!item) continue;
    const [tech, via] = item.label.split(" · ");
    const concept =
      explanations.get(tech) ??
      "A package supplies reusable functionality. Compare its declaration with the code that imports it.";
    steps.push({
      title: "Discover " + tech,
      concept,
      question: "How was " + tech + " identified in this selection?",
      correct:
        via === "import" ? "An import in the source" : "A package declaration",
      other: [
        "A successful connection test",
        "A running process was inspected",
      ],
      hint: "Check whether the excerpt is source code or package metadata.",
      reason:
        "The " +
        (via === "import" ? "import" : "declaration") +
        " is a clue. It cannot establish runtime configuration.",
      proof: [item],
    });
  }
  for (const file of local
    .filter((f) => /\.html$/i.test(f.path))
    .sort(
      (a, b) =>
        Number(!a.path.endsWith("index.html")) -
        Number(!b.path.endsWith("index.html")),
    )
    .slice(0, 3)) {
    const ui = uiTask(file);
    if (ui) {
      steps.push(ui);
      break;
    }
  }
  if (!steps.length && local.length) {
    const point = report.purpose ?? { file: local[0], line: 1 };
    steps.push({
      title: "Check the available evidence",
      concept:
        "A snapshot contains a selection of files. Missing evidence is a reason to investigate, not proof that a feature is absent.",
      question: "Can you confirm the startup file from the available clues?",
      correct: "No confirmed starting file",
      other: ["Every loaded file starts the app"],
      hint: "Look for an explicit launch instruction or a conventional entry file.",
      reason:
        "The guide found no supported entry clue. Look for startup instructions in the project documentation.",
      proof: [point],
    });
  }
  return steps;
}
export function choices(step: Lesson) {
  const options = [...step.other];
  options.splice(
    (step.proof[0].line + step.title.length) % (options.length + 1),
    0,
    step.correct,
  );
  return options;
}
