import { describe, expect, it } from "vitest";
import { CHAPTERS, LESSONS, chapterOf, lessonsInChapter } from "./index";
import { SOLUTIONS } from "./solutions";

/* Content lint. These are the mistakes the old content actually shipped —
   a validator demanding strings the briefing never mentioned, two chapters
   labelled "03", a hint array of one — so each one is a test rather than a
   note in a review checklist. */

/** Commands that change the guest. A check runs every time output settles. */
const MUTATORS = [
  "rm", "rmdir", "mv", "cp", "mkdir", "touch", "dd", "truncate", "install", "tee",
  "chmod", "chown", "chgrp", "ln", "useradd", "groupadd", "usermod", "apk", "kill", "reboot",
];

/** Redirections that write nowhere, so they do not count as mutation. */
function withoutHarmlessRedirects(script: string): string {
  return script.replaceAll(">/dev/null", "").replaceAll("> /dev/null", "").replaceAll("2>&1", "").replaceAll(">&2", "");
}

describe("lesson content", () => {
  it("has unique lesson ids", () => {
    const ids = LESSONS.map((lesson) => lesson.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique chapter numbers and labels", () => {
    expect(new Set(CHAPTERS.map((chapter) => chapter.number)).size).toBe(CHAPTERS.length);
    expect(new Set(CHAPTERS.map((chapter) => chapter.label)).size).toBe(CHAPTERS.length);
  });

  it("puts every chapter in the progression, and every lesson in a real chapter", () => {
    for (const chapter of CHAPTERS) expect(lessonsInChapter(chapter.id).length).toBeGreaterThan(0);
    for (const lesson of LESSONS) expect(() => chapterOf(lesson)).not.toThrow();
  });

  it("orders lessons so a chapter is never split across the list", () => {
    const seen = new Set<string>();
    let current = "";
    for (const lesson of LESSONS) {
      if (lesson.chapter === current) continue;
      expect(seen.has(lesson.chapter)).toBe(false);
      seen.add(lesson.chapter);
      current = lesson.chapter;
    }
  });

  it.each(LESSONS.map((lesson) => [lesson.id, lesson] as const))("%s teaches before it asks", (_id, lesson) => {
    expect(lesson.title.length).toBeGreaterThan(4);
    /* Two sentences minimum. A one-line concept is the old briefing voice. */
    expect(lesson.concept.length).toBeGreaterThan(120);
    expect(lesson.task.length).toBeGreaterThan(30);
    expect(lesson.debrief.length).toBeGreaterThan(40);
  });

  it.each(LESSONS.map((lesson) => [lesson.id, lesson] as const))("%s has progressive hints", (_id, lesson) => {
    /* Nudge, concept, near-answer. The old single hint was a flat 15% penalty
       for the whole ladder. */
    expect(lesson.hints.length).toBeGreaterThanOrEqual(3);
    for (const hint of lesson.hints) expect(hint.trim().length).toBeGreaterThan(10);
  });

  it.each(LESSONS.map((lesson) => [lesson.id, lesson] as const))("%s grades an outcome", (_id, lesson) => {
    expect(lesson.checks.length).toBeGreaterThan(0);
    const labels = lesson.checks.map((check) => check.label);
    /* Labels are React keys in the checklist as well as learner-facing copy. */
    expect(new Set(labels).size).toBe(labels.length);
    for (const check of lesson.checks) {
      expect(check.label.trim().length).toBeGreaterThan(3);
      if ("seen" in check) expect(check.seen.trim().length).toBeGreaterThan(0);
      else expect(check.script.trim().length).toBeGreaterThan(0);
    }
  });

  it.each(LESSONS.map((lesson) => [lesson.id, lesson] as const))("%s never writes to the guest while grading", (_id, lesson) => {
    for (const check of lesson.checks) {
      if (!("script" in check)) continue;
      const script = withoutHarmlessRedirects(check.script);
      expect(script, `${check.label}: redirects into a file`).not.toMatch(/>/);
      for (const mutator of MUTATORS) {
        expect(script, `${check.label}: runs ${mutator}`).not.toMatch(new RegExp(`(^|[\\s;(|&])${mutator}\\s`));
      }
    }
  });

  it("never checks which directory the learner is standing in", () => {
    /* A shell's cwd is invisible from outside it, and standing somewhere was
       never the learning objective — the old FS-001 failed anyone who tidied up
       after themselves by stepping back out. */
    for (const lesson of LESSONS) {
      for (const check of lesson.checks) {
        if ("script" in check) expect(check.script).not.toMatch(/\bpwd\b/);
      }
    }
  });

  it("has a worked solution for every lesson and no orphans", () => {
    /* `pnpm lesson:sweep` types these into the real guest to prove each lesson is
       solvable. A lesson without one is unverified content. */
    for (const lesson of LESSONS) {
      expect(SOLUTIONS[lesson.id], `${lesson.id} has no entry in solutions.ts`).toBeDefined();
      expect(SOLUTIONS[lesson.id].length, `${lesson.id}: empty solution`).toBeGreaterThan(0);
    }
    const ids = new Set(LESSONS.map((lesson) => lesson.id));
    for (const id of Object.keys(SOLUTIONS)) expect(ids.has(id), `solutions.ts has ${id}, which is not a lesson`).toBe(true);
  });
});
