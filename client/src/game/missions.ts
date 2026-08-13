/* Carbon Console style: missions read like field orders, but their validators stay deterministic and teachable. */

import { VirtualMachine } from "./vfs";

export type Mission = {
  id: string;
  chapter: string;
  chapterLabel: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  timeBudget: number;
  title: string;
  briefing: string;
  steps: string[];
  hint: string;
  validator: (vm: VirtualMachine) => boolean;
};

const file = (vm: VirtualMachine, path: string) => vm.getEntry(path);

export const MISSIONS: Mission[] = [
  {
    id: "FS-001",
    chapter: "filesystem",
    chapterLabel: "01 / FILE SYSTEM",
    difficulty: "EASY",
    timeBudget: 90,
    title: "Plant the incident report",
    briefing: "Create a lab directory under your home folder. Inside it, create incident.log and write the exact phrase: disk pressure rising",
    steps: ["Create ~/lab", "Create incident.log", "Write the exact phrase", "Leave the shell inside ~/lab"],
    hint: "Use mkdir, cd, touch, and echo with >. Verify with pwd and cat.",
    validator: (vm) => vm.cwd === "/home/operator/lab" && file(vm, "~/lab/incident.log")?.content.trim() === "disk pressure rising",
  },
  {
    id: "FS-002",
    chapter: "filesystem",
    chapterLabel: "01 / FILE SYSTEM",
    difficulty: "EASY",
    timeBudget: 80,
    title: "Clean up the handoff",
    briefing: "In your home folder, create handoff.txt, copy it to handoff.bak, rename the copy to handoff.final, then remove the original backup name.",
    steps: ["Create handoff.txt", "Copy to handoff.bak", "Rename to handoff.final", "Confirm handoff.bak is gone"],
    hint: "The short sequence is touch → cp → mv. Use ls to inspect the result.",
    validator: (vm) => Boolean(file(vm, "~/handoff.final")) && !file(vm, "~/handoff.bak") && Boolean(file(vm, "~/handoff.txt")),
  },
  {
    id: "TX-004",
    chapter: "text",
    chapterLabel: "02 / TEXT OPS",
    difficulty: "MEDIUM",
    timeBudget: 120,
    title: "Filter the practical log",
    briefing: "Create logs.txt with four journal lines, then use grep redirection to write lines beginning with 1 into first.txt and lines ending with prac into prac.txt.",
    steps: ["Create logs.txt", "Add four lines using >>", "grep ^1 into first.txt", "grep prac$ into prac.txt"],
    hint: "Use quotes around ^1 and prac$. Redirection is part of the mission, not optional.",
    validator: (vm) => {
      const source = vm.read("~/logs.txt");
      return source.includes("1 java prac") && source.includes("4 AI prac") && vm.read("~/first.txt").trim() === "1 java prac" && vm.read("~/prac.txt").split("\n").filter(Boolean).length === 4;
    },
  },
  {
    id: "LN-011",
    chapter: "links",
    chapterLabel: "03 / LINKS",
    difficulty: "MEDIUM",
    timeBudget: 120,
    title: "Wire the recovery aliases",
    briefing: "Create a links directory with source.txt, then make a hardlink named hardlink and a symbolic link named shortcut pointing to source.txt.",
    steps: ["mkdir ~/links and enter it", "touch source.txt", "ln source.txt hardlink", "ln -s source.txt shortcut"],
    hint: "The hardlink shares an inode; the symbolic link stores a target path. ls -li can help you inspect both.",
    validator: (vm) => {
      const source = file(vm, "~/links/source.txt");
      const hard = file(vm, "~/links/hardlink");
      const soft = file(vm, "~/links/shortcut");
      return Boolean(source && hard && soft) && source?.inode === hard?.inode && soft?.kind === "symlink" && soft.target === "source.txt";
    },
  },
  {
    id: "PX-021",
    chapter: "permissions",
    chapterLabel: "03 / PERMISSIONS",
    difficulty: "HARD",
    timeBudget: 150,
    title: "Authorize the deploy script",
    briefing: "Create deploy.sh in your home directory. Set permissions to 755, then assign trainee as owner and devops as group.",
    steps: ["touch ~/deploy.sh", "chmod 755 deploy.sh", "chown trainee deploy.sh", "chgrp devops deploy.sh"],
    hint: "The final state is an executable file with owner trainee and group devops. Verify with ls -l.",
    validator: (vm) => {
      const entry = file(vm, "~/deploy.sh");
      return Boolean(entry) && entry?.mode === 0o755 && entry.owner === "trainee" && entry.group === "devops";
    },
  },
  {
    id: "UG-031",
    chapter: "users",
    chapterLabel: "04 / USERS + GROUPS",
    difficulty: "HARD",
    timeBudget: 180,
    title: "Stand up the operations group",
    briefing: "Create user analyst, create group ops, add analyst to ops, and rename ops to platform. The mock system files should reflect the new identities.",
    steps: ["useradd analyst", "groupadd ops", "usermod -aG ops analyst", "groupmod -n platform ops"],
    hint: "The shell simulates /etc/passwd and /etc/group. Use getent group and groups analyst to verify.",
    validator: (vm) => vm.read("/etc/passwd").includes("analyst:") && vm.read("/etc/group").includes("ops:") && Boolean(vm.getEntry("/home/analyst")) && vm.missionState().groups.has("platform"),
  },
];

export const chapterOptions = [
  { id: "all", label: "ALL MISSIONS", count: MISSIONS.length },
  { id: "filesystem", label: "01 / FILE SYSTEM", count: MISSIONS.filter((mission) => mission.chapter === "filesystem").length },
  { id: "text", label: "02 / TEXT OPS", count: MISSIONS.filter((mission) => mission.chapter === "text").length },
  { id: "links", label: "03 / LINKS", count: MISSIONS.filter((mission) => mission.chapter === "links").length },
  { id: "permissions", label: "03 / PERMISSIONS", count: MISSIONS.filter((mission) => mission.chapter === "permissions").length },
  { id: "users", label: "04 / USERS + GROUPS", count: MISSIONS.filter((mission) => mission.chapter === "users").length },
];

