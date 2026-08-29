import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type { LinuxVM } from "@/game/linuxVm";

/* The real terminal. This is not decoration: a live shell emits ANSI escape
   sequences and full-screen programs repaint by cursor addressing, and the old
   renderer — a controlled <input> plus a React array of lines — had no ANSI
   parsing at all, so escape codes would have shown up as literal garbage.

   Output goes straight from the VM into xterm and never through React state.
   At real-VM byte rates, setState per chunk re-renders the page continuously. */

const ESC = String.fromCharCode(27);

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

export function VmTerminal({ vm, onReset }: { vm: LinuxVM; onReset?: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const ctrlRef = useRef(false);
  const [ctrlHeld, setCtrlHeld] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const term = new Terminal({
      fontFamily: "'DM Mono', ui-monospace, monospace",
      fontSize: 13,
      lineHeight: 1.35,
      cursorBlink: true,
      convertEol: false,
      theme: {
        background: "#121518",
        foreground: "#d8dddf",
        cursor: "#e8eced",
        selectionBackground: "#2e3438",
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
      vm.write(data);
    };

    const offData = vm.onData((chunk) => term.write(chunk));
    const keys = term.onData(push);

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
      vm.write(key.send);
    }
    termRef.current?.focus();
  };

  return (
    <section className="terminal-card">
      <div className="terminal-bar">
        <span>TERMINAL — real linux</span>
        {onReset && (
          <button type="button" onClick={onReset}>
            RESET
          </button>
        )}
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
