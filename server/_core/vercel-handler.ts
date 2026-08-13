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

// Enable CORS headers for Vercel Serverless requests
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

const trpcHandler = createExpressMiddleware({
  router: appRouter,
  createContext,
  onError({ error, path }) {
    console.error(`[tRPC Error] path: ${path}`, error);
  },
});

// Intercept any request whose URL or originalUrl contains "/trpc"
// This guarantees tRPC receives the correct subpath regardless of Vercel rewrite transformations
app.use((req, res, next) => {
  const fullUrl = req.originalUrl || req.url || "";
  if (fullUrl.includes("/trpc")) {
    const trpcIndex = fullUrl.indexOf("/trpc");
    const subPath = fullUrl.slice(trpcIndex + "/trpc".length); // e.g. "/auth.register" or "/auth.me"
    req.url = subPath || "/";
    return trpcHandler(req, res, next);
  }
  next();
});

app.use("/api/trpc", trpcHandler);
app.use("/trpc", trpcHandler);

// Fallback JSON error handler for uncaught serverless errors
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[Vercel Handler Error]", err);
  const message = err instanceof Error ? err.message : "Internal Server Error";
  res.status(500).json({ error: message });
});

// JSON 404 handler for unhandled API requests
app.use((req: express.Request, res: express.Response) => {
  res.status(404).json({ error: "API Endpoint Not Found", url: req.url, originalUrl: req.originalUrl });
});

// Export for Vercel serverless — do NOT call app.listen()
export default app;
