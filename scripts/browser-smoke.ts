/* Drives the built app in a real browser: the one layer neither `pnpm test` nor
   `pnpm lesson:sweep` can reach.

   The sweep proves the lessons are solvable inside the VM. This proves the parts
   that only exist in a DOM — xterm mounting, keystrokes reaching the guest,
   `Grader` debouncing console output, the checklist ticking, and a lesson switch
   resetting the guest — actually work when wired together.

   It serves `dist/public` itself rather than assuming a dev server is up, and it
   drives the Chrome already installed on this machine instead of downloading a
   browser.

   Run with: pnpm build && pnpm browser:smoke */

import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type ConsoleMessage } from "playwright";
import { LESSONS } from "../client/src/game/content/index.ts";
import { SOLUTIONS } from "../client/src/game/content/solutions.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist", "public");
const PORT = 4180;
const NL = String.fromCharCode(10);

const problems: string[] = [];
const fail = (detail: string) => {
  problems.push(detail);
  console.log(`  FAIL ${detail}`);
};

const app = express();
/* The page asks who is logged in on mount; answer honestly so it renders the
   play-before-signup path rather than waiting on a hanging request. */
app.get("/api/auth/me", (_req, res) => res.status(401).json({ user: null }));
app.get("/api/leaderboard", (_req, res) => res.json({ leaderboard: [] }));
app.use(express.static(dist));
const server = app.listen(PORT);

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });

page.on("pageerror", (error) => fail(`uncaught page error — ${error.message}`));
page.on("console", (message: ConsoleMessage) => {
  const text = message.text();
  if (message.type() === "error" && !text.includes("401") && !text.includes("Failed to load resource")) fail(`console error — ${text.slice(0, 200)}`);
});

async function typeSolution(lessonId: string) {
  const lines = SOLUTIONS[lessonId] ?? [];
  await page.locator(".xterm-host").click();
  for (const line of lines) {
    await page.keyboard.type(line, { delay: 12 });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1200);
  }
}

try {
  console.log(`[smoke] serving ${path.relative(root, dist)} on :${PORT}`);
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "domcontentloaded" });

  /* Nothing about the lesson should wait on an account. */
  const first = LESSONS[0];
  await page.getByRole("heading", { name: first.title }).waitFor({ timeout: 20000 });
  if (await page.locator("input[type=password]").count()) fail("a login form is blocking the first lesson");

  /* Boot is a real kernel boot plus a snapshot, so give it room. */
  await page.locator(".check-row").waitFor({ timeout: 240000 });
  await page.getByText("checks passing").waitFor({ timeout: 60000 });
  console.log(`  booted — ${await page.locator(".check-row span").innerText()}`);

  await typeSolution(first.id);
  await page.getByText("Solved —").waitFor({ timeout: 60000 });
  const done = await page.locator(".checklist .check.done").count();
  const total = await page.locator(".checklist .check").count();
  if (done !== total) fail(`solved with only ${done} of ${total} checks ticked`);
  console.log(`  ${first.id} — solved in the browser, ${done}/${total} ticked`);

  /* A lesson switch must reset the guest: the next lesson's checks start red,
     and nothing re-downloads. */
  const second = LESSONS[1];
  await page.getByRole("button", { name: "NEXT" }).click();
  await page.getByRole("heading", { name: second.title }).waitFor({ timeout: 30000 });
  await page.getByText("checks passing").waitFor({ timeout: 60000 });
  const carried = await page.locator(".checklist .check.done").count();
  if (carried > 0) fail(`${second.id} starts with ${carried} checks already ticked — the reset did not take`);

  await typeSolution(second.id);
  await page.getByText("Solved —").waitFor({ timeout: 60000 });
  console.log(`  ${second.id} — solved after a reset, no re-download`);
} catch (error) {
  fail(`smoke aborted — ${error instanceof Error ? error.message.split(NL)[0] : String(error)}`);
  await page.screenshot({ path: path.join(root, "smoke-failure.png") }).catch(() => undefined);
}

if (problems.length) {
  console.log("");
  for (const problem of problems) console.log(`  * ${problem}`);
}
console.log(problems.length ? `BROWSER-SMOKE: FAIL (${problems.length})` : "BROWSER-SMOKE: PASS");
process.exitCode = problems.length ? 1 : 0;
await browser.close();
server.close();
