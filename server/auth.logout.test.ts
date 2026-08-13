import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({ deleteLocalSession: vi.fn() }));

import * as db from "./db";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

describe("auth.logout", () => {
  it("deletes the local server session and clears the local session cookie", async () => {
    const clearedCookies: Array<{ name: string; options: Record<string, unknown> }> = [];
    const ctx = {
      user: null,
      req: { headers: { cookie: "termsprint_session=session-token" } },
      res: { clearCookie: (name: string, options: Record<string, unknown>) => clearedCookies.push({ name, options }) },
    } as unknown as TrpcContext;
    await expect(appRouter.createCaller(ctx).auth.logout()).resolves.toEqual({ success: true });
    expect(db.deleteLocalSession).toHaveBeenCalledWith("session-token");
    expect(clearedCookies[0]).toMatchObject({ name: "termsprint_session", options: { httpOnly: true, sameSite: "lax", path: "/" } });
  });
});
