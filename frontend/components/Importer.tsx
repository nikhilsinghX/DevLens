"use client";

import { useState, type FormEvent } from "react";

import DependencyGraph from "./DependencyGraph";
import { History } from "./History";
import { AskRepository } from "./AskRepository";
import { VectorSearch } from "./VectorSearch";
import { ChunkExplorer } from './ChunkExplorer';
import { Metrics, Structure, type OpenFile, type Summary } from "./Structure";
type Run = {
  summary?:Summary;
  analysis_id: string;
  repository: string;
  status: string;
  branch?: string;
  commit?: string;
  total?: number;
  selected?: number;
  processed: number;
  error?: string;
  files: {id:number; path:string; lines:number; bytes:number; analysis?:string}[];
  skipped: {path:string; reason:string}[];
};

async function request(path:string, options?:RequestInit) {
  const response = await fetch("/api/v1/" + path, {cache:"no-store", ...options});
  const data = await response.json();
  if (!response.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : "Use https://github.com/owner/repository");
  }
  return data;
}

export default function Importer() {
  const [run, setRun] = useState<Run>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<OpenFile & {id:number;span?:{start:number; end:number}}>();

  const [version,setVersion] = useState(0);

  async function reopen(id:string) {
    setBusy(true);
    setError("");
    setFile(undefined);
    setRun(undefined);
    try {
      setRun(await request("analysis/"+id+"/status"));
    } catch {
      setError("Unable to reopen snapshot. Check PostgreSQL and refresh history.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = new FormData(event.currentTarget).get("url");
    setBusy(true);
    setRun(undefined);
    setFile(undefined);
    setError("");
    try {
      const job = await request("repositories", {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({url})
      });
      for (;;) {
        const next:Run = await request("analysis/" + job.analysis_id + "/status");
        setRun(next);
        if (next.status === "ready" || next.status === "failed") { setVersion(v=>v+1); break; }
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (e) {
      setError(e instanceof Error && !(e instanceof SyntaxError) ? e.message : "Check that the API is running on port 8000.");
    } finally {
      setBusy(false);
    }
  }

  async function open(id:number, path:string, span?:{start:number;end:number}) {
    if (!run) return;
    setBusy(true);
    setError("");
    try {
      const data = await request("analysis/" + run.analysis_id + "/files/" + id + "?structure=true");
      setFile({id,path,source:data.source,report:data.report,span});
    } catch {
      setError("Could not load this file. Import the repository again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="my-10">
    <p className="text-xs tracking-widest text-violet-300">PUBLIC GITHUB REPOSITORY</p>
    <h1 className="text-3xl font-semibold mt-2">Explore a repository</h1>
    <form onSubmit={submit} className="flex flex-wrap gap-3 my-4">
      <input name="url" aria-label="GitHub repository URL" type="url" required maxLength={256}
        defaultValue="https://github.com/nikhilsinghX/DevLens"
        className="min-w-0 grow rounded-lg border border-slate-700 bg-slate-900 p-3"/>
      <button disabled={busy} className="bg-violet-600 rounded-lg px-5 py-3 disabled:opacity-50">Import repository →</button>
    </form>
    <p className="text-sm text-slate-400">Python, Markdown, TXT and TOML · Up to 200 files and 5 MB · Saved in local PostgreSQL</p>
    <History key={version} active={run?.analysis_id} busy={busy} reopen={reopen}/>
    <div aria-live="polite" className="my-4 text-teal-200">
      {run ? [run.status, run.repository, run.branch, run.commit?.slice(0,8)].filter(Boolean).join(" · ") : busy && "Submitting…"}
      {run?.status==="analyzing" && run.summary && <div>{run.summary.parsed+run.summary.errors} / {run.summary.python_files} Python files checked</div>}
      {run?.status==="downloading" && <div>{run.processed} / {run.selected} files checked</div>}
    </div>
    {(error || run?.error) && <p role="alert" className="text-rose-300">{error || run?.error}</p>}
    {run?.status==="ready" && <>
      <h2 className="font-semibold">{run.total} entries · {run.files.length} imported · {run.skipped.length} skipped</h2>
      {run.summary && <Metrics summary={run.summary} />}
      <AskRepository key={"ask:"+run.analysis_id} id={run.analysis_id} busy={busy} open={open}/>
      <VectorSearch key={"search:"+run.analysis_id} id={run.analysis_id} busy={busy} open={open}/>
      <DependencyGraph key={run.analysis_id} id={run.analysis_id} busy={busy} open={open} />
      <div className="grid md:grid-cols-[2fr_3fr] my-4 border border-slate-700 rounded-xl overflow-hidden">
        <div className="bg-slate-900 max-h-96 overflow-auto">
          {run.files.length===0 && <p className="p-4">No eligible files.</p>}
          {run.files.map(x=><button disabled={busy} key={x.id} onClick={()=>open(x.id,x.path)}
            className="block text-left w-full p-3 break-all hover:bg-slate-800 aria-pressed:bg-violet-950"
            aria-pressed={file?.path===x.path}>{x.path}<small className="block text-slate-400">{x.lines} lines · {x.bytes} bytes{x.analysis==="error" && " · Analysis error"}</small></button>)}
        </div>
        <div className="p-4 min-w-0">
          {file ? <><ChunkExplorer key={run.analysis_id+":"+file.id} run={run.analysis_id} index={file.id} highlight={span=>setFile({...file,span})}/><Structure key={file.path} file={file} initial={file.span} /></> : "Choose a file to read its source."}
        </div>
      </div>
      <details><summary>Skipped entries ({run.skipped.length})</summary>
        <ul className="max-h-60 overflow-auto">{run.skipped.map(x=><li key={x.path} className="break-all py-1">{x.path} · {x.reason}</li>)}</ul>
      </details>
    </>}
  </section>;
}
