import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (process.env.LOCAL_WORKSPACE)
  throw Error("Acceptance targets the public edition");

function run(name, width) {
  console.log(name, width || "built-in viewport matrix");
  const env = { ...process.env };
  delete env.AUDIT_WIDTH;
  if (width) env.AUDIT_WIDTH = String(width);
  const result = spawnSync(process.execPath, [name + ".test.mjs"], {
    cwd: fileURLToPath(new URL(".", import.meta.url)),
    stdio: "inherit",
    env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw Error(name + " failed at " + (width || "built-in widths"));
}

// The broad journey covers reading, navigation and source inspection.
run("public");
run("accessibility");
run("demo");
for (const name of [
  "compatibility",
  "library",
  "search",
  "isolation",
  "recovery",
]) {
  run(name, ["library", "compatibility"].includes(name) ? 360 : 390);
  run(name, 1440);
}
console.log("Five-shark public acceptance passed");
