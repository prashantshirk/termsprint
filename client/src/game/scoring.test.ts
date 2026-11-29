import { describe, expect, it } from "vitest";
import { accuracyFactorOf, accuracyOf, calculateScore, formatSeconds, scoreLesson } from "./scoring";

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

  it("keeps the old scores when no attempt data is given", () => {
    /* Backwards compatibility: a caller that never tracked attempts gets
       exactly the scores it got before accuracy and streaks existed. */
    expect(calculateScore("EASY", 100, 50, 0).score).toBe(50);
    expect(calculateScore("EASY", 100, 80, 0).score).toBe(80 + 25);
  });

  it("scales the time portion by accuracy, never to zero", () => {
    expect(accuracyOf({ failed: 0, submitted: 4 })).toBe(1);
    expect(accuracyOf({ failed: 1, submitted: 4 })).toBe(0.75);
    expect(accuracyOf({ failed: 4, submitted: 4 })).toBe(0);
    expect(accuracyOf({ failed: 0, submitted: 0 })).toBe(1);
    expect(accuracyFactorOf(1)).toBe(1);
    expect(accuracyFactorOf(0)).toBe(0.7);
    /* Half the commands failed: 100 * 0.85 accuracy factor = 85, plus the
       +25 speed bonus for a hint-free run with time to spare. The streak
       bonus does not apply: the run was not clean. */
    expect(calculateScore("EASY", 100, 100, 0, { failed: 2, submitted: 4, streakBefore: 0 }).score).toBe(85 + 25);
    /* Every command failed: the solve still counts, at 70% + the speed bonus. */
    expect(calculateScore("EASY", 100, 100, 0, { failed: 3, submitted: 3, streakBefore: 0 }).score).toBe(70 + 25);
  });

  it("rewards a clean streak, capped at +50", () => {
    const clean = { failed: 0, submitted: 3, streakBefore: 0 };
    /* The first clean solve banks the streak but earns no bonus yet. */
    expect(calculateScore("EASY", 100, 100, 0, clean).streakBonus).toBe(0);
    expect(calculateScore("EASY", 100, 100, 0, { ...clean, streakBefore: 2 }).streakBonus).toBe(20);
    expect(calculateScore("EASY", 100, 100, 0, { ...clean, streakBefore: 9 }).streakBonus).toBe(50);
    /* A dirty solve earns no streak bonus, however long the streak was. */
    expect(
      calculateScore("EASY", 100, 100, 0, { failed: 1, submitted: 3, streakBefore: 4 }).streakBonus,
    ).toBe(0);
    expect(calculateScore("EASY", 100, 100, 1, { failed: 0, submitted: 3, streakBefore: 4 }).streakBonus).toBe(0);
  });
});

describe("scoreLesson", () => {
  it("applies accuracy and streak to untimed lessons too", () => {
    const clean = scoreLesson("EASY", null, 0, 0, { failed: 0, submitted: 2, streakBefore: 1 });
    expect(clean.score).toBe(100 + 10);
    const sloppy = scoreLesson("EASY", null, 0, 0, { failed: 1, submitted: 2, streakBefore: 1 });
    expect(sloppy.score).toBe(85);
    expect(sloppy.streakBonus).toBe(0);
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
