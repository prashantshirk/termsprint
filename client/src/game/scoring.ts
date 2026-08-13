/* Carbon Console style: scoring is transparent telemetry—fast work matters, but the rules never hide the math. */

export type ScoreEntry = { name: string; score: number; mission: string; time: string; date: string };

const SCORE_KEY = "termsprint-scores";

export function calculateScore(baseDifficulty: "EASY" | "MEDIUM" | "HARD", budget: number, remaining: number, hints: number) {
  const multiplier = baseDifficulty === "EASY" ? 1 : baseDifficulty === "MEDIUM" ? 1.5 : 2.5;
  const base = Math.floor(100 * multiplier);
  const raw = Math.floor(base * Math.max(0, remaining) / budget);
  const score = Math.max(0, Math.floor(raw * (1 - hints * 0.15)));
  const speedBonus = hints === 0 && remaining / budget > 0.7 ? 25 : 0;
  return { base, raw, score: score + speedBonus, speedBonus };
}

export function formatSeconds(total: number) {
  const safe = Math.max(0, Math.ceil(total));
  const minutes = Math.floor(safe / 60).toString().padStart(2, "0");
  const seconds = (safe % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export function getScores(): ScoreEntry[] {
  try {
    const saved = JSON.parse(localStorage.getItem(SCORE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function saveScore(entry: ScoreEntry) {
  const next = [...getScores(), entry].sort((a, b) => b.score - a.score).slice(0, 10);
  localStorage.setItem(SCORE_KEY, JSON.stringify(next));
  return next;
}

