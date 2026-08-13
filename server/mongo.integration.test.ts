import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { afterAll, describe, expect, it } from "vitest";
import { closeMongoConnection, createLocalAccount, createLocalSession, getDb, getLeaderboard, getLinuxMongoHealth, getLocalAccountFromToken, getPlayerStats, recordScore, verifyLocalAccount } from "./db";

describe("MongoDB linux boundary", () => {
  it("connects using the configured secret and pings only the linux database", async () => {
    await expect(getLinuxMongoHealth()).resolves.toEqual({ database: "linux", ok: 1 });
  }, 30_000);

  it("persists a local account and ranked score only inside linux, then removes the temporary records", async () => {
    const username = `verify_linux_${randomBytes(5).toString("hex")}`;
    let userId: string | null = null;
    try {
      const account = await createLocalAccount(username, "verification9");
      userId = account.id;
      await expect(verifyLocalAccount(username, "verification9")).resolves.toMatchObject({ id: account.id, username });
      const token = await createLocalSession(account.id);
      await expect(getLocalAccountFromToken(token)).resolves.toMatchObject({ id: account.id, username });
      await recordScore(account.id, { missionId: "VERIFY-LINUX", score: 37, durationSeconds: 20 });
      await expect(getPlayerStats(account.id)).resolves.toMatchObject({ totalScore: 37, completedMissions: 1, bestScore: 37 });
      await expect(getLeaderboard(10)).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ userId: account.id, name: username, totalScore: 37 })]));
    } finally {
      if (userId) {
        const db = await getDb();
        const id = new ObjectId(userId);
        await Promise.all([
          db.collection("authSessions").deleteMany({ userId: id }),
          db.collection("scoreRuns").deleteMany({ userId: id }),
          db.collection("playerStats").deleteMany({ userId: id }),
          db.collection("users").deleteOne({ _id: id }),
        ]);
      }
    }
  }, 30_000);

  it("orders temporary linux-only players by descending total score and removes them afterward", async () => {
    const suffix = randomBytes(5).toString("hex");
    const accounts: Array<{ id: string; username: string }> = [];
    try {
      const high = await createLocalAccount(`verify_high_${suffix}`, "verification9");
      const low = await createLocalAccount(`verify_low_${suffix}`, "verification9");
      accounts.push(high, low);
      await recordScore(high.id, { missionId: "VERIFY-HIGH", score: 2500, durationSeconds: 10 });
      await recordScore(low.id, { missionId: "VERIFY-LOW", score: 1, durationSeconds: 10 });
      const rankings = await getLeaderboard(50);
      const highRank = rankings.findIndex(entry => entry.userId === high.id);
      const lowRank = rankings.findIndex(entry => entry.userId === low.id);
      expect(highRank).toBeGreaterThanOrEqual(0);
      expect(lowRank).toBeGreaterThanOrEqual(0);
      expect(highRank).toBeLessThan(lowRank);
    } finally {
      const db = await getDb();
      await Promise.all(accounts.map(async account => {
        const id = new ObjectId(account.id);
        await Promise.all([
          db.collection("authSessions").deleteMany({ userId: id }),
          db.collection("scoreRuns").deleteMany({ userId: id }),
          db.collection("playerStats").deleteMany({ userId: id }),
          db.collection("users").deleteOne({ _id: id }),
        ]);
      }));
    }
  }, 30_000);

  afterAll(async () => {
    await closeMongoConnection();
  });
});
