"use client";

import { useEffect, useState } from "react";
import { Background, Controls, MarkerType, Position, ReactFlow } from "@xyflow/react";

type Module = {
  id:number; path:string; parse_error:boolean; layer:number;
  in_degree:number; out_degree:number; pagerank:number;
  bfs:number[]; dfs:number[]; impact:number[];
};
type Evidence = {
  module:string|null; name:string; alias:string|null; scope:string;
  start:number; end:number;
};
type Link = {source:number; target:number; evidence:Evidence[]};
type Graph = {
  nodes:Module[]; edges:Link[]; cycles:number[][];
  unmatched:{source:number; reason:string; record:Evidence}[];
};
type Props = {
  id:string; busy:boolean;
  open:(id:number,path:string,span?:{start:number;end:number})=>void;
};

function declaration(r:Evidence) {
  return (r.module ? "from "+r.module+" " : "")+"import "+r.name+(r.alias ? " as "+r.alias : "");
}

export default function DependencyGraph({id,open,busy}:Props) {
  const [data,setData]=useState<Graph>();
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  const [selected,select]=useState<number>();
  const [mode,setMode]=useState<"all"|"focus"|"linked">("linked");
  const [walk,setWalk]=useState<"bfs"|"dfs"|"impact">("bfs");
  useEffect(()=>{
    const controller=new AbortController();
    setError(false);
    fetch("/api/v1/analysis/"+id+"/graph",{signal:controller.signal,cache:"no-store"})
      .then(response=>{if(!response.ok) throw Error(); return response.json();})
      .then(graph=>{if(!controller.signal.aborted) setData(graph);})
      .catch(()=>{if(!controller.signal.aborted)setError(true);});
    return ()=>controller.abort();
  },[id,retry]);

  if(error) return <button className="my-4 text-rose-300" onClick={()=>setRetry(retry+1)}>Graph unavailable · Retry</button>;
  if(!data) return <p role="status">Mapping dependencies…</p>;
  if(!data.nodes.length) return <p className="py-4">No Python files in this snapshot.</p>;

  const ranking=[...data.nodes].sort((a,b)=>b.pagerank-a.pagerank || a.path.localeCompare(b.path));
  const lookup=new Map(data.nodes.map(n=>[n.id,n]));
  const current=lookup.get(selected ?? -1) ?? ranking[0];
  const related=data.edges.filter(e=>e.source===current.id || e.target===current.id);
  const near=new Set([current.id,...related.flatMap(e=>[e.source,e.target])]);
  const cycle=data.cycles.find(c=>c.includes(current.id));
  const visible=data.nodes.filter(n=>mode==="all" || (mode==="focus" ? near.has(n.id) : n.in_degree+n.out_degree>0 || n===current));
  const shown=new Set(visible.map(n=>n.id));
  const outgoing=new Set(related.filter(e=>e.source===current.id).map(e=>e.target));
  const layer=(n:Module)=>mode!=="focus" ? n.layer : n===current ? 1 : outgoing.has(n.id) ? 2 : 0;
  const layers=[...new Set(visible.map(layer))].sort((a,b)=>a-b);
  const nodes=visible.map(n=>{
    const column=visible.filter(x=>layer(x)===layer(n));
    const cyclic=data.cycles.some(c=>c.includes(n.id));
    return {
      id:String(n.id), position:{x:layers.indexOf(layer(n))*253,y:(column.indexOf(n)-(column.length-1)/2)*100},
      sourcePosition:Position.Right,targetPosition:Position.Left,
      data:{label:<div title={n.path} className="text-left text-sm">
        <div className="truncate text-xs text-slate-300">{n.path.split("/").slice(0,-1).join("/") || "root"}</div>
        <div className="truncate font-mono">{n.path.split("/").pop()}</div>
        {cyclic && <span>↻ Cycle </span>}{n.parse_error && <span>Parse error</span>}
      </div>},
      style:{width:195,background:n===current?"#742a2a":"#2c1e1e",color:"#eff6ff",borderRadius:10,
        border:"2px solid "+(cyclic?"#fbbf24":n===current?"#e8c1c1":"#475569")}
    };
  });
  const edges=(mode==="focus"?related:data.edges).filter(e=>shown.has(e.source)&&shown.has(e.target)).map(e=>{
    const cyclic=data.cycles.some(c=>c.includes(e.source)&&c.includes(e.target));
    const color=cyclic?"#fbbf24":related.includes(e)?"#5eead4":"#8296b1";
    return {id:e.source+"-"+e.target,source:String(e.source),target:String(e.target),
      style:{stroke:color,strokeWidth:related.includes(e)?2.5:1.5},
      markerEnd:{type:MarkerType.ArrowClosed,color},ariaLabel:"Import from "+lookup.get(e.source)?.path+" to "+lookup.get(e.target)?.path};
  });
  const missing=data.unmatched.filter(x=>x.source===current.id);
  const control="rounded-lg bg-slate-800 px-3 py-2 max-w-full text-sm";
  function jump(source:number,r:Evidence) {
    const file=lookup.get(source);
    if(file) open(source,file.path,{start:r.start,end:r.end});
  }
  return <section className="my-6 rounded-xl border border-slate-700 p-4" aria-label="Dependency graph">
    <div className="flex justify-between flex-wrap gap-3">
      <div><h2 className="text-xl font-semibold">Dependency graph</h2>
        <p className="text-sm text-slate-300">{data.nodes.length} files · {data.edges.length} internal links · {data.cycles.length} cycle groups</p></div>
      <select className={control} aria-label="Graph view" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>
        <option value="linked">Connected files</option><option value="focus">Direct neighbors</option><option value="all">All files</option>
      </select>
    </div>
    <p className="text-xs text-slate-400 my-3">Importer → dependency · {nodes.length} shown · Amber marks cycles · Select a node or arrow</p>
    <div className="h-96 bg-slate-950 rounded-lg overflow-hidden">
      <ReactFlow key={mode+":"+(mode==="focus"?current.id:"")+":"+nodes.map(n=>n.id).join("-")} nodes={nodes} edges={edges} fitView
        colorMode="dark" minZoom={0.03} maxZoom={2} fitViewOptions={{padding:0.12,maxZoom:1.25}}
        nodesDraggable={false} nodesConnectable={false} deleteKeyCode={null}
        onNodeClick={(_,n)=>select(Number(n.id))}
        onEdgeClick={(_,edge)=>{
          const e=data.edges.find(x=>String(x.source)===edge.source && String(x.target)===edge.target);
          if(e && !busy){select(e.source);jump(e.source,e.evidence[0]);}
        }}>
        <Background color="#593c3c"/><Controls showInteractive={false}/>
      </ReactFlow>
    </div>
    <label className="block text-slate-300 mt-4 text-sm">Module · ranked by PageRank
      <select className={control+" w-full mt-1"} value={current.id} onChange={e=>select(Number(e.target.value))}>
        {ranking.map(n=><option key={n.id} value={n.id}>{n.pagerank.toFixed(4)} · {n.path}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap items-center justify-between gap-2 my-3">
      <span>{current.in_degree} incoming · {current.out_degree} outgoing · {current.impact.length} potential dependents</span>
      <button disabled={busy} className="text-teal-200" onClick={()=>open(current.id,current.path,{start:1,end:1})}>Open source ↓</button>
    </div>
    {current.parse_error && <p className="text-rose-300">Parse error. Outgoing imports are unknown.</p>}
    {cycle && <p className="text-amber-300 break-all">Cycle group · {cycle.map(i=>lookup.get(i)?.path).join(", ")}</p>}
    <details open><summary>Direct links and import lines ({related.length})</summary>
      <div className="max-h-56 overflow-auto">
        {related.map(e=><div className="py-2 text-sm border-b border-slate-800 break-all" key={e.source+"-"+e.target}>
          <button className="text-emerald-300 text-left" onClick={()=>select(e.source===current.id?e.target:e.source)}>
            {lookup.get(e.source)?.path} → {lookup.get(e.target)?.path}
          </button>
          {e.evidence.map((r,i)=><button key={i} disabled={busy} onClick={()=>jump(e.source,r)}
            className="block text-left text-teal-200">L{r.start} · {declaration(r)} · {r.scope || "module"}</button>)}
        </div>)}
      </div>
    </details>
    <details className="mt-3"><summary>Other imports in this file ({missing.length})</summary>
      {missing.map(({record:r,reason},i)=><button key={i} disabled={busy} className="block text-sm break-all text-left text-teal-200 py-1"
        onClick={()=>jump(current.id,r)}>L{r.start} · {declaration(r)} · {reason}</button>)}
    </details>
    <div className="mt-4 flex gap-2 flex-wrap">
      {(["bfs","dfs","impact"] as const).map(k=><button key={k} aria-pressed={walk===k}
        className={control+" aria-pressed:bg-emerald-800"} onClick={()=>setWalk(k)}>
        {{bfs:"Breadth first",dfs:"Depth first",impact:"Potential impact"}[k]}</button>)}
    </div>
    <p className="text-xs mt-2 text-slate-400">{walk==="impact"?"Direct and indirect importers. Actual runtime impact can differ.":"Visit order from this module, excluding the starting file."}</p>
    <ol className="text-sm max-h-44 overflow-auto">
      {current[walk].length===0 && <li>None in this snapshot.</li>}
      {current[walk].map((i,n)=><li key={i}><button className="text-left text-emerald-300 break-all" onClick={()=>select(i)}>{n+1}. {lookup.get(i)?.path}</button></li>)}
    </ol>
  </section>;
}
