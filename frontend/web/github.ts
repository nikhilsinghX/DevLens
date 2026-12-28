export type FileData = { id: number; path: string; text: string };
export type Snapshot = {
  name: string;
  sha: string;
  files: FileData[];
  total: number;
  partial: boolean;
  coverage?: {
    fallback: boolean;
    truncated: boolean;
    limited: number;
    failed: number;
    excluded: number;
    reset?: string;
    folders: { path: string; loaded: number; total: number }[];
  };
};
export async function analyze(
  input: string,
  signal: AbortSignal,
  pinned?: string,
): Promise<Snapshot> {
  const match =
    /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(
      input.trim(),
    );
  if (!match || /^\.+$/.test(match[2]))
    throw Error("Use a public https://github.com/owner/repository link.");
  const name = match[1] + "/" + match[2];
  class Limit extends Error {}
  let reset: string | undefined;
  async function get(url: string) {
    const res = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
    if (res.ok) return res;
    const retry = res.headers.get("retry-after");
    if (
      res.status === 429 ||
      (res.status === 403 &&
        (res.headers.get("x-ratelimit-remaining") === "0" || retry))
    ) {
      const time =
        Number(res.headers.get("x-ratelimit-reset")) * 1000 ||
        Date.now() + Number(retry) * 1000;
      if (time > Date.now()) reset = new Date(time).toLocaleString();
      throw new Limit();
    }
    if (res.status === 409)
      throw Error(
        "This repository has no commits yet. Add a file on GitHub before importing.",
      );
    throw Error(
      "GitHub could not read this public repository. Check its URL and default branch.",
    );
  }
  const base = "https://api.github.com/repos/" + name;
  type BlobEntry = { path: string; type: string; size: number; mode: string };
  let fallback = false;
  let sha = "HEAD",
    tree: BlobEntry[],
    truncated: boolean;
  try {
    sha = pinned ?? (await (await get(base + "/commits/HEAD")).json()).sha;
    if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("No commit found.");
    ({ tree, truncated } = await (
      await get(base + "/git/trees/" + sha + "?recursive=1")
    ).json());
  } catch (e) {
    if (!(e instanceof Limit)) throw e;
    fallback = true;
    truncated = true;
    tree = [
      "index.html",
      "style.css",
      "styles.css",
      "main.py",
      "app.py",
      "package.json",
      "requirements.txt",
      "README.md",
      "src/main.tsx",
      "src/App.tsx",
      "pyproject.toml",
      "backend/pyproject.toml",
      "backend/requirements.txt",
      "backend/app/main.py",
      "backend/main.py",
      "frontend/package.json",
      "frontend/index.html",
      "frontend/src/main.tsx",
      "frontend/web/index.html",
      "frontend/web/main.tsx",
      "frontend/app/page.tsx",
      "server/package.json",
      "client/package.json",
      "runner/package.json",
    ].map((path) => ({ path, type: "blob", mode: "100644", size: 200000 }));
  }
  const candidates = tree.filter(
    (f: BlobEntry) =>
      f.type === "blob" &&
      f.mode.startsWith("100") &&
      f.size <= 200000 &&
      /\.(html|css|py|md|tsx?|jsx?|[cm]js|toml)$|(^|\/)(package\.json|requirements\.txt)$/i.test(
        f.path,
      ) &&
      !/(^|\/)(\.|node_modules\/|vendor\/|venv\/)|secret|credential|\.min\./i.test(
        f.path,
      ),
  ) as BlobEntry[];
  const score = (path: string) =>
    /(^|\/)(package\.json|pyproject\.toml|requirements\.txt|index\.html)$/i.test(
      path,
    )
      ? 0
      : /(^|\/)(main|app|index|readme|page)\./i.test(path)
        ? 1
        : /\.(html|css)$/i.test(path)
          ? 2
          : 3;
  const folder = (path: string) =>
    path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "/";
  const buckets = new Map<string, BlobEntry[]>();
  for (const entry of candidates) {
    const key = folder(entry.path);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(entry);
  }
  // Within each priority, take one file per directory before a second pass.
  const ranked = Array.from(buckets.values()).flatMap((group) =>
    group
      .sort(
        (a, b) =>
          score(a.path) - score(b.path) || a.path.length - b.path.length,
      )
      .map((entry, index) => ({ entry, index })),
  );
  ranked.sort(
    (a, b) =>
      score(a.entry.path) - score(b.entry.path) ||
      a.index - b.index ||
      a.entry.path.length - b.entry.path.length,
  );
  let budget = 2000000;
  const batch: BlobEntry[] = [];
  for (const { entry } of ranked) {
    if (batch.length === 40) break;
    if (!fallback && entry.size > budget) continue;
    if (!fallback) budget -= entry.size;
    batch.push(entry);
  }
  let remaining = 2000000;
  const files: FileData[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < batch.length && !signal.aborted && remaining > 0) {
      const id = cursor++,
        { path } = batch[id];
      try {
        const res = await get(
          "https://raw.githubusercontent.com/" +
            name +
            "/" +
            sha +
            "/" +
            path.split("/").map(encodeURIComponent).join("/"),
        );
        const reader = res.body!.getReader();
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let size = 0,
          text = "";
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.length;
            const exceedsBudget = value.length > remaining;
            remaining = Math.max(0, remaining - value.length);
            if (size > 200000 || exceedsBudget) throw Error("File too large");
            text += decoder.decode(value, { stream: true });
          }
          text += decoder.decode();
        } finally {
          await reader.cancel();
        }

        if (
          text.split("\n").length <= 10000 &&
          !text.includes("\0") &&
          text.length <= 200000
        )
          files.push({ id, path, text });
      } catch {
        signal.throwIfAborted();
      }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  signal.throwIfAborted();
  if (!files.length && fallback)
    throw Error(
      "GitHub rate limit reached. No common paths could be read. Retry " +
        (reset ? "after " + reset : "later") +
        ".",
    );
  if (!files.length)
    throw Error(
      "No supported text files could be read. Check access or try a smaller public repository.",
    );
  return {
    name,
    sha,
    files: files.sort((a, b) => a.id - b.id),
    total: candidates.length,
    coverage: {
      fallback,
      truncated: !fallback && !!truncated,
      reset,
      excluded:
        tree.filter((e) => e.type === "blob").length - candidates.length,
      limited: candidates.length - cursor,
      failed: cursor - files.length,
      folders: Array.from(buckets, ([path, entries]) => ({
        path,
        loaded: files.filter((f) => folder(f.path) === path).length,
        total: entries.length,
      })),
    },
    partial: truncated || files.length < candidates.length,
  };
}
