# TermSprint Structure

## Runtime layers

`App.tsx` hosts the shell. `pages/Home.tsx` owns the experience state and
presentation. `game/vfs.ts` is a framework-agnostic virtual filesystem and
command interpreter. `game/missions.ts` contains mission definitions and
validators. `game/scoring.ts` owns deterministic scoring and leaderboard
helpers. UI components remain small and visual; game rules do not depend on
React.

## State model

The active mission stores its id, status, start timestamp, remaining seconds,
hint count, terminal transcript, and a `VirtualMachine` instance. A mission
validator receives the VM state after each command. The leaderboard is a
localStorage record sorted by score.

## Deliberate exclusions

No direct shell, browser filesystem access, sudo/root escalation, passwords,
real user management, package installation, VMware, or external API calls.
