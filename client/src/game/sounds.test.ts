import { describe, expect, it } from "vitest";
import { createSoundEngine } from "./sounds";

function memoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    _store: store,
  };
}

describe("createSoundEngine", () => {
  it("starts unmuted and persists the mute flag", () => {
    const storage = memoryStorage();
    const engine = createSoundEngine(storage);
    expect(engine.isMuted()).toBe(false);
    engine.setMuted(true);
    expect(engine.isMuted()).toBe(true);
    expect(storage._store.get("termsprint.muted.v1")).toBe("1");
    /* A fresh engine reads the persisted flag back. */
    expect(createSoundEngine(storage).isMuted()).toBe(true);
    engine.setMuted(false);
    expect(storage._store.get("termsprint.muted.v1")).toBe("0");
  });

  it("reads an already-muted flag on creation", () => {
    const engine = createSoundEngine(memoryStorage({ "termsprint.muted.v1": "1" }));
    expect(engine.isMuted()).toBe(true);
  });

  it("plays nothing without a window, and never throws", () => {
    const engine = createSoundEngine(memoryStorage());
    expect(() => {
      engine.key();
      engine.check();
      engine.success();
      engine.timeout();
    }).not.toThrow();
  });

  it("survives a storage that throws", () => {
    const throwing = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    const engine = createSoundEngine(throwing);
    expect(engine.isMuted()).toBe(false);
    expect(() => engine.setMuted(true)).not.toThrow();
    expect(engine.isMuted()).toBe(true);
  });
});
