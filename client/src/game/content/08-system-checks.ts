import type { Lesson } from "../lesson";

/* Chapter 08. Process and system checks — looking at a machine instead of
   changing it.

   Two facts about grading these, verified by `pnpm vm:check`:

   1. The grading agent runs each check in its own fresh shell, so an `export`
      in one check is gone by the next — and so is a `cd`. Lessons about
      environment variables are therefore graded on what the learner's own
      shell prints (`seen`), never on a check script. The value being printed
      must come from somewhere the learner did not type: `echo $PATH` prints a
      value the command line never contained, and `printenv DEPLOY_ENV` prints
      a value that came out of a file.
   2. A background job started directly inside a check script never returns:
      the agent captures output with `$( )`, which waits for background jobs.
      The runaway in `stop-the-runaway` is seeded with `setsid ... &`, whose
      parent exits at once and leaves the sleeper reparented to init — the one
      form that returns immediately. */

export const systemChecks: Lesson[] = [
  {
    id: "who-is-running",
    chapter: "system-checks",
    difficulty: "EASY",
    timeBudget: null,
    title: "Who is running on this machine?",
    concept:
      "`ps` lists the processes running right now: each line is one program, with its PID (process ID), the user " +
      "running it, and the command that started it. PID 1 is special — it is the first process the kernel starts, " +
      "and everything else descends from it. On this machine PID 1 is `init`. When something is wrong on a server, " +
      "`ps` is the first command you run, because you cannot fix a process you cannot see.",
    newCommands: [{ name: "ps", gloss: "list the processes running right now" }],
    task: "List the processes on this machine and find out which process is PID 1.",
    hints: [
      "One command lists everything. Its output has a header line, then one line per process.",
      "Look for the line that starts with 1. The last column is the command that started it.",
      "Run `ps` and read the first line of results.",
    ],
    checks: [
      { label: "you listed the processes", seen: "PID" },
      { label: "you found PID 1", seen: "init" },
    ],
    debrief:
      "PID 1 is the ancestor of every process on the machine. Knowing that `ps` shows you the whole family tree — " +
      "and that every process has a number you can point a `kill` at later — is the foundation of the next two lessons.",
  },
  {
    id: "how-much-disk",
    chapter: "system-checks",
    difficulty: "EASY",
    timeBudget: null,
    title: "How much disk is left?",
    concept:
      "`df` reports disk space per filesystem: how big it is, how much is used, how much is available, and how full " +
      "it is as a percentage. `-h` makes the numbers human — `16M` and `2.1G` instead of block counts nobody can read " +
      "at a glance. A disk at 100% is the most boring outage there is, and also the most common: nothing can write, " +
      "so everything fails at once, and the fix starts with seeing the number.",
    newCommands: [{ name: "df -h", gloss: "disk space per filesystem, in human sizes" }],
    task: "Check how much disk space is available on this machine.",
    hints: [
      "One command, one option. The option is the one that makes sizes human.",
      "`df` alone prints block counts. `-h` turns them into M and G.",
      "Run `df -h` and read the Available column.",
    ],
    checks: [
      { label: "you saw the filesystems", seen: "Filesystem" },
      { label: "you saw the available space", seen: "Available" },
    ],
    debrief:
      "Disk-full is the outage that looks like everything else — databases refuse writes, deploys fail halfway, logs " +
      "stop. `df -h` takes a second, and it is the first thing to rule out before you start debugging the interesting causes.",
  },
  {
    id: "where-commands-live",
    chapter: "system-checks",
    difficulty: "EASY",
    timeBudget: null,
    title: "Where do commands live?",
    concept:
      "When you type `grep`, the shell does not know where `grep` is — it searches every directory in your `PATH`, " +
      "in order, and runs the first match. `command -v grep` prints the path it would use, which is how you find " +
      "out whether you are running the system `grep`, a newer one in `/usr/local/bin`, or nothing at all. Two " +
      "commands can share a name and live in different places, and `PATH` order decides which one wins.",
    newCommands: [
      { name: "command -v", gloss: "print the path the shell would run for a command" },
      { name: "echo $PATH", gloss: "print the directories the shell searches, in order" },
    ],
    task:
      "Find out where `grep` lives on this machine, and where `awk` lives. Then print your `PATH` and see whether " +
      "those directories are in it.",
    hints: [
      "Two commands, one per program. The answer is a path, not a listing.",
      "`command -v` takes the command's name and prints the path the shell would run.",
      "Run `command -v grep`, then `command -v awk`, then `echo $PATH`.",
    ],
    checks: [
      { label: "you found grep", seen: "/bin/grep" },
      { label: "you found awk", seen: "/usr/bin/awk" },
      { label: "you printed your PATH", seen: "/sbin:/usr/sbin:/bin:/usr/bin" },
    ],
    debrief:
      "`command -v` is how you settle \"which Python am I actually running?\" and \"is this the real `kubectl`?\". " +
      "If the path surprises you, the `PATH` is where the surprise came from.",
  },
  {
    id: "what-is-set",
    chapter: "system-checks",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Read the environment, then set one",
    concept:
      "Environment variables are the shell's shared settings: `PATH` says where commands live, `HOME` says where " +
      "you live, and programs read their configuration from them. `env` prints all of them, `printenv NAME` prints " +
      "one, and `export NAME=value` sets one for the shell you are in — and for every program that shell starts. " +
      "The `$(...)` in a command runs the inside first and pastes its output in place, so `export DEPLOY_ENV=$(cat " +
      "region.txt)` sets the variable to whatever the file contains, without you typing the value.",
    newCommands: [
      { name: "env", gloss: "print all environment variables" },
      { name: "printenv", gloss: "print one environment variable by name" },
      { name: "export", gloss: "set an environment variable in this shell" },
    ],
    task:
      "First print your `PATH`, so you can see the directories this shell searches. Then the region code for this " +
      "deploy is in `~/region.txt`: export it as `DEPLOY_ENV` — using the file, not by typing the code yourself — " +
      "then print it back to prove it stuck.",
    hints: [
      "Three commands. The first one prints a value you did not type; the second reads the file for you.",
      "`echo $PATH` prints the search path. `$(cat ~/region.txt)` becomes the file's contents on the right of the `=` in an `export`.",
      "`echo $PATH`, then `export DEPLOY_ENV=$(cat ~/region.txt)`, then `printenv DEPLOY_ENV`.",
    ],
    setup: "echo 'eu-west-1' > ~/region.txt",
    checks: [
      { label: "you printed your PATH", seen: "/sbin:/usr/sbin:/bin:/usr/bin" },
      { label: "the region printed back", seen: "eu-west-1" },
    ],
    debrief:
      "That `$(...)` is the difference between configuration you typed once and configuration that lives in a file: " +
      "the file is the source of truth, the variable is just how the program reads it. Change the file, re-export, " +
      "and every program that starts afterwards sees the new value.",
  },
  {
    id: "stop-the-runaway",
    chapter: "system-checks",
    difficulty: "MEDIUM",
    timeBudget: 240,
    title: "Stop the runaway process",
    concept:
      "A process that should have finished and did not is found the same way every time: `ps` to see it, read its " +
      "PID, `kill PID` to ask it to stop. `kill` sends a signal — by default SIGTERM, a polite \"please stop\" — and " +
      "the process cleans up and exits. You find the PID by reading `ps`, not by guessing: the same program started " +
      "twice has two PIDs, and killing the wrong one is how a good day goes bad. When there are many, " +
      "`ps | grep sleep` narrows the list to the ones whose command matches.",
    newCommands: [
      { name: "kill", gloss: "ask a process, by PID, to stop" },
      { name: "ps | grep", gloss: "narrow the process list to matching commands" },
    ],
    task:
      "A process called `sleep 300` is running wild on this machine. Find its PID with `ps` and stop it with `kill`.",
    hints: [
      "First look: `ps` shows it. Its PID is the number in the first column.",
      "You can find it faster with `ps | grep sleep` — but read the PID off the line, do not guess it.",
      "Run `ps`, read the PID of the `sleep 300` line, then `kill <that PID>`. Or: `kill $(ps | awk '/[s]leep 300/ {print $1}')`.",
    ],
    setup: "setsid sleep 300 < /dev/null > /dev/null 2>&1 & echo seeded",
    checks: [
      { label: "you found the runaway in ps", seen: "sleep 300" },
      { label: "the runaway is gone", script: "! ps | grep -q '[s]leep 300'" },
    ],
    debrief:
      "`kill` without a signal is a request, not a murder: SIGTERM lets the process finish what it is doing and exit " +
      "cleanly. SIGKILL (`kill -9`) is the one that gives no warning, and it is the last resort, not the first — a " +
      "process killed mid-write leaves behind exactly the mess you were trying to clean up.",
  },
];
