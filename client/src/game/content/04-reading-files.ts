import type { Lesson } from "../lesson";

/* Chapter 04. Reading files that are too big to `cat`. The third lesson does in
   two steps what a pipe does in one, on purpose — chapter 06 then arrives as the
   answer to a problem the learner has already felt. */

export const readingFiles: Lesson[] = [
  {
    id: "head-and-tail",
    chapter: "reading-files",
    difficulty: "EASY",
    timeBudget: null,
    title: "Look at the ends of a big file",
    concept:
      "`cat` prints a whole file, which is useless once a log has fifty thousand lines — it all scrolls past. `head` " +
      "prints the first 10 lines and `tail` prints the last 10, and `-n` changes how many: `head -n 3` or just `head -3`. " +
      "On a real server `tail` is the one you reach for constantly, because the newest events in a log are at the bottom.",
    newCommands: [
      { name: "head", gloss: "print the first lines of a file (10 by default)" },
      { name: "tail", gloss: "print the last lines of a file (10 by default)" },
    ],
    task:
      "`~/server.log` records a boot that ended badly. Print just the first 3 lines to see how it started, and just the " +
      "last 2 lines to see how it ended.",
    hints: [
      "Two commands, one for each end of the file. Both take a number.",
      "`head -3 server.log` shows the first three lines. The other end works the same way.",
      "`head -3 ~/server.log`, then `tail -2 ~/server.log`.",
    ],
    setup: `cat > ~/server.log <<'EOF'
boot: firmware handoff complete
boot: mounting root filesystem
boot: starting network
net: dhcp lease acquired
svc: starting database
svc: database listening on 5432
svc: starting api
api: connected to database
api: listening on 8080
health: all services green
disk: usage at 91 percent
disk: write failed, no space left on device
svc: api exited unexpectedly
health: api unreachable, giving up
EOF`,
    checks: [
      { label: "you saw how the boot started", seen: "boot: firmware handoff complete" },
      { label: "you saw the third line", seen: "boot: starting network" },
      { label: "you saw the failure at the end", seen: "health: api unreachable, giving up" },
    ],
    debrief:
      "You now have a way to look at a 2GB log without waiting for it. `tail -f` goes one step further and stays open, " +
      "printing new lines as a running program writes them — that is how people watch a deploy.",
  },
  {
    id: "count-with-wc",
    chapter: "reading-files",
    difficulty: "EASY",
    timeBudget: null,
    title: "Count without counting",
    concept:
      "`wc` (word count) reports how many lines, words and characters something contains. `wc -l` gives just the line " +
      "count, which is the one that matters most: how many errors are in this log, how many users are in this file. " +
      "Reading the number off the screen and writing it down by hand is fine — later you will make the shell do that too.",
    newCommands: [{ name: "wc -l", gloss: "count the lines in a file" }],
    task:
      "Find out how many lines are in `~/access.log`, then record that number — and nothing else — as the only line of " +
      "a new file called `~/count.txt`.",
    hints: [
      "One command tells you the number. Then you write that number into a file the way you already know how.",
      "`wc -l access.log` prints the count next to the file name. `wc -l < access.log` prints the bare number.",
      "Run `wc -l ~/access.log`, read the number, then `echo 8 > ~/count.txt` — using whatever number you saw.",
    ],
    setup: `cat > ~/access.log <<'EOF'
10.0.0.4 GET /
10.0.0.9 GET /login
10.0.0.4 POST /login
10.0.0.4 GET /dashboard
10.0.0.7 GET /
10.0.0.9 GET /dashboard
10.0.0.7 GET /pricing
10.0.0.4 GET /logout
EOF`,
    checks: [
      { label: "count.txt exists", script: "test -f ~/count.txt" },
      { label: "it holds the right number of lines", script: "test \"$(cat ~/count.txt)\" = 8" },
    ],
    debrief:
      "`wc -l` is the most-used command in the whole toolkit, because almost every question about a log ends up being " +
      "\"how many?\". In two chapters you will feed it the output of another command instead of a file.",
  },
  {
    id: "slice-out-the-middle",
    chapter: "reading-files",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Cut a slice out of the middle",
    concept:
      "`head` and `tail` only see the ends, but combining them reaches anywhere: the first 7 lines, then the last 3 of " +
      "those, is lines 5 to 7. Doing that needs somewhere to put the intermediate result, so you write it to a temporary " +
      "file and then read from that. It works, and it is clumsy — hold on to that feeling.",
    newCommands: [],
    task:
      "`~/report.txt` has 10 numbered lines. Put exactly lines 5, 6 and 7 into a new file called `~/slice.txt`, in order. " +
      "You may use a temporary file to get there.",
    hints: [
      "Work from one end at a time. Which of the two commands gets you a chunk that *ends* at line 7?",
      "`head -7 report.txt > tmp.txt` gives you lines 1-7. The last 3 lines of that file are the ones you want.",
      "`head -7 ~/report.txt > ~/tmp.txt`, then `tail -3 ~/tmp.txt > ~/slice.txt`.",
    ],
    setup: `cat > ~/report.txt <<'EOF'
line one
line two
line three
line four
line five
line six
line seven
line eight
line nine
line ten
EOF`,
    checks: [
      { label: "slice.txt exists", script: "test -f ~/slice.txt" },
      { label: "it has exactly 3 lines", script: "test \"$(wc -l < ~/slice.txt)\" = 3" },
      { label: "it starts at line five", script: "test \"$(head -1 ~/slice.txt)\" = 'line five'" },
      { label: "it ends at line seven", script: "test \"$(tail -1 ~/slice.txt)\" = 'line seven'" },
    ],
    debrief:
      "The temporary file was the annoying part, and it is entirely avoidable: `head -7 report.txt | tail -3` does the " +
      "whole thing in one line with no file in between. That `|` is the next big idea.",
  },
];
