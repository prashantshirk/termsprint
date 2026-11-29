/* Carbon Console style: scoring is transparent telemetry—fast work matters, but the rules never hide the math.

   Three things make up a score now, in this order:

   1. Time — the share of the budget left when the lesson is solved.
   2. Accuracy — the share of submitted commands that did not error. A flawless
      run keeps the full time portion; a run where every command errored keeps
      70% of it. Accuracy never zeroes a solve: the lesson was still solved.
   3. Streak — consecutive clean solves (no failed commands, no hints) before
      this one. Each step of streak already banked is worth +10 on a clean
      solve, capped at +50, so the third clean lesson in a row pays more than
      the first. A dirty solve earns no streak bonus and breaks the streak.
      The first clean solve earns no bonus yet — the streak has to exist
      before it pays — which is also what keeps every score computed before
      this change exactly unchanged.

   The old call shape still works: with no attempts given, accuracy is 1 and
   the streak bonus is 0, so every score computed before this change is
   unchanged. */

export type AttemptSummary = {
  /** Commands whose output contained a shell error (see game/attempts.ts). */
  failed: number;
  /** Lines submitted at the prompt. */
  submitted: number;
  /** Consecutive clean solves before this one. */
  streakBefore: number;
};

export type ScoreBreakdown = {
  base: number;
  raw: number;
  score: number;
  speedBonus: number;
  /** 0..1, 1 when nothing was submitted yet or nothing failed. */
  accuracy: number;
  /** 0.7..1, the factor accuracy applies to the time portion. */
  accuracyFactor: number;
  streakBonus: number;
};

const DIFFICULTY_MULTIPLIER = { EASY: 1, MEDIUM: 1.5, HARD: 2.5 } as const;

export function accuracyOf(summary: Pick<AttemptSummary, "failed" | "submitted">): number {
  if (summary.submitted <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - summary.failed / summary.submitted));
}

/** 1 for a flawless run, 0.7 when every submitted command errored. */
export function accuracyFactorOf(accuracy: number): number {
  return 0.7 + 0.3 * Math.min(1, Math.max(0, accuracy));
}

function streakBonusOf(clean: boolean, streakBefore: number): number {
  if (!clean) return 0;
  return Math.min(50, 10 * Math.max(0, streakBefore));
}

export function calculateScore(
  baseDifficulty: "EASY" | "MEDIUM" | "HARD",
  budget: number,
  remaining: number,
  hints: number,
  attempts: AttemptSummary = { failed: 0, submitted: 0, streakBefore: 0 },
): ScoreBreakdown {
  const multiplier = DIFFICULTY_MULTIPLIER[baseDifficulty];
  const base = Math.floor(100 * multiplier);
  const raw = Math.floor(base * Math.max(0, remaining) / budget);
  const accuracy = accuracyOf(attempts);
  const accuracyFactor = accuracyFactorOf(accuracy);
  const clean = attempts.failed === 0 && hints === 0;
  const streakBonus = streakBonusOf(clean, attempts.streakBefore);
  const score = Math.max(0, Math.floor(raw * (1 - hints * 0.15) * accuracyFactor)) + streakBonus;
  const speedBonus = hints === 0 && remaining / budget > 0.7 ? 25 : 0;
  return { base, raw, score: score + speedBonus, speedBonus, accuracy, accuracyFactor, streakBonus };
}

/**
 * Scores a lesson whether or not it is timed.
 *
 * The beginner chapters ship untimed on purpose — a countdown on top of "you
 * have never used a terminal" teaches panic, not Linux — so those award the full
 * base for the difficulty and are only reduced by hints and accuracy. Timed
 * lessons fall through to `calculateScore`, which would divide by a null budget.
 */
export function scoreLesson(
  difficulty: "EASY" | "MEDIUM" | "HARD",
  budget: number | null,
  remaining: number,
  hints: number,
  attempts: AttemptSummary = { failed: 0, submitted: 0, streakBefore: 0 },
): ScoreBreakdown {
  if (budget !== null && budget > 0) return calculateScore(difficulty, budget, remaining, hints, attempts);
  const multiplier = DIFFICULTY_MULTIPLIER[difficulty];
  const base = Math.floor(100 * multiplier);
  const accuracy = accuracyOf(attempts);
  const accuracyFactor = accuracyFactorOf(accuracy);
  const clean = attempts.failed === 0 && hints === 0;
  const streakBonus = streakBonusOf(clean, attempts.streakBefore);
  return {
    base,
    raw: base,
    score: Math.max(0, Math.floor(base * (1 - hints * 0.15) * accuracyFactor)) + streakBonus,
    speedBonus: 0,
    accuracy,
    accuracyFactor,
    streakBonus,
  };
}

export function formatSeconds(total: number) {
  const safe = Math.max(0, Math.ceil(total));
  const minutes = Math.floor(safe / 60).toString().padStart(2, "0");
  const seconds = (safe % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}
