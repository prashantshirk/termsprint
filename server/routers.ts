import { COOKIE_NAME } from "../shared/const";
import { parse } from "cookie";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import * as db from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";

const LOCAL_SESSION_COOKIE = "termsprint_session";
const credentials = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 characters").max(32).regex(/^[a-zA-Z0-9_-]+$/, "Use letters, numbers, underscores, or hyphens only"),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});
const readSession = (ctx: { req: { headers?: { cookie?: string } } }) => parse(ctx.req.headers?.cookie ?? "")[LOCAL_SESSION_COOKIE];
const setSession = (ctx: { res: { cookie: (name: string, value: string, options: Record<string, unknown>) => void } }, token: string) => ctx.res.cookie(LOCAL_SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 1000 * 60 * 60 * 24 * 30, path: "/" });
const localAccount = async (ctx: { req: { headers?: { cookie?: string } } }) => db.getLocalAccountFromToken(readSession(ctx));
const requireLocalAccount = async (ctx: { req: { headers?: { cookie?: string } } }) => {
  const account = await localAccount(ctx);
  if (!account) throw new TRPCError({ code: "UNAUTHORIZED", message: "Please log in" });
  return account;
};

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => localAccount(ctx)),
    register: publicProcedure.input(credentials.extend({ confirmPassword: z.string() })).mutation(async ({ ctx, input }) => {
      if (input.password !== input.confirmPassword) throw new TRPCError({ code: "BAD_REQUEST", message: "Passwords do not match" });
      try {
        const account = await db.createLocalAccount(input.username.toLowerCase(), input.password);
        setSession(ctx, await db.createLocalSession(account.id));
        return account;
      } catch (error) {
        throw new TRPCError({ code: "CONFLICT", message: error instanceof Error ? error.message : "Could not create account" });
      }
    }),
    login: publicProcedure.input(credentials).mutation(async ({ ctx, input }) => {
      const account = await db.verifyLocalAccount(input.username.toLowerCase(), input.password);
      if (!account) throw new TRPCError({ code: "UNAUTHORIZED", message: "Incorrect username or password" });
      setSession(ctx, await db.createLocalSession(account.id));
      return account;
    }),
    logout: publicProcedure.mutation(async ({ ctx }) => {
      await db.deleteLocalSession(readSession(ctx));
      ctx.res.clearCookie(LOCAL_SESSION_COOKIE, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
      return { success: true } as const;
    }),
  }),
  leaderboard: router({
    list: publicProcedure.input(z.object({ limit: z.number().int().min(1).max(50).optional() }).optional()).query(({ input }) => db.getLeaderboard(input?.limit ?? 10)),
    mine: publicProcedure.query(async ({ ctx }) => db.getPlayerStats((await requireLocalAccount(ctx)).id)),
    record: publicProcedure.input(z.object({ missionId: z.string().min(1).max(32), score: z.number().int().min(0).max(2500), durationSeconds: z.number().int().min(0).max(3600) })).mutation(async ({ ctx, input }) => db.recordScore((await requireLocalAccount(ctx)).id, input)),
  }),
});

export type AppRouter = typeof appRouter;
