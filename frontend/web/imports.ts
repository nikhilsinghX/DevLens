import { parser as python } from "@lezer/python";
import { parser as javascript } from "@lezer/javascript";
import type { SyntaxNode } from "@lezer/common";
import type { FileData } from "./github";

const js = javascript.configure({ dialect: "jsx" });
const ts = javascript.configure({ dialect: "ts" });
const tsx = javascript.configure({ dialect: "ts jsx" });
const extensions = [".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"];
type Location = { file: FileData; line: number };
type Endpoint = Location & { method: string; route: string };
type Application = Location & { name: string; framework: "FastAPI" | "Flask" };
type Relation = {
  file: FileData;
  line: number;
  name: string;
  target?: FileData;
  dynamic: boolean;
};

// A unique path candidate is evidence of a file in the snapshot, not runtime resolution.
function candidate(
  files: Map<string, FileData>,
  path: string,
  name: string,
  py: boolean,
  roots: string[],
) {
  const dir = path.split("/").slice(0, -1);
  const paths: string[] = [];
  if (py) {
    const dots = name.match(/^\.+/)?.[0].length ?? 0;
    if (dots > dir.length + 1) return;
    const base = dots ? dir.slice(0, dir.length - dots + 1) : [];
    const module = [...base, ...name.slice(dots).split(".")].join("/");
    for (const root of dots ? [""] : roots) {
      paths.push(root + module + ".py", root + module + "/__init__.py");
    }
  } else {
    if (!/^\.{1,2}\//.test(name)) return;
    for (const part of name.split("/")) {
      if (part === "..") {
        if (!dir.length) return;
        dir.pop();
      } else if (part && part !== ".") dir.push(part);
    }
    const base = dir.join("/");
    paths.push(
      base,
      ...extensions.flatMap((ext) => [base + ext, base + "/index" + ext]),
    );
  }
  const matches = paths.filter((p) => files.has(p));
  if (matches.length === 1) return files.get(matches[0]);
}

export function analyzeImports(files: FileData[]) {
  const index = new Map(files.map((f) => [f.path, f]));
  const relations: Relation[] = [];
  const warnings: string[] = [];
  const requests: Endpoint[] = [],
    routes: Endpoint[] = [],
    apps: Application[] = [],
    guards: Location[] = [];
  for (const file of files) {
    const { path, text } = file;
    const ext = path.slice(path.lastIndexOf(".")).toLowerCase();
    const py = ext === ".py";
    if (!py && !extensions.includes(ext)) continue;
    const parser = py ? python : ext === ".tsx" ? tsx : ext === ".ts" ? ts : js;
    // Scope an absolute import to the repository and its enclosing Python projects.
    const roots = new Set([""]);
    if (py)
      for (const manifest of index.keys()) {
        if (!/(^|\/)(pyproject\.toml|requirements\.txt)$/i.test(manifest))
          continue;
        const root = manifest.slice(0, manifest.lastIndexOf("/") + 1);
        if (path.startsWith(root)) {
          roots.add(root);
          roots.add(root + "src/");
        }
      }
    const searchRoots = [...roots];
    const value = (node: SyntaxNode) => text.slice(node.from, node.to);
    let offset = 0,
      line = 1,
      hasErrors = false;
    // Visitors run in source order. Count each newline only once.
    function locate(node: SyntaxNode) {
      while (offset < node.from) if (text[offset++] === "\n") line++;
      return { file, line };
    }
    function add(node: SyntaxNode, name: string, dynamic = false) {
      locate(node);
      relations.push({
        file,
        line,
        name,
        dynamic,
        target: dynamic
          ? undefined
          : candidate(index, path, name, py, searchRoots),
      });
    }
    parser.parse(text).iterate({
      enter(ref) {
        if (ref.type.isError) hasErrors = true;
        if (py && ref.name === "ImportStatement") {
          const node = ref.node;
          const parts: string[] = [];
          for (let n = node.firstChild; n; n = n.nextSibling) {
            if (n.type.isError) {
              hasErrors = true;
              return false;
            }
            if (n.name !== "Comment") parts.push(value(n));
          }
          const split = parts.indexOf("import");
          if (split < 0) return false;
          const prefix = parts.slice(1, split).join("");
          if (prefix && !/^\.+$/.test(prefix)) {
            add(node, prefix);
            return false;
          }
          // "from . import a, b" needs both names; "import os.path as p" needs only os.path.
          let name = "",
            alias = false;
          for (const token of [...parts.slice(split + 1), ","]) {
            if (token === ",") {
              if (name) add(node, prefix + name);
              name = "";
              alias = false;
            } else if (token === "as") alias = true;
            else if (!alias && token !== "(" && token !== ")") name += token;
          }
          return false;
        }
        // Only top-level app declarations and literal routes are candidates.
        if (py) {
          if (
            ref.name === "AssignStatement" &&
            ref.node.parent?.name === "Script"
          ) {
            const node = ref.node;
            const lhs = node.firstChild;
            const call = node.getChild("CallExpression");
            const framework = call?.firstChild && value(call.firstChild);
            if (
              lhs?.name === "VariableName" &&
              (framework === "FastAPI" || framework === "Flask") &&
              /^[A-Za-z_]\w*$/.test(value(lhs))
            )
              apps.push({ ...locate(node), framework, name: value(lhs) });
          }
          if (
            ref.name === "IfStatement" &&
            ref.node.parent?.name === "Script" &&
            /^if\s+__name__\s*==\s*["']__main__["']\s*:/.test(
              text.slice(ref.from, ref.from + 100),
            )
          )
            guards.push(locate(ref.node));
          if (ref.name === "Decorator") {
            const node = ref.node;
            const match = /^@(\w+)\.(get|put|patch|post|delete)\s*\(/.exec(
              text.slice(ref.from, ref.from + 150),
            );
            const arg = node.getChild("ArgList")?.firstChild?.nextSibling;
            if (
              match &&
              arg?.name === "String" &&
              apps.some((a) => a.file === file && a.name === match[1])
            ) {
              const route = value(arg).slice(1, -1);
              if (/^\/[\w./-]*$/.test(route))
                routes.push({
                  ...locate(node),
                  route,
                  method: match[2].toUpperCase(),
                });
            }
          }
          return;
        }
        if (ref.name === "CallExpression") {
          const node = ref.node;
          const callee = node.firstChild && value(node.firstChild);
          const args = node.getChild("ArgList");
          const arg = args?.firstChild?.nextSibling;
          const method =
            callee === "fetch" && arg?.nextSibling?.name === ")"
              ? "GET"
              : callee
                  ?.match(/^axios\.(get|post|put|patch|delete)$/)?.[1]
                  ?.toUpperCase();
          if (method && arg?.name === "String") {
            const route = value(arg).slice(1, -1).split("?")[0];
            if (/^\/(?!\/)[\w./-]*$/.test(route))
              requests.push({ ...locate(node), route, method });
          }
        }
        if (
          ref.name === "ImportDeclaration" ||
          ref.name === "ExportDeclaration"
        ) {
          const literal = ref.node.getChild("String");
          if (literal) add(ref.node, value(literal).slice(1, -1));
        } else if (
          ref.name === "DynamicImport" ||
          ref.name === "CallExpression"
        ) {
          const node = ref.node;
          const isRequire = node.name === "CallExpression";
          if (
            isRequire &&
            (!node.firstChild || value(node.firstChild) !== "require")
          )
            return;
          const args = isRequire ? node.getChild("ArgList") : node;
          const literal = args?.getChild("String");
          if (literal) add(node, value(literal).slice(1, -1));
          else add(node, isRequire ? "require(…)" : "import(…)", true);
        }
      },
    });
    if (hasErrors) warnings.push(path);
  }
  const verified = apps.filter((a) =>
    relations.some(
      (r) =>
        r.file === a.file && r.name === a.framework.toLowerCase() && !r.target,
    ),
  );
  return {
    relations,
    warnings,
    apps: verified,
    guards,
    requests,
    routes: routes.filter((r) => verified.some((a) => a.file === r.file)),
  };
}
