import { LESSONS } from "./content";

/* Progress lives in localStorage first and the server second, so a visitor can
   finish a lesson before they have an account. `Home` migrates whatever is here
   up to the server on register or login. */

const KEY = "termsprint.completed.v1";
const STREAK_KEY = "termsprint.streak.v1";

export function loadCompleted(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const known = new Set(LESSONS.map((lesson) => lesson.id));
    /* Drop ids that no longer exist — lesson ids change while content is being
       written, and a stale id would inflate the count forever. */
    return parsed.filter((id): id is string => typeof id === "string" && known.has(id));
  } catch {
    return [];
  }
}

export function saveCompleted(ids: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    /* Private-mode Safari throws on setItem. Losing progress is better than
       losing the lesson. */
  }
}

/**
 * Consecutive clean solves: a lesson solved with no failed commands and no
 * hints. A dirty solve resets it to zero. Stored beside completed lessons so
 * the streak survives a reload; it is a local count, not a server record.
 */
export function loadStreak(): number {
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    if (!raw) return 0;
    const value = Number.parseInt(raw, 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveStreak(streak: number): void {
  try {
    localStorage.setItem(STREAK_KEY, String(Math.max(0, Math.floor(streak))));
  } catch {
    /* Same trade as saveCompleted: losing the streak beats losing the lesson. */
  }
}

/** Applies one solve to the streak and returns the new value. */
export function recordSolve(clean: boolean): number {
  const next = clean ? loadStreak() + 1 : 0;
  saveStreak(next);
  return next;
}
