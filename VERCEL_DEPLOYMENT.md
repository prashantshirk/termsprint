# Deploying TermSprint on Vercel

TermSprint is **not a frontend-only Vite app**. It has a React/Vite client plus an Express/tRPC server that handles local username-password accounts, session cookies, MongoDB access, scoring, and the leaderboard. Vercel can run Node.js server code, but the current project needs one small deployment adaptation before it can be deployed there: Vercel detects a Node server entrypoint named `server.ts` or `src/server.ts` at the project root, while TermSprint's current runtime starts from `server/_core/index.ts`.[1]

> **Important:** Manus hosting can publish the current checkpoint without any migration. If you choose Vercel, complete the server-entrypoint adaptation below first; otherwise, the site may display but login, score saving, and the leaderboard will fail.

## Step 1 — Export the current code

In the project management panel, open **Settings → GitHub** and export the project to a new GitHub repository. Alternatively, use **Code → Download as ZIP**, create a new private GitHub repository yourself, and push the files from your computer.

Keep `pnpm-lock.yaml` in the repository. Vercel recognizes this lock file and runs `pnpm install` for the project.[1]

## Step 2 — Make the Vercel server-entrypoint adaptation

Before importing the repository into Vercel, create a root-level `server.ts` that starts the production Express application with `server.listen(Number(process.env.PORT ?? 3000))`. Refactor the existing `startServer()` setup from `server/_core/index.ts` into an exported `createApp()` function so both local development and the Vercel entrypoint use the same Express routes.

The root-level entrypoint must keep these production responsibilities:

| Responsibility | Required outcome |
|---|---|
| `GET /` and SPA routes | Serve the Vite build with an SPA fallback. |
| `/api/trpc/*` | Keep the existing tRPC middleware available. |
| Local auth | Keep the username/password register, login, logout, and session-cookie routes available. |
| MongoDB | Keep `MONGODB_URI` server-only and preserve `client.db("linux")`; do not introduce a `VITE_MONGODB_URI` variable. |

Vercel converts a root `server.ts` / `src/server.ts` Node HTTP server into a Vercel Function and routes requests through its internal port; the `PORT` argument remains for local development.[1]

## Step 3 — Import into Vercel

Go to [Vercel](https://vercel.com/new), choose **Import Git Repository**, select your TermSprint repository, and configure it as follows.

| Setting | Value |
|---|---|
| Framework Preset | **Other** (because the project includes its own Node/Express server). |
| Root Directory | Repository root. |
| Install Command | `pnpm install --frozen-lockfile` |
| Build Command | `pnpm build` |
| Node version | Use the Node version declared in the project’s deployment configuration; if Vercel asks, choose a current supported Node LTS version compatible with the project. |

Do **not** deploy the project as a static Vite-only site. That would omit the server routes used by accounts and leaderboard persistence.

## Step 4 — Add Production environment variables

Before the first production deploy, open **Project → Settings → Environment Variables** in Vercel. Add the values below for **Production**. Also add them for **Preview** only if you want test deployments to use the same database.

| Variable | Where it comes from | Notes |
|---|---|---|
| `MONGODB_URI` | Your existing Atlas connection string | Server-only. The TermSprint adapter explicitly uses only the `linux` database. |
| `NODE_ENV` | `production` | Ensures the Express server serves built client assets instead of the Vite development server. |
| `JWT_SECRET` | Generate a long random secret | Retain this if any shared session/cookie utilities depend on it. |

Never prefix `MONGODB_URI` with `VITE_`; Vite exposes `VITE_*` values to the browser. Vercel stores project environment variables outside source control and applies changes only to newly created deployments.[2]

## Step 5 — Configure MongoDB Atlas network access

In Atlas, ensure the database user associated with `MONGODB_URI` has permissions limited to the database named **`linux`**. Allow network access for the Vercel deployment according to your Atlas network policy. The TermSprint server will create and use only these collections within `linux`: `users`, `authSessions`, `scoreRuns`, and `playerStats`.

## Step 6 — Deploy and smoke-test

Click **Deploy** in Vercel. Once it is live, test the following in an incognito window:

1. Create a new local account using username, password, and password confirmation.
2. Log out and back in using the same username and password.
3. Complete a mission and confirm the personal score and global leaderboard update.
4. Confirm the deployed URL uses HTTPS and that the login session survives a page refresh.

Vercel creates preview deployments for Git branches, while Production uses the configured production branch.[2] Use a preview deployment first if you want to validate the Vercel adapter against `linux` before moving the custom domain.

## Optional SPA rewrite

If you deploy a Vite SPA without routing every application path through the Express server, add a `vercel.json` SPA rewrite only for non-API routes. Vercel documents the standard SPA fallback below.[3]

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

Do **not** use that rewrite as a substitute for the Node server adaptation: TermSprint still needs server routes for authentication and MongoDB-backed scores.

## References

[1]: https://vercel.com/docs/functions/runtimes/node-js "Vercel: Using the Node.js Runtime with Vercel Functions"
[2]: https://vercel.com/docs/environment-variables "Vercel: Environment variables"
[3]: https://vercel.com/docs/frameworks/frontend/vite "Vercel: Vite on Vercel"
