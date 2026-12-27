"use client";

import { useEffect, useState } from "react";

type Snapshot = {
  analysis_id: string;
  repository: string;
  commit: string | null;
  status: string;
  created_at: string;
};

type Page = {items: Snapshot[]; more: boolean};

export function History({active, busy, reopen}: {
  active?: string;
  busy: boolean;
  reopen: (id:string) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState<Page>();
  const [error, setError] = useState(false);
  const size = 5;
  useEffect(() => {
    const controller = new AbortController();
    setPage(undefined);
    setError(false);
    fetch("/api/v1/repositories?limit="+size+"&offset="+offset, {
      cache:"no-store", signal:controller.signal,
    }).then(response => {
      if (!response.ok) throw Error();
      return response.json();
    }).then(data => {
      if (!controller.signal.aborted) setPage(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [offset, refresh]);

  return <section className="my-5 rounded-xl border border-slate-800 p-4" aria-label="Analysis history">
    <div className="flex justify-between gap-4">
      <h2 className="font-semibold">Analysis history</h2>
      <button className="text-teal-200" onClick={()=>{setOffset(0);setRefresh(x=>x+1)}}>Refresh</button>
    </div>
    {error ? <p role="alert" className="text-rose-300">History unavailable. Start PostgreSQL and FastAPI, then refresh.</p>
      : !page ? <p>Loading history…</p>
      : !page.items.length ? <p className="text-slate-400">No saved imports yet.</p>
      : page.items.map(item=><button key={item.analysis_id} disabled={busy}
          onClick={()=>reopen(item.analysis_id)} aria-pressed={item.analysis_id===active}
          className="flex flex-wrap w-full items-center justify-between gap-2 text-left p-3 mt-2 rounded-lg bg-slate-900 hover:bg-slate-800 aria-pressed:bg-emerald-950">
          <span className="break-all">{item.repository}<small className="block text-slate-300">
            {item.commit?.slice(0,8) || "No revision"} · {new Date(item.created_at).toLocaleString()}
          </small></span>
          <span className={item.status==="ready" ? "text-teal-200" : "text-rose-300"}>
            {item.status==="ready" ? "Open snapshot →" : "View failure →"}
          </span>
        </button>)}
    <div className="flex gap-4 text-emerald-300 mt-2">
      {offset>0 && <button onClick={()=>setOffset(offset-size)}>← Newer</button>}
      {page?.more && <button onClick={()=>setOffset(offset+size)}>Older →</button>}
    </div>
  </section>;
}
