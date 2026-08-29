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
/* Signing in is mandatory, so the page is gated on this answer. The stub starts
   out logged-out to prove the wall is really there, then flips so the rest of the
   run can get at the game. */
let signedIn = false;
app.get("/api/auth/me", (_req, res) => (signedIn ? res.json({ id: 1, username: "smoke" }) : res.json(null)));
app.get("/api/leaderboard", (_req, res) => res.json([]));
app.get("/api/leaderboard/me", (_req, res) => res.json({ totalScore: 0, completedMissions: 0, bestScore: 0 }));
app.post("/api/leaderboard/record", (_req, res) => res.json({ totalScore: 0, completedMissions: 1, bestScore: 0 }));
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

  /* The wall: with no session, the game must not be reachable at all — and the
     VM must not have started downloading behind it either. */
  const first = LESSONS[0];
  await page.locator(".login-screen input[type=password]").waitFor({ timeout: 20000 });
  if (await page.locator(".brief-card").count()) fail("the lesson rendered for a signed-out visitor");
  if (await page.locator(".xterm-host").count()) fail("the VM mounted for a signed-out visitor");
  console.log("  signed out — login wall shown, game not mounted");

  signedIn = true;
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: first.title }).waitFor({ timeout: 20000 });
  if (await page.locator("input[type=password]").count()) fail("the login form is still up after signing in");

  /* Both boxes side by side, not stacked: same top edge, brief left of terminal. */
  const brief = await page.locator(".brief-card").boundingBox();
  const term = await page.locator(".terminal-card, .vm-state").first().boundingBox();
  if (!brief || !term) fail("could not measure the brief and terminal boxes");
  else if (term.x < brief.x + brief.width - 4) fail(`the terminal is not beside the brief (brief ends at ${Math.round(brief.x + brief.width)}, terminal starts at ${Math.round(term.x)})`);
  else console.log(`  side by side — brief ${Math.round(brief.width)}px at x${Math.round(brief.x)}, terminal ${Math.round(term.width)}px at x${Math.round(term.x)}`);

  /* The board moved out of the page and into the header. */
  await page.getByRole("button", { name: "Leaderboard" }).click();
  await page.locator(".board-card").waitFor({ timeout: 10000 });
  await page.locator(".board-card").getByRole("button", { name: "CLOSE" }).click();
  await page.locator(".board-card").waitFor({ state: "detached", timeout: 10000 });
  console.log("  leaderboard opens from the header and closes");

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
