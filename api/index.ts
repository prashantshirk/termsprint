/* Vercel serverless entrypoint. Routes live in server/app.ts — keep this thin.

   Deliberately defensive: if anything goes wrong while loading the app module,
   Vercel's runtime answers FUNCTION_INVOCATION_FAILED with no detail anywhere the
   browser can see it, and every /api/* route looks identically broken. Loading
   the app inside the handler instead means a load failure comes back as JSON
   naming the actual cause. */

import type { IncomingMessage, ServerResponse } from "node:http";

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let app: Handler | null = null;
let bootError: unknown = null;

/* The extension has to be spelled out. Vercel compiles this file to
   /var/task/api/index.js and leaves the specifier exactly as written, and Node's
   ESM loader does not guess extensions — an extensionless "../server/app" failed
   with ERR_MODULE_NOT_FOUND before a single route was reached, which is why every
   /api/* path answered 500 at once.

   The first import is written as a literal on purpose: that is what Vercel's
   bundler follows when deciding which files to ship. The fallbacks only cover the
   case where the deployed sibling kept a different extension, and are reached
   only if the literal one fails. */
async function boot() {
  await import("dotenv/config");
  let mod: { createApp: () => unknown };
  try {
    mod = await import("../server/app.js");
  } catch (primary) {
    let last: unknown = primary;
    let recovered: { createApp: () => unknown } | null = null;
    for (const specifier of ["../server/app.mjs", "../server/app.ts", "../server/app"]) {
      try {
        recovered = (await import(specifier)) as { createApp: () => unknown };
        break;
      } catch (err) {
        last = err;
      }
    }
    if (!recovered) throw last;
    mod = recovered;
  }
  return mod.createApp() as Handler;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!app && !bootError) {
    try {
      app = await boot();
    } catch (err) {
      bootError = err;
      console.error("[Boot]", err);
    }
  }
  if (bootError) {
    const detail = bootError instanceof Error ? bootError.message : String(bootError);
    res.statusCode = 500;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "The API failed to start", detail }));
    return;
  }
  app!(req, res);
}
