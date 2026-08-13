# TermSprint — How the game is built

## What is working now

TermSprint is a frontend-only Linux practice game. The player receives a
mission from the journal, reads the field order, starts the countdown, and
types Linux commands into a browser terminal. A virtual machine written in
TypeScript holds an in-memory filesystem, mock users/groups, permissions,
links, ACLs, attributes, and archive metadata. Mission validators inspect that
state after every command and stop the run when the target state is reached.

The game does **not** run commands on the real computer. That is intentional:
browser JavaScript should not receive unrestricted shell or root access. The
simulator gives you the learning experience while keeping the site safe.

## Journal coverage

| Journal area | In the simulator | Notes |
|---|---|---|
| Directory and file operations | Yes | `pwd`, `ls`, `cd`, `mkdir`, `touch`, `echo`, `cat`, `cp`, `mv`, `rm`, `rmdir` |
| Redirection and text processing | Yes | Pipes, `>`, `>>`, `2>`, `grep`, regular expressions, `wc` |
| Hardlinks and softlinks | Yes | Mock inodes make hardlink relationships visible |
| Permissions and ownership | Yes | `chmod`, `chown`, `chgrp`, `ls -l` |
| Users and groups | Yes, mocked | User/group files are represented inside the virtual machine |
| ACL and extended attributes | Engine-ready | The shell supports the core mock commands; add missions as the pool grows |
| Archive/compression workflows | Engine-ready | Tar/gzip/bzip2 metadata is simulated rather than written to disk |
| VMware/RHEL installation | No | This needs a real virtual machine or a separate interactive lesson |
| `su`, `sudo`, `passwd` | No | Intentionally excluded because they involve privileged access or credentials |

## Scoring

Each mission has a time budget and a difficulty multiplier. The score is
calculated from the remaining time:

```text
base = 100 × difficulty multiplier
raw = floor(base × remaining seconds / budget seconds)
score = floor(raw × (1 − 0.15 × hints used))
```

Easy, medium, and hard missions use multipliers of `1`, `1.5`, and `2.5`.
Finishing quickly without a hint can add a 25-point speed bonus. The top ten
local scores are saved in `localStorage` and are intentionally not presented
as a global leaderboard.

## Core files

`client/src/game/vfs.ts` is the virtual shell. It parses the supported command
syntax, updates the virtual machine, and returns realistic terminal output.
`client/src/game/missions.ts` contains the journal-derived mission pool and
validators. `client/src/game/scoring.ts` contains timing, score, and local
leaderboard helpers. `client/src/pages/Home.tsx` is the game frame and manages
the active run, terminal transcript, timer, mission selection, and results.

## How to extend the game

To add a mission, create one object in `MISSIONS` with a unique id, chapter,
difficulty, time budget, briefing, steps, hint, and validator. Seed any
required input files at mission start by adding a small `prepare` hook later,
or make the player create the files through the field order. Keep validators
focused on final state, not on the exact command sequence; this rewards
understanding rather than memorization.

To support a real classroom leaderboard later, upgrade the project with a
backend and database. Keep `VirtualMachine` as a client sandbox, send only a
completed mission id, score, time, and a server-issued run id to the backend,
and validate score submissions server-side. Never accept a client-provided
score without checking the run.

## Local development

```bash
pnpm install
pnpm dev
pnpm check
pnpm build
```

Open the preview and use `?demo` to start a deterministic mission for visual
verification. The game is ready to be published from the WebDev Management UI
after a checkpoint is created.
