// api/server.ts — Vercel serverless function entrypoint
// Handles all /api/* and /manus-storage/* requests.
// Static files (Vite build) are served by Vercel's CDN from dist/public/
// SPA fallback (index.html) is handled by vercel.json rewrites.
import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "../server/_core/oauth";
import { registerStorageProxy } from "../server/_core/storageProxy";
import { appRouter } from "../server/routers";
import { createContext } from "../server/_core/context";

const app = express();

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

registerStorageProxy(app);
registerOAuthRoutes(app);

app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
  })
);

// Export for Vercel serverless function — do NOT call app.listen()
export default app;
