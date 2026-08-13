#!/usr/bin/env node
// scripts/build-api.mjs
// Bundles api/index.ts into api/index.js for Vercel serverless deployment.
// Resolves @shared path aliases so Vercel doesn't need tsconfig paths support.
import { build } from "esbuild";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

await build({
  entryPoints: [path.join(root, "api", "index.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: path.join(root, "api", "index.js"),
  packages: "external",   // keep node_modules external — Vercel installs them
  alias: {
    "@shared": path.join(root, "shared"),
    "@shared/_core": path.join(root, "shared", "_core"),
  },
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  banner: {
    // Required for CommonJS interop with ESM bundles on Node 18+
    js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);',
  },
});

console.log("✅ api/index.js built successfully");
