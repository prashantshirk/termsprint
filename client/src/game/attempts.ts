/* Counts what a lesson actually cost: how many commands the learner submitted,
   and how many of them the shell rejected.

   This is deliberately a transcript reader, not a command matcher. It never
   looks at *which* command was typed — `mkdir lab`, `mkdir /root/lab` and
   `install -d ~/lab` are all fine — it only notices when the guest answers with
   an error. Two feeds, both already flowing through the app:

   - `noteInput` sees the keystrokes VmTerminal forwards to the guest. Every
     carriage return / line feed submits one line at the prompt.
   - `noteOutput` sees the visible terminal's output, the same stream the
     Grader reads. A line matching one of the error patterns is one failed
     attempt.

   The patterns are the BusyBox ash wording, verified against the real guest
   (`pnpm vm:check` asserts each one): `sh: foo: not found`,
   `cat: can't open 'x': No such file or directory`,
   `cat: can't open 'x': Permission denied`. Bash's `bash: foo: command not
   found` never appears here, because the guest shell is ash, not bash — the
   errors are the real ones, not a simulation of bash's.

   One failed command can print more than one error line (`ls` on two missing
   files prints two), so the count is "error lines observed", and the accuracy
   in scoring.ts treats it as a lower bound on care rather than an exact
   command count. */

import { stripAnsi } from "./grade";

export type AttemptSnapshot = { submitted: number; failed: number };

/** Substrings/regexes that only appear on a line the shell rejected. */
const ERROR_PATTERNS: RegExp[] = [
  /: not found$/, // sh: nosuchcmd: not found
  /No such file or directory/,
  /Permission denied/,
  /can't open /,
  /can't cd to /,
  /can't create /,
  /can't kill /,
  /can't execute /,
  /invalid option/,
  /unknown option/,
  /syntax error/,
  /Is a directory/,
  /No space left on device/,
  /Read-only file system/,
  /Operation not permitted/,
  /not a valid identifier/,
];

export function isErrorLine(line: string): boolean {
  return ERROR_PATTERNS.some((pattern) => pattern.test(line));
}

export class AttemptTracker {
  private submitted = 0;
  private failed = 0;
  private pendingOutput = "";

  /** Feed every keystroke (or pasted chunk) forwarded to the guest. */
  noteInput(data: string): void {
    /* A line is one submission whether it ends with CR (the Enter key),
       LF (a pasted line), or CRLF (a pasted Windows-style line) — count
       CRLF once, not twice. */
    let previous = "";
    for (const char of data) {
      if (char === "\r") this.submitted += 1;
      else if (char === "\n" && previous !== "\r") this.submitted += 1;
      previous = char;
    }
  }

  /** Feed visible-terminal output, exactly as the Grader sees it. */
  noteOutput(chunk: string): void {
    const text = this.pendingOutput + stripAnsi(chunk);
    const lines = text.split("\n");
    /* The last element may be a line still being written; hold it for the
       next chunk rather than judging half a line. */
    this.pendingOutput = lines.pop() ?? "";
    for (const line of lines) {
      if (isErrorLine(line.trim())) this.failed += 1;
    }
  }

  snapshot(): AttemptSnapshot {
    return { submitted: this.submitted, failed: this.failed };
  }

  reset(): void {
    this.submitted = 0;
    this.failed = 0;
    this.pendingOutput = "";
  }
}
