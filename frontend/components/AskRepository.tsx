"use client";

import {useEffect, useRef, useState, type FormEvent} from "react";

type Source = {id:number; path:string; position:number; start:number; end:number; content:string};
type Answer = {status:"answered"|"insufficient"; answer:string; sources:Source[]};
type Props = {id:string; busy:boolean; open:(index:number,path:string,span:Source)=>void};

export function AskRepository({id,busy,open}:Props) {
  const [answer,setAnswer] = useState<Answer>();
  const [question,setQuestion] = useState("");
  const [progress,setProgress] = useState("");
  const [error,setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(()=>()=>active.current?.abort(),[]);

  async function ask(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query=String(new FormData(event.currentTarget).get("query")).trim();
    if (!query || progress) return;
    const controller=new AbortController();
    active.current=controller;
    setQuestion(query);
    setAnswer(undefined);
    setError("");
    setProgress("Finding evidence and generating locally…");
    try {
      while (!controller.signal.aborted) {
        const response=await fetch("/api/v1/analysis/"+id+"/ask",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({query}),signal:controller.signal
        });
        if (!response.ok) {
          const problem=await response.json().catch(()=>null);
          throw new Error(typeof problem?.detail==="string" ? problem.detail : "Request failed. Check the local API and retry.");
        }
        const data=await response.json();
        if (data.status==="indexing") {
          setProgress("Indexing "+(data.total-data.remaining)+" / "+data.total+" · then generating locally…");
          continue;
        }
        setAnswer(data);
        break;
      }
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Answer unavailable.");
    } finally { setProgress(""); }
  }

  return <section aria-label="Ask this repository" className="my-5 p-5 rounded-xl border border-violet-700 bg-slate-900">
    <h2 className="font-semibold">Ask this repository <small className="text-teal-300"> · Local Qwen2.5-Coder</small></h2>
    <p className="text-sm text-slate-400">Each question uses this snapshot only. Check the cited lines before relying on an answer.</p>
    <form onSubmit={ask} className="flex gap-3 my-4 flex-wrap">
      <input name="query" aria-label="Repository question" placeholder="How does describe parse Python code?"
        required maxLength={500} disabled={!!progress} className="flex-1 min-w-0 rounded-lg p-3 bg-slate-950"/>
      <button disabled={!!progress} className="rounded-lg bg-violet-700 px-5 disabled:opacity-50">Ask</button>
    </form>
    <div role="status" className="text-sm text-teal-300">{progress}</div>
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    {answer && <article className="space-y-3">
      <strong className="break-words">{question}</strong>
      <p className="whitespace-pre-wrap break-words">{answer.answer}</p>
      {answer.sources.map(s=><div key={s.id} className="rounded-lg bg-slate-950 p-3">
        <button disabled={busy} className="text-left text-teal-300 break-all hover:underline"
          onClick={()=>open(s.position,s.path,s)}>[{s.id}] {s.path} · L{s.start}–{s.end}</button>
        <details><summary className="text-sm text-slate-400 cursor-pointer">View evidence</summary>
          <pre className="overflow-auto max-h-56 text-xs py-2">{s.content}</pre>
        </details>
      </div>)}
    </article>}
  </section>;
}
