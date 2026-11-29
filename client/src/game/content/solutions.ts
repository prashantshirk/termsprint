/* A worked solution for every lesson, typed into the visible terminal by
   `pnpm lesson:sweep` to prove the lesson is solvable and its checks actually
   go green.

   This is verification, not content — learners never see it (the third hint is
   the learner-facing near-answer). It exists because the old TX-004 shipped a
   validator that secretly required strings its briefing never mentioned, and
   nothing in the repo could have caught that. The content lint test asserts
   there is an entry here for every lesson, so a new lesson cannot land without
   one.

   Each entry is the lines a learner would type, in order. */

export const SOLUTIONS: Record<string, string[]> = {
  // 00 first steps
  "find-your-bearings": ["pwd", "ls", "cat welcome.txt"],
  "meet-the-machine": ["whoami", "id", "uname -a"],
  "ask-a-command": ["ls --help", "ls -l"],

  // 01 moving around
  "step-into-a-directory": ["cd projects", "echo here > started.txt"],
  "go-back-up": ["cd ~/projects/alpha/build", "cd ..", "touch note.txt"],
  "absolute-paths": ["mkdir /tmp/handover", 'echo "ready to ship" > /tmp/handover/manifest.txt'],
  "hidden-files": ["ls -a", "cat .secret"],

  // 02 making things
  "make-a-directory": ["mkdir lab", 'echo "disk pressure rising" > lab/incident.log'],
  "empty-files-and-deep-paths": ["mkdir -p ~/site/assets/img", "touch ~/site/assets/img/.gitkeep"],
  "append-without-losing": ['echo "step two ok" >> ~/deploy.log', 'echo "step three ok" >> ~/deploy.log'],

  // 03 copy, move, delete
  "copy-a-file": ["cp ~/config.ini ~/config.ini.bak", 'echo "mode=live" > ~/config.ini'],
  "rename-and-move": ["touch handoff.txt", "cp handoff.txt handoff.bak", "mv handoff.bak handoff.final"],
  "copy-a-directory": ["cp -r ~/site ~/site-backup"],
  "delete-carefully": ["rm ~/scratch/junk.tmp", "rm -r ~/scratch/old", "rmdir ~/scratch/empty"],

  // 04 reading files
  "head-and-tail": ["head -3 ~/server.log", "tail -2 ~/server.log"],
  "count-with-wc": ["wc -l ~/access.log", "echo 8 > ~/count.txt"],
  "slice-out-the-middle": ["head -7 ~/report.txt > ~/tmp.txt", "tail -3 ~/tmp.txt > ~/slice.txt"],

  // 05 finding things
  "grep-for-a-word": ["grep ERROR ~/app.log > ~/errors.txt"],
  "grep-ignoring-case": ["grep -ic timeout ~/mixed.log", "echo 4 > ~/timeouts.txt"],
  "find-by-name": [
    "find ~/vault -name passphrase.txt",
    "cat ~/vault/2023/q4/archive/passphrase.txt",
    "cp ~/vault/2023/q4/archive/passphrase.txt ~/passphrase.txt",
  ],
  wildcards: ["mkdir ~/inbox/logs ~/inbox/trash", "mv ~/inbox/*.log ~/inbox/logs/", "mv ~/inbox/*.tmp ~/inbox/trash/"],

  // 06 pipes
  "first-pipe": ["sort ~/attendees.txt | uniq > ~/guests.txt"],
  "chain-three": ["cut -d' ' -f1 ~/requests.log | sort | uniq | wc -l", "echo 4 > ~/clients.txt"],
  "separate-the-errors": ["ls ~/present.txt ~/absent.txt > ~/out.txt 2> ~/err.txt"],
  "build-a-report": ["cut -d' ' -f1 ~/traffic.log | sort | uniq -c | sort -rn | head -1 > ~/busiest.txt"],

  // 07 permissions
  "read-the-mode": ["chmod 600 /tmp/vault/deploy.key", "ls -l /tmp/vault/deploy.key"],
  "make-it-executable": ["chmod +x ~/deploy.sh", "./deploy.sh"],
  "lock-a-directory": ["chmod 700 /tmp/vault/private", "ls -ld /tmp/vault/private"],
  "hand-it-over": ["chown deploy:web ~/site/index.html", "ls -l ~/site/index.html"],
  "secure-the-drop": [
    "chown -R deploy:web ~/drop",
    "chmod 750 ~/drop",
    "chmod 750 ~/drop/deploy.sh",
    "chmod 640 ~/drop/config.ini",
    "rm ~/drop/secret.txt",
    "ls -l ~/drop",
  ],

  // 08 system checks
  "who-is-running": ["ps"],
  "how-much-disk": ["df -h"],
  "where-commands-live": ["command -v grep", "command -v awk", "echo $PATH"],
  "what-is-set": ["echo $PATH", "export DEPLOY_ENV=$(cat ~/region.txt)", "printenv DEPLOY_ENV"],
  "stop-the-runaway": ["ps", "kill $(ps | awk '/[s]leep 300/ {print $1}')"],
};
