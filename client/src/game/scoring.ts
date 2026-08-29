/* Carbon Console style: scoring is transparent telemetry—fast work matters, but the rules never hide the math. */

export function calculateScore(baseDifficulty: "EASY" | "MEDIUM" | "HARD", budget: number, remaining: number, hints: number) {
  const multiplier = baseDifficulty === "EASY" ? 1 : baseDifficulty === "MEDIUM" ? 1.5 : 2.5;
  const base = Math.floor(100 * multiplier);
  const raw = Math.floor(base * Math.max(0, remaining) / budget);
  const score = Math.max(0, Math.floor(raw * (1 - hints * 0.15)));
  const speedBonus = hints === 0 && remaining / budget > 0.7 ? 25 : 0;
  return { base, raw, score: score + speedBonus, speedBonus };
}

/**
 * Scores a lesson whether or not it is timed.
 *
 * The beginner chapters ship untimed on purpose — a countdown on top of "you
 * have never used a terminal" teaches panic, not Linux — so those award the full
 * base for the difficulty and are only reduced by hints. Timed lessons fall
 * through to `calculateScore`, which would divide by a null budget.
 */
export function scoreLesson(
  difficulty: "EASY" | "MEDIUM" | "HARD",
  budget: number | null,
  remaining: number,
  hints: number,
) {
  if (budget !== null && budget > 0) return calculateScore(difficulty, budget, remaining, hints);
  const multiplier = difficulty === "EASY" ? 1 : difficulty === "MEDIUM" ? 1.5 : 2.5;
  const base = Math.floor(100 * multiplier);
  return { base, raw: base, score: Math.max(0, Math.floor(base * (1 - hints * 0.15))), speedBonus: 0 };
}

export function formatSeconds(total: number) {
  const safe = Math.max(0, Math.ceil(total));
  const minutes = Math.floor(safe / 60).toString().padStart(2, "0");
  const seconds = (safe % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}
