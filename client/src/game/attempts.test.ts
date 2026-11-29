import { describe, expect, it } from "vitest";
import { AttemptTracker, isErrorLine } from "./attempts";

describe("isErrorLine", () => {
  it("recognises the guest shell's real rejections", () => {
    expect(isErrorLine("sh: nosuchcmd123: not found")).toBe(true);
    expect(isErrorLine("cat: can't open '/nope': No such file or directory")).toBe(true);
    expect(isErrorLine("cat: can't open '/tmp/np': Permission denied")).toBe(true);
    expect(isErrorLine("ls: /missing: No such file or directory")).toBe(true);
    expect(isErrorLine("cd: can't cd to /nope")).toBe(true);
    expect(isErrorLine("sh: can't kill pid 999999: No such process")).toBe(true);
    expect(isErrorLine("grep: invalid option -- 'z'")).toBe(true);
  });

  it("does not flag ordinary output or typed input", () => {
    expect(isErrorLine("total 8")).toBe(false);
    expect(isErrorLine("drwxr-xr-x    2 root     root            40 Nov 29 /tmp")).toBe(false);
    expect(isErrorLine("echo hello")).toBe(false);
    expect(isErrorLine("uid=0(root) gid=0(root)")).toBe(false);
    expect(isErrorLine("")).toBe(false);
  });
});

describe("AttemptTracker", () => {
  it("counts one submission per Enter, however the line ends", () => {
    const tracker = new AttemptTracker();
    tracker.noteInput("echo hi\r");
    tracker.noteInput("ls -la\n");
    tracker.noteInput("pwd\r\n");
    tracker.noteInput("ab\b\bc");
    expect(tracker.snapshot().submitted).toBe(3);
    expect(tracker.snapshot().failed).toBe(0);
  });

  it("counts a pasted block as one submission per line", () => {
    const tracker = new AttemptTracker();
    tracker.noteInput("mkdir lab\necho x > lab/a.txt\n");
    expect(tracker.snapshot().submitted).toBe(2);
  });

  it("counts error lines in the output, across chunk boundaries", () => {
    const tracker = new AttemptTracker();
    tracker.noteInput("cat /nope\r");
    tracker.noteOutput("cat: can't open '/no");
    tracker.noteOutput("pe': No such file or directory\n");
    tracker.noteOutput("ls: /alsono: No such file or directory\ntotal 8\n");
    expect(tracker.snapshot()).toEqual({ submitted: 1, failed: 2 });
  });

  it("does not judge a half-written line until it ends", () => {
    const tracker = new AttemptTracker();
    tracker.noteOutput("sh: nosuchcmd: not fou");
    expect(tracker.snapshot().failed).toBe(0);
    tracker.noteOutput("nd\n");
    expect(tracker.snapshot().failed).toBe(1);
  });

  it("ignores ANSI colour codes around an error", () => {
    const tracker = new AttemptTracker();
    const ESC = String.fromCharCode(27);
    tracker.noteOutput(`${ESC}[31mcat: can't open '/x': Permission denied${ESC}[0m\n`);
    expect(tracker.snapshot().failed).toBe(1);
  });

  it("resets cleanly for the next lesson", () => {
    const tracker = new AttemptTracker();
    tracker.noteInput("bad\r");
    tracker.noteOutput("sh: bad: not found\n");
    tracker.reset();
    expect(tracker.snapshot()).toEqual({ submitted: 0, failed: 0 });
  });
});
