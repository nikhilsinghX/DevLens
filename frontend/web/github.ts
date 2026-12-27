export type FileData = { id: number; path: string; text: string };
export type Snapshot = {
  name: string;
  sha: string;
  files: FileData[];
  total: number;
  partial: boolean;
};
export async function analyze(
  input: string,
  signal: AbortSignal,
): Promise<Snapshot> {
  const match =
    /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(
      input.trim(),
    );
  if (!match || /^\.+$/.test(match[2]))
    throw Error("Use a public https://github.com/owner/repository link.");
  const name = match[1] + "/" + match[2];
  async function get(url: string) {
    const res = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
    if (!res.ok)
      throw Error(
        [403, 429].includes(res.status)
          ? "GitHub rate limit reached. Try again later."
          : "GitHub could not read this public repository. Check its URL and default branch.",
      );
    return res;
  }
  const base = "https://api.github.com/repos/" + name;
  type BlobEntry = { path: string; type: string; size: number; mode: string };
  let sha: string, tree: BlobEntry[], truncated: boolean;
  try {
    sha = (await (await get(base + "/commits/HEAD")).json()).sha;
    if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("No commit found.");
    ({ tree, truncated } = await (
      await get(base + "/git/trees/" + sha + "?recursive=1")
    ).json());
  } catch (e) {
    if (!(e instanceof Error && e.message.startsWith("GitHub rate limit")))
      throw e;
    sha = "HEAD";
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
    ].map((path) => ({ path, type: "blob", mode: "100644", size: 200000 }));
  }
  const candidates = tree.filter(
    (f: BlobEntry) =>
      f.type === "blob" &&
      f.mode.startsWith("100") &&
      f.size <= 200000 &&
      /\.(html|css|py|md|tsx?|jsx?|toml)$|(^|\/)(package\.json|requirements\.txt)$/i.test(
        f.path,
      ) &&
      !/(^|\/)(\.|node_modules\/|vendor\/|venv\/)|secret|credential|\.min\./i.test(
        f.path,
      ),
  ) as BlobEntry[];
  const score = (p: string) =>
    /\.html$/i.test(p)
      ? 0
      : /\.css$/i.test(p)
        ? 1
        : /(main|app|index|readme|requirements|package)\./i.test(p)
          ? 2
          : 3;
  candidates.sort(
    (a, b) => score(a.path) - score(b.path) || a.path.length - b.path.length,
  );
  let budget = 2000000;
  const batch = candidates.slice(0, 40).filter((f) => {
    if (f.size > budget) return false;
    budget -= f.size;
    return true;
  });
  const files: FileData[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < batch.length && !signal.aborted) {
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
            if (size > 200000) throw Error("File too large");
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
  if (!files.length)
    throw Error(
      "No supported text files could be read. Check access or try a smaller public repository.",
    );
  return {
    name,
    sha,
    files: files.sort((a, b) => a.id - b.id),
    total: candidates.length,
    partial: truncated || files.length < candidates.length,
  };
}
