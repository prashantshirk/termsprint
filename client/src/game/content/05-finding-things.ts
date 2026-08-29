import type { Lesson } from "../lesson";

/* Chapter 05. Searching. `grep` looks inside files, `find` looks at names, and
   `*` is expanded by the shell before the command ever runs — that last one
   surprises people, so it gets its own lesson. */

export const findingThings: Lesson[] = [
  {
    id: "grep-for-a-word",
    chapter: "finding-things",
    difficulty: "EASY",
    timeBudget: null,
    title: "Pull the interesting lines out of a log",
    concept:
      "`grep pattern file` prints only the lines that contain the pattern, throwing away everything else. That is the " +
      "whole idea, and it is what makes a 50,000-line log usable: you stop reading the log and start asking it " +
      "questions. Because `grep` prints its results like any other command, `>` can send them straight into a file.",
    newCommands: [{ name: "grep", gloss: "print only the lines that contain a pattern" }],
    task:
      "`~/app.log` is mostly noise. Collect every line containing `ERROR` into a new file `~/errors.txt`, keeping only " +
      "those lines.",
    hints: [
      "One command finds the lines. You already know the character that captures output into a file.",
      "`grep ERROR app.log` prints the matching lines to the screen. Redirect that instead of reading it.",
      "`grep ERROR ~/app.log > ~/errors.txt`",
    ],
    setup: `cat > ~/app.log <<'EOF'
INFO  starting worker pool
INFO  cache warmed in 40ms
ERROR upstream timeout on /orders
INFO  request completed in 12ms
WARN  retry queue depth 40
ERROR upstream timeout on /orders
INFO  request completed in 9ms
ERROR payment gateway refused connection
INFO  shutting down cleanly
EOF`,
    checks: [
      { label: "errors.txt exists", script: "test -f ~/errors.txt" },
      { label: "it has exactly the 3 ERROR lines", script: "test \"$(wc -l < ~/errors.txt)\" = 3" },
      { label: "the payment failure is in there", script: "grep -q 'payment gateway refused' ~/errors.txt" },
      { label: "none of the INFO noise came with it", script: "! grep -q INFO ~/errors.txt" },
    ],
    debrief:
      "You just built a filter. Every serious piece of shell work is some version of this: take a big stream of text, " +
      "keep the part that answers your question, and put it somewhere useful.",
  },
  {
    id: "grep-ignoring-case",
    chapter: "finding-things",
    difficulty: "EASY",
    timeBudget: null,
    title: "When the case does not match",
    concept:
      "`grep` is literal to a fault: `error` does not match `ERROR`. `-i` makes it ignore case, which matters because " +
      "real logs are written by several programs that never agreed on a convention. `-n` prints the line number next to " +
      "each match, so you can go straight to that line in an editor. `-c` prints just how many lines matched.",
    newCommands: [
      { name: "grep -i", gloss: "match regardless of upper or lower case" },
      { name: "grep -n", gloss: "show the line number of each match" },
      { name: "grep -c", gloss: "print how many lines matched instead of the lines" },
    ],
    task:
      "`~/mixed.log` mentions timeouts in three different spellings. Work out how many lines mention `timeout` in any " +
      "case, and write that number as the only line of `~/timeouts.txt`.",
    hints: [
      "A plain `grep timeout` will miss most of them. There is a one-letter option for exactly this.",
      "`grep -i timeout mixed.log` finds them all. `grep -ic timeout mixed.log` gives you the count directly.",
      "Run `grep -ic timeout ~/mixed.log`, then `echo 4 > ~/timeouts.txt` using the number it printed.",
    ],
    setup: `cat > ~/mixed.log <<'EOF'
db: connection ok
api: Timeout waiting for db
worker: retrying
api: TIMEOUT waiting for db
cache: hit ratio 0.92
nginx: upstream timeout
worker: done
proxy: Timeout after 30s
EOF`,
    checks: [
      { label: "timeouts.txt exists", script: "test -f ~/timeouts.txt" },
      { label: "the count is right", script: "test \"$(cat ~/timeouts.txt)\" = 4" },
    ],
    debrief:
      "`-i` is the option to try first whenever a search you are certain about comes back empty. The second thing to " +
      "check is whether you are searching the file you think you are.",
  },
  {
    id: "find-by-name",
    chapter: "finding-things",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Find a file you cannot see",
    concept:
      "`grep` searches *inside* files. `find` searches for the files themselves, by name, walking down through every " +
      "subdirectory for you. `find WHERE -name WHAT` is the shape: `find . -name notes.txt` means \"starting here, " +
      "anything called notes.txt, however deep\". It is how you locate something when you only remember its name.",
    newCommands: [{ name: "find", gloss: "search a directory tree for files by name" }],
    task:
      "Somewhere under `~/vault` — several levels down — there is a file called `passphrase.txt`. Find it, read what it " +
      "says, and copy it to `~/passphrase.txt` so it is easy to reach.",
    hints: [
      "Do not go hunting with `cd` and `ls`. One command will report the full path for you.",
      "`find ~/vault -name passphrase.txt` prints the path. You can then paste that path into `cat` and `cp`.",
      "`find ~/vault -name passphrase.txt`, then `cat` the path it prints, then `cp <that path> ~/passphrase.txt`.",
    ],
    setup:
      "mkdir -p ~/vault/2023/q4/archive ~/vault/2024/q1 && echo 'nothing here' > ~/vault/2024/q1/readme.txt && echo 'passphrase: copper-lantern-49' > ~/vault/2023/q4/archive/passphrase.txt",
    checks: [
      { label: "you read the passphrase", seen: "copper-lantern-49" },
      { label: "a copy sits in your home directory", script: "test -f ~/passphrase.txt" },
      { label: "the copy has the right contents", script: "grep -q 'copper-lantern-49' ~/passphrase.txt" },
      { label: "the original is still in the vault", script: "test -f ~/vault/2023/q4/archive/passphrase.txt" },
    ],
    debrief:
      "`find` also matches partial names — `find . -name '*.log'` finds every log file in a tree. Quote the pattern when " +
      "you do that, and the next lesson explains why.",
  },
  {
    id: "wildcards",
    chapter: "finding-things",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "One star, many files",
    concept:
      "`*` means \"any run of characters\", so `*.log` means every name ending in `.log`. The important part is who does " +
      "the work: the *shell* expands `*.log` into the actual list of file names before the command runs, so `mv *.log " +
      "logs/` is really `mv a.log b.log c.log logs/`. The command never sees the star. `?` works the same way but matches " +
      "exactly one character.",
    newCommands: [
      { name: "*", gloss: "in a filename: match any run of characters" },
      { name: "?", gloss: "in a filename: match exactly one character" },
    ],
    task:
      "`~/inbox` is a mess. Move every `.log` file into `~/inbox/logs`, and every `.tmp` file into `~/inbox/trash`, " +
      "without naming a single file individually. Leave `notes.md` where it is.",
    hints: [
      "Two moves, one per file type. Neither of them should contain a file name you typed out yourself.",
      "`mkdir` the two destinations first. Then `mv ~/inbox/*.log ~/inbox/logs/` sweeps every log in one go.",
      "`mkdir ~/inbox/logs ~/inbox/trash`, then `mv ~/inbox/*.log ~/inbox/logs/`, then `mv ~/inbox/*.tmp ~/inbox/trash/`.",
    ],
    setup:
      "mkdir -p ~/inbox && touch ~/inbox/api.log ~/inbox/worker.log ~/inbox/nginx.log ~/inbox/cache.tmp ~/inbox/session.tmp && echo 'keep me' > ~/inbox/notes.md",
    checks: [
      { label: "all three logs are in logs/", script: "test \"$(ls ~/inbox/logs | wc -l)\" = 3" },
      { label: "both temp files are in trash/", script: "test \"$(ls ~/inbox/trash | wc -l)\" = 2" },
      { label: "nothing was left loose in inbox/", script: "! ls ~/inbox/*.log ~/inbox/*.tmp >/dev/null 2>&1" },
      { label: "notes.md was not touched", script: "grep -qx 'keep me' ~/inbox/notes.md" },
    ],
    debrief:
      "Because the shell expands the star first, `rm *` is genuinely dangerous — the command receives every name in the " +
      "directory. `ls` first, with the same pattern, is how you see what a star is about to hand over.",
  },
];
