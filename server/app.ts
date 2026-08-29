/* The Express app, shared by the local dev server (server.ts) and the Vercel
   function (api/index.ts). Neither should define routes of its own. */

import express from "express";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import cookieParser from "cookie-parser";

export const SESSION_COOKIE = "termsprint_session";
const SESSION_MAX_AGE = 1000 * 60 * 60 * 24 * 30; // 30 days

/* Resolved on first use rather than at import time, so the module can be loaded
   in tests and by tooling without a live DATABASE_URL. */
type Sql = ReturnType<typeof neon<false, false>>;
let sqlClient: Sql | null = null;
function getSql() {
  if (!sqlClient) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    sqlClient = neon(url);
  }
  return sqlClient;
}

let tablesReady: Promise<void> | null = null;
export function ensureTables() {
  if (!tablesReady) {
    const sql = getSql();
    tablesReady = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(64) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`;
      await sql`CREATE TABLE IF NOT EXISTS auth_sessions (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL,
        token_hash VARCHAR(128) UNIQUE NOT NULL,
        expires_at TIMESTAMP NOT NULL
      )`;
      await sql`CREATE TABLE IF NOT EXISTS score_runs (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL,
        mission_id VARCHAR(64) NOT NULL,
        score INT NOT NULL,
        duration_seconds INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`;
      await sql`CREATE TABLE IF NOT EXISTS player_stats (
        id SERIAL PRIMARY KEY,
        user_id INT UNIQUE NOT NULL,
        total_score INT DEFAULT 0,
        completed_missions INT DEFAULT 0,
        best_score INT DEFAULT 0
      )`;
      console.log("[DB] Tables ready");
    })().catch((err) => { tablesReady = null; throw err; });
  }
  return tablesReady;
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

async function createSession(userId: number) {
  const sql = getSql();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE).toISOString();
  await sql`INSERT INTO auth_sessions (user_id, token_hash, expires_at) VALUES (${userId}, ${hashToken(token)}, ${expiresAt})`;
  return token;
}

async function getUserFromSession(token?: string) {
  if (!token) return null;
  const sql = getSql();
  const rows = await sql`
    SELECT u.id, u.username FROM auth_sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > CURRENT_TIMESTAMP
  `;
  return rows[0] || null;
}

function setSessionCookie(res: express.Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
}

export function createApp() {
  const app = express();

  /* Vercel's Node runtime parses the request body itself and hands the function
     an already-populated `req.body`, leaving the stream exhausted. Running
     body-parser over that yields `{}`, which is why a login that works locally
     can answer "Username and password required" in production. So: only parse
     when nothing has parsed it yet, and accept a pre-parsed string too. */
  const parseJson = express.json();
  app.use((req, res, next) => {
    const pre = (req as { body?: unknown }).body;
    const raw = Buffer.isBuffer(pre) ? pre.toString("utf8") : typeof pre === "string" ? pre : null;
    if (raw !== null) {
      if (!raw.length) {
        req.body = {};
        return next();
      }
      try {
        req.body = JSON.parse(raw);
        return next();
      } catch {
        return res.status(400).json({ error: "Malformed JSON body" });
      }
    }
    if (pre && typeof pre === "object") return next();
    parseJson(req, res, next);
  });
  app.use(cookieParser());

  // -------------------------------------------------------------------------
  // AUTH
  // -------------------------------------------------------------------------
  app.post("/api/auth/register", async (req, res) => {
    try {
      await ensureTables();
      const sql = getSql();
      const { username, password } = req.body;
      if (!username || !password) return res.status(400).json({ error: "Username and password required" });
      if (username.length < 3 || username.length > 32) return res.status(400).json({ error: "Username must be 3-32 characters" });
      if (!/^[a-zA-Z0-9_-]+$/.test(username)) return res.status(400).json({ error: "Username: letters, numbers, underscores, hyphens only" });
      if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });

      const hash = hashPassword(password);
      try {
        const rows = await sql`INSERT INTO users (username, password_hash) VALUES (${username.toLowerCase()}, ${hash}) RETURNING id, username`;
        const user = rows[0];
        const token = await createSession(user.id as number);
        setSessionCookie(res, token);
        res.json({ id: user.id, username: user.username });
      } catch (err: any) {
        if (err?.code === "23505" || err?.message?.includes("unique")) {
          return res.status(409).json({ error: "Username already taken" });
        }
        throw err;
      }
    } catch (err) {
      console.error("[Register]", err);
      res.status(500).json({ error: "Server error" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      await ensureTables();
      const sql = getSql();
      const { username, password } = req.body;
      if (!username || !password) return res.status(400).json({ error: "Username and password required" });

      const rows = await sql`SELECT id, username, password_hash FROM users WHERE username = ${username.toLowerCase()}`;
      const user = rows[0];
      if (!user || !verifyPassword(password, user.password_hash as string)) {
        return res.status(401).json({ error: "Incorrect username or password" });
      }

      const token = await createSession(user.id as number);
      setSessionCookie(res, token);
      res.json({ id: user.id, username: user.username });
    } catch (err) {
      console.error("[Login]", err);
      res.status(500).json({ error: "Server error" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    try {
      await ensureTables();
      const user = await getUserFromSession(req.cookies[SESSION_COOKIE]);
      res.json(user);
    } catch (err) {
      console.error("[Me]", err);
      res.status(500).json({ error: "Server error" });
    }
  });

  app.post("/api/auth/logout", (_req, res) => {
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // LEADERBOARD
  // -------------------------------------------------------------------------
  app.get("/api/leaderboard", async (_req, res) => {
    try {
      await ensureTables();
      const sql = getSql();
      const rows = await sql`
        SELECT u.id AS "userId", u.username AS name, p.total_score AS "totalScore",
               p.completed_missions AS "completedMissions", p.best_score AS "bestScore"
        FROM player_stats p JOIN users u ON p.user_id = u.id
        ORDER BY p.total_score DESC, p.best_score DESC LIMIT 10
      `;
      res.json(rows);
    } catch (err) {
      console.error("[Leaderboard]", err);
      res.status(500).json({ error: "Server error" });
    }
  });

  app.get("/api/leaderboard/me", async (req, res) => {
    try {
      await ensureTables();
      const sql = getSql();
      const user = await getUserFromSession(req.cookies[SESSION_COOKIE]);
      if (!user) return res.status(401).json({ error: "Not logged in" });
      const rows = await sql`SELECT total_score AS "totalScore", completed_missions AS "completedMissions", best_score AS "bestScore" FROM player_stats WHERE user_id = ${user.id}`;
      res.json(rows[0] || { totalScore: 0, completedMissions: 0, bestScore: 0 });
    } catch (err) {
      console.error("[MyStats]", err);
      res.status(500).json({ error: "Server error" });
    }
  });

  app.post("/api/leaderboard/record", async (req, res) => {
    try {
      await ensureTables();
      const sql = getSql();
      const user = await getUserFromSession(req.cookies[SESSION_COOKIE]);
      if (!user) return res.status(401).json({ error: "Not logged in" });
      const { missionId, score, durationSeconds } = req.body;
      if (!missionId || typeof score !== "number") return res.status(400).json({ error: "Invalid payload" });

      await sql`INSERT INTO score_runs (user_id, mission_id, score, duration_seconds) VALUES (${user.id}, ${missionId}, ${score}, ${durationSeconds || 0})`;
      await sql`
        INSERT INTO player_stats (user_id, total_score, completed_missions, best_score)
        VALUES (${user.id}, ${score}, 1, ${score})
        ON CONFLICT (user_id) DO UPDATE SET
          total_score = player_stats.total_score + ${score},
          completed_missions = player_stats.completed_missions + 1,
          best_score = GREATEST(player_stats.best_score, ${score})
      `;

      const stats = await sql`SELECT total_score AS "totalScore", completed_missions AS "completedMissions", best_score AS "bestScore" FROM player_stats WHERE user_id = ${user.id}`;
      res.json(stats[0]);
    } catch (err) {
      console.error("[Record]", err);
      res.status(500).json({ error: "Server error" });
    }
  });

  /* The client does `await res.json()` on every response, so an HTML error page
     reaches it as "Unexpected token '<'" rather than the actual reason. Keep the
     API answering JSON all the way down, stack traces included. */
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
  app.use(((err, _req, res, _next) => {
    const status = typeof err?.status === "number" ? err.status : 500;
    if (status >= 500) console.error("[Unhandled]", err);
    res.status(status).json({ error: status === 400 ? "Malformed request" : "Server error" });
  }) as express.ErrorRequestHandler);

  return app;
}
