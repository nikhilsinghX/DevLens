export type Point = {
  id: string;
  commit: string | null;
  date: string;
  metrics: Record<string, number | null>;
};
type Pair = { added: string[][]; removed: string[][] };
export type Report = {
  repository: string;
  base: Point;
  target: Point;
  counts: Record<string, number>;
  files: {
    path: string;
    status: string;
    before: number | null;
    after: number | null;
    incoming: number[];
    outgoing: number[];
  }[];
  complexity: {
    path: string;
    name: string;
    kind: string;
    before: number;
    after: number;
    delta: number;
  }[];
  ambiguous: number;
  edges: Pair;
  cycles: Pair;
};
export const labels: Record<string, string> = {
  files: "Imported files",
  lines: "Lines of code & text",
  functions: "Functions",
  methods: "Methods",
  classes: "Classes",
  definitions: "Definitions",
  documented: "Documented",
  coverage: "Docstring coverage",
  peak_complexity: "Peak decision score",
  imports: "Import declarations",
  edges: "Dependency links",
  cycles: "Cycle groups",
  errors: "Parse errors",
  skipped: "Skipped paths",
};
export const revision = (p: Point) => (p.commit || p.id).slice(0, 8);
export function value(n: number | null, key = "") {
  if (n == null) return "—";
  return key === "coverage" ? n.toFixed(2) + "%" : n.toLocaleString("en-US");
}
export function delta(a: number | null, b: number | null, key = "") {
  if (a == null || b == null) return "—";
  const n = b - a;
  return (
    (n > 0 ? "+" : "") + (key === "coverage" ? n.toFixed(2) + " pp" : value(n))
  );
}
export function download(report: Report, points: Point[], json: boolean) {
  const { base, target, files, complexity, repository, edges, cycles } = report;
  const lines = [
    "DevLens · " + repository,
    ...[base, target].map(
      (p, i) =>
        (i ? "Target" : "Base") + "  " + (p.commit || p.id) + "  " + p.date,
    ),
    "Imported paths only. Scope means skipped on one side. Renames appear as removal and addition.",
    "Coverage = documented definitions / definitions. pp = percentage points. — = unavailable.",
    "",
    "METRICS · BASE → TARGET (CHANGE)",
    ...Object.entries(labels).map(
      ([k, label]) =>
        label +
        "  " +
        value(base.metrics[k], k) +
        " → " +
        value(target.metrics[k], k) +
        " (" +
        delta(base.metrics[k], target.metrics[k], k) +
        ")",
    ),
    "",
    "FILES · LINES AND DIRECT DEPENDENCIES",
    ...files.map(
      (f) =>
        f.status +
        "  " +
        f.path +
        "  " +
        value(f.before) +
        " → " +
        value(f.after) +
        "   in " +
        f.incoming.join(" → ") +
        "   out " +
        f.outgoing.join(" → "),
    ),
    "",
    "MATCHED CALLABLES · DECISION SCORE CHANGES",
    ...complexity.map(
      (c) => c.path + " · " + c.name + "  " + c.before + " → " + c.after,
    ),
    "Ambiguous matches excluded: " + report.ambiguous,
    ...(["added", "removed"] as const).flatMap((kind) => [
      "",
      "DEPENDENCY LINKS " + kind.toUpperCase(),
      ...edges[kind].map((e) => e.join(" → ")),
      "CYCLE GROUPS " + kind.toUpperCase(),
      ...cycles[kind].map((c) => c.join(", ")),
    ]),
    "",
    "IMPORT HISTORY · DEFINITIONS / COVERAGE / PEAK DECISION SCORE",
    ...points.map((p) =>
      [
        p.date,
        p.commit || p.id,
        value(p.metrics.definitions),
        value(p.metrics.coverage, "coverage"),
        value(p.metrics.peak_complexity),
      ].join("   "),
    ),
  ];
  const url = URL.createObjectURL(
    new Blob(
      [
        json
          ? JSON.stringify({ ...report, history: points }, null, 2)
          : lines.join("\n"),
      ],
      { type: json ? "application/json" : "text/plain;charset=utf-8" },
    ),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download =
    "devlens-" +
    revision(base) +
    "-" +
    revision(target) +
    (json ? ".json" : ".txt");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
