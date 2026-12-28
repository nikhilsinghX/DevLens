"use client";

import { useEffect, useRef, useState } from "react";

export type Summary = {
  python_files:number; parsed:number; errors:number; classes:number;
  functions:number; methods:number; imports:number; documented:number; peak_complexity:number;
};

type Span = { start:number; end:number };
type Definition = Span & {
  qualified:string; kind:string; decorators:string[]; docstring:string|null;
  parameters?:string; returns?:string; is_async?:boolean; complexity?:number;
  bases?:string[]; keywords?:string[]; type_parameters:string[];
};
type Import = Span & { module:string|null; name:string; alias:string|null; scope:string };
type Report = {status:"error"; message:string; line?:number; column?:number}
  | {status:"ok"; symbols:Definition[]; imports:Import[]; docstring:string|null; entry_points:number[]};
export type OpenFile = {path:string; source:string; report:Report|null};

export function Metrics({summary:s}:{summary:Summary}) {
  const total=s.functions+s.classes+s.methods;
  return <section aria-label="Python analysis" className="mt-4 rounded-xl bg-slate-900 p-4">
    <p className="text-teal-200">{s.parsed} / {s.python_files} Python files parsed · {s.errors} errors</p>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
      {[["Functions",s.functions],["Methods",s.methods],["Classes",s.classes],["Imports",s.imports]].map(([label,n])=>
        <div key={label}><strong className="text-2xl">{n}</strong><div className="text-slate-300">{label}</div></div>)}
    </div>
    <p className="mt-3 text-sm text-slate-300">{total ? s.documented+" of "+total+" definitions documented" : "No definitions"} · Highest decision score {s.peak_complexity || "—"}</p>
  </section>;
}

function signature(d:Definition) {
  const types=d.type_parameters.length ? "["+d.type_parameters.join(", ")+"]" : "";
  const bases=[...(d.bases || []), ...(d.keywords || [])];
  const prefix=d.kind==="class" ? "class " : d.is_async ? "async def " : "def ";
  return prefix+d.qualified+types+(d.kind==="class" ? (bases.length ? "("+bases.join(", ")+")" : "")
    : "("+d.parameters+")"+(d.returns ? " → "+d.returns : ""));
}

export function Structure({file,initial,onRange}:{file:OpenFile;initial?:Span;onRange?:(span:Span)=>void}) {
  const r=file.report;
  const [range,select]=useState<Span>();
  const source=useRef<HTMLPreElement>(null);
  useEffect(()=>{if(initial) jump(initial,false); else select(undefined);},[initial]);
  function jump(span:Span,record=true) {
    if(record) onRange?.(span);
    select(span);
    source.current?.children[span.start-1]?.scrollIntoView({block:"nearest"});
  }
  const link="block text-left text-teal-200 hover:underline break-all w-full py-1";
  const lines=file.source.replace(/\r\n?/g,"\n").replace(/\n$/,"").split("\n");
  return <section className="min-w-0">
    <h3 className="break-all font-mono text-emerald-300 mb-3">{file.path}</h3>
    {r?.status==="error" && <div role="alert" className="text-rose-300">Analysis error · {r.message}
      {r.line && <button className={link} onClick={()=>jump({start:r.line!,end:r.line!})}>Line {r.line}, column {r.column}</button>}</div>}
    {r?.status==="ok" && <div className="mb-4">
      {r.docstring && <p className="whitespace-pre-wrap break-words mb-3">{r.docstring}</p>}
      {r.entry_points.map(n=><button className={link} key={n} onClick={()=>jump({start:n,end:n})}>Main guard · L{n}</button>)}
      <details><summary>Imports ({r.imports.length})</summary>
        {r.imports.map((x,i)=><button key={i} className={link} onClick={()=>jump(x)}>
          {x.module && "from "+x.module+" "}import {x.name}{x.alias && " as "+x.alias} · L{x.start} · {x.scope || "module"}
        </button>)}
      </details>
      <details open><summary>Definitions ({r.symbols.length})</summary>
        <div className="max-h-64 overflow-auto">
          {r.symbols.map((d,i)=><div key={i} className="py-2 border-b border-slate-700 text-sm">
            <div className="text-slate-400">{d.kind} · L{d.start}–{d.end}{d.complexity && " · Decision score "+d.complexity}</div>
            {d.decorators.map((x,j)=><div className="break-all text-emerald-300" key={j}>@{x}</div>)}
            <button className={link+" font-mono"} onClick={()=>jump(d)}>{signature(d)}</button>
            {d.docstring && <details><summary>Docstring</summary><p className="whitespace-pre-wrap break-words">{d.docstring}</p></details>}
          </div>)}
        </div>
      </details>
    </div>}
    <pre data-source-pane ref={source} className="max-h-80 overflow-auto text-xs leading-6 bg-slate-950 rounded-lg">
      {file.source ? lines.map((line,i)=><span key={i} id={range?.start===i+1?"localSelection":undefined} className={"block px-2 "+(range && i+1>=range.start && i+1<=range.end ? "bg-teal-900" : "")}>
        <span aria-hidden="true" className="inline-block w-12 select-none text-slate-400">{i+1}</span>{line}
      </span>) : "(Empty file)"}
    </pre>
  </section>;
}
