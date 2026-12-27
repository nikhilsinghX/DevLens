"use client";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { useEffect, useRef, useState } from "react";
export type Entry = { id: number; path: string };
export const example = `<!doctype html>
<style>body{font:18px system-ui;background:#fffbec;color:#133d36;padding:8%}summary{cursor:pointer;border-top:1px solid;padding:20px 0}h1{font-size:clamp(30px,6vw,62px);letter-spacing:-.05em}</style>
<main>
<small>FIELD NOTES / 01</small>
<h1>Weekend walks</h1>
<details><summary>River trail · 4 km</summary>Start at the old bridge.</details>
<details><summary>Hill loop · 6 km</summary>Bring water for the climb.</details>
</main>`;
type Node = DefaultTreeAdapterMap["node"];
const tags = new Set(
  "main header nav footer article aside section div span p h1 h2 h3 h4 h5 h6 b strong i em small s u br hr a button ul li ol pre code blockquote table thead tbody tr th td details summary figure figcaption mark time label".split(
    " ",
  ),
);
const escapeText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export async function renderPage(
  source: string,
  path: string,
  files: Entry[],
  read: (e: Entry) => Promise<string>,
) {
  if (source.length > 250000) throw Error("HTML exceeds 250 KB text limit.");
  const nonce = crypto.randomUUID();
  const ranges: { start: number; end: number; tag: string }[] = [];
  const logs: string[] = [];
  let count = 0;
  const styles: string[] = [];
  const links = new Set<Entry>();
  function walk(n: Node, depth: number): string {
    if (++count > 6000 || depth > 70)
      throw Error("Page too complex. Choose a smaller HTML file.");
    if (n.nodeName === "#text" && "value" in n) return escapeText(n.value);
    if (!("childNodes" in n)) return "";
    const children = () => n.childNodes.map((c) => walk(c, depth + 1)).join("");
    if (!("tagName" in n) || ["html", "head", "body"].includes(n.tagName))
      return children();
    const t = n.tagName;
    if (t === "style") {
      styles.push(
        n.childNodes.map((c) => ("value" in c ? c.value : "")).join(""),
      );
      return "";
    }
    if (
      t === "link" &&
      n.attrs.some((a) => a.name === "rel" && a.value === "stylesheet")
    ) {
      const href = n.attrs.find((a) => a.name === "href")?.value || "";
      const url = new URL(href, "https://snapshot.invalid/" + path);
      const file = files.find(
        (f) =>
          url.origin === "https://snapshot.invalid" &&
          f.path === url.pathname.slice(1) &&
          f.path.endsWith(".css"),
      );
      if (file && links.size < 4) links.add(file);
      else logs.push("Stylesheet missing, external or over limit.");
    }
    if (!tags.has(t)) return "";
    const loc = n.sourceCodeLocation;
    const ref = loc
      ? ' data-ref="' +
        (ranges.push({ start: loc.startLine, end: loc.endLine, tag: t }) - 1) +
        '" '
      : " ";
    const attrs = n.attrs
      .filter((a) =>
        ["class", "style", "id", "open", "title", "dir"].includes(a.name),
      )
      .map((a) => a.name + '="' + escapeText(a.value) + '"')
      .join(" ");
    return (
      "<" +
      t +
      ref +
      attrs +
      ">" +
      children() +
      (t === "hr" || t === "br" ? "" : "</" + t + ">")
    );
  }
  const html = walk(parse(source, { sourceCodeLocationInfo: true }), 0);
  if (!html.replace(/<[^>]*>/g, "").trim())
    throw Error("No supported markup. Select a static HTML entry.");
  for (const file of links) {
    const css = await read(file);
    if (css.length <= 200000) styles.push(css);
    else logs.push("Stylesheet too large.");
  }
  logs.push(
    count + " nodes scanned · " + styles.length + " style blocks",
    "Repository scripts, navigation and external assets disabled.",
  );
  return {
    logs,
    ranges,
    source,
    nonce,
    doc: `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>${styles.join("\n").replaceAll("<", "\\3c ")}</style><body><script nonce="${nonce}">document.addEventListener('click',event=>{
 const node=event.target.closest('[data-ref]')
 if(node)parent.postMessage({session:'${nonce}',index:Number(node.dataset.ref)},'*')
},true)</script>${html}`,
  };
}
export function Preview({
  files,
  read,
  open,
}: {
  files: Entry[];
  open?: (
    id: number,
    path: string,
    span: { start: number; end: number },
  ) => void;
  read: (file: Entry) => Promise<string>;
}) {
  const pages = files
    .filter((f) => /\.html$/i.test(f.path))
    .sort(
      (a, b) =>
        Number(!a.path.endsWith("index.html")) -
        Number(!b.path.endsWith("index.html")),
    );
  const [path, select] = useState(pages[0]?.path || "");
  const [page, set] = useState<Awaited<ReturnType<typeof renderPage>>>();
  const [message, status] = useState("");
  const [mobile, toggle] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const [index, pick] = useState(-1);
  const selected = page?.ranges[index];
  useEffect(() => {
    if (!page) return;
    function receive(event: MessageEvent) {
      if (
        event.source === frame.current?.contentWindow &&
        event.origin === "null" &&
        event.data?.session === page?.nonce &&
        Number.isInteger(event.data.index)
      )
        pick(event.data.index);
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [page]);
  const generation = useRef(0);
  function stop(reason: string) {
    generation.current++;
    pick(-1);
    set(undefined);
    status(reason);
  }
  useEffect(() => {
    if (!page) return;
    const timer = setTimeout(() => stop("Expired after five minutes."), 300000);
    return () => clearTimeout(timer);
  }, [page]);
  async function launch() {
    stop("Preparing preview…");
    const current = generation.current;
    try {
      const entry = pages.find((f) => f.path === path);
      const result = await renderPage(
        entry ? await read(entry) : example,
        path,
        files,
        read,
      );
      if (current === generation.current) {
        set(result);
        status("Running · five-minute session");
      }
    } catch (e) {
      if (current === generation.current)
        status(e instanceof Error ? e.message : "Unable to read snapshot.");
    }
  }
  return (
    <section className="viewer panel pad">
      <h2>Static preview</h2>
      <p>
        {!pages.length && "No HTML in this snapshot. "}Only HTML and CSS are
        rendered. Try native controls such as expandable sections. Apps
        requiring a JavaScript build or server cannot run here.
      </p>
      <div>
        <select
          aria-label="HTML entry"
          value={path}
          onChange={(e) => {
            stop("");
            select(e.target.value);
          }}
        >
          {pages.map((f) => (
            <option key={f.id}>{f.path}</option>
          ))}
          <option value="">Built-in example</option>
        </select>
        <button onClick={launch}>
          {page ? "Restart preview" : "Start preview"}
        </button>
        {page && (
          <>
            <button onClick={() => toggle(!mobile)}>
              {mobile ? "Desktop width" : "Mobile width"}
            </button>
            <button onClick={() => stop("Stopped")}>Stop preview</button>
          </>
        )}
      </div>
      <p role="status">{message}</p>
      {page && (
        <>
          <p>
            Inspect · Click a rendered element to see its original HTML lines.
          </p>
          <iframe
            title="Static site preview"
            sandbox="allow-scripts"
            ref={frame}
            referrerPolicy="no-referrer"
            style={{ maxWidth: mobile ? 375 : "100%" }}
            srcDoc={page.doc}
          />
          {selected && (
            <article>
              <strong>
                {path || "example.html"} · {selected.tag} · lines{" "}
                {selected.start}–{selected.end}
              </strong>
              <pre>
                {page.source
                  .split("\n")
                  .slice(
                    selected.start - 1,
                    Math.min(selected.end, selected.start + 9),
                  )
                  .join("\n")
                  .slice(0, 1500)}
              </pre>
              {open && path && (
                <button
                  onClick={() =>
                    open(pages.find((f) => f.path === path)!.id, path, selected)
                  }
                >
                  Open in Code explorer
                </button>
              )}
            </article>
          )}
          <details>
            <summary>Logs</summary>
            {page.logs.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
