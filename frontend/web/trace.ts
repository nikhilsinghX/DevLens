import { parse } from "smol-toml";
import type { FileData } from "./github";
import type { analyzeImports } from "./imports";
type Analysis = ReturnType<typeof analyzeImports>;
export type Point = { file: FileData; line: number };
type Note = Point & { title: string; body: string };
const parent = (file: FileData) =>
  file.path.slice(0, file.path.lastIndexOf("/") + 1);
const version = (v: unknown) =>
  typeof v === "string" && /^[\d.vxX\s<>=~^|,*+-]{1,60}$/.test(v)
    ? v
    : "version unknown";
const list = (names: string[]) =>
  names.length
    ? names.slice(0, 10).join(", ") +
      (names.length > 10 ? " and " + (names.length - 10) + " more" : "")
    : "No supported declarations found";
const valid = (key: string) => /^[@\w][\w./-]{0,100}$/.test(key);
export function trace(files: FileData[], data: Analysis, scope: string) {
  const included = files.filter((f) => f.path.startsWith(scope));
  const ids = new Set(included.map((f) => f.id));
  const has = (p: Point) => ids.has(p.file.id);
  const edges = data.relations.filter(
    (r) => has(r) && r.target && ids.has(r.target.id),
  );
  const modules = included.filter((f) =>
    /\.(py|tsx?|jsx?|[cm]js)$/i.test(f.path),
  );
  const notes: Note[] = [];
  const configs = included.filter((f) =>
    /(^|\/)(package\.json|pyproject\.toml|requirements\.txt)$/i.test(f.path),
  );
  const roots = new Set(
    configs.filter((f) => !f.path.endsWith(".json")).map(parent),
  );
  function root(file: FileData) {
    return (
      [...roots]
        .filter((r) => file.path.startsWith(r))
        .sort((a, b) => b.length - a.length)[0] ?? scope
    );
  }
  for (const file of configs) {
    const lines = file.text.split("\n");
    const at = (word: string) =>
      Math.max(1, lines.findIndex((l) => l.includes(word)) + 1);
    const add = (title: string, body: string, key = "") =>
      notes.push({ file, line: at(key), title, body });
    try {
      if (file.path.endsWith(".json")) {
        const pkg = JSON.parse(file.text);
        if (!pkg || typeof pkg !== "object" || Array.isArray(pkg))
          throw Error();
        const declared = (
          typeof pkg.packageManager === "string" ? pkg.packageManager : ""
        ).split("@")[0];
        const manager = ["npm", "yarn", "pnpm", "bun"].includes(declared)
          ? declared
          : declared
            ? ""
            : "npm";
        add("Node.js", version(pkg.engines?.node), '"node"');
        const packages = [
          ...new Set(
            [pkg.dependencies, pkg.devDependencies].flatMap((d) =>
              d && typeof d === "object" && !Array.isArray(d)
                ? Object.keys(d).filter(valid)
                : [],
            ),
          ),
        ];
        add(
          "Packages",
          list(packages),
          packages.length ? '"' + packages[0] + '"' : "",
        );
        add(
          "Install",
          manager
            ? manager +
                " install" +
                (!declared ? " · npm assumed, check the lockfile first" : "")
            : "Unknown package manager. Check the project documentation.",
          declared ? "packageManager" : "",
        );
        const script = ["dev", "start", "serve"].find(
          (k) => typeof pkg.scripts?.[k] === "string" && pkg.scripts[k].trim(),
        );
        add(
          "Start",
          manager && script
            ? manager +
                " run " +
                script +
                " · Review the script definition before use."
            : "No supported start command confirmed. Check the README.",
          script ? '"' + script + '"' : "",
        );
      } else if (file.path.endsWith(".toml")) {
        const project = parse(file.text).project;
        if (!project || typeof project !== "object" || Array.isArray(project))
          throw Error();
        const meta = project as Record<string, unknown>;
        add("Python", version(meta["requires-python"]), "requires-python");
        const packages = Array.isArray(meta.dependencies)
          ? meta.dependencies.flatMap((v) =>
              typeof v === "string" ? (v.match(/^[\w.-]+/)?.[0] ?? []) : [],
            )
          : [];
        add("Packages", list(packages), "dependencies");
        add(
          "Install",
          "Use an isolated environment. For pip-installable projects, review python -m pip install . and check the project’s build instructions.",
          "[project]",
        );
      } else {
        const deps = lines
          .map((l) => l.trim().match(/^([\w][\w.-]*)(?=[\s=<>!~;\[]|$)/)?.[1])
          .filter((v): v is string => !!v);
        if (
          !configs.some(
            (other) =>
              parent(other) === parent(file) &&
              other.path.endsWith("pyproject.toml"),
          )
        )
          add(
            "Python",
            "Version unknown. Check the README for a supported interpreter.",
          );
        add("Python requirements", list(deps), deps[0]);
        add(
          "Install",
          "In an isolated Python environment, review python -m pip install -r requirements.txt",
        );
      }
    } catch {
      add(
        "Setup unknown",
        "Could not read supported project metadata. Check the manifest directly.",
      );
    }
  }
  for (const app of data.apps.filter(has)) {
    const module = app.file.path
      .slice(root(app.file).length, -3)
      .replaceAll("/", ".");
    const supported =
      /^[a-zA-Z_]\w*(\.[a-zA-Z_]\w*)*$/.test(module) &&
      !app.file.path.includes(".py/");
    const command =
      app.framework === "FastAPI"
        ? "python -m uvicorn " + module + ":" + app.name
        : "python -m flask --app " + module + ":" + app.name + " run";
    notes.push({
      ...app,
      title: "Possible " + app.framework + " start",
      body: supported
        ? command +
          " · Confirm the module path, server package and environment first."
        : "Check the application module path before starting.",
    });
  }
  for (const g of data.guards.filter(has)) {
    const path = g.file.path.slice(root(g.file).length);
    if (/^[\w]+(\/\w+)*\.py$/.test(path))
      notes.push({
        ...g,
        title: "Direct script option",
        body: "python " + path + " · Check required arguments first.",
      });
  }
  if (
    modules.some((f) => f.path.endsWith(".py")) &&
    !data.guards.some(has) &&
    !data.apps.some(has)
  ) {
    const file = modules.find((f) => f.path.endsWith(".py"))!;
    notes.push({
      file,
      line: 1,
      title: "Python start unknown",
      body: "No supported application or launch guard found. Check the README for startup instructions.",
    });
  }
  for (const file of included
    .filter((f) => /\.html$/i.test(f.path))
    .slice(0, 3))
    notes.push({
      file,
      line: 1,
      title: "Browser preview",
      body: "Choose this file in Live Preview to inspect supported HTML and CSS. Scripts and servers stay off.",
    });
  const routes = new Map<string, Point[]>();
  for (const r of data.routes) {
    const key = r.method + " " + r.route;
    if (!routes.has(key)) routes.set(key, []);
    routes.get(key)!.push(r);
  }
  const calls = data.requests
    .map((client) => ({
      client,
      servers: routes.get(client.method + " " + client.route) ?? [],
    }))
    .filter((c) => has(c.client) || c.servers.some(has));
  return { edges, modules, notes, calls, root };
}
