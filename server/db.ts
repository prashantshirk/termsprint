import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { MongoClient, ObjectId, type Db } from "mongodb";
import type { InsertUser, User } from "../drizzle/schema";

const LINUX_DATABASE = "linux";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30;

type MongoUser = { _id: ObjectId; username: string; passwordHash: string; createdAt: Date; lastSignedIn: Date };
type MongoSession = { _id?: ObjectId; userId: ObjectId; tokenHash: string; expiresAt: Date; createdAt: Date };
type MongoPlayerStats = { _id?: ObjectId; userId: ObjectId; totalScore: number; completedMissions: number; bestScore: number; updatedAt: Date };

let clientPromise: Promise<MongoClient> | null = null;
let indexesPromise: Promise<void> | null = null;

function mongoClient() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured in Environment Variables");
  if (!clientPromise) {
    const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8_000 });
    clientPromise = client.connect().catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

async function ensureLinuxIndexes(db: Db) {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection<MongoUser>("users").createIndex({ username: 1 }, { unique: true }),
      db.collection<MongoSession>("authSessions").createIndex({ tokenHash: 1 }, { unique: true }),
      db.collection<MongoSession>("authSessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection<MongoPlayerStats>("playerStats").createIndex({ userId: 1 }, { unique: true }),
      db.collection<MongoPlayerStats>("playerStats").createIndex({ totalScore: -1, bestScore: -1 }),
      db.collection("scoreRuns").createIndex({ userId: 1, createdAt: -1 }),
    ]).then(() => undefined).catch((error) => {
      indexesPromise = null;
      throw error;
    });
  }
  await indexesPromise;
}

/** Always returns the explicit linux database, never the URI default database. */
export async function getDb() {
  const client = await mongoClient();
  const db = client.db(LINUX_DATABASE);
  await ensureLinuxIndexes(db);
  return db;
}

export async function getLinuxMongoHealth() {
  const db = await getDb();
  const result = await db.command({ ping: 1 });
  return { database: LINUX_DATABASE, ok: result.ok };
}

export async function closeMongoConnection() {
  if (!clientPromise) return;
  const client = await clientPromise;
  await client.close();
  clientPromise = null;
  indexesPromise = null;
}

export async function upsertUser(_user: InsertUser): Promise<void> {
  // External OAuth is not used by TermSprint local accounts. Intentionally no-op.
}

export async function getUserByOpenId(_openId: string): Promise<User | undefined> {
  return undefined;
}

export type LocalAccount = { id: string; username: string; name: string; email: string | null };
export type ScoreSubmission = { missionId: string; score: number; durationSeconds: number };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const toAccount = (user: MongoUser): LocalAccount => ({ id: user._id.toHexString(), username: user.username, name: user.username, email: null });
const accountId = (id: string) => new ObjectId(id);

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
  const user: MongoUser = { _id: new ObjectId(), username, passwordHash: hashLocalPassword(password), createdAt: new Date(), lastSignedIn: new Date() };
  try {
    await db.collection<MongoUser>("users").insertOne(user);
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === 11000) throw new Error("That username is already taken");
    throw error;
  }
  return toAccount(user);
}

export async function verifyLocalAccount(username: string, password: string): Promise<LocalAccount | null> {
  const db = await getDb();
  const user = await db.collection<MongoUser>("users").findOne({ username });
  if (!user || !verifyLocalPassword(password, user.passwordHash)) return null;
  await db.collection<MongoUser>("users").updateOne({ _id: user._id }, { $set: { lastSignedIn: new Date() } });
  return toAccount(user);
}

export async function createLocalSession(userId: string) {
  const db = await getDb();
  const token = randomBytes(32).toString("base64url");
  await db.collection<MongoSession>("authSessions").insertOne({ userId: accountId(userId), tokenHash: hashToken(token), createdAt: new Date(), expiresAt: new Date(Date.now() + SESSION_DURATION_MS) });
  return token;
}

export async function getLocalAccountFromToken(token?: string): Promise<LocalAccount | null> {
  if (!token) return null;
  const db = await getDb();
  const session = await db.collection<MongoSession>("authSessions").findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const user = await db.collection<MongoUser>("users").findOne({ _id: session.userId });
  return user ? toAccount(user) : null;
}

export async function deleteLocalSession(token?: string) {
  if (!token) return;
  const db = await getDb();
  await db.collection<MongoSession>("authSessions").deleteOne({ tokenHash: hashToken(token) });
}

export async function getLeaderboard(limit = 10) {
  const db = await getDb();
  return db.collection<MongoPlayerStats>("playerStats").aggregate([
    { $sort: { totalScore: -1, bestScore: -1 } },
    { $limit: limit },
    { $lookup: { from: "users", localField: "userId", foreignField: "_id", as: "user" } },
    { $unwind: "$user" },
    { $project: { _id: 0, userId: { $toString: "$userId" }, name: "$user.username", totalScore: 1, completedMissions: 1, bestScore: 1 } },
  ]).toArray();
}

export async function getPlayerStats(userId: string) {
  const db = await getDb();
  return db.collection<MongoPlayerStats>("playerStats").findOne({ userId: accountId(userId) });
}

export async function recordScore(userId: string, submission: ScoreSubmission) {
  const db = await getDb();
  const id = accountId(userId);
  const now = new Date();
  await db.collection("scoreRuns").insertOne({ userId: id, ...submission, createdAt: now });
  await db.collection<MongoPlayerStats>("playerStats").updateOne(
    { userId: id },
    { $inc: { totalScore: submission.score, completedMissions: 1 }, $max: { bestScore: submission.score }, $set: { updatedAt: now } },
    { upsert: true },
  );
  return getPlayerStats(userId);
}
