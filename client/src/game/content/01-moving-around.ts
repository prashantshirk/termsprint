import type { Lesson } from "../lesson";

/* Chapter 01. Movement. Note none of these check "are you standing in X" —
   which directory a shell is sitting in is invisible from outside it, and
   standing somewhere was never the learning objective anyway. Each lesson asks
   for something to be *left* in the right place instead, which is the same
   skill with a visible result. */

export const movingAround: Lesson[] = [
  {
    id: "step-into-a-directory",
    chapter: "moving-around",
    difficulty: "EASY",
    timeBudget: null,
    title: "Step into a directory",
    concept:
      "Directories are what Linux calls folders, and they nest inside each other like boxes. `cd` (change directory) " +
      "walks you into one, and from then on every command you type acts on where you are standing. Writing a plain name " +
      "like `notes` means \"the notes directory right here\" — that is a relative path.",
    newCommands: [{ name: "cd", gloss: "change directory — walk into one" }],
    task:
      "There is a directory called `projects` in your home directory. Walk into it and leave a file called `started.txt` " +
      "inside, containing the word `here`.",
    hints: [
      "Walk in first, then create the file. `pwd` will confirm you actually moved.",
      "`cd projects` steps in. Once inside, `echo here > started.txt` writes the file where you are standing.",
      "`cd projects`, then `echo here > started.txt`.",
    ],
    setup: "mkdir -p ~/projects",
    checks: [
      { label: "started.txt exists inside projects", script: "test -f ~/projects/started.txt" },
      { label: "it contains the word here", script: "grep -qx here ~/projects/started.txt" },
    ],
    debrief:
      "Because you had moved first, the plain name `started.txt` meant \"in projects\". Where you are standing silently " +
      "changes what every relative path means — which is why `pwd` is the first thing to check when something lands in " +
      "the wrong place.",
  },
  {
    id: "go-back-up",
    chapter: "moving-around",
    difficulty: "EASY",
    timeBudget: null,
    title: "Climb back out",
    concept:
      "Two names mean something special everywhere in Linux. `.` is the directory you are in, and `..` is the one " +
      "directly above it — its parent. So `cd ..` climbs out by one level, and you can chain it: `cd ../..` climbs two. " +
      "There is also `~`, which always means your home directory, no matter how deep you have wandered.",
    newCommands: [
      { name: "..", gloss: "the parent of the current directory" },
      { name: "~", gloss: "your home directory, from anywhere" },
    ],
    task:
      "Walk all the way down to `~/projects/alpha/build`. Then, without typing the word `projects` again, climb one " +
      "level back up and leave a file called `note.txt` there.",
    hints: [
      "Get down there first with one `cd`, then find the shorthand for the directory above you.",
      "`cd ..` moves you up one level. Do that first, then create the file.",
      "`cd ~/projects/alpha/build`, then `cd ..`, then `touch note.txt`.",
    ],
    setup: "mkdir -p ~/projects/alpha/build",
    checks: [
      { label: "note.txt sits in ~/projects/alpha", script: "test -f ~/projects/alpha/note.txt" },
      { label: "nothing was left behind in build/", script: "test ! -e ~/projects/alpha/build/note.txt" },
    ],
    debrief:
      "`..` is how you move around without knowing full paths, and it works inside any command, not just `cd` — " +
      "`cat ../file.txt` reads a file one level up without moving at all.",
  },
  {
    id: "absolute-paths",
    chapter: "moving-around",
    difficulty: "EASY",
    timeBudget: null,
    title: "Paths that work from anywhere",
    concept:
      "A path starting with `/` is absolute: it is measured from the very top of the filesystem, so it means the same " +
      "thing no matter where you are standing. `/tmp` is one such place — a directory for temporary files that every " +
      "user can write to. A path that does not start with `/` is relative, and depends on where you are.",
    newCommands: [{ name: "/", gloss: "at the start of a path: measure from the top of the filesystem" }],
    task:
      "From wherever you happen to be, create a directory `/tmp/handover` and put a file `manifest.txt` inside it " +
      "containing the line `ready to ship`. Do not move out of your home directory to do it.",
    hints: [
      "You can act on a distant directory without walking there, if you name it fully.",
      "`mkdir /tmp/handover` creates it from anywhere. Then point `echo` at the full path of the file.",
      '`mkdir /tmp/handover`, then `echo "ready to ship" > /tmp/handover/manifest.txt`.',
    ],
    checks: [
      { label: "/tmp/handover exists", script: "test -d /tmp/handover" },
      { label: "manifest.txt is inside it", script: "test -f /tmp/handover/manifest.txt" },
      { label: "it says: ready to ship", script: "grep -qx 'ready to ship' /tmp/handover/manifest.txt" },
    ],
    debrief:
      "Absolute paths are what scripts and cron jobs use, because they cannot assume where they will be run from. " +
      "When a command mysteriously works in one directory and not another, a relative path is usually the reason.",
  },
  {
    id: "hidden-files",
    chapter: "moving-around",
    difficulty: "EASY",
    timeBudget: null,
    title: "Files that hide from you",
    concept:
      "Any file whose name starts with a dot is hidden: `ls` skips it by default. This is not security, it is tidiness — " +
      "configuration files live in your home directory as dotfiles so they stay out of the way. `ls -a` shows " +
      "everything, dots included.",
    newCommands: [{ name: "ls -a", gloss: "list all entries, including hidden dotfiles" }],
    task: "Something in your home directory is hidden and holds a code word. Find it and read it out.",
    hints: [
      "A plain `ls` is not going to show you this one.",
      "`ls -a` reveals hidden files. Once you can see its name, read it the same way you read any file.",
      "Run `ls -a`, then `cat .secret`.",
    ],
    setup: "echo 'codeword: mockingbird' > ~/.secret",
    checks: [{ label: "you read the hidden file", seen: "codeword: mockingbird" }],
    debrief:
      "The dot convention is why your home directory looks empty but holds dozens of settings files. `ls -a` is the " +
      "first thing to try when a file you know exists refuses to appear.",
  },
];
