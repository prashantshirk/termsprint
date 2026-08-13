import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({
  createLocalAccount: vi.fn(),
  createLocalSession: vi.fn(),
  deleteLocalSession: vi.fn(),
  getLeaderboard: vi.fn(),
  getLocalAccountFromToken: vi.fn(),
  getPlayerStats: vi.fn(),
  recordScore: vi.fn(),
  verifyLocalAccount: vi.fn(),
}));

import * as db from "./db";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const account = { id: 77, username: "operator_77", name: "Operator 77", email: null };
const player = { id: 1, userId: 77, totalScore: 420, completedMissions: 4, bestScore: 150, updatedAt: new Date() };

function makeContext(cookie?: string) {
  const setCookies: Array<{ name: string; value: string; options: Record<string, unknown> }> = [];
  const clearedCookies: Array<{ name: string; options: Record<string, unknown> }> = [];
  const ctx = {
    user: null,
    req: { headers: cookie ? { cookie } : {} },
    res: {
      cookie: (name: string, value: string, options: Record<string, unknown>) => setCookies.push({ name, value, options }),
      clearCookie: (name: string, options: Record<string, unknown>) => clearedCookies.push({ name, options }),
    },
  } as unknown as TrpcContext;
  return { ctx, setCookies, clearedCookies };
}

describe("local account and leaderboard router", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects mismatched sign-up passwords before storing an account", async () => {
    const { ctx } = makeContext();
    await expect(appRouter.createCaller(ctx).auth.register({ username: "operator", password: "password9", confirmPassword: "different9" })).rejects.toMatchObject({ message: "Passwords do not match" });
    expect(db.createLocalAccount).not.toHaveBeenCalled();
  });

  it("creates a lowercase local account and writes an httpOnly session cookie", async () => {
    const { ctx, setCookies } = makeContext();
    vi.mocked(db.createLocalAccount).mockResolvedValue(account);
    vi.mocked(db.createLocalSession).mockResolvedValue("session-token");
    await expect(appRouter.createCaller(ctx).auth.register({ username: "Operator_77", password: "password9", confirmPassword: "password9" })).resolves.toEqual(account);
    expect(db.createLocalAccount).toHaveBeenCalledWith("operator_77", "password9");
    expect(setCookies[0]).toMatchObject({ name: "termsprint_session", value: "session-token", options: { httpOnly: true, sameSite: "lax", path: "/" } });
  });

  it("rejects wrong local credentials and opens a session only after valid login", async () => {
    const { ctx } = makeContext();
    vi.mocked(db.verifyLocalAccount).mockResolvedValue(null);
    await expect(appRouter.createCaller(ctx).auth.login({ username: "operator_77", password: "wrongpass9" })).rejects.toMatchObject({ message: "Incorrect username or password" });
    expect(db.createLocalSession).not.toHaveBeenCalled();
  });

  it("logs in a valid local account and writes a fresh session cookie", async () => {
    const { ctx, setCookies } = makeContext();
    vi.mocked(db.verifyLocalAccount).mockResolvedValue(account);
    vi.mocked(db.createLocalSession).mockResolvedValue("fresh-session-token");
    await expect(appRouter.createCaller(ctx).auth.login({ username: "Operator_77", password: "password9" })).resolves.toEqual(account);
    expect(db.verifyLocalAccount).toHaveBeenCalledWith("operator_77", "password9");
    expect(setCookies[0]).toMatchObject({ name: "termsprint_session", value: "fresh-session-token", options: { httpOnly: true, sameSite: "lax", path: "/" } });
  });

  it("returns the account bound to the local session token", async () => {
    const { ctx } = makeContext("termsprint_session=session-token");
    vi.mocked(db.getLocalAccountFromToken).mockResolvedValue(account);
    await expect(appRouter.createCaller(ctx).auth.me()).resolves.toEqual(account);
    expect(db.getLocalAccountFromToken).toHaveBeenCalledWith("session-token");
  });

  it("returns public rankings and records a score for the session owner only", async () => {
    const rankings = [{ userId: 2, name: "First", totalScore: 900, completedMissions: 7, bestScore: 300 }];
    const { ctx } = makeContext("termsprint_session=session-token");
    vi.mocked(db.getLeaderboard).mockResolvedValue(rankings);
    vi.mocked(db.getLocalAccountFromToken).mockResolvedValue(account);
    vi.mocked(db.recordScore).mockResolvedValue(player);
    const caller = appRouter.createCaller(ctx);
    await expect(caller.leaderboard.list({ limit: 10 })).resolves.toEqual(rankings);
    const input = { missionId: "FS-001", score: 150, durationSeconds: 32 };
    await expect(caller.leaderboard.record(input)).resolves.toEqual(player);
    expect(db.recordScore).toHaveBeenCalledWith(77, input);
  });

  it("returns player stats only for the local session account", async () => {
    const { ctx } = makeContext("termsprint_session=session-token");
    vi.mocked(db.getLocalAccountFromToken).mockResolvedValue(account);
    vi.mocked(db.getPlayerStats).mockResolvedValue(player);
    await expect(appRouter.createCaller(ctx).leaderboard.mine()).resolves.toEqual(player);
    expect(db.getPlayerStats).toHaveBeenCalledWith(77);
  });
});
