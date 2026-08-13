/* Carbon Console style: the shell is treated as a tactile instrument—precise, readable, and honest about what is simulated. */

export type EntryKind = "file" | "dir" | "symlink" | "archive";

export type Entry = {
  kind: EntryKind;
  name: string;
  inode: number;
  nlink?: number;
  content: string;
  target?: string;
  mode: number;
  owner: string;
  group: string;
  acl: Record<string, string>;
  attrs: Record<string, string>;
  members?: string[];
};

export type CommandResult = { output: string; error?: boolean; clear?: boolean };

const HOME = "/home/operator";

function splitWords(input: string) {
  const words: string[] = [];
  let current = "";
  let quote = "";
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = "";
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (/\s/.test(ch)) {
      if (current) words.push(current);
      current = "";
    } else if (ch === ">" || ch === "|") {
      if (current) words.push(current);
      if (ch === ">" && input[i + 1] === ">") {
        words.push(">>");
        i += 1;
      } else words.push(ch);
    } else if (ch === "2" && input[i + 1] === ">") {
      if (current) words.push(current);
      words.push(input[i + 2] === ">" ? "2>>" : "2>");
      i += input[i + 2] === ">" ? 2 : 1;
    } else current += ch;
  }
  if (current) words.push(current);
  return words;
}

function splitPipes(raw: string) {
  const parts: string[] = [];
  let current = "";
  let quote = "";
  for (const ch of raw) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === "|") {
      parts.push(current);
      current = "";
    } else current += ch;
  }
  parts.push(current);
  return parts;
}

function modeText(entry: Entry) {
  const type = entry.kind === "dir" ? "d" : entry.kind === "symlink" ? "l" : "-";
  const chars = ["r", "w", "x", "r", "w", "x", "r", "w", "x"];
  return `${type}${chars.map((char, index) => (entry.mode & (1 << (8 - index)) ? char : "-")).join("")}`;
}

function parseMode(raw: string, existing: number) {
  if (/^\d{3,4}$/.test(raw)) return parseInt(raw, 8);
  let mode = existing;
  const match = raw.match(/^([ugo]+)([+-])([rwx]+)$/);
  if (!match) return mode;
  const [, who, op, flags] = match;
  const bits = flags.split("").reduce((total, flag) => total | ({ r: 4, w: 2, x: 1 } as Record<string, number>)[flag], 0);
  for (const group of who) {
    const shift = group === "u" ? 6 : group === "g" ? 3 : 0;
    const mask = bits << shift;
    mode = op === "+" ? mode | mask : mode & ~mask;
  }
  return mode;
}

export class VirtualMachine {
  private entries = new Map<string, Entry>();
  private nextInode = 11000;
  private users = new Map<string, { groups: string[]; home: string; shell: string }>();
  private groups = new Set<string>();
  private archiveMembers = new Map<string, string[]>();
  cwd = HOME;
  umaskValue = "0022";
  lastCommand = "";

  constructor() {
    this.reset();
  }

  reset() {
    this.entries.clear();
    this.nextInode = 11000;
    this.users = new Map([["operator", { groups: ["operator"], home: HOME, shell: "/bin/bash" }]]);
    this.groups = new Set(["operator", "users"]);
    this.cwd = HOME;
    this.umaskValue = "0022";
    this.makeDir("/");
    this.makeDir("/home");
    this.makeDir(HOME);
    this.makeDir("/tmp");
    this.makeDir("/etc");
    this.makeFile("/etc/passwd", "root:x:0:0:root:/root:/bin/bash\noperator:x:1000:1000:Operator:/home/operator:/bin/bash\n");
    this.makeFile("/etc/group", "root:x:0:\noperator:x:1000:operator\nusers:x:100:\n");
    this.makeFile("/home/operator/welcome.txt", "TermSprint shell ready.\n");
  }

  private nextId() {
    const inode = this.nextInode;
    this.nextInode += 1;
    return inode;
  }

  normalizePath(raw: string) {
    const withHome = raw === "~" || raw.startsWith("~/") ? HOME + raw.slice(1) : raw;
    const absolute = withHome.startsWith("/") ? withHome : `${this.cwd}/${withHome}`;
    const parts: string[] = [];
    absolute.split("/").forEach((part) => {
      if (!part || part === ".") return;
      if (part === "..") parts.pop();
      else parts.push(part);
    });
    return `/${parts.join("/")}` || "/";
  }

  private entry(path: string) {
    return this.entries.get(this.normalizePath(path));
  }

  getEntry(path: string) {
    return this.entry(path);
  }

  exists(path: string) {
    return Boolean(this.entry(path));
  }

  read(path: string) {
    const entry = this.entry(path);
    return entry?.kind === "file" || entry?.kind === "archive" ? entry.content : "";
  }

  private parent(path: string) {
    const normalized = this.normalizePath(path);
    const last = normalized.lastIndexOf("/");
    return last <= 0 ? "/" : normalized.slice(0, last);
  }

  private makeDir(path: string) {
    const normalized = this.normalizePath(path);
    if (this.entries.has(normalized)) return this.entries.get(normalized)!;
    const dir: Entry = { kind: "dir", name: normalized.split("/").pop() || "/", inode: this.nextId(), content: "", mode: 0o755, owner: "operator", group: "operator", acl: {}, attrs: {} };
    this.entries.set(normalized, dir);
    return dir;
  }

  private makeFile(path: string, content = "") {
    const normalized = this.normalizePath(path);
    const existing = this.entries.get(normalized);
    if (existing) {
      existing.kind = "file";
      existing.content = content;
      return existing;
    }
    const file: Entry = { kind: "file", name: normalized.split("/").pop() || "", inode: this.nextId(), content, mode: 0o644, owner: "operator", group: "operator", acl: {}, attrs: {} };
    this.entries.set(normalized, file);
    return file;
  }

  private requireParent(path: string) {
    const parent = this.parent(path);
    if (!this.entries.has(parent)) this.makeDir(parent);
    return parent;
  }

  private children(path: string) {
    const normalized = this.normalizePath(path);
    const prefix = normalized === "/" ? "/" : `${normalized}/`;
    const result = new Map<string, { path: string; entry: Entry }>();
    for (const [candidate, entry] of Array.from(this.entries.entries())) {
      if (!candidate.startsWith(prefix) || candidate === normalized) continue;
      const remainder = candidate.slice(prefix.length);
      if (!remainder || remainder.includes("/")) continue;
      result.set(remainder, { path: candidate, entry });
    }
    return Array.from(result.values()).sort((a, b) => a.entry.name.localeCompare(b.entry.name));
  }

  private outputEntry(entry: Entry, path: string) {
    const suffix = entry.kind === "symlink" ? ` -> ${entry.target}` : "";
    return `${modeText(entry)} ${entry.nlink ?? 1} ${entry.owner.padEnd(9)} ${entry.group.padEnd(9)} ${String(entry.content.length).padStart(5)} ${entry.name}${suffix}`;
  }

  private write(path: string, content: string, append: boolean) {
    this.requireParent(path);
    const existing = this.entry(path);
    if (existing?.kind === "file") {
      existing.content = append ? existing.content + content : content;
      return;
    }
    this.makeFile(path, content);
  }

  private remove(path: string) {
    const normalized = this.normalizePath(path);
    for (const candidate of Array.from(this.entries.keys())) {
      if (candidate === normalized || candidate.startsWith(`${normalized}/`)) this.entries.delete(candidate);
    }
  }

  private cloneEntry(entry: Entry, name: string) {
    return { ...entry, name, inode: this.nextId(), acl: { ...entry.acl }, attrs: { ...entry.attrs } };
  }

  private executeSingle(tokens: string[], stdin: string): CommandResult {
    let stdout = stdin;
    let stderr = "";
    const redirections: { type: string; path: string }[] = [];
    const commandTokens: string[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if ([">", ">>", "2>", "2>>"].includes(tokens[i])) redirections.push({ type: tokens[i], path: tokens[i + 1] || "" }), i += 1;
      else commandTokens.push(tokens[i]);
    }
    const [command, ...args] = commandTokens;
    if (!command) return { output: "" };

    const fail = (message: string): CommandResult => ({ output: message, error: true });
    const pathArg = (raw?: string) => this.normalizePath(raw || this.cwd);
    const input = stdin || "";

    switch (command) {
      case "pwd": stdout = this.cwd; break;
      case "clear": return { output: "", clear: true };
      case "whoami": stdout = "operator"; break;
      case "cd": {
        const target = pathArg(args[0] || "~");
        const entry = this.entry(target);
        if (!entry || entry.kind !== "dir") return fail(`bash: cd: ${args[0] || "~"}: No such file or directory`);
        this.cwd = target;
        stdout = "";
        break;
      }
      case "ls": {
        const detailed = args.includes("-l") || args.includes("-li") || args.includes("-il");
        const inode = args.includes("-i") || args.includes("-li") || args.includes("-il");
        const rawTarget = args.find((arg) => !arg.startsWith("-"));
        const target = pathArg(rawTarget || this.cwd);
        const targetEntry = this.entry(target);
        if (!targetEntry) return fail(`ls: cannot access '${rawTarget || target}': No such file or directory`);
        const rows = targetEntry.kind === "dir" ? this.children(target) : [{ path: target, entry: targetEntry }];
        stdout = rows.map(({ entry }) => `${inode ? `${entry.inode} ` : ""}${detailed ? this.outputEntry(entry, target) : entry.name + (entry.kind === "dir" ? "/" : "")}`).join("\n");
        break;
      }
      case "mkdir": {
        const recursive = args.includes("-p");
        const targets = args.filter((arg) => !arg.startsWith("-"));
        for (const raw of targets) {
          const path = pathArg(raw);
          if (this.exists(path)) return fail(`mkdir: cannot create directory '${raw}': File exists`);
          if (!recursive && !this.exists(this.parent(path))) return fail(`mkdir: cannot create directory '${raw}': No such file or directory`);
          if (recursive) {
            let built = "";
            path.split("/").filter(Boolean).forEach((part) => { built += `/${part}`; this.makeDir(built); });
          } else this.makeDir(path);
        }
        stdout = "";
        break;
      }
      case "touch": {
        for (const raw of args) {
          const path = pathArg(raw);
          this.requireParent(path);
          if (!this.exists(path)) this.makeFile(path);
        }
        stdout = "";
        break;
      }
      case "echo": {
        const noNewline = args[0] === "-n";
        stdout = args.slice(noNewline ? 1 : 0).join(" ") + (noNewline ? "" : "\n");
        break;
      }
      case "cat": {
        if (!args.length) stdout = input;
        else {
          stdout = args.map((raw) => {
            const entry = this.entry(pathArg(raw));
            if (!entry || (entry.kind !== "file" && entry.kind !== "archive")) { stderr += `cat: ${raw}: No such file or directory\n`; return ""; }
            return entry.content;
          }).join("");
        }
        break;
      }
      case "cp": {
        const source = pathArg(args[0]);
        const destination = pathArg(args[1]);
        const sourceEntry = this.entry(source);
        if (!sourceEntry) return fail(`cp: cannot stat '${args[0]}': No such file or directory`);
        this.requireParent(destination);
        this.entries.set(destination, this.cloneEntry(sourceEntry, destination.split("/").pop() || ""));
        stdout = "";
        break;
      }
      case "mv": {
        const source = pathArg(args[0]);
        const destination = pathArg(args[1]);
        const sourceEntry = this.entry(source);
        if (!sourceEntry) return fail(`mv: cannot stat '${args[0]}': No such file or directory`);
        this.requireParent(destination);
        this.entries.set(destination, sourceEntry);
        this.entries.delete(source);
        stdout = "";
        break;
      }
      case "rm": {
        const raw = args.find((arg) => !arg.startsWith("-"));
        if (!raw || !this.exists(pathArg(raw))) return fail(`rm: cannot remove '${raw || ""}': No such file or directory`);
        this.remove(pathArg(raw));
        stdout = "";
        break;
      }
      case "rmdir": {
        const target = pathArg(args[0]);
        if (this.children(target).length) return fail(`rmdir: failed to remove '${args[0]}': Directory not empty`);
        this.entries.delete(target);
        stdout = "";
        break;
      }
      case "grep": {
        const pattern = args[0] || "";
        const file = args[1];
        const content = file ? this.read(pathArg(file)) : input;
        if (file && !this.exists(pathArg(file))) return fail(`grep: ${file}: No such file or directory`);
        let regex: RegExp;
        try { regex = new RegExp(pattern); } catch { return fail(`grep: invalid regular expression '${pattern}'`); }
        stdout = content.split("\n").filter((line) => line && regex.test(line)).join("\n") + (content.split("\n").some((line) => line && regex.test(line)) ? "\n" : "");
        break;
      }
      case "wc": {
        const content = input || (args[0] ? this.read(pathArg(args[0])) : "");
        const lines = content ? content.split("\n").filter(Boolean).length : 0;
        const words = content.trim() ? content.trim().split(/\s+/).length : 0;
        stdout = `${lines} ${words} ${content.length}`;
        break;
      }
      case "ln": {
        const symbolic = args[0] === "-s";
        const values = args.filter((arg) => arg !== "-s");
        const source = pathArg(values[0]);
        const destination = pathArg(values[1]);
        const sourceEntry = this.entry(source);
        if (!sourceEntry) return fail(`ln: failed to access '${values[0]}': No such file or directory`);
        this.requireParent(destination);
        if (symbolic) this.entries.set(destination, { kind: "symlink", name: destination.split("/").pop() || "", inode: this.nextId(), content: "", target: values[0], mode: 0o777, owner: "operator", group: "operator", acl: {}, attrs: {} });
        else this.entries.set(destination, sourceEntry);
        stdout = "";
        break;
      }
      case "chmod": {
        const mode = args[0];
        const path = pathArg(args[1]);
        const entry = this.entry(path);
        if (!entry) return fail(`chmod: cannot access '${args[1]}': No such file or directory`);
        entry.mode = parseMode(mode, entry.mode);
        stdout = "";
        break;
      }
      case "chown": {
        const path = pathArg(args[1]);
        const entry = this.entry(path);
        if (!entry) return fail(`chown: cannot access '${args[1]}': No such file or directory`);
        entry.owner = args[0];
        stdout = "";
        break;
      }
      case "chgrp": {
        const path = pathArg(args[1]);
        const entry = this.entry(path);
        if (!entry) return fail(`chgrp: cannot access '${args[1]}': No such file or directory`);
        entry.group = args[0];
        this.groups.add(args[0]);
        stdout = "";
        break;
      }
      case "useradd": {
        const name = args[0];
        if (!name) return fail("useradd: missing username");
        this.users.set(name, { groups: [name], home: `/home/${name}`, shell: "/bin/bash" });
        this.groups.add(name);
        this.makeDir(`/home/${name}`);
        this.write("/etc/passwd", `${name}:x:1001:1001:${name}:/home/${name}:/bin/bash\n`, true);
        stdout = "";
        break;
      }
      case "groupadd": {
        const name = args[0];
        if (!name) return fail("groupadd: missing group name");
        this.groups.add(name);
        this.write("/etc/group", `${name}:x:1001:\n`, true);
        stdout = "";
        break;
      }
      case "usermod": {
        const name = args[args.length - 1];
        const group = args[args.length - 2];
        const user = this.users.get(name);
        if (!user) return fail(`usermod: user '${name}' does not exist`);
        if (args.includes("-aG")) user.groups = Array.from(new Set([...user.groups, group]));
        stdout = "";
        break;
      }
      case "groupmod": {
        const oldName = args[args.length - 1];
        const newName = args[args.indexOf("-n") + 1];
        if (oldName && newName) { this.groups.delete(oldName); this.groups.add(newName); }
        stdout = "";
        break;
      }
      case "userdel": {
        const name = args[0];
        this.users.delete(name);
        stdout = "";
        break;
      }
      case "groupdel": {
        this.groups.delete(args[0]);
        stdout = "";
        break;
      }
      case "groups": {
        const name = args[0] || "operator";
        stdout = `${name} : ${this.users.get(name)?.groups.join(" ") || ""}`;
        break;
      }
      case "id": stdout = "uid=1000(operator) gid=1000(operator) groups=1000(operator),100(users)"; break;
      case "getent": {
        stdout = args[0] === "group" ? Array.from(this.groups).map((group, index) => `${group}:x:${index + 100}:`).join("\n") : "";
        break;
      }
      case "df": stdout = "Filesystem      Size  Used Avail Use% Mounted on\n/dev/vda1        20G  4.2G   15G  22% /"; break;
      case "umask": {
        if (args[0]) this.umaskValue = args[0];
        stdout = this.umaskValue;
        break;
      }
      case "setfacl": {
        const target = pathArg(args[args.length - 1]);
        const entry = this.entry(target);
        if (!entry) return fail(`setfacl: ${args[args.length - 1]}: No such file or directory`);
        if (args.includes("-b")) entry.acl = {};
        else if (args.includes("-x")) delete entry.acl[args[args.indexOf("-x") + 1]];
        else if (args.includes("-m")) { const [key, value] = args[args.indexOf("-m") + 1].split(":"); entry.acl[key] = value; }
        stdout = "";
        break;
      }
      case "getfacl": {
        const target = pathArg(args[0]);
        const entry = this.entry(target);
        if (!entry) return fail(`getfacl: ${args[0]}: No such file or directory`);
        stdout = `# file: ${args[0]}\n# owner: ${entry.owner}\n# group: ${entry.group}\nuser::${modeText(entry).slice(1, 4)}\ngroup::${modeText(entry).slice(4, 7)}\nother::${modeText(entry).slice(7, 10)}${Object.entries(entry.acl).map(([key, value]) => `\n${key}:${value}`).join("")}`;
        break;
      }
      case "setfattr": {
        const target = pathArg(args[args.length - 1]);
        const entry = this.entry(target);
        if (!entry) return fail(`setfattr: ${args[args.length - 1]}: No such file or directory`);
        if (args.includes("-x")) delete entry.attrs[args[args.indexOf("-x") + 1]];
        else if (args.includes("-n")) entry.attrs[args[args.indexOf("-n") + 1]] = args[args.indexOf("-v") + 1];
        stdout = "";
        break;
      }
      case "getfattr": {
        const target = pathArg(args[args.length - 1]);
        const entry = this.entry(target);
        if (!entry) return fail(`getfattr: ${args[args.length - 1]}: No such file or directory`);
        stdout = Object.entries(entry.attrs).map(([key, value]) => `${key}="${value}"`).join("\n");
        break;
      }
      case "tar": {
        const archive = args.find((arg) => arg.endsWith(".tar") || arg.endsWith(".tar.gz") || arg.endsWith(".tar.bz2"));
        const source = args[args.length - 1];
        if (args.includes("-cvf") || args.includes("-czvf") || args.includes("-cjvf")) {
          const archivePath = pathArg(archive);
          const sourcePath = pathArg(source);
          const members = this.children(sourcePath).map((child) => child.path.slice(sourcePath.length + 1));
          this.archiveMembers.set(archivePath, members);
          const node = this.makeFile(archivePath, members.join("\n"));
          node.kind = "archive";
          node.members = members;
          stdout = members.map((member) => `${source}/${member}`).join("\n");
        } else if (args.includes("-tvf")) stdout = (this.archiveMembers.get(pathArg(archive)) || []).join("\n");
        else if (args.includes("-xvf") || args.includes("-xzvf") || args.includes("-xjvf")) stdout = (this.archiveMembers.get(pathArg(archive)) || []).map((member) => `x ${member}`).join("\n");
        break;
      }
      case "gzip": case "bzip2": {
        const source = pathArg(args[0]);
        const entry = this.entry(source);
        if (!entry) return fail(`${command}: ${args[0]}: No such file or directory`);
        const destination = `${source}.${command === "gzip" ? "gz" : "bz2"}`;
        this.entries.set(destination, { ...entry, name: destination.split("/").pop() || "", kind: "archive", inode: this.nextId() });
        this.entries.delete(source);
        stdout = "";
        break;
      }
      case "gunzip": {
        const source = pathArg(args[0]);
        const entry = this.entry(source);
        if (!entry) return fail(`gunzip: ${args[0]}: No such file or directory`);
        const destination = source.replace(/\.gz$/, "");
        this.entries.set(destination, { ...entry, name: destination.split("/").pop() || "", kind: "archive", inode: this.nextId() });
        this.entries.delete(source);
        stdout = "";
        break;
      }
      default: return fail(`bash: ${command}: command not found`);
    }

    for (const redirection of redirections) {
      if (redirection.type.startsWith("2")) this.write(redirection.path, stderr, redirection.type === "2>>");
      else this.write(redirection.path, stdout, redirection.type === ">>");
    }
    return { output: redirections.some((redirection) => !redirection.type.startsWith("2")) ? stderr : stdout, error: Boolean(stderr) };
  }

  execute(raw: string): CommandResult {
    this.lastCommand = raw;
    const segments = splitPipes(raw);
    let stdin = "";
    let result: CommandResult = { output: "" };
    segments.forEach((segment, index) => {
      result = this.executeSingle(splitWords(segment.trim()), stdin);
      stdin = result.output;
      if (index < segments.length - 1 && result.error) stdin = "";
    });
    return result;
  }

  missionState() {
    return { cwd: this.cwd, entries: this.entries, users: this.users, groups: this.groups, archives: this.archiveMembers };
  }
}
