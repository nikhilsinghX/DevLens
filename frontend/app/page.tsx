import Importer from "../components/Importer";
import { Structure, type OpenFile } from "../components/Structure";
import { ScanSearch } from "lucide-react";

export const dynamic = "force-dynamic";
type Sample = Omit<OpenFile, "path"> & { lines:number; functions:string[]; classes:number};

async function loadSample(): Promise<Sample | null> {
  try {
    const response = await fetch("http://127.0.0.1:8000/api/v1/sample", {
      cache: "no-store", signal: AbortSignal.timeout(3000)
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const sample = await loadSample();
  return <main className="max-w-4xl mx-auto px-6 py-10">
    <header className="flex items-center gap-3 border-b border-slate-800 pb-6">
      <ScanSearch className="text-violet-400"/><strong className="text-xl">DevLens</strong>
      <span className="ml-auto text-sm text-teal-300">{sample ? "● API connected" : "API unavailable"}</span>
    </header><Importer />
    <p className="mt-12 mb-2 tracking-widest text-xs text-violet-300">LOCAL WORKSPACE / PYTHON</p>
    <h2 className="text-4xl font-semibold tracking-tight">Sample analysis</h2>
    {!sample ? <p className="mt-6">Start FastAPI on port 8000, then reload this page.</p> :
      <section>
        <div className="grid grid-cols-3 gap-3 my-7">
          {[["Lines",sample.lines],["Functions",sample.functions.length],["Classes",sample.classes]].map(([label,value])=>
            <div key={label} className="rounded-xl border border-slate-800 bg-slate-900 p-3">
              <div className="text-slate-400 text-sm">{label}</div><strong className="text-2xl">{value}</strong>
            </div>)}
        </div>
        <div className="rounded-xl border border-slate-800 p-4">
          <Structure file={{...sample, path:"features.py"}} />
        </div>
        <p className="mt-5 text-slate-300">Functions found · {sample.functions.join(", ")}</p>
      </section>}
  </main>;
}
