import type { Lesson } from "../lesson";

/* Chapter 03. Copying, renaming, deleting — and the fact that deleting here has
   no undo. FS-002 from the old content is the second lesson, rewritten. */

export const copyMoveDelete: Lesson[] = [
  {
    id: "copy-a-file",
    chapter: "copy-move-delete",
    difficulty: "EASY",
    timeBudget: null,
    title: "Make a copy before you touch anything",
    concept:
      "`cp source destination` copies a file. The original stays exactly as it was, and you get a second independent " +
      "file — change one and the other is unaffected. Taking a copy before editing a configuration file is the oldest " +
      "habit in system administration, because it is the cheapest way to be able to undo.",
    newCommands: [{ name: "cp", gloss: "copy a file to a new name or into another directory" }],
    task:
      "Back up `~/config.ini` to `~/config.ini.bak`, then change the original so its `mode` line reads `mode=live` " +
      "instead of `mode=test`. The backup must still say `mode=test`.",
    hints: [
      "Copy first, edit second. Order matters — a backup taken after the change is not a backup.",
      "`cp config.ini config.ini.bak` makes the copy. The file only has one line, so you can rewrite it wholesale with `>`.",
      '`cp ~/config.ini ~/config.ini.bak`, then `echo "mode=live" > ~/config.ini`.',
    ],
    setup: "echo 'mode=test' > ~/config.ini",
    checks: [
      { label: "the backup exists", script: "test -f ~/config.ini.bak" },
      { label: "the backup still says mode=test", script: "grep -qx 'mode=test' ~/config.ini.bak" },
      { label: "the original now says mode=live", script: "grep -qx 'mode=live' ~/config.ini" },
    ],
    debrief:
      "The two files are now completely separate. That is worth knowing before the links chapter, where you will make " +
      "two names that are genuinely the same file.",
  },
  {
    id: "rename-and-move",
    chapter: "copy-move-delete",
    difficulty: "EASY",
    timeBudget: null,
    title: "Renaming and moving are the same thing",
    concept:
      "Linux has no rename command, because it does not need one. `mv` moves a file, and moving it to a different name " +
      "in the same directory *is* renaming it. Give `mv` a directory as the destination and it moves the file there " +
      "keeping its name. Unlike `cp`, nothing is left behind.",
    newCommands: [{ name: "mv", gloss: "move a file, or rename it — the same operation" }],
    task:
      "In your home directory: create `handoff.txt`, copy it to `handoff.bak`, then rename that copy to `handoff.final`. " +
      "When you are done `handoff.txt` and `handoff.final` should exist and `handoff.bak` should not.",
    hints: [
      "Three commands: create, copy, rename. The last one does not need `cp`.",
      "`touch` creates, `cp` copies, and `mv handoff.bak handoff.final` renames — after which the `.bak` name is gone " +
        "because `mv` does not leave a copy behind.",
      "`touch handoff.txt`, `cp handoff.txt handoff.bak`, `mv handoff.bak handoff.final`.",
    ],
    checks: [
      { label: "handoff.txt exists", script: "test -f ~/handoff.txt" },
      { label: "handoff.final exists", script: "test -f ~/handoff.final" },
      { label: "handoff.bak is gone", script: "test ! -e ~/handoff.bak" },
    ],
    debrief:
      "`mv` is also how files get tidied into directories: `mv *.log logs/` sweeps every log file into `logs/` in one go.",
  },
  {
    id: "copy-a-directory",
    chapter: "copy-move-delete",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Copy a whole tree",
    concept:
      "`cp` refuses to copy a directory on its own — it only understands single files until you tell it otherwise. " +
      "`-r` (recursive) means \"and everything inside, all the way down\". Recursive is a word worth recognising: the " +
      "same `-r` appears on `rm`, where it is far less forgiving.",
    newCommands: [{ name: "cp -r", gloss: "copy a directory and everything inside it" }],
    task: "Copy the whole `~/site` directory to `~/site-backup`, including the files nested inside it.",
    hints: [
      "A plain `cp` will tell you it is omitting a directory. Take the hint.",
      "`cp -r site site-backup` copies the tree. Check it with `ls site-backup`.",
      "`cp -r ~/site ~/site-backup`",
    ],
    setup: "mkdir -p ~/site/css && echo '<h1>hi</h1>' > ~/site/index.html && echo 'body{}' > ~/site/css/main.css",
    checks: [
      { label: "site-backup exists", script: "test -d ~/site-backup" },
      { label: "the nested css file came with it", script: "test -f ~/site-backup/css/main.css" },
      { label: "the original site is untouched", script: "test -f ~/site/index.html" },
    ],
    debrief:
      "`-r` walked the whole tree without you naming a single file inside it. That is the shape of most powerful Linux " +
      "options: they describe the scope, not the work.",
  },
  {
    id: "delete-carefully",
    chapter: "copy-move-delete",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Delete, and understand there is no bin",
    concept:
      "`rm` removes a file immediately. There is no recycle bin, no undo, and no confirmation. `rmdir` removes a " +
      "directory but only if it is already empty, which makes it the safe choice — it refuses rather than destroying " +
      "contents. `rm -r` removes a directory and everything in it, which is the command that ends careers when aimed " +
      "at the wrong path.",
    newCommands: [
      { name: "rm", gloss: "remove a file, permanently and immediately" },
      { name: "rmdir", gloss: "remove a directory, but only if it is empty" },
      { name: "rm -r", gloss: "remove a directory and everything inside it" },
    ],
    task:
      "Clean up `~/scratch`: delete the file `~/scratch/junk.tmp`, remove the whole `~/scratch/old` directory and its " +
      "contents, and remove the now-empty `~/scratch/empty` directory using the command that only works on empty " +
      "directories. Leave `~/scratch/keep.txt` alone.",
    hints: [
      "Three different removals: one file, one full directory, one empty directory. Read the file names before you type.",
      "`rm` for the file, `rm -r` for the directory with things in it, `rmdir` for the empty one.",
      "`rm ~/scratch/junk.tmp`, `rm -r ~/scratch/old`, `rmdir ~/scratch/empty`.",
    ],
    setup:
      "mkdir -p ~/scratch/old ~/scratch/empty && touch ~/scratch/junk.tmp ~/scratch/old/a.log ~/scratch/old/b.log && echo important > ~/scratch/keep.txt",
    checks: [
      { label: "junk.tmp is gone", script: "test ! -e ~/scratch/junk.tmp" },
      { label: "the old directory and its contents are gone", script: "test ! -e ~/scratch/old" },
      { label: "the empty directory is gone", script: "test ! -e ~/scratch/empty" },
      { label: "keep.txt survived", script: "grep -qx important ~/scratch/keep.txt" },
    ],
    debrief:
      "Nothing you just deleted is recoverable. On a real machine the habit that saves you is running `ls` on the path " +
      "first — look at what you are about to destroy, then destroy it.",
  },
];
