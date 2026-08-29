import type { Lesson } from "../lesson";

/* Chapter 06. Pipes, and the last of the three redirections. This is the first
   timed chapter — by now the commands are familiar enough that a clock adds
   pressure rather than panic. TX-004 from the old content is the capstone,
   rewritten: the original secretly required literal strings its briefing never
   mentioned, so here the log is seeded by `setup` and the task is about the
   pipeline, not about guessing the data. */

export const pipes: Lesson[] = [
  {
    id: "first-pipe",
    chapter: "pipes",
    difficulty: "MEDIUM",
    timeBudget: 240,
    title: "Join two commands with a pipe",
    concept:
      "`|` takes what the command on the left prints and feeds it to the command on the right as input, instead of " +
      "putting it on your screen. No temporary file, no waiting — the two run at the same time. `sort` puts lines in " +
      "order and `uniq` collapses *adjacent* identical lines, which is why `uniq` is almost always used after `sort`: " +
      "unsorted duplicates are not adjacent, so `uniq` alone misses them.",
    newCommands: [
      { name: "|", gloss: "send one command's output into the next command's input" },
      { name: "sort", gloss: "print lines in order" },
      { name: "uniq", gloss: "collapse repeated adjacent lines into one" },
    ],
    task:
      "`~/attendees.txt` has repeated names in no particular order. Produce `~/guests.txt` containing each name exactly " +
      "once, in alphabetical order.",
    hints: [
      "Two commands, one pipe, then a redirect into the file. Think about which order they have to go in.",
      "`sort attendees.txt | uniq` prints the deduplicated list. Sorting has to happen first for `uniq` to see the " +
        "duplicates next to each other.",
      "`sort ~/attendees.txt | uniq > ~/guests.txt`",
    ],
    setup: `cat > ~/attendees.txt <<'EOF'
priya
sam
anil
priya
mei
sam
anil
priya
EOF`,
    checks: [
      { label: "guests.txt exists", script: "test -f ~/guests.txt" },
      { label: "each name appears once — 4 lines", script: "test \"$(wc -l < ~/guests.txt)\" = 4" },
      { label: "it is in alphabetical order", script: "test \"$(head -1 ~/guests.txt)\" = anil" },
      { label: "nobody was lost", script: "grep -qx mei ~/guests.txt" },
    ],
    debrief:
      "`sort -u` would have done both jobs at once, and on a real machine you would use it. The pipe is the more " +
      "important half of what you just learned: it works between *any* two commands, not just these two.",
  },
  {
    id: "chain-three",
    chapter: "pipes",
    difficulty: "MEDIUM",
    timeBudget: 300,
    title: "Chain as many as you like",
    concept:
      "Pipes chain without limit: `a | b | c` sends a's output through b and then through c. Each stage does one small " +
      "thing, and the arrangement does something none of them could alone. This is the whole design of Linux — small " +
      "sharp tools, joined at the point of use, rather than one program with a hundred options.",
    newCommands: [{ name: "cut", gloss: "pull one column out of each line" }],
    task:
      "`~/requests.log` has one request per line, starting with the client's IP address. Work out how many *different* " +
      "IP addresses appear, and write that number as the only line of `~/clients.txt`.",
    hints: [
      "Four stages: keep only the IP part of each line, sort, remove duplicates, count. There is a command for the first " +
        "one you have not met yet.",
      "`cut -d' ' -f1 requests.log` keeps the first space-separated field. Then `sort`, `uniq`, and `wc -l` finish the job.",
      "`cut -d' ' -f1 ~/requests.log | sort | uniq | wc -l` prints the number — then `echo` it into the file.",
    ],
    setup: `cat > ~/requests.log <<'EOF'
10.0.0.4 GET /
10.0.0.9 GET /login
10.0.0.4 POST /login
198.51.100.2 GET /
10.0.0.4 GET /dashboard
10.0.0.9 GET /dashboard
203.0.113.7 GET /pricing
10.0.0.4 GET /logout
198.51.100.2 GET /pricing
EOF`,
    checks: [
      { label: "clients.txt exists", script: "test -f ~/clients.txt" },
      { label: "the number of distinct clients is right", script: "test \"$(cat ~/clients.txt)\" = 4" },
    ],
    debrief:
      "Four commands you already knew, in an order nobody had to teach you. Reading a long pipeline is just reading it " +
      "left to right and asking what shape the text is at each `|`.",
  },
  {
    id: "separate-the-errors",
    chapter: "pipes",
    difficulty: "HARD",
    timeBudget: 300,
    title: "Errors travel on a separate wire",
    concept:
      "Every command has two output streams, not one. Normal output goes to *stdout* and complaints go to *stderr*, and " +
      "they only look mixed because both land on your screen. `>` captures stdout alone, which is why an error message " +
      "still appears even when you have redirected output to a file. `2>` captures stderr, and `2>&1` says \"send stderr " +
      "wherever stdout is already going\".",
    newCommands: [
      { name: "2>", gloss: "send error messages to a file" },
      { name: "2>&1", gloss: "merge error messages into the normal output" },
    ],
    task:
      "Run `ls ~/present.txt ~/absent.txt` — one of those files exists and one does not — but split the results: the " +
      "successful listing into `~/out.txt`, and the error message into `~/err.txt`. Neither file should contain the other's " +
      "content, and nothing should appear on your screen.",
    hints: [
      "One command, two redirections on the same line. They can both be there at once.",
      "`> out.txt` catches the normal output. Errors need the stream number in front of the `>`.",
      "`ls ~/present.txt ~/absent.txt > ~/out.txt 2> ~/err.txt`",
    ],
    setup: "echo here > ~/present.txt; rm -f ~/absent.txt ~/out.txt ~/err.txt",
    checks: [
      { label: "out.txt holds the file that exists", script: "grep -q present.txt ~/out.txt" },
      { label: "out.txt holds nothing else", script: "test \"$(wc -l < ~/out.txt)\" = 1" },
      { label: "err.txt holds the complaint", script: "grep -q 'No such file' ~/err.txt" },
      { label: "the two streams did not get mixed", script: "! grep -q 'No such file' ~/out.txt" },
    ],
    debrief:
      "This is how every cron job and CI script is written: output one way, errors another, so a failure is findable at " +
      "3am. `2>/dev/null` is the same idea aimed at a bin — it throws error messages away entirely.",
  },
  {
    id: "build-a-report",
    chapter: "pipes",
    difficulty: "HARD",
    timeBudget: 360,
    title: "Answer a question nobody wrote a command for",
    concept:
      "`uniq -c` counts how many times each repeated line occurred, and `sort -n` sorts by number rather than " +
      "alphabetically — with `-r` to put the biggest first. Combined with what you already have, that answers \"which one " +
      "happened most?\", which no single command in Linux does. This is the point of the whole toolkit.",
    newCommands: [
      { name: "uniq -c", gloss: "count how many times each repeated line appeared" },
      { name: "sort -rn", gloss: "sort by number, largest first" },
    ],
    task:
      "One client in `~/traffic.log` made far more requests than any other. Find which one, and write that single line " +
      "of the answer into `~/busiest.txt`. Whether the count comes along with it is up to you.",
    hints: [
      "Start from the pipeline you built two lessons ago, then think about what `uniq` can do beyond removing duplicates.",
      "`cut -d' ' -f1 traffic.log | sort | uniq -c` gives you a count per IP. Sort *that* by number, biggest first, and " +
        "keep only the top line.",
      "`cut -d' ' -f1 ~/traffic.log | sort | uniq -c | sort -rn | head -1 > ~/busiest.txt`",
    ],
    setup: `cat > ~/traffic.log <<'EOF'
10.0.0.9 GET /
203.0.113.7 GET /
198.51.100.2 GET /login
203.0.113.7 GET /login
203.0.113.7 POST /login
10.0.0.9 GET /pricing
203.0.113.7 GET /dashboard
203.0.113.7 GET /orders
198.51.100.2 GET /
203.0.113.7 GET /orders
203.0.113.7 GET /logout
EOF`,
    checks: [
      { label: "busiest.txt exists", script: "test -f ~/busiest.txt" },
      { label: "it is a single line", script: "test \"$(wc -l < ~/busiest.txt)\" = 1" },
      { label: "it names the busiest client", script: "grep -q '203\\.0\\.113\\.7' ~/busiest.txt" },
      { label: "no other client crept in", script: "! grep -q '10\\.0\\.0\\.9' ~/busiest.txt" },
    ],
    debrief:
      "Six commands, none of which knows anything about web traffic, just answered a question about web traffic. Nothing " +
      "in this pipeline is specific to logs — swap the file and it counts anything.",
  },
];
