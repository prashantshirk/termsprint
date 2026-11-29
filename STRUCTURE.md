# TermSprint Structure

## Runtime layers

A real 32-bit Linux runs in the browser under [v86](https://github.com/copy/v86);
there is no simulated shell any more.

`App.tsx` hosts the frame. `pages/Home.tsx` owns experience state and
presentation. Everything under `game/` is plain TypeScript with no React import,
so the rules can be exercised from Node — which is how `pnpm lesson:sweep` runs
the real VM headlessly.

| Module | Owns |
| --- | --- |
| `game/linuxVm.ts` | The v86 instance. Boot, snapshot, `reset()`, keystrokes in, output out, and a hidden control channel for grading. |
| `game/grade.ts` | Turning a lesson's checks into `CheckResult[]`: debounce, ANSI stripping, and pausing while a full-screen program owns the terminal. |
| `game/attempts.ts` | Counting what a lesson cost: lines submitted at the prompt and error lines the guest printed back. Feeds the accuracy part of the score; never looks at which command was typed. |
| `game/sounds.ts` | Synthesised Web Audio clicks, check blips, success and timeout tones. No audio files; mute persists in `localStorage`. |
| `game/content/` | One module per chapter, re-exported by `content/index.ts`. `content/solutions.ts` holds a worked solution per lesson for the sweep. |
| `game/scoring.ts` | Deterministic scoring for timed and untimed lessons. Time portion × accuracy factor (0.7–1) × hint penalty, plus a speed bonus and a streak bonus for consecutive clean solves. |
| `game/progress.ts` | Completed-lesson ids in `localStorage`, so play works before signup. Also the clean-solve streak. |
| `hooks/useVm.ts` | The one React-facing wrapper: boots a single VM per mount and reports phase, progress and failure. |
| `components/VmTerminal.tsx` | xterm.js, the mobile key bar, and resize forwarding. |

## Two channels into the guest

`serial0` is the terminal the learner sees; VM output is written straight to
xterm and never passes through React state, because a real shell emits bytes far
faster than a render loop should run. `uart1` (`/dev/ttyS1`) carries grading: a
small agent script inside the guest executes what arrives and frames its reply,
so checks are invisible and cannot collide with what the learner is typing.

## Terminal mechanics

History (ArrowUp/Down), Tab completion and Ctrl+C are the guest shell's, not
React's: xterm forwards the raw bytes and BusyBox ash does the editing, so
they work the same way they would on a real server. `pnpm vm:check` types
into the visible terminal and asserts each one, plus the command coverage the
lessons lean on (`help`, `clear`, `ls -la` vs `ls -al`, `rm -r` vs `rm -rf`,
`chmod`/`chown` read back through `ls -l`, `ps`, `df`, `env`, `id`) and the
real error wording (`sh: foo: not found`, `No such file or directory`,
`Permission denied`). The guest is ash, so errors never read like bash's.

Three guest facts shape the content, all verified by that check rather than
assumed:

- BusyBox ships no `stat` and no `useradd`. Modes are read off `ls -l`
  (`-rw-------` is 600), owners off `ls -n`, and users are added by appending
  to `/etc/passwd` and `/etc/group` in a lesson's `setup`.
- `/root` is mode 700, so a `su nobody` check can never reach a file under
  `~/`. Files whose readability is graded live in `/tmp/vault` instead, and
  the `su` checks use absolute paths (`~` as `nobody` is `/home`, which does
  not exist). `root` bypasses permission checks, so `test -r` as root proves
  nothing — the checks that matter read as `nobody`.
- The grading agent runs each check in its own fresh shell: an `export` or a
  `cd` in one check is gone by the next, and a background job started
  directly inside a check never returns (`$( )` waits for it). Environment
  lessons are graded on what the learner's own shell prints, and a seeded
  sleeper is started with `setsid ... &`, whose parent exits at once.

## State model

The active lesson stores its id, status, results per check, hints revealed,
remaining seconds (only when `timeBudget` is set) and score. One VM serves the
whole session: switching lessons calls `reset()`, which restores the post-boot
snapshot in about 0.2s with no network traffic, then seeds the lesson's `setup`.

## Grading

Checks are outcomes, not commands: `test -d ~/lab` passes whether the learner
typed `mkdir lab`, `mkdir /home/user/lab` or `install -d ~/lab`. A check is
either a `script` run in the guest (exit 0 = passed) or a `seen` string matched
against the terminal transcript, for read-only lessons where nothing changes on
disk. Check scripts must never write to the guest — the content lint enforces it.

## Verification layers

| Command | Covers |
| --- | --- |
| `pnpm test` | Content lint and scoring, in isolation. |
| `pnpm vm:check` | The engine: boot, control channel, snapshot, reset — plus the terminal mechanics above (history, Tab, Ctrl+C, command coverage, real errors). |
| `pnpm lesson:sweep` | Every lesson in the real VM: setup runs, checks run, and the worked solution turns them all green. |
| `pnpm browser:smoke` | The built app in real Chrome: xterm mounts, keys reach the guest, the checklist ticks, a lesson switch resets. |

## Deliberate exclusions

No network inside the guest, no persistence between sessions, and no `apk` in a
lesson — package installs take minutes under emulation, so anything the content
needs is baked into the image.
