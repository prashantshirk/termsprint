import { and, desc, eq, gt } from "drizzle-orm";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { drizzle } from "drizzle-orm/mysql2";
import { authSessions, InsertUser, playerStats, scoreRuns, users } from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try { _db = drizzle(process.env.DATABASE_URL); } catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  for (const field of ["name", "email", "loginMethod"] as const) if (user[field] !== undefined) { values[field] = user[field]; updateSet[field] = user[field]; }
  if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
  else if (user.openId === ENV.ownerOpenId) { values.role = "admin"; updateSet.role = "admin"; }
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: Object.keys(updateSet).length ? updateSet : { lastSignedIn: new Date() } });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  return (await db.select().from(users).where(eq(users.openId, openId)).limit(1))[0];
}

export type LocalAccount = { id: number; username: string; name: string; email: string | null };
export type ScoreSubmission = { missionId: string; score: number; durationSeconds: number };
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function hashLocalPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyLocalPassword(password: string, storedHash: string) {
  const [salt, stored] = storedHash.split(":");
  if (!salt || !stored) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(stored, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

export async function createLocalAccount(username: string, password: string): Promise<LocalAccount> {
  const db = await getDb();
  if (!db) throw new Error("Account database is unavailable");
  if ((await db.select().from(users).where(eq(users.username, username)).limit(1))[0]) throw new Error("That username is already taken");
  const result = await db.insert(users).values({ openId: `local:${username}`, username, passwordHash: hashLocalPassword(password), name: username, loginMethod: "local" });
  return { id: Number(result[0].insertId), username, name: username, email: null };
}

export async function verifyLocalAccount(username: string, password: string): Promise<LocalAccount | null> {
  const db = await getDb();
  if (!db) throw new Error("Account database is unavailable");
  const account = (await db.select().from(users).where(eq(users.username, username)).limit(1))[0];
  if (!account?.passwordHash || !account.username || !verifyLocalPassword(password, account.passwordHash)) return null;
  return { id: account.id, username: account.username, name: account.name || account.username, email: account.email };
}

export async function createLocalSession(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Account database is unavailable");
  const token = randomBytes(32).toString("base64url");
  await db.insert(authSessions).values({ userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) });
  return token;
}

export async function getLocalAccountFromToken(token?: string): Promise<LocalAccount | null> {
  if (!token) return null;
  const db = await getDb();
  if (!db) return null;
  const account = (await db.select({ id: users.id, username: users.username, name: users.name, email: users.email }).from(authSessions).innerJoin(users, eq(authSessions.userId, users.id)).where(and(eq(authSessions.tokenHash, hashToken(token)), gt(authSessions.expiresAt, new Date()))).limit(1))[0];
  return account?.username ? { id: account.id, username: account.username, name: account.name || account.username, email: account.email } : null;
}

export async function deleteLocalSession(token?: string) {
  if (!token) return;
  const db = await getDb();
  if (db) await db.delete(authSessions).where(eq(authSessions.tokenHash, hashToken(token)));
}

export async function getLeaderboard(limit = 10) {
  const db = await getDb();
  if (!db) return [];
  return db.select({ userId: playerStats.userId, name: users.username, totalScore: playerStats.totalScore, completedMissions: playerStats.completedMissions, bestScore: playerStats.bestScore }).from(playerStats).innerJoin(users, eq(playerStats.userId, users.id)).orderBy(desc(playerStats.totalScore), desc(playerStats.bestScore)).limit(limit);
}

export async function getPlayerStats(userId: number) {
  const db = await getDb();
  if (!db) return null;
  return (await db.select().from(playerStats).where(eq(playerStats.userId, userId)).limit(1))[0] ?? null;
}

export async function recordScore(userId: number, submission: ScoreSubmission) {
  const db = await getDb();
  if (!db) throw new Error("Leaderboard database is unavailable");
  await db.insert(scoreRuns).values({ userId, ...submission });
  const current = await getPlayerStats(userId);
  if (current) await db.update(playerStats).set({ totalScore: current.totalScore + submission.score, completedMissions: current.completedMissions + 1, bestScore: Math.max(current.bestScore, submission.score), updatedAt: new Date() }).where(eq(playerStats.userId, userId));
  else await db.insert(playerStats).values({ userId, totalScore: submission.score, completedMissions: 1, bestScore: submission.score });
  return getPlayerStats(userId);
}
