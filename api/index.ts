// api/index.ts
// Native Vercel Serverless Function Entry Point.
// Vercel scans the repo for api/index.ts and builds the serverless function automatically.
import app from "../server/_core/vercel-handler";

export default app;
