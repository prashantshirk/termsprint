/* The shape of a lesson. Two things changed from the old Mission type and both
   were deliberate:

   `steps: string[]` is gone. In the old content it printed the answer on the
   brief card for free ("chmod 755 deploy.sh"), which is why the HARD missions
   were easier than the EASY ones. `checks[].label` replaces it — a list of
   outcomes that ticks green as the learner reaches each one, which shows
   progress without handing over the commands.

   `hint: string` became `hints: string[]`, three tiers: a nudge, then the
   concept, then something close to the answer. */

export type ChapterId =
  | "first-steps"
  | "moving-around"
  | "making-things"
  | "copy-move-delete"
  | "reading-files"
  | "finding-things"
  | "pipes"
  | "permissions"
  | "system-checks";

/**
 * One graded outcome.
 *
 * `script` runs in the guest over the hidden channel; exit 0 means passed. This
 * is the normal case and it is why the VM is real: `test -d ~/lab` passes
 * whether the learner typed `mkdir lab`, `mkdir /root/lab` or `install -d ~/lab`.
 *
 * `seen` is for lessons where nothing on disk changes — looking around, reading
 * a file, asking a command for help. It matches against what the terminal
 * printed. Note it matches the *output* a command produces, not the command
 * itself, so it still grades the outcome: "you found out you are uid 0" rather
 * than "you typed id".
 */
export type Check = { label: string; script: string } | { label: string; seen: string };

export type Lesson = {
  id: string;
  chapter: ChapterId;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  /** null means untimed. Beginner chapters are untimed on purpose. */
  timeBudget: number | null;
  title: string;
  /** Two to four sentences of plain-language teaching. No jargon left cold. */
  concept: string;
  newCommands: { name: string; gloss: string }[];
  /** The goal as an outcome, never as a list of commands to copy. */
  task: string;
  /** Progressive: nudge, then concept, then near-answer. */
  hints: string[];
  /** Optional shell script seeded into the guest before the learner starts. */
  setup?: string;
  checks: Check[];
  /** Shown after success: why this mattered. */
  debrief: string;
};

export type Chapter = {
  id: ChapterId;
  number: string;
  label: string;
  blurb: string;
};
