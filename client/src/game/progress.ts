import { LESSONS } from "./content";

/* Progress lives in localStorage first and the server second, so a visitor can
   finish a lesson before they have an account. `Home` migrates whatever is here
   up to the server on register or login. */

const KEY = "termsprint.completed.v1";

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
