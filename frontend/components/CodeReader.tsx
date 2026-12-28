"use client";
import { useState, useMemo, useRef, useLayoutEffect, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  Minimize2,
  Search,
} from "lucide-react";
import {
  classHighlighter,
  highlightCode,
  tagHighlighter,
  tags,
} from "@lezer/highlight";
import { parser as js } from "@lezer/javascript";
import { parser as python } from "@lezer/python";
import { parser as html } from "@lezer/html";
import { parser as css } from "@lezer/css";
import { parser as json } from "@lezer/json";

const syntax = [
  classHighlighter,
  tagHighlighter([
    { tag: tags.tagName, class: "tok-tagName" },
    { tag: tags.attributeName, class: "tok-attributeName" },
  ]),
];
type Range = { start: number; end: number };
type Part = { text: string; style: string };
function tokenize(path: string, text: string) {
  const ext = path.split(".").pop()?.toLowerCase() || "";
  if (text.length <= 250000) {
    try {
      const parser =
        ext === "py"
          ? python
          : ext === "html"
            ? html
            : ext === "css"
              ? css
              : ext === "json"
                ? json
                : /^[cm]?[jt]sx?$/.test(ext)
                  ? js.configure({
                      dialect: [
                        ext.includes("ts") && "ts",
                        ext.endsWith("x") && "jsx",
                      ]
                        .filter(Boolean)
                        .join(" "),
                    })
                  : undefined;
      if (parser) {
        const lines: Part[][] = [[]];
        highlightCode(
          text,
          parser.parse(text),
          syntax,
          (text, style) => lines[lines.length - 1].push({ text, style }),
          () => lines.push([]),
        );
        return lines;
      }
    } catch {
      /* Preserve readable source on unsupported syntax. */
    }
  }
  return text.split("\n").map((text) => [{ text, style: "" }]);
}
export function CodeReader({
  path,
  source,
  range,
  onRange,
  local = false,
}: {
  path: string;
  source: string;
  range?: Range;
  onRange: (value: Range) => void;
  local?: boolean;
}) {
  const pane = useRef<HTMLPreElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [query, search] = useState("");
  const [index, move] = useState(0);
  const [message, notify] = useState("");
  const [wide, expand] = useState(false);
  const [extend, arm] = useState(false);
  const text = useMemo(() => source.replace(/\r\n?/g, "\n"), [source]);
  const lines = useMemo(() => tokenize(path, text), [path, text]);
  const hits = useMemo(() => {
    const matches: { line: number; from: number; end: number }[] = [];
    if (query) {
      const pattern = new RegExp(
        query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "gi",
      );
      text.split("\n").forEach((row, line) => {
        for (const hit of row.matchAll(pattern))
          matches.push({
            line,
            from: hit.index,
            end: hit.index + hit[0].length,
          });
      });
    }
    return matches;
  }, [query, text]);
  const hit = hits[index];
  useLayoutEffect(() => {
    if (hit)
      pane.current
        ?.querySelector("mark")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [hit, wide]);
  useLayoutEffect(() => {
    if (local && range)
      pane.current?.children[range.start - 1]?.scrollIntoView({
        block: "nearest",
      });
    arm(false);
    notify("");
  }, [range?.start, range?.end, local]);
  useEffect(() => {
    function sync() {
      expand(document.fullscreenElement === wrap.current);
    }
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  function advance(by: number) {
    if (hits.length) move((i) => (i + by + hits.length) % hits.length);
  }
  async function copy(selection: boolean) {
    try {
      const value =
        selection && range
          ? source
              .split(/\r\n?|\n/)
              .slice(range.start - 1, range.end)
              .join("\n")
          : source;
      await navigator.clipboard.writeText(value);
      notify(selection ? "Selection copied" : "File copied");
    } catch {
      notify("Copy blocked. Select the text and copy manually.");
    }
  }
  const rows = useMemo(
    () =>
      lines.map((parts, i) => {
        let cursor = 0;
        const selected = !!range && i + 1 >= range.start && i + 1 <= range.end;
        return (
          <span
            key={i}
            className={"row30" + (selected ? " selected30" : "")}
            id={
              range?.start === i + 1
                ? local
                  ? "localSelection"
                  : "sourceLine"
                : undefined
            }
          >
            <button
              aria-label={"Select line " + (i + 1)}
              tabIndex={i + 1 === (range?.start ?? 1) ? 0 : -1}
              onKeyDown={(event) => {
                const target =
                  event.key === "ArrowDown"
                    ? i + 1
                    : event.key === "ArrowUp"
                      ? i - 1
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? lines.length - 1
                          : undefined;
                if (target === undefined) return;
                event.preventDefault();
                pane.current?.children[target]
                  ?.querySelector("button")
                  ?.focus();
              }}
              title="Use arrow keys to move · Shift-click to extend"
              onClick={(e) => {
                const n = i + 1,
                  anchor = (extend || e.shiftKey) && range ? range.start : n;
                arm(false);
                onRange({
                  start: Math.min(anchor, n),
                  end: Math.max(anchor, n),
                });
              }}
            >
              {i + 1}
            </button>
            {parts.map(({ text, style }, j) => {
              const start = cursor;
              cursor += text.length;
              if (hit?.line === i && start < hit.end && cursor > hit.from) {
                const a = Math.max(0, hit.from - start),
                  b = hit.end - start;
                return (
                  <span key={j} className={style}>
                    {text.slice(0, a)}
                    <mark>{text.slice(a, b)}</mark>
                    {text.slice(b)}
                  </span>
                );
              }
              return style ? (
                <span key={j} className={style}>
                  {text}
                </span>
              ) : (
                text
              );
            })}
          </span>
        );
      }),
    [lines, range?.start, range?.end, local, hit, extend, onRange],
  );
  return (
    <div className="reader30" ref={wrap}>
      <div className="crumb30" aria-label="File path">
        {path.split("/").map((piece, i) => (
          <span key={i}>
            {i > 0 && <ChevronRight size={13} />}
            {piece}
          </span>
        ))}
      </div>
      <div className="tools30">
        <label>
          <Search size={16} />
          <input
            type="search"
            aria-label="Find in file"
            placeholder="Find in file"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              move(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") advance(e.shiftKey ? -1 : 1);
            }}
          />
          <small aria-live="polite">
            {query &&
              (hits.length ? index + 1 + " / " + hits.length : "No results")}
          </small>
        </label>
        <button
          disabled={!hits.length}
          aria-label="Previous match"
          onClick={() => advance(-1)}
        >
          <ChevronLeft size={16} />
        </button>
        <button
          disabled={!hits.length}
          aria-label="Next match"
          onClick={() => advance(1)}
        >
          <ChevronRight size={16} />
        </button>
        <button onClick={() => copy(false)}>
          <Copy size={15} />
          Copy file
        </button>
        <button
          aria-label={wide ? "Exit fullscreen" : "Fullscreen"}
          onClick={async () => {
            try {
              if (wide) await document.exitFullscreen();
              else await wrap.current?.requestFullscreen();
            } catch {
              notify("Fullscreen unavailable in this browser.");
            }
          }}
        >
          {wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <div className="range30">
        {range ? (
          <>
            <b>
              L{range.start}
              {range.end !== range.start ? "–" + range.end : ""}
            </b>
            <button aria-pressed={extend} onClick={() => arm(!extend)}>
              {extend ? "Pick end line" : "Extend"}
            </button>
            <button onClick={() => copy(true)}>Copy selection</button>
          </>
        ) : (
          <span>Select a line number to start a range.</span>
        )}
        <small role="status">{message}</small>
      </div>
      <pre data-source-pane ref={pane} tabIndex={0} aria-label="Source code">
        {source ? rows : "(Empty file)"}
      </pre>
    </div>
  );
}
