/* Vercel serverless entrypoint. Routes live in server/app.ts — keep this thin. */
import "dotenv/config";
import { createApp } from "../server/app";

export default createApp();
