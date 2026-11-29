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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

  /* --- Terminal mechanics -------------------------------------------------
     History, Tab completion and Ctrl+C are the guest shell's, not React's:
     xterm forwards the raw bytes and BusyBox ash does the editing. These
     checks type into the visible terminal exactly like a learner, so a
     regression here means the terminal stopped feeling like a terminal.

     Counting, not just waiting: the console holds both the echo of what was
     typed and the output it produced, so "vmcheck-history" appears twice per
     run of `echo vmcheck-history` — once as echo, once as output. */
  const count = (needle: string) => consoleText.split(needle).length - 1;
  /* Lines that are exactly the command's output, as opposed to the echo of
     what was typed or the line editor redrawing a recalled line at the
     prompt — those contain the command, not just its output. */
  const outputLines = (needle: string) =>
    consoleText.split("\n").filter((line) => line.trim() === needle).length;
  let mark = 0;
  const waitFor = async (needle: string, timeoutMs = 15000, from = 0): Promise<boolean> => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (consoleText.indexOf(needle, from) >= 0) return true;
      await sleep(100);
    }
    return false;
  };
  const type = async (needle: string, input: string, timeoutMs = 15000): Promise<boolean> => {
    const mark = consoleText.length;
    vm.write(input);
    return waitFor(needle, timeoutMs, mark);
  };

  expect("echo runs on the visible terminal", await type("vmcheck-history", "echo vmcheck-history\n"), "");
  expect("history is recalled once per run", count("vmcheck-history") === 2, `saw ${count("vmcheck-history")}`);
  mark = consoleText.length;
  vm.write("\x1b[A\n");
  expect(
    "ArrowUp recalls the previous command and re-runs it",
    (await waitFor("vmcheck-history", 15000, mark)) && count("vmcheck-history") >= 4,
    `saw ${count("vmcheck-history")}`,
  );

  expect("echo runs for the ArrowDown check", await type("vmcheck-down", "echo vmcheck-down\n"), "");
  vm.write("\x1b[A\x1b[B");
  await sleep(400);
  expect("ArrowDown returns to the blank line, not a re-run", await type("vmcheck-after-down", "echo vmcheck-after-down\n"), "");
  expect(
    "the recalled line was not executed twice",
    outputLines("vmcheck-down") === 1,
    `saw ${outputLines("vmcheck-down")} output lines`,
  );

  mark = consoleText.length;
  vm.write("gre");
  await sleep(600);
  vm.write("\t");
  expect("Tab completes a command name", await waitFor("grep", 10000, mark), "");
  vm.write("\x03");
  await sleep(400);

  mark = consoleText.length;
  vm.write("ls /et");
  await sleep(600);
  vm.write("\t");
  expect("Tab completes a path", await waitFor("/etc/", 10000, mark), "");
  vm.write("\x03");
  await sleep(400);

  vm.write("echo never-ran-this");
  await sleep(600);
  vm.write("\x03");
  await sleep(600);
  expect("Ctrl+C abandons the line", await type("after-ctrl-c", "echo after-ctrl-c\n"), "");
  expect("the abandoned line never ran", count("never-ran-this") === 1, `saw ${count("never-ran-this")}`);

  vm.write("sleep 20\n");
  await sleep(1200);
  vm.write("\x03");
  await sleep(300);
  /* Eight seconds, not twenty: if SIGINT did not land, the sleep is still
     running and this times out instead of passing late. */
  expect("Ctrl+C interrupts a running command", await type("interrupt-ok", "echo interrupt-ok\n", 8000), "");

  /* --- Command coverage ----------------------------------------------------
     The basics the lessons lean on, including the flag variants learners
     actually type. The guest is BusyBox ash, so its errors read
     `sh: foo: not found` rather than bash's `bash: foo: command not found` —
     real errors from the real shell, not a simulation of bash's. */
  const probe = async (label: string, script: string, want: (r: { out: string; code: number }) => boolean) => {
    const r = await vm.run(script);
    expect(label, want(r), `out=${JSON.stringify(r.out.slice(0, 200))} code=${r.code}`);
  };
  await probe("help is a shell builtin", "help", (r) => r.code === 0 && r.out.includes("Built-in commands"));
  await probe("clear works", "clear; echo cleared", (r) => r.out.includes("cleared"));
  await probe(
    "ls -la and ls -al agree",
    "ls -la /etc > /root/a.txt; ls -al /etc > /root/b.txt; cmp /root/a.txt /root/b.txt",
    (r) => r.code === 0,
  );
  await probe(
    "rm -r and rm -rf both work",
    "mkdir -p /tmp/rr/a /tmp/rf/a; rm -r /tmp/rr; rm -rf /tmp/rf; test ! -e /tmp/rr && test ! -e /tmp/rf",
    (r) => r.code === 0,
  );
  await probe(
    "chmod is visible in ls -l (no stat in BusyBox)",
    "touch /tmp/vmcheck-mode; chmod 600 /tmp/vmcheck-mode; ls -l /tmp/vmcheck-mode | grep -q '^-rw-------'",
    (r) => r.code === 0,
  );
  await probe(
    "chown is visible in ls -n",
    "touch /tmp/vmcheck-own; chown root:root /tmp/vmcheck-own; ls -n /tmp/vmcheck-own | awk '{print $3, $4}' | grep -q '^0 0$'",
    (r) => r.code === 0,
  );
  await probe("useradd is absent, by design (no shadow-utils)", "command -v useradd", (r) => r.code !== 0);
  await probe("ps lists init as PID 1", "ps", (r) => r.code === 0 && r.out.includes("init"));
  await probe("df -h reports filesystems", "df -h", (r) => r.code === 0 && r.out.includes("Filesystem"));
  await probe("env carries HOME", "env", (r) => /HOME=\/root/.test(r.out));
  await probe("id and whoami agree", "test \"$(id -u)\" = 0 && test \"$(whoami)\" = root", (r) => r.code === 0);
  await probe(
    "unknown command errors like a real shell",
    "nosuchcmd123",
    (r) => r.code !== 0 && /not found/.test(r.out),
  );
  await probe("missing file errors", "cat /nope-nope-nope", (r) => r.code !== 0 && /No such file/.test(r.out));
  await probe(
    "permission denied is real, for a non-root user",
    "touch /tmp/vmcheck-noperm; chmod 000 /tmp/vmcheck-noperm; su nobody -s /bin/sh -c 'cat /tmp/vmcheck-noperm' 2>&1",
    (r) => /Permission denied/.test(r.out),
  );
  await probe("command -v finds grep and awk", "command -v grep; command -v awk", (r) =>
    r.out.includes("/bin/grep") && r.out.includes("/usr/bin/awk"),
  );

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
