import type { Lesson } from "../lesson";

/* Chapter 02. Creating things, and the single most important character in the
   shell: `>`. FS-001 from the old content lives on here, rewritten — the
   original demanded the learner also finish standing inside the directory,
   which failed anyone who tidied up after themselves. */

export const makingThings: Lesson[] = [
  {
    id: "make-a-directory",
    chapter: "making-things",
    difficulty: "EASY",
    timeBudget: null,
    title: "Make your first folder and file",
    concept:
      "`mkdir` (make directory) creates a folder. `>` is the character that changes everything: it takes whatever a " +
      "command was about to print on your screen and puts it in a file instead. So `echo hello` prints `hello`, while " +
      "`echo hello > notes.txt` writes `hello` into `notes.txt` and prints nothing. If the file did not exist, `>` " +
      "creates it.",
    newCommands: [
      { name: "mkdir", gloss: "make a new directory" },
      { name: "echo", gloss: "print a line of text" },
      { name: ">", gloss: "send output into a file instead of the screen" },
    ],
    task:
      "Make a directory called `lab`, and put a file inside it called `incident.log` containing exactly the line " +
      "`disk pressure rising`.",
    hints: [
      "Make the directory first. You can either step into it or write to it by name.",
      "`mkdir lab` creates it. To write a line into a new file, point `echo` at the file with `>`.",
      '`mkdir lab`, then `echo "disk pressure rising" > lab/incident.log`.',
    ],
    checks: [
      { label: "a directory called lab exists", script: "test -d ~/lab" },
      { label: "it contains incident.log", script: "test -f ~/lab/incident.log" },
      { label: "the file says: disk pressure rising", script: "grep -qx 'disk pressure rising' ~/lab/incident.log" },
    ],
    debrief:
      "That one `>` character is how most of Linux writes files. Notice nothing checked whether you stepped into `lab` " +
      "or wrote to `lab/incident.log` from outside — either route produced the same result, and the result is what counts.",
  },
  {
    id: "empty-files-and-deep-paths",
    chapter: "making-things",
    difficulty: "EASY",
    timeBudget: null,
    title: "Empty files and deep folders",
    concept:
      "`touch` makes an empty file, or updates the timestamp of one that already exists. `mkdir` normally refuses to " +
      "create a directory inside one that does not exist yet — `mkdir -p` (parents) builds the whole chain in one go. " +
      "Options like `-p` are how one command does several jobs.",
    newCommands: [
      { name: "touch", gloss: "create an empty file, or update its timestamp" },
      { name: "mkdir -p", gloss: "create a directory and any missing parents above it" },
    ],
    task:
      "Build the path `~/site/assets/img` in a single command, then leave an empty file called `.gitkeep` in the " +
      "deepest directory.",
    hints: [
      "A plain `mkdir` will complain that `site` does not exist. There is an option that fixes exactly that.",
      "`mkdir -p site/assets/img` builds all three levels. `touch` makes an empty file.",
      "`mkdir -p ~/site/assets/img`, then `touch ~/site/assets/img/.gitkeep`.",
    ],
    checks: [
      { label: "the whole path ~/site/assets/img exists", script: "test -d ~/site/assets/img" },
      { label: ".gitkeep is in the deepest directory", script: "test -f ~/site/assets/img/.gitkeep" },
      { label: ".gitkeep is empty", script: "test ! -s ~/site/assets/img/.gitkeep" },
    ],
    debrief:
      "Empty files sound useless, but they are how tools mark a place — `.gitkeep` exists purely so an otherwise empty " +
      "directory survives in version control.",
  },
  {
    id: "append-without-losing",
    chapter: "making-things",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Add a line without wiping the file",
    concept:
      "`>` is destructive, and this catches everyone once: it empties the file before writing, so a second `>` throws " +
      "away the first line. `>>` appends instead, adding to the end and leaving what was there alone. One extra " +
      "character is the difference between adding a log line and deleting the log.",
    newCommands: [{ name: ">>", gloss: "append output to the end of a file, keeping what is there" }],
    task:
      "`~/deploy.log` already has one line in it. Add two more lines, `step two ok` and `step three ok`, so the file " +
      "ends up with all three in order and the original line still first.",
    hints: [
      "If you use `>` here you will lose the line that is already in the file. There is a variant that adds instead.",
      "`>>` appends. Run it twice, once per line, and `cat` the file to check the order.",
      '`echo "step two ok" >> ~/deploy.log`, then `echo "step three ok" >> ~/deploy.log`.',
    ],
    setup: "echo 'step one ok' > ~/deploy.log",
    checks: [
      { label: "the original first line survived", script: "test \"$(head -1 ~/deploy.log)\" = 'step one ok'" },
      { label: "step two ok was added", script: "grep -qx 'step two ok' ~/deploy.log" },
      { label: "step three ok is last", script: "test \"$(tail -1 ~/deploy.log)\" = 'step three ok'" },
    ],
    debrief:
      "Every log file on a real server is written with `>>`. If you ever truncate one by accident, this is the character " +
      "that did it.",
  },
];
