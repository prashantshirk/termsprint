/* Owns the v86 emulator instance and nothing else. No React in here: the UI
   subscribes to output and calls methods, so the engine can be tested or
   replaced without touching components.

   Two channels, deliberately separate:
     serial0 — the terminal the learner sees and types into.
     serial1 — a hidden control port where scripts/vm-agent.sh runs commands for
               grading. Nothing sent here appears on the visible terminal. */

const VM_BASE = "/vm/";

/** Where the empty 9p filesystem shows up inside the guest. */
const MOUNT = "/mnt";

export type RunResult = { out: string; code: number };

export type BootProgress = { phase: BootPhase; file?: string; loaded?: number; total?: number };

export type BootPhase = "loading" | "booting" | "starting-agent" | "snapshotting" | "ready" | "failed";

type V86Emulator = {
  add_listener(event: string, cb: (data: never) => void): void;
  serial0_send(data: string): void;
  serial_send_bytes(port: number, bytes: Uint8Array): void;
  create_file(path: string, data: Uint8Array): Promise<void>;
  run(): Promise<void>;
  stop(): Promise<void>;
  save_state(): Promise<ArrayBuffer>;
  restore_state(state: ArrayBuffer): void | Promise<void>;
  destroy(): Promise<void>;
};

type V86Constructor = new (options: Record<string, unknown>) => V86Emulator;

/** Loaded at runtime instead of bundled — see the note in fetch-vm-assets.mjs. */
async function loadV86(url: string): Promise<V86Constructor> {
  const mod = (await import(/* @vite-ignore */ url)) as { V86?: V86Constructor; default?: V86Constructor };
  const ctor = mod.V86 ?? mod.default;
  if (!ctor) throw new Error("libv86.mjs loaded but exported no V86 constructor");
  return ctor;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class VmTimeoutError extends Error {}

export type LinuxVmOptions = {
  /** Guest RAM. The snapshot is roughly this size, so it is also the mobile lever. */
  memoryBytes?: number;
  onProgress?: (progress: BootProgress) => void;
  /**
   * Where the VM assets live. Defaults to the public path the browser uses;
   * scripts/vm-check.ts points it at the local directory so this exact class
   * can be verified headlessly rather than a second copy of the same logic.
   */
  baseUrl?: string;
  /** Overridable so a Node harness can read the agent off disk. */
  readAsset?: (name: string) => Promise<Uint8Array>;
  /**
   * Where to import libv86 from. Defaults to sitting alongside the assets, but
   * Node needs a file:// URL here while v86 itself wants a plain path, so the
   * two are separable.
   */
  libUrl?: string;
};

export class LinuxVM {
  private emulator: V86Emulator | null = null;
  private snapshot: ArrayBuffer | null = null;
  private phase: BootPhase = "loading";

  /** Visible-console subscribers. Fed decoded text, batched per output burst. */
  private consoleSinks = new Set<(chunk: string) => void>();
  private pendingConsole = "";
  private flushQueued = false;
  private consoleDecoder = new TextDecoder("utf-8");

  /** Hidden control channel. Replies are parsed out of this buffer. */
  private controlBuffer = "";
  private controlDecoder = new TextDecoder("utf-8");
  private nextRequestId = 0;
  /** The guest agent handles one request at a time, so requests queue here. */
  private controlChain: Promise<unknown> = Promise.resolve();

  private readonly memoryBytes: number;
  private readonly onProgress?: (progress: BootProgress) => void;
  private readonly base: string;
  private readonly readAsset: (name: string) => Promise<Uint8Array>;
  private readonly libUrl: string;

  constructor(options: LinuxVmOptions = {}) {
    this.memoryBytes = options.memoryBytes ?? 64 * 1024 * 1024;
    this.onProgress = options.onProgress;
    this.base = options.baseUrl ?? VM_BASE;
    this.libUrl = options.libUrl ?? `${this.base}libv86.mjs`;
    this.readAsset =
      options.readAsset ??
      (async (name) => {
        const res = await fetch(`${this.base}${name}`);
        if (!res.ok) throw new Error(`${name}: ${res.status} ${res.statusText}`);
        return new Uint8Array(await res.arrayBuffer());
      });
  }

  get currentPhase() {
    return this.phase;
  }

  private setPhase(phase: BootPhase, extra: Omit<BootProgress, "phase"> = {}) {
    this.phase = phase;
    this.onProgress?.({ phase, ...extra });
  }

  /** Boots the guest, starts the grading agent, and captures a reset snapshot. */
  async boot(): Promise<void> {
    if (this.emulator) return;
    this.setPhase("loading");
    const V86 = await loadV86(this.libUrl);

    const emulator = new V86({
      wasm_path: `${this.base}v86.wasm`,
      memory_size: this.memoryBytes,
      vga_memory_size: 2 * 1024 * 1024,
      bios: { url: `${this.base}seabios.bin` },
      vga_bios: { url: `${this.base}vgabios.bin` },
      bzimage: { url: `${this.base}buildroot-bzimage68.bin` },
      cmdline: "tsc=reliable mitigations=off random.trust_cpu=on console=ttyS0",
      // Empty 9p share, used to hand the agent script to the guest.
      filesystem: {},
      // The hidden grading channel. Without this there is no /dev/ttyS1.
      uart1: true,
      /* Both of v86's input adapters exist to drive a graphical screen, which
         this app never shows: the terminal is xterm over serial0 and keystrokes
         go in through serial0_send. Left on, each attaches window-level
         listeners whose scope is `screen_container || document.body` — and we
         pass no screen_container, so the scope is the whole page:

           mouse    preventDefaults every `wheel` event once the guest turns its
                    PS/2 mouse on, so the page silently stopped scrolling the
                    moment the VM became ready.
           keyboard preventDefaults keydown, swallowing ctrl+c before the browser
                    could treat it as a copy.

         These options stop the adapters being constructed at all, which is the
         only durable fix: the mouse_set_enabled()/keyboard_set_enabled() setters
         only flip a flag that a state restore can bring back. */
      disable_mouse: true,
      disable_keyboard: true,
      autostart: true,
      disable_speaker: true,
    });
    this.emulator = emulator;

    emulator.add_listener("serial0-output-byte", ((byte: number) => {
      this.pushConsole(byte);
    }) as never);
    emulator.add_listener("serial1-output-byte", ((byte: number) => {
      this.controlBuffer += this.controlDecoder.decode(new Uint8Array([byte]), { stream: true });
    }) as never);
    emulator.add_listener("download-progress", ((p: { file_name?: string; loaded?: number; total?: number }) => {
      this.onProgress?.({ phase: this.phase, file: p?.file_name, loaded: p?.loaded, total: p?.total });
    }) as never);

    try {
      this.setPhase("booting");
      await this.waitForShell();

      this.setPhase("starting-agent");
      await emulator.create_file("agent.sh", await this.readAsset("agent.sh"));
      // Backgrounded so it survives whatever the learner does to their own
      // shell; output discarded and the screen cleared so neither the agent nor
      // the boot probe is visible to them.
      emulator.serial0_send(`sh ${MOUNT}/agent.sh >/dev/null 2>&1 &\nclear\n`);
      await this.waitForControl("<<<READY>>>", 30000, "the grading agent to start");
      // Prove the round trip before snapshotting: a snapshot of a guest whose
      // control channel is wedged is worse than a boot failure.
      const probe = await this.run("echo agent-ok", 30000);
      if (probe.out !== "agent-ok") throw new Error(`the grading agent answered oddly: ${JSON.stringify(probe.out)}`);

      this.setPhase("snapshotting");
      this.snapshot = await emulator.save_state();
      // save_state leaves the CPU halted, so the guest stops answering unless
      // it is explicitly started again. Same after restore_state, in reset().
      await emulator.run();
      this.setPhase("ready");
    } catch (err) {
      this.setPhase("failed");
      throw err;
    }
  }

  /** Kept only while booting, so a failure can report what the guest last said. */
  private bootLog = "";

  private pushConsole(byte: number) {
    const text = this.consoleDecoder.decode(new Uint8Array([byte]), { stream: true });
    if (!text) return;
    if (this.phase !== "ready") this.bootLog = (this.bootLog + text).slice(-8192);
    this.pendingConsole += text;
    if (this.flushQueued) return;
    // v86 emits a burst of bytes inside a single task; one microtask flush per
    // burst keeps xterm writes from happening once per byte.
    this.flushQueued = true;
    queueMicrotask(() => {
      this.flushQueued = false;
      const chunk = this.pendingConsole;
      this.pendingConsole = "";
      if (!chunk) return;
      for (const sink of this.consoleSinks) sink(chunk);
    });
  }

  /** Subscribe to visible-terminal output. Returns an unsubscribe function. */
  onData(cb: (chunk: string) => void): () => void {
    this.consoleSinks.add(cb);
    return () => this.consoleSinks.delete(cb);
  }

  /** Keystrokes from the learner, straight through to the guest. */
  write(data: string) {
    this.emulator?.serial0_send(data);
  }

  /** Tell the guest how big the terminal is, so nano and vim paint correctly. */
  async resize(cols: number, rows: number) {
    if (this.phase !== "ready") return;
    await this.run(`stty rows ${Math.max(1, rows | 0)} cols ${Math.max(1, cols | 0)} < /dev/ttyS0`);
  }

  private async waitForShell() {
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      // Split so the shell's echo of the probe cannot be mistaken for its output.
      this.emulator?.serial0_send('echo BOOT""OK\n');
      for (let i = 0; i < 8; i++) {
        if (this.bootLog.includes("BOOTOK")) return;
        await sleep(200);
      }
    }
    throw new VmTimeoutError(`the guest never reached a shell prompt. Last output:\n${this.bootLog.slice(-400)}`);
  }

  private async waitForControl(needle: string, timeoutMs: number, label: string) {
    const deadline = Date.now() + timeoutMs;
    while (!this.controlBuffer.includes(needle)) {
      if (Date.now() > deadline) throw new VmTimeoutError(`timed out waiting for ${label}`);
      await sleep(50);
    }
  }

  private sendControl(line: string) {
    this.emulator?.serial_send_bytes(1, new TextEncoder().encode(line));
  }

  /** Runs a command in the guest out of sight and returns its output and exit code. */
  async run(script: string, timeoutMs = 15000): Promise<RunResult> {
    if (!this.emulator) throw new Error("the VM is not running");
    const exec = () => this.execOnControl(script, timeoutMs);
    // The guest agent is a single read loop, so overlapping requests would
    // interleave replies. Queue them instead.
    const queued = this.controlChain.then(exec, exec);
    this.controlChain = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }

  private async execOnControl(script: string, timeoutMs: number): Promise<RunResult> {
    const id = `r${++this.nextRequestId}`;
    // The agent protocol is one request per line; anything multi-line travels
    // base64-encoded so newlines never reach the wire.
    const oneLine = script.includes("\n") ? `echo ${base64(script)} | base64 -d | sh` : script;
    this.sendControl(`${id} ${oneLine}\n`);

    const begin = `<<<B ${id}>>>`;
    const endHead = `<<<E ${id} `;
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const endAt = this.controlBuffer.indexOf(endHead);
      const closeAt = endAt < 0 ? -1 : this.controlBuffer.indexOf(">>>", endAt);
      if (closeAt >= 0) {
        const code = Number(this.controlBuffer.slice(endAt + endHead.length, closeAt));
        const startAt = this.controlBuffer.indexOf(begin);
        const body = this.controlBuffer.slice(startAt + begin.length, endAt);
        // Consume what was parsed so the buffer does not grow for the session.
        this.controlBuffer = this.controlBuffer.slice(closeAt + 3);
        return { out: body.replace(/\r/g, "").replace(/^\n/, "").replace(/\n$/, ""), code };
      }
      if (Date.now() > deadline)
        throw new VmTimeoutError(
          `the guest did not answer "${script}" in ${timeoutMs}ms. Control channel held: ${JSON.stringify(this.controlBuffer.slice(-300))}`,
        );
      await sleep(40);
    }
  }

  /** Back to the state captured just after boot, without re-downloading anything. */
  async reset(): Promise<void> {
    if (!this.emulator || !this.snapshot) throw new Error("nothing to reset to — boot() first");
    await this.emulator.restore_state(this.snapshot);
    await this.emulator.run();
    this.controlBuffer = "";
    this.pendingConsole = "";
    // The snapshot was taken with the agent already running, so it comes back
    // with it. Confirm rather than assume, since grading depends on it.
    await this.run("true", 20000);
  }

  /** Seeds files a lesson needs before the learner starts. */
  async setup(script: string): Promise<RunResult> {
    return this.run(script, 30000);
  }

  /** Pauses the CPU without tearing the instance down. */
  async halt() {
    await this.emulator?.stop();
  }

  dispose() {
    const emulator = this.emulator;
    this.emulator = null;
    this.snapshot = null;
    this.consoleSinks.clear();
    void emulator?.destroy().catch(() => {});
  }
}

function base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
