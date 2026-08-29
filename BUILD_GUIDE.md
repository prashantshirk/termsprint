# TermSprint — How the game is built

## What is working now

TermSprint boots a real 32-bit Linux in the browser with [v86](https://github.com/copy/v86)
and teaches the shell in it. Every command the guest ships with works, including
the ones no simulator would have: `find`, `less`, `vi`, `tar`, `ps`. A learner who
wanders off the lesson is exploring a real machine rather than hitting
`command not found`.

Nothing runs on the real computer. The guest is an emulated CPU with its own
kernel and its own disk, sandboxed by the browser, with no network. `rm -rf /`
inside it costs a page reload.

Lessons are graded on the state of the guest, never on what was typed. That is
the point of the whole arrangement: `test -d ~/lab` cannot tell whether the
learner used `mkdir lab`, an absolute path, or `install -d`, and it should not
care.

## Content shape

`client/src/game/content/` holds one module per chapter. A `Lesson` carries the
teaching, not just the task:

| Field | Purpose |
| --- | --- |
| `concept` | Two to four sentences of plain language, before anything is asked. Jargon gets defined where it first appears. |
| `newCommands` | `{ name, gloss }` — a one-line gloss per command the lesson introduces. |
| `task` | The goal as an outcome, never a list of commands to copy. |
| `hints` | Three tiers: nudge, concept, near-answer. Each costs 15%. |
| `setup` | Shell script seeded into the guest before the run, so a lesson can start from a realistic mess. |
| `checks` | `{ label, script }` run in the guest, or `{ label, seen }` matched against the transcript. Labels are learner-facing and render as a live checklist. |
| `debrief` | Shown on success: why this mattered. |
| `timeBudget` | `null` for the beginner chapters. A countdown on top of "I have never opened a terminal" teaches panic, not Linux. |

Two things the old shape had and this one deliberately drops: a `steps` array
(it printed the answers for free) and a single `hint` (one flat penalty for the
whole ladder).

## Writing a lesson

1. Add the object to its chapter module, in reading order — array order *is*
   lesson order, so there is no second source of truth to desynchronise.
2. Add a worked solution to `content/solutions.ts`, as the lines a learner would
   type. `pnpm lesson:sweep` types them into the real guest and requires every
   check to go green, so a lesson cannot ship unsolvable.
3. Keep check scripts read-only (`test`, `grep -q`, `wc -l`, `cmp`). They run
   every time output settles; one that writes would grade its own side effects.
   The content lint fails the build on a mutating check.
4. Never check the working directory. A shell's cwd is invisible from outside it,
   and standing somewhere was never the objective.
5. Prefer the property that matters over incidental detail: `stat -c %a` over
   parsing `ls -l`, `grep -qx` over comparing whole files, `id -nG` over diffing
   `/etc/group`. Valid unexpected routes must pass.

## Scoring

Timed lessons: `base = 100 × multiplier` (1 / 1.5 / 2.5 for easy / medium /
hard), scaled by remaining time, minus 15% per hint, plus a 25-point bonus for a
fast hintless finish. Untimed lessons score the base with the same hint penalty
and no speed component. See `game/scoring.ts`.

Progress lives in `localStorage` until there is an account to attach it to; the
login wall is gone, so lesson one loads for a first-time visitor with no signup.

Score submission is still the weak point: `POST /api/leaderboard/record` accepts
a client-supplied score. The fix is for the client to send `{ lessonId,
durationSeconds, hintsUsed }` and a server-issued run token, and for the server
to compute the score itself. Never accept a client-provided score without
checking the run.

## Local development

```bash
pnpm install
pnpm dev              # port 3000
pnpm check            # tsc
pnpm test             # content lint + scoring
pnpm vm:check         # the engine, in the real VM
pnpm lesson:sweep     # every lesson, solved in the real VM
pnpm build && pnpm browser:smoke   # the built app, in real Chrome
```

VM assets (`client/public/vm/`) are multi-megabyte binaries: gitignored, and
fetched from pinned upstream URLs by `scripts/fetch-vm-assets.mjs`, which `build`
runs first. `vercel.json` serves them with a one-year immutable cache — they
never change under a given name, and without it every learner re-downloads ~12MB
per visit — and pins two content types: `v86.wasm` must be `application/wasm` or
streaming compilation refuses it, and `libv86.mjs` is loaded by a runtime
`import()` so it needs a JS module type. Note that `vercel.json` rejects unknown
keys, `"//"` comments included, which is why those reasons live here.
