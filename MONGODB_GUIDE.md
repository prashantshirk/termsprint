# Connecting TermSprint to MongoDB Atlas

TermSprint now has **local username/password accounts, secure server sessions, score history, player totals, and a descending leaderboard** through the project's managed database. This is the working default and requires no MongoDB credentials. Each completed mission writes a score run and increments the signed-in player's total.

If you prefer your own MongoDB Atlas database, use it as a replacement data store after creating an Atlas cluster. Atlas generally provides an SRV URI beginning with `mongodb+srv://`; MongoDB recommends the SRV format when available because it automatically captures the cluster host list.[1]

| Step | What to do |
|---|---|
| 1 | In MongoDB Atlas, create a database user restricted to the game database and allow the hosting environment's outbound IP/network access. |
| 2 | Copy the cluster URI and set the database name, for example: `mongodb+srv://USER:PASSWORD@cluster.example.mongodb.net/termsprint?retryWrites=true&w=majority`. Percent-encode special characters in the username/password. |
| 3 | In this project's **Settings → Secrets**, add `MONGODB_URI`. Never place that URI in client code or commit it to the repository. |
| 4 | Tell me once the secret is saved. I will add the official `mongodb` driver, create a single reusable server-side `MongoClient`, and switch the account, session, and leaderboard procedures to MongoDB collections. |
| 5 | Keep all browser calls unchanged: the React UI already reads the leaderboard via typed server procedures, so only the server data adapter changes. |

> Do not use your Atlas URI in the frontend. The browser must call the TermSprint server, and the server must hold the secret. MongoDB's Node.js guidance describes a `MongoClient` as the object that performs deployment operations and recommends reusing a client rather than creating one for every request.[2]

## Collection shape for the MongoDB version

| Collection | Required fields | Suggested index |
|---|---|---|
| `users` | `_id`, `username`, `passwordHash`, `createdAt`, `lastSignedIn` | unique `{ username: 1 }` |
| `authSessions` | `_id`, `userId`, `tokenHash`, `expiresAt`, `createdAt` | unique `{ tokenHash: 1 }`, TTL `{ expiresAt: 1 }` |
| `scoreRuns` | `userId`, `missionId`, `score`, `durationSeconds`, `createdAt` | `{ userId: 1, createdAt: -1 }` |
| `playerStats` | `userId`, `displayName`, `totalScore`, `completedMissions`, `bestScore`, `updatedAt` | unique `{ userId: 1 }`, leaderboard `{ totalScore: -1, bestScore: -1 }` |

The first MongoDB switch should also move score calculation/validation to the server so a player cannot alter score values in the browser before submitting them.

## References

[1]: https://www.mongodb.com/docs/manual/reference/connection-string/ "MongoDB connection strings"
[2]: https://www.mongodb.com/docs/drivers/node/current/connect/mongoclient/ "MongoDB Node.js driver: create a MongoClient"
