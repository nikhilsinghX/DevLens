// One process, one QuickJS/Wasm runtime, no reusable guest state.
"use strict";
const fs = require("node:fs");
const { getQuickJS } = require("quickjs-emscripten");

async function run() {
  const { entry, modules } = JSON.parse(fs.readFileSync(0, "utf8"));
  const files = new Map(modules);
  const wasm = await getQuickJS();
  const runtime = wasm.newRuntime();
  runtime.setMemoryLimit(8 * 1024 * 1024);
  runtime.setMaxStackSize(256 * 1024);
  let denied = false,
    interrupted = false,
    ticks = 0;
  const deadline = performance.now() + 1000;
  runtime.setInterruptHandler(() => {
    interrupted ||= ++ticks > 2000 || performance.now() >= deadline;
    return interrupted;
  });
  function reject() {
    denied = true;
    return { error: new Error("Unavailable module") };
  }
  // Names are virtual keys only. Never pass them to Node's resolver or fs.
  runtime.setModuleLoader(
    (name) => (files.has(name) ? files.get(name) : reject()),
    (base, spec) => {
      if (!files.has(base) || spec.length > 512 || !/^\.{1,2}\//.test(spec))
        return reject();
      const parts = base.split("/").slice(0, -1);
      for (const part of spec.split("/")) {
        if (part === ".") continue;
        if (part === "..") {
          if (!parts.length) return reject();
          parts.pop();
        } else parts.push(part);
      }
      const name = parts.join("/");
      return files.has(name) ? name : reject();
    },
  );
  const vm = runtime.newContext();
  // Keep the entire logger inside the guest. Return only bounded text.
  const read = vm.evalCode(
    "(function(){" +
      "let text=''; const slice=Function.prototype.call.bind(String.prototype.slice);" +
      "const log=(...xs)=>{ if(text.length<4096) text=slice(text+xs.join(' ')+'\\n',0,4096); };" +
      "globalThis.console=Object.freeze({log,warn:log,error:log}); return ()=>text;})()",
  );
  if (read.error) throw Error("bootstrap");
  const result = vm.evalCode(files.get(entry), entry, { type: "module" });
  let failed = Boolean(result.error);
  if (!failed) {
    let remaining = 1024;
    while (runtime.hasPendingJob() && !interrupted) {
      if (--remaining < 0) {
        interrupted = true;
        break;
      }
      const jobs = runtime.executePendingJobs(1);
      if (jobs.error) {
        failed = true;
        break;
      }
      if (performance.now() >= deadline) interrupted = true;
    }
    if (!failed && !interrupted)
      failed = vm.getPromiseState(result.value).type !== "fulfilled";
  }
  if (interrupted) return { status: "limit" };
  if (denied) return { status: "blocked" };
  if (failed) return { status: "failed" };
  const logs = vm.callFunction(read.value, vm.undefined);
  if (logs.error) return { status: "failed" };
  return {
    status: "completed",
    output: vm.getString(logs.value).slice(0, 4096),
  };
}

// The supervisor reaps this process even when the guest exhausts its budget.
run()
  .then((result) => fs.writeFileSync(1, JSON.stringify(result)))
  .catch(() => {
    process.exitCode = 1;
  });
