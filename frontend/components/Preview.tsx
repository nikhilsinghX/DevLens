"use client";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { useEffect, useRef, useState } from "react";
export function lineLabel(start: number, end: number) {
  return start === end ? "line " + start : "lines " + start + " to " + end;
}
export type Entry = { id: number; path: string };
type Node = DefaultTreeAdapterMap["node"];
const tags = new Set(
  "main header nav footer article aside section div span p h1 h2 h3 h4 h5 h6 b strong i em small s u br hr a button ul li ol pre code blockquote table thead tbody tr th td details summary figure figcaption mark time label".split(
    " ",
  ),
);
const escapeText = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
function behavior(node: DefaultTreeAdapterMap["element"]) {
  const facts: string[] = [];
  let parent: Node | null = node;
  while (parent && "tagName" in parent) {
    const t = parent.tagName;
    if (
      t === "summary" &&
      parent.parentNode &&
      "tagName" in parent.parentNode &&
      parent.parentNode.tagName === "details"
    ) {
      const first: Node | undefined = parent.parentNode.childNodes.find(
        (c) => "tagName" in c && c.tagName === "summary",
      );
      if (first === parent)
        facts.push(
          "This summary normally expands or collapses the surrounding details element through native browser behavior.",
        );
    }
    if (t === "a")
      facts.push(
        "This link cannot navigate in the preview. Check the original href in the HTML.",
      );
    if (t === "button")
      facts.push(
        "This is a button. Its application action cannot be inferred from the label.",
      );
    if (parent.attrs.some((a) => a.name.startsWith("on")))
      facts.push(
        "The original markup includes an inline event attribute. DevLens removed it from the preview.",
      );
    parent = parent.parentNode;
  }
  if (!facts.length)
    facts.push(
      /^h[1-6]$/.test(node.tagName)
        ? "This heading labels a section of the page."
        : "This element contributes static page content or structure.",
    );
  return [...new Set(facts)].join(" ");
}
export async function renderPage(
  source: string,
  path: string,
  files: Entry[],
  read: (e: Entry) => Promise<string>,
) {
  if (source.length > 250000) throw Error("HTML exceeds 250 KB text limit.");
  const nonce = crypto.randomUUID();
  const ranges: {
    start: number;
    end: number;
    offset: number;
    caption: string;
    tag: string;
    behavior: string;
  }[] = [];
  const assets: { file: Entry; line: number; kind: string }[] = [];
  const logs: string[] = [];
  let count = 0;
  let scripts = false;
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
    if (t === "script" || n.attrs.some((a) => a.name.startsWith("on")))
      scripts = true;
    if (t === "script" && assets.length < 12) {
      const src = n.attrs.find((a) => a.name === "src")?.value;
      if (src && !/^(?:[a-z]+:|\/\/)/i.test(src)) {
        try {
          const url = new URL(src, "https://snapshot.invalid/" + path);
          const asset = files.find(
            (f) =>
              url.origin === "https://snapshot.invalid" &&
              f.path === url.pathname.slice(1) &&
              /\.([cm]?js|jsx|tsx?)$/i.test(f.path),
          );
          if (asset)
            assets.push({
              file: asset,
              line: n.sourceCodeLocation?.startLine ?? 1,
              kind: "Script · disabled",
            });
        } catch {
          logs.push("Invalid script path skipped.");
        }
      }
    }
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
      if (file && links.size < 4) {
        if (!links.has(file))
          assets.push({
            file,
            line: n.sourceCodeLocation?.startLine ?? 1,
            kind: "Stylesheet",
          });
        links.add(file);
      } else logs.push("Stylesheet missing, external or over limit.");
    }
    if (!tags.has(t)) return "";
    const loc = n.sourceCodeLocation;
    const ref = loc
      ? ' data-ref="' +
        (ranges.push({
          offset: loc.startOffset,
          caption: n.childNodes
            .filter((c) => c.nodeName === "#text")
            .map((c) => ("value" in c ? c.value : ""))
            .join(" ")
            .trim()
            .replace(/\s+/g, " ")
            .slice(0, 60),
          start: loc.startLine,
          end: loc.endLine,
          tag: t,
          behavior: behavior(n),
        }) -
          1) +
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
    throw Error(
      "Preview unavailable. No supported static content was found. JavaScript is disabled. Choose another HTML file or use a pre-rendered export.",
    );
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
    scripts,
    logs,
    assets,
    ranges,
    source,
    nonce,
    doc: `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>${styles.join("\n").replaceAll("<", "\\3c ")}</style><body><script nonce="${nonce}">document.addEventListener('click',event=>{
 const node=event.target.closest('[data-ref]')
 if(node)parent.postMessage({session:'${nonce}',index:Number(node.dataset.ref)},'*')
},true)
let mark
window.addEventListener('message',event=>{
 if(event.source!==parent || event.data?.session!=='${nonce}' || !Number.isInteger(event.data.index))return
 mark?.removeAttribute('data-inspected')
 mark=document.querySelector('[data-ref="'+event.data.index+'"]')
 if(mark){
   mark.setAttribute('data-inspected','')
   if(event.data.reveal)mark.scrollIntoView({block:'center'})
 }
})
</script><style>[data-inspected],:focus-visible{outline:3px solid #006b5c!important;outline-offset:-3px!important;box-shadow:inset 0 0 0 6px #fff!important}@media(forced-colors:active){[data-inspected],:focus-visible{outline-color:Highlight!important}}</style>${html}`,
  };
}
export function Preview({
  practice,
  files,
  read,
  open,
}: {
  practice?: (range: { offset: number; tag: string; start: number }) => void;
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
  const deadline = useRef(0);
  const launchButton = useRef<HTMLButtonElement>(null);
  const [choice, choose] = useState(-1);
  function inspect(n: number, reveal: boolean) {
    if (!page?.ranges[n] || Date.now() >= deadline.current) return;
    choose(n);
    pick(n);
    frame.current?.contentWindow?.postMessage(
      { session: page.nonce, index: n, reveal },
      "*",
    );
    practice?.(page.ranges[n]);
  }
  useEffect(() => {
    if (!page) return;
    function receive(event: MessageEvent) {
      if (
        Date.now() < deadline.current &&
        event.source === frame.current?.contentWindow &&
        event.origin === "null" &&
        event.data?.session === page?.nonce &&
        Number.isInteger(event.data.index) &&
        page?.ranges[event.data.index]
      ) {
        inspect(event.data.index, false);
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [page, practice]);
  const generation = useRef(0);
  function stop(reason: string) {
    generation.current++;
    deadline.current = 0;
    pick(-1);
    choose(-1);
    set(undefined);
    status(reason);
  }
  useEffect(() => {
    if (!page) return;
    const ticket = generation.current;
    function expire() {
      if (ticket === generation.current && Date.now() >= deadline.current)
        stop("Expired after five minutes.");
    }
    // Background tabs can suspend timers. Recheck when the document resumes.
    const timer = setTimeout(
      expire,
      Math.max(0, deadline.current - Date.now()),
    );
    document.addEventListener("visibilitychange", expire);
    window.addEventListener("pageshow", expire);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", expire);
      window.removeEventListener("pageshow", expire);
    };
  }, [page]);
  async function launch() {
    stop("Preparing preview…");
    const current = generation.current;
    try {
      const entry = pages.find((f) => f.path === path);
      if (!entry)
        throw Error(
          "Preview unavailable. Choose an HTML file from this snapshot.",
        );
      const result = await renderPage(await read(entry), path, files, read);
      if (current === generation.current) {
        deadline.current = Date.now() + 300000;
        set(result);
        status("Running · " + path + " · five-minute session");
      }
    } catch (e) {
      if (current === generation.current)
        status(e instanceof Error ? e.message : "Unable to read snapshot.");
    }
  }
  if (!pages.length)
    return (
      <section className="viewer panel pad">
        <h2>Preview unavailable</h2>
        <p>
          No HTML file was loaded in this snapshot. Check the import coverage or
          setup information. For a JavaScript app, import a pre-rendered HTML
          export. Server processes and builds are disabled.
        </p>
      </section>
    );
  return (
    <section className="viewer panel pad">
      <h2>Static preview</h2>
      <p>
        Only HTML and CSS are rendered. Try native controls such as expandable
        sections. Apps requiring a JavaScript build or server cannot run here.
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
        </select>
        <button ref={launchButton} onClick={launch}>
          {page
            ? "Restart preview"
            : practice
              ? "Launch practice preview"
              : "Start preview"}
        </button>
        {page && (
          <>
            <button onClick={() => toggle(!mobile)}>
              {mobile ? "Desktop width" : "Mobile width"}
            </button>
            <button
              onClick={() => {
                stop("Stopped");
                launchButton.current?.focus();
              }}
            >
              Stop preview
            </button>
          </>
        )}
      </div>
      <p role="status">{message}</p>
      {page && (
        <>
          <div className="inspect42">
            <label>
              Inspect element
              <select
                value={choice}
                onChange={(e) => {
                  choose(Number(e.target.value));
                  pick(-1);
                  frame.current?.contentWindow?.postMessage(
                    { session: page.nonce, index: -1 },
                    "*",
                  );
                }}
                aria-label="Inspect element"
              >
                <option value={-1} disabled>
                  Choose an HTML element
                </option>
                {page.ranges.map((r, n) => (
                  <option key={n} value={n}>
                    {n + 1}. {r.tag}
                    {r.caption ? " · " + r.caption : ""} ·{" "}
                    {lineLabel(r.start, r.end)}
                  </option>
                ))}
              </select>
            </label>
            <button disabled={choice < 0} onClick={() => inspect(choice, true)}>
              Inspect
            </button>
            {open && selected && (
              <button
                onClick={() =>
                  open(pages.find((f) => f.path === path)!.id, path, selected)
                }
              >
                Open in Code explorer
              </button>
            )}
          </div>
          <p>Choose an element and press Inspect, or tap it in the preview.</p>
          <p role="status" aria-atomic="true">
            {selected &&
              "Inspecting " +
                selected.tag +
                " in " +
                path +
                ", " +
                lineLabel(selected.start, selected.end) +
                "."}
          </p>
          <iframe
            key={page.nonce}
            title={practice ? "Practice preview" : "Static site preview"}
            sandbox="allow-scripts"
            ref={frame}
            referrerPolicy="no-referrer"
            style={{ maxWidth: mobile ? 375 : "100%" }}
            srcDoc={page.doc}
          />
          {selected && (
            <article>
              <strong>
                {path} · {selected.tag} · lines {selected.start}–{selected.end}
              </strong>
              <h3>Feature trace</h3>
              <p>{selected.behavior}</p>
              <p>
                Based on the HTML only. Application scripts are disabled, so
                this selection cannot confirm a JavaScript handler or an API
                call.
              </p>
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
              {open && page.assets.length > 0 && (
                <details>
                  <summary>Files referenced by this page</summary>
                  <p>
                    Page references alone cannot prove which file controls this
                    element.
                  </p>
                  {page.assets.map((a, i) => (
                    <div key={i}>
                      <button
                        onClick={() =>
                          open(pages.find((f) => f.path === path)!.id, path, {
                            start: a.line,
                            end: a.line,
                          })
                        }
                      >
                        {path}:{a.line}
                      </button>{" "}
                      →{" "}
                      <button
                        onClick={() =>
                          open(a.file.id, a.file.path, { start: 1, end: 1 })
                        }
                      >
                        {a.kind} · {a.file.path}
                      </button>
                    </div>
                  ))}
                </details>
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
