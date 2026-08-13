# Connecting TermSprint to MongoDB Atlas

TermSprint now uses the supplied MongoDB connection for **local username/password accounts, secure server sessions, score history, player totals, and a descending leaderboard**. Every database call is explicitly pinned to the database named **`linux`**. The adapter ignores any database name in the connection URI and does not read, list, create, modify, or delete data in any other database.

If you prefer your own MongoDB Atlas database, use it as a replacement data store after creating an Atlas cluster. Atlas generally provides an SRV URI beginning with `mongodb+srv://`; MongoDB recommends the SRV format when available because it automatically captures the cluster host list.[1]

| Step | What to do |
|---|---|
| 1 | In MongoDB Atlas, create a database user restricted to the game database and allow the hosting environment's outbound IP/network access. |
| 2 | Copy the cluster URI, for example: `mongodb+srv://USER:PASSWORD@cluster.example.mongodb.net/?retryWrites=true&w=majority`. Percent-encode special characters in the username/password. The application explicitly selects `linux`, so it does not rely on the URI path. |
| 3 | In this project's **Settings → Secrets**, add `MONGODB_URI`. Never place that URI in client code or commit it to the repository. |
| 4 | TermSprint uses one reusable server-side `MongoClient` and explicitly calls `client.db("linux")`. Its only collections are `users`, `authSessions`, `scoreRuns`, and `playerStats` inside that database. |
| 5 | The isolation test sends a non-destructive `ping` command to `linux` only. It does not enumerate, inspect, or write to any other database. |

> Do not use your Atlas URI in the frontend. The browser must call the TermSprint server, and the server must hold the secret. MongoDB's Node.js guidance describes a `MongoClient` as the object that performs deployment operations and recommends reusing a client rather than creating one for every request.[2]

## Collection shape for the MongoDB version

| Collection | Required fields | Suggested index |
|---|---|---|
| `users` | `_id`, `username`, `passwordHash`, `createdAt`, `lastSignedIn` | unique `{ username: 1 }` |
| `authSessions` | `_id`, `userId`, `tokenHash`, `expiresAt`, `createdAt` | unique `{ tokenHash: 1 }`, TTL `{ expiresAt: 1 }` |
| `scoreRuns` | `userId`, `missionId`, `score`, `durationSeconds`, `createdAt` | `{ userId: 1, createdAt: -1 }` |
| `playerStats` | `userId`, `displayName`, `totalScore`, `completedMissions`, `bestScore`, `updatedAt` | unique `{ userId: 1 }`, leaderboard `{ totalScore: -1, bestScore: -1 }` |

The application provisions the listed indexes **only in `linux`**. It does not perform an automatic migration of the previous managed-database user or score data, so existing managed-database records remain untouched. Score validation should move to the server in a later security pass so a player cannot alter score values in the browser before submitting them.

## References

[1]: https://www.mongodb.com/docs/manual/reference/connection-string/ "MongoDB connection strings"
[2]: https://www.mongodb.com/docs/drivers/node/current/connect/mongoclient/ "MongoDB Node.js driver: create a MongoClient"
