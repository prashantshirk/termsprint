import type { Lesson } from "../lesson";

/* Chapter 07. Permissions and ownership — the first chapter where the guest
   being real matters for grading, not just for flavour.

   Two facts about this guest shape every check here, verified by
   `pnpm vm:check`:

   1. BusyBox ships no `stat`, so a mode is read off `ls -l`, not `stat -c %a`:
      `ls -l file | grep -q '^-rw-------'` means "mode 600". `ls -n` gives the
      numeric owner and group for `chown` checks, because `ls -l` prints names
      with spacing that varies.
   2. `/root` is mode 700, so a `su nobody` check can never reach a file under
      `~/`. The files whose readability is graded live in `/tmp/vault`
      (mode 755, world-traversable) instead, and the `su` checks use absolute
      paths: as `nobody`, `~` expands to `/home`, which does not exist.
   3. There is no `useradd` (no shadow-utils). The users a lesson hands files
      to are added by appending to `/etc/passwd` and `/etc/group` in `setup`,
      which is exactly how a sysadmin did it before those tools existed.

   `root` bypasses permission checks, so `test -r` as root proves nothing — the
   checks that matter run the read as `nobody` instead. */

const DEPLOY_USER_SETUP =
  "grep -q '^deploy:' /etc/passwd || echo 'deploy:x:1000:1000:deploy:/home/deploy:/bin/sh' >> /etc/passwd; " +
  "grep -q '^web:' /etc/group || echo 'web:x:1001:' >> /etc/group";

export const permissions: Lesson[] = [
  {
    id: "read-the-mode",
    chapter: "permissions",
    difficulty: "EASY",
    timeBudget: null,
    title: "Read the mode, then lock the key down",
    concept:
      "`ls -l` starts every line with ten characters that say who may do what: one for the type (`-` a file, `d` a " +
      "directory), then three for the owner, three for the group, three for everyone else, each `r`, `w` or `x` — or " +
      "`-` where the permission is missing. `-rw-r--r--` means the owner can read and write, everyone else can only " +
      "read. `chmod 600 file` rewrites those nine characters to `-rw-------`: only the owner can read or write it.",
    newCommands: [
      { name: "ls -l", gloss: "long listing: modes, owner, group, size, name" },
      { name: "chmod", gloss: "change the mode (permissions) of a file" },
    ],
    task:
      "The staging deploy key at `/tmp/vault/deploy.key` is readable by everyone on this machine. Lock it down so " +
      "only its owner can read or write it — mode 600 — and confirm the new mode with `ls -l`.",
    hints: [
      "You already know how to look: `ls -l` shows the mode. The fix is one command with a three-digit number.",
      "The digits are owner, group, others. 6 is read plus write, 0 is nothing at all.",
      "`chmod 600 /tmp/vault/deploy.key`, then `ls -l /tmp/vault/deploy.key` to see `-rw-------`.",
    ],
    setup: "mkdir -p /tmp/vault && echo 'PRIVATE-KEY-DO-NOT-SHARE' > /tmp/vault/deploy.key && chmod 644 /tmp/vault/deploy.key",
    checks: [
      { label: "the key is mode 600", script: "ls -l /tmp/vault/deploy.key | grep -q '^-rw-------'" },
      {
        label: "nobody else can read it",
        script: "su nobody -s /bin/sh -c 'cat /tmp/vault/deploy.key' 2>&1 | grep -q 'Permission denied'",
      },
      { label: "you confirmed the new mode", seen: "-rw-------" },
    ],
    debrief:
      "A private key at 644 is not a private key. 600 is the first thing to check whenever a secret lands on a server, " +
      "and `ls -l` is how you check it — the mode string is the permission, not a comment about it.",
  },
  {
    id: "make-it-executable",
    chapter: "permissions",
    difficulty: "EASY",
    timeBudget: null,
    title: "Give a script permission to run",
    concept:
      "Reading a script and running it are different permissions. A file can be perfectly readable and still refuse to " +
      "execute, because the `x` in its mode is off. `chmod +x file` turns the execute bit on for everyone, and " +
      "`chmod u+x file` turns it on for the owner only — the `u`, `g` and `o` letters pick who the change applies to, " +
      "instead of rewriting all nine characters at once. A script also needs its first line to say which interpreter " +
      "runs it, which is what `#!/bin/sh` is for.",
    newCommands: [
      { name: "chmod +x", gloss: "turn the execute bit on" },
      { name: "chmod u+x", gloss: "turn the execute bit on for the owner only" },
    ],
    task:
      "`~/deploy.sh` is a deploy script that will not run: its execute bit is off. Turn it on, then run the script " +
      "and watch it print `deploy-ok`.",
    hints: [
      "One command changes the mode, and the change is the letter `x`, not a number this time.",
      "`chmod +x` works, and so does `chmod u+x`. Run it as `./deploy.sh` afterwards.",
      "`chmod +x ~/deploy.sh`, then `./deploy.sh`.",
    ],
    setup: "printf '#!/bin/sh\\necho deploy-ok\\n' > ~/deploy.sh && chmod 644 ~/deploy.sh",
    checks: [
      { label: "deploy.sh is executable", script: "ls -l ~/deploy.sh | grep -q '^-rwx'" },
      { label: "running it prints deploy-ok", seen: "deploy-ok" },
    ],
    debrief:
      "`Permission denied` on a script you can read almost always means the `x` bit, not the file. And the reverse " +
      "matters too: a file that should only ever be read must never be executable, or anyone who can read it can run it.",
  },
  {
    id: "lock-a-directory",
    chapter: "permissions",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Lock a directory, not just a file",
    concept:
      "A directory's mode means something slightly different from a file's. `r` on a directory lets you list what is " +
      "inside it, `w` lets you create and delete entries, and `x` lets you step into it and reach the files you " +
      "already know are there. That last one surprises people: without `x` on a directory, even a file you own inside " +
      "it is unreachable. `chmod 700` on a directory — full rights for the owner, nothing for anyone else — is how " +
      "private workspaces are made.",
    newCommands: [{ name: "chmod 700", gloss: "owner only: read, write and enter a directory" }],
    task:
      "`/tmp/vault/private` holds notes that are not for the whole machine. Lock the directory down to mode 700 so " +
      "only its owner can enter it.",
    hints: [
      "Directories take the same three digits as files. Which digit means \"everything for me, nothing for anyone else\"?",
      "700 is `rwx` for the owner and `---` for group and others. The directory is the thing to chmod, not the files in it.",
      "`chmod 700 /tmp/vault/private`, then `ls -ld /tmp/vault/private` to see `drwx------`.",
    ],
    setup: "mkdir -p /tmp/vault/private && echo 'eyes only' > /tmp/vault/private/notes.txt && chmod 755 /tmp/vault/private",
    checks: [
      { label: "private is mode 700", script: "ls -ld /tmp/vault/private | grep -q '^drwx------'" },
      {
        label: "nobody else can list it",
        script: "su nobody -s /bin/sh -c 'ls /tmp/vault/private' 2>&1 | grep -q 'Permission denied'",
      },
    ],
    debrief:
      "Locking the files inside a directory is not enough if the directory itself is open: anyone can list it, and " +
      "listing is how an attacker finds out what is worth opening. The directory's `x` is the gate, and 700 closes it.",
  },
  {
    id: "hand-it-over",
    chapter: "permissions",
    difficulty: "MEDIUM",
    timeBudget: null,
    title: "Hand a file to its new owner",
    concept:
      "Every file has an owner and a group, and `ls -l` prints both next to the mode. `chown user file` changes the " +
      "owner, `chown user:group file` changes both at once, and `chgrp group file` changes just the group. The names " +
      "come from `/etc/passwd` and `/etc/group` — the system's address book for users — so a name only works once it " +
      "is in there. Ownership is what decides whose `rwx` applies to you: the owner's letters, the group's letters, " +
      "or everyone else's.",
    newCommands: [
      { name: "chown", gloss: "change a file's owner, optionally its group too" },
      { name: "chgrp", gloss: "change a file's group" },
    ],
    task:
      "The site file `~/site/index.html` belongs to `root`, but the web worker runs as `deploy` in the `web` group. " +
      "Hand the file to `deploy:web` and confirm the handover.",
    hints: [
      "One command changes the owner and the group together. The shape is `user:group`, with a colon in the middle.",
      "`ls -l` shows the owner and group in columns three and four. You are aiming for `deploy` and `web`.",
      "`chown deploy:web ~/site/index.html`, then `ls -l ~/site/index.html`.",
    ],
    setup: `${DEPLOY_USER_SETUP}; mkdir -p ~/site && echo '<h1>hello</h1>' > ~/site/index.html`,
    checks: [
      {
        label: "the owner is deploy",
        script: "test \"$(ls -n ~/site/index.html | awk '{print $3}')\" = 1000",
      },
      {
        label: "the group is web",
        script: "test \"$(ls -n ~/site/index.html | awk '{print $4}')\" = 1001",
      },
      { label: "the file is still there", script: "test -f ~/site/index.html" },
    ],
    debrief:
      "Ownership is the other half of permissions: the mode says what each class of user may do, and ownership says " +
      "which class you are in. A file owned by the wrong user is locked to the right one, however generous its mode is.",
  },
  {
    id: "secure-the-drop",
    chapter: "permissions",
    difficulty: "HARD",
    timeBudget: 300,
    title: "Make a deploy drop production-safe",
    concept:
      "A deploy that arrives with loose modes and the wrong owner is a deploy that has not finished arriving. The " +
      "checklist is always the same: the owner and group are the service account, the directories are 750 so the " +
      "group can enter but the world cannot, scripts are executable but not writable by the group, secrets are 640 " +
      "so only the owner and the group can read them, and anything that should never have shipped is deleted. " +
      "`chown -R` does a whole tree at once, and `rm` on a file has no undo — which is why you list the directory " +
      "afterwards and read what is actually there.",
    newCommands: [
      { name: "chown -R", gloss: "change the owner of a whole directory tree" },
      { name: "chmod 750", gloss: "owner full, group enter-and-list, others nothing" },
      { name: "chmod 640", gloss: "owner read/write, group read, others nothing" },
    ],
    task:
      "A deploy drop landed in `~/drop` with the wrong owner, loose modes and a secret that should never have shipped. " +
      "Make it production-safe: everything owned by `deploy:web`, the directory 750, `deploy.sh` 750, `config.ini` 640, " +
      "and `secret.txt` deleted. List the directory when you are done.",
    hints: [
      "Five outcomes, and the order does not matter: ownership for the whole tree, then one mode per item, then delete the secret.",
      "`chown -R deploy:web ~/drop` does the ownership in one go. The directory and the script both want 750.",
      "`chown -R deploy:web ~/drop`, `chmod 750 ~/drop`, `chmod 750 ~/drop/deploy.sh`, `chmod 640 ~/drop/config.ini`, `rm ~/drop/secret.txt`.",
    ],
    setup:
      `${DEPLOY_USER_SETUP}; mkdir -p ~/drop && printf '#!/bin/sh\\necho deploying\\n' > ~/drop/deploy.sh && ` +
      `printf 'key=live\\n' > ~/drop/config.ini && echo 'do-not-ship' > ~/drop/secret.txt && ` +
      `chmod 777 ~/drop && chmod 666 ~/drop/deploy.sh ~/drop/config.ini ~/drop/secret.txt`,
    checks: [
      {
        label: "the drop is owned by deploy:web",
        script: "test \"$(ls -nd ~/drop | awk '{print $3, $4}')\" = '1000 1001'",
      },
      { label: "the directory is 750", script: "ls -ld ~/drop | grep -q '^drwxr-x---'" },
      { label: "deploy.sh is 750", script: "ls -l ~/drop/deploy.sh | grep -q '^-rwxr-x---'" },
      { label: "config.ini is 640", script: "ls -l ~/drop/config.ini | grep -q '^-rw-r-----'" },
      { label: "the secret is gone", script: "test ! -e ~/drop/secret.txt" },
    ],
    debrief:
      "That checklist — owner, group, one mode per kind of file, nothing extra left lying around — is the whole job " +
      "of securing a deploy. It is boring, it is five small commands, and it is what stands between a working deploy " +
      "and a leaked secret.",
  },
];
