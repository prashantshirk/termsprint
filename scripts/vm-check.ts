/* Boots the real LinuxVM class under Node — v86 runs headless there — and
   checks every capability the lessons depend on. This drives the same code the
   browser runs rather than a second copy of the boot logic, so a green run here
   means the engine itself is good and only the DOM wiring is unverified.

   Run with: pnpm vm:check */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { LinuxVM } from "../client/src/game/linuxVm.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(root, "client", "public", "vm");

let failures = 0;
const ok = (label: string, detail = "") => console.log(`  ok   ${label}${detail ? ` — ${detail}` : ""}`);
const bad = (label: string, detail: string) => {
  failures++;
  console.log(`  FAIL ${label} — ${detail}`);
};
const expect = (label: string, condition: boolean, detail: string) => (condition ? ok(label) : bad(label, detail));

let consoleText = "";
let lastPhase = "";
const vm = new LinuxVM({
  // v86 reads these as filesystem paths under Node, where the browser passes URLs.
  baseUrl: `${assets}${path.sep}`,
  // The ES import, though, needs a real file:// URL.
  libUrl: `${pathToFileURL(path.join(assets, "libv86.mjs")).href}`,
  readAsset: async (name) => new Uint8Array(await readFile(path.join(assets, name))),
  onProgress: ({ phase }) => {
    if (phase !== lastPhase) console.log(`[vm] ${(lastPhase = phase)}`);
  },
});

vm.onData((chunk) => {
  consoleText += chunk;
});

const started = Date.now();
try {
  await vm.boot();
  ok("boot", `${((Date.now() - started) / 1000).toFixed(1)}s to a graded-ready guest`);

  const uname = await vm.run("uname -sm");
  expect("run() returns output", uname.out === "Linux i686", `got ${JSON.stringify(uname.out)}`);
  expect("run() returns exit 0 on success", uname.code === 0, `got ${uname.code}`);

  const missing = await vm.run("test -d /definitely-not-here");
  expect("a failed check reports non-zero", missing.code !== 0, `got ${missing.code}`);

  // The point of the whole redesign: grade the outcome, not the typed command.
  vm.write("mkdir -p ~/lab && echo 'disk pressure rising' > ~/lab/incident.log\n");
  let graded = { code: 1, out: "" };
  for (let i = 0; i < 40 && graded.code !== 0; i++) {
    graded = await vm.run("grep -qx 'disk pressure rising' ~/lab/incident.log");
  }
  expect("a check sees what the learner typed into the terminal", graded.code === 0, `still failing: ${graded.out}`);

  const multi = await vm.run("for n in 1 2 3\ndo echo \"line $n\"\ndone");
  expect("multi-line scripts survive the one-line wire", multi.out === "line 1\nline 2\nline 3", JSON.stringify(multi.out));

  expect("control traffic stays off the visible console", !consoleText.includes("<<<B "), "grading markers leaked into serial0");
  expect("the learner's own typing is echoed to the console", consoleText.includes("incident.log"), "serial0 saw nothing");

  await vm.resize(100, 30);
  const size = await vm.run("stty size < /dev/ttyS0");
  expect("resize reaches the guest", size.out.trim() === "30 100", `stty size said ${JSON.stringify(size.out)}`);

  const resetStart = Date.now();
  await vm.reset();
  const gone = await vm.run("test -e ~/lab/incident.log");
  expect("reset restores a clean slate", gone.code !== 0, "the learner's file survived the reset");
  const afterReset = await vm.run("echo alive");
  expect("the grading agent still answers after reset", afterReset.out === "alive", JSON.stringify(afterReset.out));
  ok("reset speed", `${((Date.now() - resetStart) / 1000).toFixed(1)}s, no network`);
} catch (err) {
  bad("boot", err instanceof Error ? err.message : String(err));
  console.log(`\nlast 600 chars of the console:\n${consoleText.slice(-600)}`);
}

console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
// The verdict goes out as a sentinel line because v86's teardown aborts the
// process on Node/Windows once every check has already run, overwriting the exit
// code. scripts/vm-check-run.mjs reads this instead.
console.log(failures ? "VM-CHECK: FAIL" : "VM-CHECK: PASS");
process.exitCode = failures ? 1 : 0;
await vm.halt();
