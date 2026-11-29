import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { ClipboardCheck, Copy, RotateCcw } from "lucide-react";
import "@xterm/xterm/css/xterm.css";
import type { LinuxVM } from "@/game/linuxVm";
import { sounds } from "@/game/sounds";

/* The real terminal. This is not decoration: a live shell emits ANSI escape
   sequences and full-screen programs repaint by cursor addressing, and the old
   renderer — a controlled <input> plus a React array of lines — had no ANSI
   parsing at all, so escape codes would have shown up as literal garbage.

   Output goes straight from the VM into xterm and never through React state.
   At real-VM byte rates, setState per chunk re-renders the page continuously. */

const ESC = String.fromCharCode(27);

/* Works without a secure context too: over plain http on a LAN address —
   which is how anyone tests this on their own phone — navigator.clipboard
   does not exist at all. */
async function toClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* Fall through to the old execCommand route. */
  }
  const scratch = document.createElement("textarea");
  scratch.value = text;
  scratch.setAttribute("readonly", "");
  scratch.style.cssText = "position:fixed;top:-1000px;opacity:0";
  document.body.appendChild(scratch);
  scratch.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  scratch.remove();
  return ok;
}

/* None of these keys exist on a phone keyboard, and without Tab and | half the
   lessons are unreachable. Ctrl is sticky: it applies to the next key only. */
const MOBILE_KEYS: { label: string; send?: string; sticky?: "ctrl" }[] = [
  { label: "Tab", send: String.fromCharCode(9) },
  { label: "Ctrl", sticky: "ctrl" },
  { label: "Esc", send: ESC },
  { label: "↑", send: `${ESC}[A` },
  { label: "↓", send: `${ESC}[B` },
  { label: "←", send: `${ESC}[D` },
  { label: "→", send: `${ESC}[C` },
  { label: "|", send: "|" },
  { label: "/", send: "/" },
  { label: "-", send: "-" },
  { label: "~", send: "~" },
];

/** What is on screen right now, used when the copy button is pressed with nothing selected. */
function visibleText(term: Terminal): string {
  const buffer = term.buffer.active;
  const lines: string[] = [];
  for (let row = buffer.viewportY; row < buffer.viewportY + term.rows; row++) {
    lines.push(buffer.getLine(row)?.translateToString(true) ?? "");
  }
  return lines.join("\n").replace(/\n+$/, "");
}

export function VmTerminal({ vm, onReset, onInput }: { vm: LinuxVM; onReset?: () => void; onInput?: (data: string) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const ctrlRef = useRef(false);
  const [ctrlHeld, setCtrlHeld] = useState(false);
  const [copied, setCopied] = useState(false);
  /* The latest onInput, held in a ref: the xterm effect below is built once
     per VM and would otherwise close over the first render's callback. */
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  /* Selection if there is one, otherwise whatever is on screen — pressing copy
     and getting nothing is worse than getting slightly more than you meant. */
  const copySelection = async () => {
    const term = termRef.current;
    if (!term) return;
    if (!(await toClipboard(term.getSelection() || visibleText(term)))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const term = new Terminal({
      fontFamily: "'DM Mono', ui-monospace, monospace",
      fontSize: 13,
      lineHeight: 1.35,
      cursorBlink: true,
      convertEol: false,
      /* Deep enough to look back over a lesson, shallow enough that it is not a
         second page's worth of scrolling to get past. */
      scrollback: 600,
      theme: {
        background: "#121518",
        foreground: "#d8dddf",
        cursor: "#e8eced",
        /* Brighter than the old #2e3438: not being able to see what you had
           selected was half of why copying felt impossible. */
        selectionBackground: "#35513f",

        black: "#101214",
        red: "#ef9696",
        green: "#9ec7ac",
        yellow: "#ddc48a",
        blue: "#8fb4d0",
        magenta: "#c8a6d4",
        cyan: "#8fc7c2",
        white: "#d8dddf",
        brightBlack: "#8d979f",
        brightWhite: "#f2f5f6",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    termRef.current = term;

    const push = (data: string) => {
      /* Sticky Ctrl lives here rather than in the toolbar so it works with
         whatever the soft keyboard sends: ctrl+c is byte 3, ctrl+d is 4. */
      if (ctrlRef.current && data.length === 1) {
        const code = data.toLowerCase().charCodeAt(0);
        if (code >= 97 && code <= 122) data = String.fromCharCode(code & 0x1f);
        ctrlRef.current = false;
        setCtrlHeld(false);
      }
      /* What the guest receives, not what the key said: the attempt tracker
         counts submitted lines from this, and the key click is throttled
         inside the sound engine so a held key does not chatter. */
      onInputRef.current?.(data);
      sounds.key();
      vm.write(data);
    };

    const offData = vm.onData((chunk) => term.write(chunk));
    const keys = term.onData(push);

    /* Copy and paste. xterm sends ctrl+c to the guest as SIGINT, which is
       correct and which the lessons need — but it means the browser never gets
       to treat ctrl+c as a copy, so text in the terminal could not be lifted out
       of the page at all. Rule: ctrl+c copies when something is selected and
       interrupts when nothing is. ctrl+shift+c always copies. */
    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown") return true;
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return true;
      const key = event.key.toLowerCase();
      if (key === "c" && (event.shiftKey || term.hasSelection())) {
        void copySelection();
        return false;
      }
      if (key === "v") {
        /* Read the clipboard ourselves so the paste lands in the guest rather
           than in xterm's hidden textarea. If reading is not permitted, hand the
           event back and let the native paste path have a go. */
        if (!navigator.clipboard?.readText) return true;
        void navigator.clipboard
          .readText()
          .then((text) => {
            if (!text) return;
            /* Pasted lines are submitted lines too — count them the same way
               as typed ones, or accuracy would ignore everything pasted. */
            onInputRef.current?.(text);
            vm.write(text);
          })
          .catch(() => undefined);
        return false;
      }
      return true;
    });

    /* Two things had to be true for ctrl+c to copy, and only one of them was.
       xterm sees a keystroke only while its hidden textarea has focus, and a
       press that lands on the card's padding rather than on the character grid
       gives it none — so ctrl+c went to the browser, which knows nothing about
       xterm's own selection model and copied nothing at all. Hence: focus on any
       press anywhere in the terminal, plus a window-level fallback for when the
       selection is in the terminal but the focus is somewhere else entirely. */
    const onMouseDown = () => term.focus();
    host.addEventListener("mousedown", onMouseDown, { capture: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return; // the handler above already dealt with it
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "c") return;
      // Ordinary page text wins: that copy is the browser's job, not ours.
      if ((document.getSelection()?.toString() ?? "").trim()) return;
      if (!term.hasSelection()) return;
      event.preventDefault();
      void copySelection();
    };
    window.addEventListener("keydown", onKeyDown);

    /* The page scrolls first; the scrollback only gets the wheel once the page
       has nowhere left to go. Without this the terminal swallowed every wheel
       event over it — hundreds of lines of scrollback to grind through before
       the page moved — which read as "the site stopped scrolling". */
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return; // browser zoom
      const doc = document.scrollingElement;
      if (!doc) return;
      const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? doc.clientHeight : 1;
      const delta = event.deltaY * step;
      if (!delta) return;
      const room = delta < 0 ? doc.scrollTop : doc.scrollHeight - doc.clientHeight - doc.scrollTop;
      if (room <= 1) return; // page is at its end — the terminal can have it
      event.preventDefault();
      event.stopPropagation();
      window.scrollBy(0, delta);
    };
    host.addEventListener("wheel", onWheel, { capture: true, passive: false });

    let lastSize = "";
    const sync = () => {
      try {
        fit.fit();
      } catch {
        /* fit throws while the host is display:none — nothing to do but wait
           for the next resize. */
        return;
      }
      const size = `${term.cols}x${term.rows}`;
      if (size === lastSize) return;
      lastSize = size;
      /* Keeps the guest's idea of the window honest, which is what vi and less
         need in order to paint. Failures here are cosmetic. */
      void vm.resize(term.cols, term.rows).catch(() => {});
    };
    sync();

    const observer = new ResizeObserver(() => sync());
    observer.observe(host);

    return () => {
      host.removeEventListener("wheel", onWheel, { capture: true });
      host.removeEventListener("mousedown", onMouseDown, { capture: true });
      window.removeEventListener("keydown", onKeyDown);
      observer.disconnect();
      keys.dispose();
      offData();
      term.dispose();
      termRef.current = null;
    };
  }, [vm]);

  const tap = (key: (typeof MOBILE_KEYS)[number]) => {
    if (key.sticky === "ctrl") {
      ctrlRef.current = !ctrlRef.current;
      setCtrlHeld(ctrlRef.current);
    } else if (key.send) {
      onInputRef.current?.(key.send);
      sounds.key();
      vm.write(key.send);
    }
    termRef.current?.focus();
  };

  return (
    <section className="terminal-card">
      <div className="terminal-bar">
        <span className="bar-title">TERMINAL — real linux</span>
        {/* The keys the guest shell itself provides: history, completion and
            interrupt are the shell's, not the page's — this line says so where
            the learner is looking, instead of in a help page they never open. */}
        <span className="bar-hint">↑ history · Tab complete · Ctrl+C interrupts · select text to copy</span>
        <div className="bar-actions">
          <button type="button" onClick={() => void copySelection()}>
            {copied ? <ClipboardCheck size={13} /> : <Copy size={13} />}
            {copied ? "COPIED" : "COPY"}
          </button>
          {onReset && (
            <button type="button" onClick={onReset}>
              <RotateCcw size={13} /> RESET
            </button>
          )}
        </div>
      </div>
      <div className="xterm-host" ref={hostRef} />
      <div className="key-bar">
        {MOBILE_KEYS.map((key) => (
          <button
            type="button"
            key={key.label}
            className={key.sticky === "ctrl" && ctrlHeld ? "held" : ""}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => tap(key)}
          >
            {key.label}
          </button>
        ))}
      </div>
    </section>
  );
}
