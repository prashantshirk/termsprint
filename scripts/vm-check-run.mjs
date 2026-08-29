/* Runs a v86 harness script and reports its verdict.

   The indirection exists for one reason: v86's teardown trips a libuv
   assertion during process exit on Node/Windows, which aborts with a crash code
   after every check has already run and passed. So the harness prints its
   verdict as a sentinel line and this wrapper trusts that instead of the exit
   code — while still failing loudly if no verdict was printed at all, so a
   genuine crash mid-run cannot pass as success.

   Usage: node scripts/vm-check-run.mjs [script.ts] [SENTINEL-PREFIX] */

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = process.argv[2] ?? "vm-check.ts";
const sentinel = process.argv[3] ?? "VM-CHECK";
const child = spawn("tsx", [path.join("scripts", script)], { cwd: root, shell: true });

let seen = "";
for (const stream of [child.stdout, child.stderr]) {
  stream.on("data", (chunk) => {
    seen += chunk.toString();
    process.stdout.write(chunk);
  });
}

child.on("exit", () => {
  if (seen.includes(`${sentinel}: PASS`)) process.exit(0);
  if (seen.includes(`${sentinel}: FAIL`)) process.exit(1);
  console.error(`\n${script} produced no verdict — it died before finishing.`);
  process.exit(1);
});
