// server/_core/vercel-handler.ts
// Source for the Vercel serverless function.
// Built by esbuild into api/index.js during `pnpm build`.
import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";

const app = express();

// Enable CORS & JSON headers for Vercel Serverless requests
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Cookie");
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }
  next();
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

registerStorageProxy(app);
registerOAuthRoutes(app);

// Handle tRPC requests on both /api/trpc and /trpc (handles Vercel rewrite variations)
const trpcMiddleware = createExpressMiddleware({
  router: appRouter,
  createContext,
  onError({ error, path }) {
    console.error(`[tRPC Error] path: ${path}`, error);
  },
});

app.use("/api/trpc", trpcMiddleware);
app.use("/trpc", trpcMiddleware);

// Fallback JSON error handler for uncaught serverless errors
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[Vercel Handler Error]", err);
  const message = err instanceof Error ? err.message : "Internal Server Error";
  res.status(500).json({ error: message });
});

// JSON 404 handler for unhandled API requests (prevents returning empty/HTML responses)
app.use((req: express.Request, res: express.Response) => {
  res.status(404).json({ error: "API Endpoint Not Found", url: req.url });
});

// Export for Vercel serverless — do NOT call app.listen()
export default app;
