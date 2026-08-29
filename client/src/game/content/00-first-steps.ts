import type { Lesson } from "../lesson";

/* Chapter 00. Assumes the reader has never typed a command. Nothing here
   changes the machine, so these grade on what the terminal printed — the
   outcome of looking is that you saw something. */

export const firstSteps: Lesson[] = [
  {
    id: "find-your-bearings",
    chapter: "first-steps",
    difficulty: "EASY",
    timeBudget: null,
    title: "Find your bearings",
    concept:
      "That block of text on the left of the terminal is the prompt. It is the computer saying it is ready and waiting. " +
      "You type a command, press Enter, and the machine answers on the next line. Nothing happens until you press Enter, " +
      "so there is no way to break anything by typing. Every command here is real — this is an actual Linux machine " +
      "running inside your browser.",
    newCommands: [
      { name: "pwd", gloss: "print working directory — where you are right now" },
      { name: "ls", gloss: "list what is in the current directory" },
      { name: "cat", gloss: "print the contents of a file to the screen" },
    ],
    task:
      "Work out which directory you are standing in, see what is in it, and read the file that is waiting for you there.",
    hints: [
      "Three commands, one at a time. Start by asking where you are.",
      "`pwd` answers where you are. `ls` lists what is here. Once you can see the file's name, `cat` prints what is inside it.",
      "Type `pwd`, then `ls`, then `cat welcome.txt`.",
    ],
    setup: "echo 'you made it inside a real linux machine' > ~/welcome.txt",
    checks: [
      { label: "you found out where you are", seen: "/root" },
      { label: "you read what welcome.txt says", seen: "you made it inside a real linux machine" },
    ],
    debrief:
      "`/root` is your home directory — your own corner of the machine, the place a terminal drops you into. " +
      "Almost everything you do from here starts by knowing where you are.",
  },
  {
    id: "meet-the-machine",
    chapter: "first-steps",
    difficulty: "EASY",
    timeBudget: null,
    title: "Meet the machine",
    concept:
      "Linux always knows who is typing. Every file belongs to a user, and what you are allowed to do depends on which " +
      "user you are. You are logged in as `root`, the administrator — the account that is allowed to do anything, which " +
      "is exactly why real servers avoid using it for everyday work.",
    newCommands: [
      { name: "whoami", gloss: "print the name of the user you are logged in as" },
      { name: "id", gloss: "print your user and group numbers as well as names" },
      { name: "uname", gloss: "print information about the system itself" },
    ],
    task: "Find out which user you are — including your numeric user id — and what kind of machine this is.",
    hints: [
      "One command tells you your name, another tells you your numbers, a third describes the machine.",
      "`whoami` gives the name. `id` gives the numbers behind it. `uname -a` describes the system.",
      "Type `id`, then `uname -a`.",
    ],
    checks: [
      { label: "you found your user id", seen: "uid=0(root)" },
      { label: "you identified the system", seen: "Linux" },
    ],
    debrief:
      "`uid=0` is what actually makes you root — the name is just a label on the number. When you later see a file " +
      "refuse to open, it will be because of that number.",
  },
  {
    id: "ask-a-command",
    chapter: "first-steps",
    difficulty: "EASY",
    timeBudget: null,
    title: "Make a command explain itself",
    concept:
      "Nobody memorises Linux. Commands take extra words called options, usually starting with a dash, and there are far " +
      "too many to remember. So commands carry their own instructions: ask one for help and it lists what it can do. " +
      "Learning to read that list is worth more than memorising any single command.",
    newCommands: [{ name: "--help", gloss: "an option almost every command accepts: describe yourself" }],
    task: "Get `ls` to print its own usage information, then use something you learn from it to list this directory in long form, one file per line with details.",
    hints: [
      "Ask the command itself rather than searching the internet.",
      "`ls --help` prints the list of options. Look for the one described as a long listing.",
      "Run `ls --help`, then `ls -l`.",
    ],
    setup: "echo draft > ~/report.txt",
    checks: [
      { label: "ls printed its usage information", seen: "Usage: ls" },
      { label: "you listed the directory in long form", seen: "rw-" },
    ],
    debrief:
      "That long listing is dense on purpose — permissions, owner, size and date in one line. You will decode every " +
      "column of it later. For now, knowing `--help` exists means no command is ever a dead end.",
  },
];
