/* Runs every lesson end to end against the real guest.

   Content is the part of this project that rots silently: a check that uses a
   command BusyBox does not ship, a setup with a typo, or a validator demanding
   something the briefing never mentioned all look fine in review and fail only
   when a learner hits them. This boots the same LinuxVM the browser uses and,
   for each lesson: resets, seeds the setup, confirms every check can run, then
   types the worked solution from `content/solutions.ts` into the visible
   terminal exactly as a learner would and requires every check to go green.

   That last step is the one that matters. It is the difference between "the
   check script executes" and "the lesson is solvable by the route we teach".

   Run with: pnpm lesson:sweep */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { LinuxVM } from "../client/src/game/linuxVm.ts";
import { LESSONS } from "../client/src/game/content/index.ts";
import { SOLUTIONS } from "../client/src/game/content/solutions.ts";
import { evaluateLesson, isComplete, stripAnsi } from "../client/src/game/grade.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assets = path.join(root, "client", "public", "vm");
const NL = String.fromCharCode(10);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let failures = 0;
const problems: string[] = [];
const fail = (detail: string) => {
  failures++;
  problems.push(detail);
  console.log(`  FAIL ${detail}`);
};

const BROKEN = /not found|syntax error|unknown option|unrecognized|Illegal|invalid option/i;
/* `grep -q x missing.txt` exits 2, not 1 — which is exactly the state a lesson
   starts in, so a missing-file complaint is expected rather than a broken check. */
const MISSING = /No such file or directory|Is a directory/i;

const vm = new LinuxVM({
  baseUrl: `${assets}${path.sep}`,
  libUrl: pathToFileURL(path.join(assets, "libv86.mjs")).href,
  readAsset: async (name) => new Uint8Array(await readFile(path.join(assets, name))),
});

/** Types a line and waits for the guest to stop printing, as a learner's pause would. */
async function typeLine(line: string, tail: () => string) {
  vm.write(line + NL);
  const deadline = Date.now() + 20000;
  let quietSince = Date.now();
  let last = tail();
  while (Date.now() < deadline) {
    await sleep(120);
    const now = tail();
    if (now !== last) {
      last = now;
      quietSince = Date.now();
    } else if (Date.now() - quietSince > 700) return;
  }
}

try {
  await vm.boot();
  console.log(`[vm] booted — sweeping ${LESSONS.length} lessons`);

  for (const lesson of LESSONS) {
    await vm.reset();
    if (lesson.setup) {
      const seeded = await vm.run(lesson.setup, 20000);
      if (seeded.code !== 0) fail(`${lesson.id}: setup exited ${seeded.code} — ${seeded.out.trim().slice(0, 160)}`);
      else if (BROKEN.test(seeded.out)) fail(`${lesson.id}: setup complained — ${seeded.out.trim().slice(0, 160)}`);
    }

    let passing = 0;
    for (const check of lesson.checks) {
      if (!("script" in check)) continue;
      const result = await vm.run(check.script, 15000);
      if (result.code > 1 && !MISSING.test(result.out)) fail(`${lesson.id} / ${check.label}: exit ${result.code} — ${result.out.trim().slice(0, 160)}`);
      else if (BROKEN.test(result.out)) fail(`${lesson.id} / ${check.label}: ${result.out.trim().slice(0, 160)}`);
      if (result.code === 0) passing++;
    }

    const scripted = lesson.checks.filter((check) => "script" in check).length;
    /* Every scripted check green before the learner has typed anything means the
       lesson grades something that was already true. */
    if (scripted > 0 && passing === scripted) fail(`${lesson.id}: all ${scripted} checks already pass at the start`);

    const solution = SOLUTIONS[lesson.id];
    if (!solution?.length) {
      fail(`${lesson.id}: no worked solution in content/solutions.ts`);
      continue;
    }

    let transcript = "";
    const unsubscribe = vm.onData((chunk) => {
      transcript += chunk;
    });
    try {
      for (const line of solution) await typeLine(line, () => transcript);
      /* Grading in the browser is debounced and retried as output settles; do the
         same here rather than judging the first pass. */
      let results = await evaluateLesson(vm, lesson, stripAnsi(transcript));
      for (let attempt = 0; attempt < 5 && !isComplete(results); attempt++) {
        await sleep(500);
        results = await evaluateLesson(vm, lesson, stripAnsi(transcript));
      }
      const stuck = results.filter((result) => !result.passed).map((result) => result.label);
      if (stuck.length) fail(`${lesson.id}: the worked solution does not satisfy — ${stuck.join("; ")}`);
      else console.log(`  ${lesson.id} — ${scripted} scripted checks, ${passing} already true, solution passes all ${results.length}`);
    } finally {
      unsubscribe();
    }
  }
} catch (error) {
  fail(`sweep aborted — ${error instanceof Error ? error.message : String(error)}`);
}

if (problems.length) {
  console.log("");
  for (const problem of problems) console.log(`  * ${problem}`);
}
console.log(failures ? `LESSON-SWEEP: FAIL (${failures})` : "LESSON-SWEEP: PASS");
process.exitCode = failures ? 1 : 0;
await vm.halt();
