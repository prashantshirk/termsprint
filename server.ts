/* Local dev / self-hosted entrypoint: the shared Express app plus Vite in
   middleware mode (dev) or static file serving (production). */
import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createApp } from "./server/app";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required in .env");
  process.exit(1);
}

const app = createApp();

async function startServer() {
  const server = createServer(app);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server } },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const path = await import("path");
    const distPath = path.resolve(import.meta.dirname, "dist/public");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => res.sendFile(path.resolve(distPath, "index.html")));
  }

  const port = parseInt(process.env.PORT || "3000");
  server.listen(port, () => console.log(`Server running on http://localhost:${port}/`));
}

startServer().catch(console.error);
