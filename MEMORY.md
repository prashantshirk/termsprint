# TermSprint Build Memory

- The source journal contains 38 pages of Linux administration exercises.
- The shell is a real 32-bit Linux under v86, not a simulation. That was the
  point of the rewrite: a learner who explores off the lesson should find a real
  machine, and the habits they build should transfer to a real server.
- Everything under `client/src/game/` stays free of React imports, so the same
  modules run under Node in `pnpm lesson:sweep`. `hooks/useVm.ts` is the seam.
- Grade guest state, never the typed command. Check scripts must be read-only.
- The guest has no network, and `apk` is banned inside lessons: package installs
  take minutes under emulation. Bake tools into the image instead.
- Beginner chapters are untimed. The countdown is opt-in for later chapters,
  where the competitive framing actually belongs.
- Scores reward accuracy as well as speed: the time portion is scaled by an
  accuracy factor from the error lines the guest printed, and consecutive
  clean solves (no failed commands, no hints) earn a streak bonus. The first
  clean solve banks the streak but earns no bonus yet, so scores computed
  before accuracy existed are unchanged.
- A lesson that runs out of time shows a Retry panel; there is no score for an
  expired run, and retrying starts from a clean machine.
- Play comes before signup: progress sits in `localStorage` until there is an
  account to migrate it into.
- Selected visual direction: Carbon Console, neo-editorial industrial UI.
