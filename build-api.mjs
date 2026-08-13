// build-api.mjs
// Bundles server/_core/vercel-handler.ts into api/server.js for Vercel deployment.
// Uses esbuild's JS API (not CLI) so it works regardless of PATH or binary issues.
import { build } from "esbuild";
import { mkdirSync } from "fs";

mkdirSync("api", { recursive: true });

await build({
  entryPoints: ["server/_core/vercel-handler.ts"],
  bundle: true,
  platform: "node",
  packages: "external",
  format: "esm",
  outfile: "api/server.js",
  // Suppress noisy banner from dotenv
  banner: { js: "" },
});

console.log("✓ api/server.js bundled successfully");
