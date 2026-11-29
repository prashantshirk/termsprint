/* Small Web Audio sounds, synthesised — no audio files to download, nothing to
   keep in sync with the build. Three sounds, all subtle on purpose:

   - key: a soft click as a line is submitted, so the terminal feels tactile.
     Throttled: a pasted block of ten lines makes one click, not ten.
   - check: a short two-note blip when one objective ticks green.
   - success: a three-note rise when a lesson is solved.
   - timeout: a low falling tone when the clock runs out.

   The context is created lazily on the first sound, which is always inside a
   user gesture (a keystroke or a click), so the browser's autoplay rules are
   satisfied. Everything is guarded: no AudioContext (old browsers, the Node
   test run) means silence, never a crash. Mute is a plain localStorage flag,
   so it survives a reload and works before the first sound is ever played. */

export type SoundStorage = Pick<Storage, "getItem" | "setItem">;

const MUTE_KEY = "termsprint.muted.v1";
const KEY_MIN_MS = 40;

type ToneOptions = { frequency: number; at?: number; duration?: number; gain?: number; type?: OscillatorType };

export function createSoundEngine(storage?: SoundStorage | null) {
  let muted = false;
  try {
    muted = storage?.getItem(MUTE_KEY) === "1";
  } catch {
    muted = false;
  }
  let context: AudioContext | null = null;
  let lastKeyAt = 0;

  function audio(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      context ??= new Ctor();
      if (context.state === "suspended") void context.resume().catch(() => {});
      return context;
    } catch {
      return null;
    }
  }

  function tone({ frequency, at = 0, duration = 0.07, gain = 0.03, type = "sine" }: ToneOptions): void {
    if (muted) return;
    const ctx = audio();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, start);
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(gain, start + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(amp).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      /* A sound must never take the lesson down with it. */
    }
  }

  return {
    isMuted(): boolean {
      return muted;
    },
    setMuted(value: boolean): void {
      muted = value;
      try {
        storage?.setItem(MUTE_KEY, value ? "1" : "0");
      } catch {
        /* Mute still applies for this session; it just will not persist. */
      }
    },
    key(): void {
      const now = Date.now();
      if (now - lastKeyAt < KEY_MIN_MS) return;
      lastKeyAt = now;
      tone({ frequency: 1500, duration: 0.02, gain: 0.012, type: "square" });
    },
    check(): void {
      tone({ frequency: 660, duration: 0.06 });
      tone({ frequency: 880, at: 0.07, duration: 0.08 });
    },
    success(): void {
      tone({ frequency: 523, duration: 0.09 });
      tone({ frequency: 659, at: 0.09, duration: 0.09 });
      tone({ frequency: 784, at: 0.18, duration: 0.14 });
    },
    timeout(): void {
      tone({ frequency: 220, duration: 0.3, gain: 0.05, type: "triangle" });
      tone({ frequency: 110, at: 0.16, duration: 0.35, gain: 0.05, type: "triangle" });
    },
  };
}

export type SoundEngine = ReturnType<typeof createSoundEngine>;

/** The app-wide engine. Reads the persisted mute flag when first imported. */
export const sounds: SoundEngine = createSoundEngine(
  typeof localStorage !== "undefined" ? localStorage : null,
);
