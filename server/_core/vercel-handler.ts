// server/_core/vercel-handler.ts
// Source for the Vercel serverless function.
// Built by esbuild into api/server.js during `pnpm build`.
// Do NOT place this in the api/ directory — Vercel would double-compile it.
import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";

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
    onError({ error, path }) {
      console.error(`[tRPC Error] path: ${path}`, error);
    },
  })
);

// Fallback JSON error handler for uncaught serverless errors
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[Vercel Handler Error]", err);
  const message = err instanceof Error ? err.message : "Internal Server Error";
  res.status(500).json({ error: message });
});

// Export for Vercel serverless — do NOT call app.listen()
export default app;
