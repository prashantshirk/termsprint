import { useCallback, useEffect, useRef, useState } from "react";
import { LinuxVM, type BootPhase, type BootProgress } from "@/game/linuxVm";

/* One VM for the whole session. Booting per lesson is unaffordable — the reset
   snapshot gives a clean slate in a fifth of a second with no network at all —
   so the instance is created once and handed to every lesson. */

export type VmState = {
  vm: LinuxVM | null;
  phase: BootPhase | "idle";
  progress: BootProgress | null;
  error: string | null;
  retry: () => void;
};

/** Rough capability check, so a phone is warned before the download, not after. */
export function vmLikelySupported(): { ok: boolean; reason?: string } {
  if (typeof WebAssembly === "undefined") return { ok: false, reason: "This browser has no WebAssembly support." };
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.connection?.saveData) return { ok: false, reason: "Data Saver is on, and the Linux image is a few megabytes." };
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory > 0 && nav.deviceMemory < 1) {
    return { ok: false, reason: "This device reports under 1GB of memory, which is not enough to run the VM." };
  }
  return { ok: true };
}

export function useVm(): VmState {
  const [phase, setPhase] = useState<BootPhase | "idle">("idle");
  const [progress, setProgress] = useState<BootProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const vmRef = useRef<LinuxVM | null>(null);
  const [vm, setVm] = useState<LinuxVM | null>(null);

  useEffect(() => {
    let live = true;
    const instance = new LinuxVM({
      onProgress: (update) => {
        if (!live) return;
        setPhase(update.phase);
        setProgress(update);
      },
    });
    vmRef.current = instance;
    setError(null);

    instance
      .boot()
      .then(() => {
        if (!live) return instance.dispose();
        setVm(instance);
      })
      .catch((err: unknown) => {
        if (!live) return;
        setPhase("failed");
        setError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      live = false;
      instance.dispose();
      vmRef.current = null;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setVm(null);
    setPhase("idle");
    setAttempt((n) => n + 1);
  }, []);

  return { vm, phase, progress, error, retry };
}
