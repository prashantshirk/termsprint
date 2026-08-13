import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { MongoClient, ObjectId, type Db } from "mongodb";
import type { InsertUser, User } from "../drizzle/schema";

const LINUX_DATABASE = "linux";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30;

export type LocalAccount = { id: string; username: string; name: string; email: string | null };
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

// -----------------------------------------------------------------------------
// NEON POSTGRES IMPLEMENTATION
// -----------------------------------------------------------------------------
function getPgUrl(): string | null {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || null;
}

let tablesInitializedPromise: Promise<void> | null = null;

function getSql() {
  const url = getPgUrl();
  if (!url) throw new Error("DATABASE_URL or POSTGRES_URL environment variable is required.");
  return neon(url);
}

async function ensurePgTables() {
  if (!tablesInitializedPromise) {
    const sql = getSql();
    tablesInitializedPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          username VARCHAR(64) UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_signed_in TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS auth_sessions (
          id SERIAL PRIMARY KEY,
          user_id INT NOT NULL,
          token_hash VARCHAR(128) UNIQUE NOT NULL,
          expires_at TIMESTAMP NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS score_runs (
          id SERIAL PRIMARY KEY,
          user_id INT NOT NULL,
          mission_id VARCHAR(64) NOT NULL,
          score INT NOT NULL,
          duration_seconds INT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS player_stats (
          id SERIAL PRIMARY KEY,
          user_id INT UNIQUE NOT NULL,
          total_score INT DEFAULT 0,
          completed_missions INT DEFAULT 0,
          best_score INT DEFAULT 0,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `;
    })().catch((err) => {
      tablesInitializedPromise = null;
      throw err;
    });
  }
  await tablesInitializedPromise;
}

// -----------------------------------------------------------------------------
// MONGODB IMPLEMENTATION (FALLBACK)
// -----------------------------------------------------------------------------
type MongoUser = { _id: ObjectId; username: string; passwordHash: string; createdAt: Date; lastSignedIn: Date };
type MongoSession = { _id?: ObjectId; userId: ObjectId; tokenHash: string; expiresAt: Date; createdAt: Date };
type MongoPlayerStats = { _id?: ObjectId; userId: ObjectId; totalScore: number; completedMissions: number; bestScore: number; updatedAt: Date };

let clientPromise: Promise<MongoClient> | null = null;
let indexesPromise: Promise<void> | null = null;

function mongoClient() {
  if (!process.env.MONGODB_URI) throw new Error("Neither DATABASE_URL nor MONGODB_URI is configured in Environment Variables.");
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

export async function getDb() {
  const client = await mongoClient();
  const db = client.db(LINUX_DATABASE);
  await ensureLinuxIndexes(db);
  return db;
}

// -----------------------------------------------------------------------------
// PUBLIC DB INTERFACE (POSTGRES / MONGO AUTO-SWITCHING)
// -----------------------------------------------------------------------------
export async function upsertUser(_user: InsertUser): Promise<void> {
  // OAuth no-op
}

export async function getUserByOpenId(_openId: string): Promise<User | undefined> {
  return undefined;
}

export async function getLinuxMongoHealth() {
  if (getPgUrl()) {
    const sql = getSql();
    const res = await sql`SELECT 1 as ok`;
    return { database: "neon-postgres", ok: res[0]?.ok === 1 };
  }
  const db = await getDb();
  const result = await db.command({ ping: 1 });
  return { database: LINUX_DATABASE, ok: result.ok };
}

export async function closeMongoConnection() {
  if (clientPromise) {
    const client = await clientPromise;
    await client.close();
    clientPromise = null;
    indexesPromise = null;
  }
}

export async function createLocalAccount(username: string, password: string): Promise<LocalAccount> {
  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    const hash = hashLocalPassword(password);
    try {
      const rows = await sql`
        INSERT INTO users (username, password_hash)
        VALUES (${username}, ${hash})
        RETURNING id, username
      `;
      const user = rows[0];
      return { id: String(user.id), username: user.username, name: user.username, email: null };
    } catch (error: any) {
      if (error?.code === "23505" || error?.message?.includes("unique")) {
        throw new Error("That username is already taken");
      }
      throw error;
    }
  }

  // Mongo Fallback
  const db = await getDb();
  const user: MongoUser = { _id: new ObjectId(), username, passwordHash: hashLocalPassword(password), createdAt: new Date(), lastSignedIn: new Date() };
  try {
    await db.collection<MongoUser>("users").insertOne(user);
  } catch (error: any) {
    if (typeof error === "object" && error && "code" in error && error.code === 11000) throw new Error("That username is already taken");
    throw error;
  }
  return { id: user._id.toHexString(), username: user.username, name: user.username, email: null };
}

export async function verifyLocalAccount(username: string, password: string): Promise<LocalAccount | null> {
  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    const rows = await sql`SELECT id, username, password_hash FROM users WHERE username = ${username}`;
    const user = rows[0];
    if (!user || !verifyLocalPassword(password, user.password_hash)) return null;
    await sql`UPDATE users SET last_signed_in = CURRENT_TIMESTAMP WHERE id = ${user.id}`;
    return { id: String(user.id), username: user.username, name: user.username, email: null };
  }

  // Mongo Fallback
  const db = await getDb();
  const user = await db.collection<MongoUser>("users").findOne({ username });
  if (!user || !verifyLocalPassword(password, user.passwordHash)) return null;
  await db.collection<MongoUser>("users").updateOne({ _id: user._id }, { $set: { lastSignedIn: new Date() } });
  return { id: user._id.toHexString(), username: user.username, name: user.username, email: null };
}

export async function createLocalSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const tokenH = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    await sql`
      INSERT INTO auth_sessions (user_id, token_hash, expires_at)
      VALUES (${parseInt(userId, 10) || 0}, ${tokenH}, ${expiresAt.toISOString()})
    `;
    return token;
  }

  // Mongo Fallback
  const db = await getDb();
  await db.collection<MongoSession>("authSessions").insertOne({ userId: new ObjectId(userId), tokenHash: tokenH, createdAt: new Date(), expiresAt });
  return token;
}

export async function getLocalAccountFromToken(token?: string): Promise<LocalAccount | null> {
  if (!token) return null;
  const tokenH = hashToken(token);

  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    const rows = await sql`
      SELECT s.user_id, u.username
      FROM auth_sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.token_hash = ${tokenH} AND s.expires_at > CURRENT_TIMESTAMP
    `;
    const row = rows[0];
    if (!row) return null;
    return { id: String(row.user_id), username: row.username, name: row.username, email: null };
  }

  // Mongo Fallback
  const db = await getDb();
  const session = await db.collection<MongoSession>("authSessions").findOne({ tokenHash: tokenH, expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const user = await db.collection<MongoUser>("users").findOne({ _id: session.userId });
  return user ? { id: user._id.toHexString(), username: user.username, name: user.username, email: null } : null;
}

export async function deleteLocalSession(token?: string) {
  if (!token) return;
  const tokenH = hashToken(token);

  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    await sql`DELETE FROM auth_sessions WHERE token_hash = ${tokenH}`;
    return;
  }

  // Mongo Fallback
  const db = await getDb();
  await db.collection<MongoSession>("authSessions").deleteOne({ tokenHash: tokenH });
}

export async function getLeaderboard(limit = 10) {
  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    const rows = await sql`
      SELECT p.user_id::text AS "userId", u.username AS name, p.total_score AS "totalScore", p.completed_missions AS "completedMissions", p.best_score AS "bestScore"
      FROM player_stats p
      JOIN users u ON p.user_id = u.id
      ORDER BY p.total_score DESC, p.best_score DESC
      LIMIT ${limit}
    `;
    return rows;
  }

  // Mongo Fallback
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
  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    const rows = await sql`
      SELECT user_id::text AS "userId", total_score AS "totalScore", completed_missions AS "completedMissions", best_score AS "bestScore"
      FROM player_stats
      WHERE user_id = ${parseInt(userId, 10) || 0}
    `;
    return rows[0] || null;
  }

  // Mongo Fallback
  const db = await getDb();
  return db.collection<MongoPlayerStats>("playerStats").findOne({ userId: new ObjectId(userId) });
}

export async function recordScore(userId: string, submission: ScoreSubmission) {
  const uid = parseInt(userId, 10) || 0;

  if (getPgUrl()) {
    await ensurePgTables();
    const sql = getSql();
    await sql`
      INSERT INTO score_runs (user_id, mission_id, score, duration_seconds)
      VALUES (${uid}, ${submission.missionId}, ${submission.score}, ${submission.durationSeconds})
    `;

    await sql`
      INSERT INTO player_stats (user_id, total_score, completed_missions, best_score, updated_at)
      VALUES (${uid}, ${submission.score}, 1, ${submission.score}, CURRENT_TIMESTAMP)
      ON CONFLICT (user_id) DO UPDATE SET
        total_score = player_stats.total_score + EXCLUDED.total_score,
        completed_missions = player_stats.completed_missions + 1,
        best_score = GREATEST(player_stats.best_score, EXCLUDED.best_score),
        updated_at = CURRENT_TIMESTAMP
    `;
    return getPlayerStats(userId);
  }

  // Mongo Fallback
  const db = await getDb();
  const id = new ObjectId(userId);
  const now = new Date();
  await db.collection("scoreRuns").insertOne({ userId: id, ...submission, createdAt: now });
  await db.collection<MongoPlayerStats>("playerStats").updateOne(
    { userId: id },
    { $inc: { totalScore: submission.score, completedMissions: 1 }, $max: { bestScore: submission.score }, $set: { updatedAt: now } },
    { upsert: true },
  );
  return getPlayerStats(userId);
}
