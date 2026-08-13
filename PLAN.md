# TermSprint Build Plan

## Goal

Build a playable browser-only Linux administration mission game using a
JavaScript virtual filesystem and terminal. No real shell execution,
privileged operations, authentication, or backend storage is required.

## Risk slices

1. **Terminal input slice:** keyboard focus, command history, command parsing,
   output rendering, and mission completion detection.
2. **Virtual filesystem slice:** paths, files, directories, content, links,
   permissions, ownership, groups, ACLs, xattrs, and mock archives.
3. **Timing slice:** countdown, timeout state, speed-weighted score, hint
   penalty, and local leaderboard persistence.
4. **Responsive console slice:** desktop asymmetry plus mobile stacking without
   losing the command entry target.

## Initial playable scope

Ship six missions first: mkdir/touch/echo/cat, cp/mv/rm, redirection+grep,
hardlink+softlink, chmod, and users/groups. Add visible mission hints and a
chapter selector. Implement a local leaderboard and a reset-shell action.

## Verification criteria

- A player can start a mission without a backend.
- Commands in the mission card actually work against the in-memory shell.
- Successful completion stops the timer and calculates a score based on time
  remaining.
- Invalid commands produce realistic, readable shell errors.
- `?demo` shows a deterministic active mission for screenshot verification.
- The game passes the TypeScript check and renders without browser console
  errors.
