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
    throttled?: boolean;
    excluded: number;
    reset?: string;
    folders: { path: string; loaded: number; total: number }[];
  };
};
export type ImportProgress = {
  stage: string;
  checked?: number;
  loaded?: number;
  total?: number;
  sha?: string;
};
type Notify = (progress: ImportProgress) => void;
class DownloadFailure extends Error {}
export class RateLimit extends Error {}
async function discover(
  input: string,
  signal: AbortSignal,
  pinned?: string,
  estimate?: "public" | "local",
  notify?: Notify,
) {
  const local = estimate === "local";
  const match =
    /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(
      input.trim(),
    );
  if (!match || /^\.+$/.test(match[2]))
    throw Error("Use a public https://github.com/owner/repository link.");
  if (
    local &&
    (!/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(match[1]) || match[2].length > 100)
  )
    throw Error("Use https://github.com/owner/repository");
  const name = match[1] + "/" + match[2];

  let reset: string | undefined;
  async function get(url: string) {
    const res = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    }).catch(() => {
      signal.throwIfAborted();
      throw new DownloadFailure(
        "Could not reach GitHub. Check your connection and retry.",
      );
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
      throw new RateLimit(
        "GitHub rate limit reached. Retry " +
          (reset ? "after " + reset : "later") +
          ".",
      );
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
  let sha = "",
    tree: BlobEntry[],
    truncated: boolean;
  try {
    sha = pinned ?? (await (await get(base + "/commits/HEAD")).json()).sha;
    if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("No commit found.");
    notify?.({ stage: "Reading file list", sha });
    ({ tree, truncated } = await (
      await get(base + "/git/trees/" + sha + "?recursive=1")
    ).json());
  } catch (e) {
    // Never fan out raw requests against a moving branch.
    if (!sha || estimate || !(e instanceof RateLimit)) throw e;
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
  const candidates = local
    ? tree.filter(
        (f) =>
          f.type === "blob" &&
          ["100644", "100755"].includes(f.mode) &&
          f.size >= 0 &&
          f.size <= 250000 &&
          /\.(py|md|txt|toml|html|css|jsx?|tsx?|[cm]js)$|(^|\/)(package\.json|\.nvmrc|\.python-version)$/i.test(
            f.path,
          ) &&
          !/(^|\/)(\.git|\.venv|venv|node_modules|__pycache__|dist|build|\.next|\.env[^/]*)(\/|$)/i.test(
            f.path,
          ),
      )
    : (tree.filter(
        (f: BlobEntry) =>
          f.type === "blob" &&
          ["100644", "100755"].includes(f.mode) &&
          Number.isSafeInteger(f.size) &&
          f.size >= 0 &&
          f.size <= 200000 &&
          /\.(html|css|py|md|tsx?|jsx?|[cm]js|toml)$|(^|\/)(package\.json|requirements\.txt)$/i.test(
            f.path,
          ) &&
          !/(^|\/)(\.|node_modules\/|vendor\/|venv\/)|secret|credential|\.min\./i.test(
            f.path,
          ),
      ) as BlobEntry[]);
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
  let budget = local ? 5000000 : 2000000;
  const batch: BlobEntry[] = [];
  for (const { entry } of ranked) {
    if (batch.length === (local ? 200 : 40)) break;
    if (!fallback && entry.size > budget) continue;
    if (!fallback) budget -= entry.size;
    batch.push(entry);
  }
  async function read(path: string, consume: (bytes: number) => boolean) {
    signal.throwIfAborted();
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
        const exceedsBudget = !consume(value.length);
        if (size > (local ? 250000 : 200000) || exceedsBudget)
          throw Error("File too large");
        text += decoder.decode(value, { stream: true });
      }
      if (
        !fallback &&
        size !== batch.find((entry) => entry.path === path)?.size
      )
        throw Error("Incomplete download");
      text += decoder.decode();
    } finally {
      await reader.cancel();
    }

    return text;
  }
  return {
    name,
    sha,
    batch,
    candidates,
    tree,
    truncated,
    fallback,
    get reset() {
      return reset;
    },
    folder,
    buckets,
    read,
  };
}

export async function sampleProject(
  input: string,
  signal: AbortSignal,
  local: boolean,
) {
  const { name, sha, batch, candidates, truncated, read } = await discover(
    input,
    signal,
    undefined,
    local ? "local" : "public",
  );
  const paths = batch.map((x) => x.path);
  const html = paths
    .filter((path) => /\.html$/i.test(path))
    .sort(
      (a, b) =>
        Number(!a.endsWith("index.html")) - Number(!b.endsWith("index.html")),
    );
  const result = {
    name,
    sha,
    paths,
    partial: !!truncated || batch.length < candidates.length,
    html,
  };
  if (!html.length) return { ...result, sample: undefined };
  try {
    const sample = await read(html[0], () => true);
    if (sample.includes("\0") || sample.split("\n").length > 10000)
      throw Error();
    return { ...result, sample };
  } catch (err) {
    signal.throwIfAborted();
    if (err instanceof RateLimit) throw err;
    return { ...result, sample: undefined };
  }
}

export async function analyze(
  input: string,
  signal: AbortSignal,
  pinned?: string,
  notify?: Notify,
): Promise<Snapshot> {
  notify?.({ stage: pinned ? "Opening pinned revision" : "Resolving commit" });
  const plan = await discover(input, signal, pinned, undefined, notify);
  const {
    name,
    sha,
    batch,
    candidates,
    tree,
    truncated,
    fallback,
    folder,
    buckets,
    read,
  } = plan;
  let throttle: RateLimit | undefined;
  let remaining = 2000000;
  const files: FileData[] = [];
  let cursor = 0,
    checked = 0,
    networkFailures = 0;
  function report() {
    notify?.({
      stage: "Downloading files",
      checked,
      loaded: files.length,
      total: batch.length,
      sha,
    });
  }
  report();
  async function worker() {
    while (
      !throttle &&
      cursor < batch.length &&
      !signal.aborted &&
      remaining > 0
    ) {
      const id = cursor++,
        { path } = batch[id];
      try {
        const text = await read(path, (bytes) => {
          const ok = bytes <= remaining;
          remaining = Math.max(0, remaining - bytes);
          return ok;
        });
        if (
          text.split("\n").length <= 10000 &&
          !text.includes("\0") &&
          text.length <= 200000
        )
          files.push({ id, path, text });
      } catch (err) {
        signal.throwIfAborted();
        if (err instanceof RateLimit) throttle = err;
        if (err instanceof DownloadFailure) networkFailures++;
      }
      checked++;
      report();
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  signal.throwIfAborted();
  const { reset } = plan;
  if (!files.length && networkFailures && !throttle)
    throw new DownloadFailure(
      "Downloads interrupted. Check your connection and retry.",
    );
  if (!files.length && throttle) throw throttle;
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
      throttled: !!throttle,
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
