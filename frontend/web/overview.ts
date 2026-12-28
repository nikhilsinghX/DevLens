import { parse } from "smol-toml";
import type { FileData } from "./github";
import type { analyzeImports } from "./imports";
type Analysis = ReturnType<typeof analyzeImports>;
export type Evidence = { file: FileData; line: number; label: string };
type Step = Evidence & { why: string; origin?: Evidence };
const manifest = /(^|\/)(package\.json|requirements\.txt|pyproject\.toml)$/i;
const languages = new Map(
  Object.entries({
    py: "Python",
    ts: "TypeScript",
    tsx: "TypeScript",
    js: "JavaScript",
    jsx: "JavaScript",
    mjs: "JavaScript",
    cjs: "JavaScript",
    html: "HTML",
    css: "CSS",
  }),
);
const frameworks = new Map(
  Object.entries({
    fastapi: "FastAPI",
    django: "Django",
    flask: "Flask",
    starlette: "Starlette",
    react: "React",
    "react-dom": "React",
    next: "Next.js",
    express: "Express",
    vue: "Vue",
    svelte: "Svelte",
    "@angular/core": "Angular",
    "@nestjs/core": "NestJS",
    nuxt: "Nuxt",
  }),
);
const databases = new Map(
  Object.entries({
    psycopg: "PostgreSQL",
    psycopg2: "PostgreSQL",
    "psycopg2-binary": "PostgreSQL",
    asyncpg: "PostgreSQL",
    pg: "PostgreSQL",
    postgres: "PostgreSQL",
    sqlite3: "SQLite",
    "better-sqlite3": "SQLite",
    pymongo: "MongoDB",
    mongodb: "MongoDB",
    mongoose: "MongoDB",
    mysql: "MySQL",
    mysql2: "MySQL",
    pymysql: "MySQL",
    "mysql-connector-python": "MySQL",
    redis: "Redis",
  }),
);
const directory = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);
export function folders(files: FileData[]) {
  return [
    ...new Set(
      files.filter((f) => manifest.test(f.path)).map((f) => directory(f.path)),
    ),
  ]
    .filter(Boolean)
    .sort();
}
function description(file: FileData): Evidence | undefined {
  let fence = false,
    comment = false;
  for (const [i, raw] of file.text.split("\n").entries()) {
    const text = raw.trim();
    if (/^(\x60{3}|~~~)/.test(text)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    if (text.includes("<!--")) comment = true;
    if (comment) {
      if (text.includes("-->")) comment = false;
      continue;
    }
    if (/^##+\s/.test(text)) break;
    if (
      !text ||
      /^(?:#|[<>!|*-]|https?:|---|[0-9]+\. )/.test(text) ||
      /^\s{4}/.test(raw) ||
      /\[!?\[|shields\.io/.test(text)
    )
      continue;
    const label = text
      .slice(0, 1024)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*\x60]/g, "")
      .trim()
      .split(
        /\s+(?=(?:Start with|Try example|To install|To get started|Download the|Run the following)\b)/i,
      )[0]
      .slice(0, 260);
    if (
      label.length >= 12 &&
      !/^(?:npm |pip |git |open the |try example)/i.test(label)
    )
      return { label, file, line: i + 1 };
  }
}
export function overview(all: FileData[], analysis: Analysis, scope = "") {
  const files = all
    .filter((f) => f.path.startsWith(scope))
    .sort(
      (a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path),
    );
  const usable = files.filter(
    (f) =>
      !/(^|\/)(__tests__|tests?|examples?|fixtures?|docs|samples?|demo|dist|build)\//i.test(
        f.path.slice(scope.length),
      ),
  );
  const paths = new Set(usable.map((f) => f.path));
  const imports = analysis.relations.filter((r) => paths.has(r.file.path));
  const configs = usable.filter((f) => manifest.test(f.path));
  const docs = usable.find(
    (f) => /(^|\/)readme\.md$/i.test(f.path) && directory(f.path) === scope,
  );
  let purpose = docs && description(docs);
  const stack = new Map<string, Evidence>(),
    db = new Map<string, Evidence>();
  const counts = new Map<string, FileData[]>();
  const warnings = analysis.warnings.filter((path) => paths.has(path));
  const entries: Step[] = [];
  function detect(pkg: string, file: FileData, line: number, via: string) {
    for (const [lookup, out] of [
      [frameworks, stack],
      [databases, db],
    ] as const) {
      const label = lookup.get(pkg);
      if (label && !out.has(label))
        out.set(label, { file, line, label: label + " · " + via });
    }
  }
  for (const ref of imports) {
    if (ref.dynamic || ref.target || ref.name.startsWith(".")) continue;
    const name = ref.file.path.endsWith(".py")
      ? ref.name.split(".")[0]
      : ref.name.startsWith("@")
        ? ref.name.split("/").slice(0, 2).join("/")
        : ref.name.split("/")[0];
    detect(name, ref.file, ref.line, "import");
  }
  for (const file of configs) {
    const lines = file.text.split("\n");
    const at = (term: string) =>
      Math.max(1, lines.findIndex((l) => l.includes(term)) + 1);
    const packages: string[] = [];
    try {
      let summary: unknown;
      if (file.path.endsWith("package.json")) {
        const pkg = JSON.parse(file.text);
        summary = pkg.description;
        for (const section of [
          pkg.dependencies,
          pkg.devDependencies,
          pkg.peerDependencies,
        ])
          if (section && typeof section === "object")
            packages.push(...Object.keys(section));
        if (typeof pkg.main === "string") {
          const main = usable.find(
            (f) =>
              f.path === directory(file.path) + pkg.main.replace(/^\.\//, ""),
          );
          if (main)
            entries.push({
              label: "Package entry",
              file: main,
              line: 1,
              why: "Read the entry named in the package manifest.",
              origin: { file, line: at('"main"'), label: "Declaration" },
            });
        }
      } else if (file.path.endsWith(".toml")) {
        const project = parse(file.text).project;
        if (project && typeof project === "object" && !Array.isArray(project)) {
          if (
            "dependencies" in project &&
            Array.isArray(project.dependencies)
          ) {
            for (const dep of project.dependencies)
              if (typeof dep === "string")
                packages.push(dep.split(/[ <>=!~;\[@]/)[0]);
          }
          if ("description" in project) summary = project.description;
        }
      } else {
        for (const [i, raw] of lines.entries()) {
          const key = raw.trim().match(/^([\w.-]+)/)?.[1];
          if (key) detect(key.toLowerCase(), file, i + 1, "declared");
        }
      }
      if (
        !purpose &&
        directory(file.path) === scope &&
        typeof summary === "string" &&
        summary.trim()
      )
        purpose = {
          file,
          line: at("description"),
          label: summary.trim().slice(0, 260),
        };
      for (const key of new Set(packages)) {
        if (
          !frameworks.has(key.toLowerCase()) &&
          !databases.has(key.toLowerCase())
        )
          continue;
        const line = lines.findIndex(
          (l) =>
            l.includes('"' + key + '"') ||
            l.includes("'" + key + "'") ||
            l.includes('"' + key + "[") ||
            l.includes('"' + key + ">") ||
            l.includes('"' + key + "="),
        );
        detect(
          key.toLowerCase(),
          file,
          line < 0 ? at(key) : line + 1,
          "declared",
        );
      }
    } catch {
      warnings.push(file.path);
    }
  }

  for (const file of files) {
    const language = languages.get(file.path.split(".").pop()!.toLowerCase());
    if (language) {
      const list = counts.get(language) ?? [];
      list.push(file);
      counts.set(language, list);
    }
  }
  for (const file of usable) {
    const base = file.path.split("/").pop()!;
    const add = (label: string, why: string, line = 1) =>
      entries.push({ file, label, why, line });
    if (file.path.endsWith(".py")) {
      const guard = file.text
        .split("\n")
        .findIndex((l) => /^if\s+__name__\s*==\s*['"]__main__['"]\s*:/.test(l));
      if (guard >= 0)
        add(
          "Python start clue",
          "Check what runs when this file is launched directly.",
          guard + 1,
        );
      else if (/^(main|app|manage|server|__main__|api)\.py$/.test(base))
        add(
          "Python entry clue",
          "This filename often marks startup code. Check how the application is created.",
        );
    } else if (/^index\.html$/i.test(base))
      add("HTML entry", "Inspect the document structure and links to scripts.");
    else if (/^(main|index|app|server|page)\.([cm]?js|jsx|tsx?)$/i.test(base))
      add(
        "Web entry clue",
        "Check this conventional filename for a page, application mount or server startup.",
      );
  }
  const distinct = entries.filter(
    (e, i) => entries.findIndex((x) => x.file.path === e.file.path) === i,
  );
  const steps: Step[] = [];
  function step(item: Step) {
    if (!steps.some((s) => s.file.path === item.file.path)) steps.push(item);
  }
  if (docs)
    step({
      file: docs,
      line: purpose?.file === docs ? purpose.line : 1,
      label: "Read the project notes",
      why: "Check what the author says the project does.",
    });
  for (const file of configs
    .filter((f) => directory(f.path) === scope)
    .slice(0, 2))
    step({
      file,
      line: purpose?.file === file ? purpose.line : 1,
      label: "Check requirements",
      why: "Look for runtime and package requirements before reading the implementation.",
    });
  for (const entry of distinct.slice(0, 4)) {
    step(entry);
    const edge = imports.find(
      (r) =>
        r.file === entry.file &&
        r.target &&
        paths.has(r.target.path) &&
        r.target !== entry.file,
    );
    if (edge?.target)
      step({
        file: edge.target,
        line: 1,
        label: "Follow an import",
        why:
          "Inspect the possible local implementation behind " + edge.name + ".",
        origin: { file: entry.file, line: edge.line, label: "Import" },
      });
  }
  if (!distinct.length) {
    for (const file of usable
      .filter(
        (f) =>
          manifest.test(f.path) || /\.(py|[cm]?js|jsx|tsx?|html)$/.test(f.path),
      )
      .slice(0, 3))
      step({
        file,
        line: 1,
        label: "Explore a loaded file",
        why: "No clear starting point was detected. Check this file for project clues.",
      });
  }
  const distribution = [...counts].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]),
  );
  const primary =
    distribution.length &&
    distribution[0][1].length !== distribution[1]?.[1].length
      ? distribution[0][0]
      : undefined;
  return {
    purpose,
    distribution,
    primary,
    stack: [...stack.values()],
    db: [...db.values()],
    entries: distinct,
    steps,
    warnings,
  };
}
