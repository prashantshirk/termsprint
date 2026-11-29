import type { Chapter, ChapterId, Lesson } from "../lesson";
import { firstSteps } from "./00-first-steps";
import { movingAround } from "./01-moving-around";
import { makingThings } from "./02-making-things";
import { copyMoveDelete } from "./03-copy-move-delete";
import { readingFiles } from "./04-reading-files";
import { findingThings } from "./05-finding-things";
import { pipes } from "./06-pipes";
import { permissions } from "./07-permissions";
import { systemChecks } from "./08-system-checks";

/* One module per chapter, joined here. The old single missions.ts held six
   missions in 114 lines; this holds thirty-four lessons and stays readable
   because each chapter is edited on its own.

   Order is the array order, deliberately — an `order: number` field on every
   lesson would be a second source of truth to keep in sync with the file it
   already sits in. */

export const CHAPTERS: Chapter[] = [
  {
    id: "first-steps",
    number: "00",
    label: "FIRST STEPS",
    blurb: "What a prompt is, and how to look around without changing anything.",
  },
  {
    id: "moving-around",
    number: "01",
    label: "MOVING AROUND",
    blurb: "Directories, paths, and the difference between here and everywhere.",
  },
  {
    id: "making-things",
    number: "02",
    label: "MAKING THINGS",
    blurb: "Creating files and folders, and the one character that writes them.",
  },
  {
    id: "copy-move-delete",
    number: "03",
    label: "COPY, MOVE, DELETE",
    blurb: "Duplicating, renaming, and destroying — the last one has no undo.",
  },
  {
    id: "reading-files",
    number: "04",
    label: "READING FILES",
    blurb: "Getting answers out of a file too big to read.",
  },
  {
    id: "finding-things",
    number: "05",
    label: "FINDING THINGS",
    blurb: "Searching inside files, searching for files, and wildcards.",
  },
  {
    id: "pipes",
    number: "06",
    label: "PIPES",
    blurb: "Joining commands together to answer questions no single command can.",
  },
  {
    id: "permissions",
    number: "07",
    label: "PERMISSIONS",
    blurb: "Who may read, write and run a file — and who owns it.",
  },
  {
    id: "system-checks",
    number: "08",
    label: "SYSTEM CHECKS",
    blurb: "Looking at a live machine: processes, disk, and the environment.",
  },
];

export const LESSONS: Lesson[] = [
  ...firstSteps,
  ...movingAround,
  ...makingThings,
  ...copyMoveDelete,
  ...readingFiles,
  ...findingThings,
  ...pipes,
  ...permissions,
  ...systemChecks,
];

export function lessonsInChapter(chapter: ChapterId): Lesson[] {
  return LESSONS.filter((lesson) => lesson.chapter === chapter);
}

export function findLesson(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}

/** Index of a lesson in the single flat progression, or -1. */
export function lessonIndex(id: string): number {
  return LESSONS.findIndex((lesson) => lesson.id === id);
}

export function nextLesson(id: string): Lesson | undefined {
  const at = lessonIndex(id);
  return at < 0 ? undefined : LESSONS[at + 1];
}

export function chapterOf(lesson: Lesson): Chapter {
  const chapter = CHAPTERS.find((candidate) => candidate.id === lesson.chapter);
  /* Impossible while ChapterId is a union and CHAPTERS is complete — the content
     lint test asserts it, so this is only here to keep the return type honest. */
  if (!chapter) throw new Error(`lesson ${lesson.id} references unknown chapter ${lesson.chapter}`);
  return chapter;
}
