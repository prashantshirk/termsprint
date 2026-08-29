import { describe, expect, it } from "vitest";
import { calculateScore, formatSeconds } from "./scoring";

describe("calculateScore", () => {
  it("scales the base by difficulty", () => {
    expect(calculateScore("EASY", 100, 100, 0).base).toBe(100);
    expect(calculateScore("MEDIUM", 100, 100, 0).base).toBe(150);
    expect(calculateScore("HARD", 100, 100, 0).base).toBe(250);
  });

  it("awards the speed bonus only for a hint-free run with time to spare", () => {
    expect(calculateScore("EASY", 100, 80, 0).speedBonus).toBe(25);
    expect(calculateScore("EASY", 100, 70, 0).speedBonus).toBe(0);
    expect(calculateScore("EASY", 100, 80, 1).speedBonus).toBe(0);
  });

  it("docks 15% per hint", () => {
    expect(calculateScore("EASY", 100, 50, 0).score).toBe(50);
    expect(calculateScore("EASY", 100, 50, 1).score).toBe(42);
  });

  it("never returns a negative score", () => {
    expect(calculateScore("EASY", 100, -50, 0).score).toBe(0);
    expect(calculateScore("HARD", 100, 10, 10).score).toBe(0);
  });
});

describe("formatSeconds", () => {
  it("pads to mm:ss", () => {
    expect(formatSeconds(0)).toBe("00:00");
    expect(formatSeconds(9)).toBe("00:09");
    expect(formatSeconds(90)).toBe("01:30");
    expect(formatSeconds(600)).toBe("10:00");
  });

  it("clamps negatives to zero", () => {
    expect(formatSeconds(-5)).toBe("00:00");
  });
});
