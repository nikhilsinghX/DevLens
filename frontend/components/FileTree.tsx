"use client";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ChevronRight,
  Folder,
  FolderOpen,
  FileCode2,
  FileJson,
  FileText,
  FileType2,
  FileBraces,
  File,
  Search,
} from "lucide-react";
type Entry = {
  id: number;
  path: string;
  lines?: number;
  bytes?: number;
  analysis?: string;
};
type Branch = { folders: Map<string, Branch>; leaves: Entry[] };
function branch(): Branch {
  return { folders: new Map(), leaves: [] };
}
function icon(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  const Glyph =
    ext === "json"
      ? FileJson
      : ext === "py"
        ? FileCode2
        : /^[cm]?[jt]sx?$/.test(ext)
          ? FileBraces
          : /^(html|css)$/.test(ext)
            ? FileType2
            : /^(md|txt|toml|yml|yaml)$/.test(ext)
              ? FileText
              : File;
  return (
    <Glyph
      aria-hidden
      size={16}
      className={"ext-" + ext.replace(/[^a-z]/g, "").slice(0, 10)}
    />
  );
}
export function FileTree({
  files,
  active,
  filter,
  change,
  open,
  busy,
  label,
  shown = true,
}: {
  files: Entry[];
  active?: string;
  filter: string;
  change: (q: string) => void;
  open: (f: Entry) => void;
  busy?: boolean;
  label: string;
  shown?: boolean;
}) {
  const [closed, collapse] = useState(new Set<string>());
  const list = useRef<HTMLDivElement>(null);
  const query = filter.trim().toLowerCase();
  const root = useMemo(() => {
    const root = branch();
    for (const f of files) {
      if (!f.path.toLowerCase().includes(query)) continue;
      let parent = root;
      for (const directory of f.path.split("/").slice(0, -1)) {
        if (!parent.folders.has(directory))
          parent.folders.set(directory, branch());
        parent = parent.folders.get(directory)!;
      }
      parent.leaves.push(f);
    }
    return root;
  }, [files, query]);
  useLayoutEffect(() => {
    if (!shown) return;
    collapse((old) => {
      const next = new Set(
        [...old].filter((path) => !active?.startsWith(path)),
      );
      return next.size === old.size ? old : next;
    });
  }, [active, shown, query]);
  useLayoutEffect(() => {
    const pane = list.current,
      button = pane?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!pane || !button || !shown) return;
    const bounds = pane.getBoundingClientRect(),
      target = button.getBoundingClientRect();
    if (target.top < bounds.top || target.bottom > bounds.bottom)
      pane.scrollTop +=
        target.top - bounds.top - (bounds.height - target.height) / 2;
  }, [active, closed, shown, query]);
  function render(group: Branch, path = "", depth = 0): ReactNode {
    const paddingLeft = 10 + Math.min(depth, 6) * 12;
    return (
      <>
        {Array.from(group.folders)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, child]) => {
            const key = path + name + "/",
              expanded = !!query || !closed.has(key),
              Glyph = expanded ? FolderOpen : Folder;
            return (
              <div key={key}>
                <button
                  style={{ paddingLeft }}
                  aria-expanded={expanded}
                  disabled={!!query}
                  title={key}
                  onClick={() => {
                    const next = new Set(closed);
                    if (expanded) next.add(key);
                    else next.delete(key);
                    collapse(next);
                  }}
                >
                  <ChevronRight
                    size={13}
                    className={expanded ? "down30" : ""}
                  />
                  <Glyph size={16} />
                  {name}
                </button>
                {expanded && render(child, key, depth + 1)}
              </div>
            );
          })}
        {group.leaves
          .slice()
          .sort((a, b) => a.path.localeCompare(b.path))
          .map((f) => (
            <button
              style={{ paddingLeft: paddingLeft + 12 }}
              key={f.path}
              aria-label={f.path}
              title={f.path}
              disabled={busy}
              aria-pressed={active === f.path}
              onClick={() => open(f)}
            >
              {icon(f.path)}
              <span>
                {f.path.split("/").pop()}
                {f.lines !== undefined && (
                  <small>
                    {f.lines} lines · {f.bytes} bytes{" "}
                    {f.analysis === "error" && "· Analysis error"}
                  </small>
                )}
              </span>
            </button>
          ))}
      </>
    );
  }
  return (
    <aside className="files30" aria-label="Repository files">
      <label>
        <Search size={16} />
        <input
          type="search"
          value={filter}
          aria-label={label}
          placeholder={label + "…"}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <div ref={list}>
        {render(root)}
        {!root.folders.size && !root.leaves.length && <p>No matching files</p>}
      </div>
    </aside>
  );
}
