import type { Check, Lesson } from "./lesson";
import type { LinuxVM } from "./linuxVm";

/* Grading. Two rules hold this file together:

   1. A check never looks at what the learner typed. It looks at what is true
      afterwards. `test -d ~/lab` passes for `mkdir lab`, `mkdir /root/lab` and
      `install -d ~/lab` alike, which is the entire reason the VM is real.

   2. Check scripts must not modify the guest. They run every time output
      settles, so a check with a side effect would quietly do its thing dozens
      of times per lesson. The content lint test enforces this.

   `seen` checks are the exception to rule 1 by necessity: nothing on disk
   changes when you run `pwd`, so those lessons grade the terminal transcript
   instead. They match a command's *output*, not the command — "you found out
   you are uid 0" rather than "you typed id". A learner who types the answer
   into `echo` can fool them; that is a fair trade for being able to teach
   looking-around at all, and it is only used where nothing is at stake. */

export type CheckResult = { label: string; passed: boolean };

/** True once every check has passed. An empty list is never a pass. */
export function isComplete(results: CheckResult[]): boolean {
  return results.length > 0 && results.every((result) => result.passed);
}

export function blankResults(lesson: Lesson): CheckResult[] {
  return lesson.checks.map((check) => ({ label: check.label, passed: false }));
}

function isSeenCheck(check: Check): check is { label: string; seen: string } {
  return "seen" in check;
}

/**
 * Run every check for a lesson. Sequential on purpose: the guest-side agent is a
 * single read loop, so concurrent `run()` calls would only queue anyway, and
 * sequential keeps a slow check from being blamed on its neighbour.
 */
export async function evaluateLesson(
  vm: Pick<LinuxVM, "run">,
  lesson: Lesson,
  seenText: string,
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  for (const check of lesson.checks) {
    if (isSeenCheck(check)) {
      results.push({ label: check.label, passed: seenText.includes(check.seen) });
      continue;
    }
    try {
      const { code } = await vm.run(check.script, 10000);
      results.push({ label: check.label, passed: code === 0 });
    } catch {
      /* A timeout or a wedged channel is not a pass. Report it as not-yet and
         let the next evaluation settle it — throwing here would blank the whole
         checklist over one slow check. */
      results.push({ label: check.label, passed: false });
    }
  }
  return results;
}

/* Escape sequences, built from char codes so that no literal control character
   ends up in this file where nobody can see it. CSI (ESC [ ... final byte)
   covers colour, cursor movement and mode switches; OSC (ESC ] ... ) covers
   window titles; ESC plus a single byte covers the short forms. */
const ESC = String.fromCharCode(27);
const CR = String.fromCharCode(13);
const ANSI = new RegExp(
  [`${ESC}\\[[0-?]*[ -/]*[@-~]`, `${ESC}\\][^${ESC}]*`, `${ESC}[@-Z\\\\-_]`].join("|"),
  "g",
);

/** What the learner can actually read on screen, with the escape codes removed. */
export function stripAnsi(text: string): string {
  return text.replace(ANSI, "").split(CR).join("");
}

/* Entering the alternate screen buffer means a full-screen program — vi, less —
   has taken the terminal. Its repainting produces a torrent of output that would
   trigger evaluation on every frame, and its cursor addressing makes the
   transcript meaningless, so grading pauses until it exits. */
const ALT_SCREEN_ON = [`${ESC}[?1049h`, `${ESC}[?47h`];
const ALT_SCREEN_OFF = [`${ESC}[?1049l`, `${ESC}[?47l`];

/** Longest `seen` string we could ever need to match, plus room to spare. */
const TRANSCRIPT_LIMIT = 64 * 1024;

/**
 * Watches console output for a lesson and re-grades once it settles.
 *
 * Debounced rather than run per command: the old code called a validator after
 * every submitted line, which at real-VM byte rates means grading a guest that
 * is still mid-write.
 */
export class Grader {
  private lesson: Lesson | null = null;
  private seen = "";
  private fullScreen = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private again = false;
  private detach: (() => void) | null = null;

  constructor(
    private readonly vm: Pick<LinuxVM, "run" | "onData">,
    private readonly onResults: (results: CheckResult[], lessonId: string) => void,
    private readonly debounceMs = 250,
  ) {}

  /** Subscribe to console output. Returns a disposer. */
  attach(): () => void {
    this.detach?.();
    this.detach = this.vm.onData((chunk) => this.observe(chunk));
    return () => this.dispose();
  }

  /** Point the grader at a lesson and clear everything from the previous one. */
  begin(lesson: Lesson): void {
    this.cancelPending();
    this.lesson = lesson;
    this.seen = "";
    this.fullScreen = false;
  }

  /** The "Check my work" button: grade now, ignoring the debounce. */
  async checkNow(): Promise<void> {
    this.cancelPending();
    await this.grade();
  }

  dispose(): void {
    this.cancelPending();
    this.detach?.();
    this.detach = null;
    this.lesson = null;
  }

  private observe(chunk: string): void {
    if (ALT_SCREEN_ON.some((code) => chunk.includes(code))) this.fullScreen = true;
    if (ALT_SCREEN_OFF.some((code) => chunk.includes(code))) this.fullScreen = false;

    this.seen = (this.seen + stripAnsi(chunk)).slice(-TRANSCRIPT_LIMIT);
    if (this.fullScreen || !this.lesson) return;

    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.grade();
    }, this.debounceMs);
  }

  private cancelPending(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.again = false;
  }

  /* One evaluation at a time. If output arrives while a pass is in flight, the
     result we are about to report is already stale, so remember to go again
     rather than interleaving two passes on a single-reader channel. */
  private async grade(): Promise<void> {
    if (!this.lesson) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        const lesson: Lesson = this.lesson;
        const results = await evaluateLesson(this.vm, lesson, this.seen);
        /* The learner may have moved on while we were waiting on the guest.
           Reporting these against the new lesson would tick the wrong boxes. */
        if (this.lesson?.id !== lesson.id) break;
        this.onResults(results, lesson.id);
      } while (this.again);
    } finally {
      this.running = false;
    }
  }
}
