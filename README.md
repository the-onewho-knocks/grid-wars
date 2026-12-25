# Grid Wars

React serves six strategy games. One .NET 10 ASP.NET Core process handles Identity, profiles, result storage, bot moves, rooms, matchmaking and the shared battlefield. Vite proxies /api to that process.

## Run locally

Start the API in PowerShell from the repository root with the .NET 10 SDK installed.

```powershell
./hex-backend/run.ps1
```

The script prefers the workspace SDK in .dotnet if present. On other platforms run `dotnet run --urls http://127.0.0.1:5094` from hex-backend. In another terminal with Node 22 or newer run

```powershell
cd grid-wars-frontend
npm ci
npm run dev
```

Open the address printed by Vite. Set GRID_WARS_API to point the proxy at a different server. For production, route /api and its WebSocket upgrades on the same HTTPS origin. Keep the database and ASP.NET Data Protection keys persistent.

## Storage and deployment

- SQLite defaults to gridwars.db in the server working directory. Set ConnectionStrings__Postgres to an Npgsql connection string to use a dedicated PostgreSQL database. The server creates tables on first start in an empty database. Switching providers does not copy data. Use a separate database from any earlier deployment.
- Optional ConnectionStrings__Redis enables Redis sorted sets for matchmaking tickets and a SignalR backplane. Run one API instance. Duel rooms, socket ownership and the active board lock are process-local. Restarting ends duels and pending searches. The shared board is restored from the database.
- Identity uses seven-day cookies. Signup and login live at #signup and #login. Email verification and recovery are not configured. Guest profiles and in-progress seats stay on the device. Signed-in players sync completed results, with local retry on the next session. Players can copy guest results at signup. Ratings derive from client-reported history and are unsuitable for a trusted competitive ladder.
- The shared board uses /api/classic and a SignalR hub at /api/classic/live. Register to receive a player ID and private capture token. A player may claim one tile every two seconds and steal once per five neutral tiles claimed. Filling 1,000 tiles starts a 20-second countdown to the next board.
- Old Railway and local Node account stores are separate. No automatic import runs.

## Checks

Run these from the repository root with the API and Vite dev server running. Set DOTNET to the absolute dotnet executable path for the account test if the SDK is outside PATH. That test starts an isolated Debug server on port 15094.

```powershell
node hex-backend/test.mjs
node hex-backend/duels.test.mjs
node hex-backend/results.test.mjs
node hex-backend/modes.test.mjs
./hex-backend/run.ps1 --tactics
./hex-backend/run.ps1 --benchmark
cd grid-wars-frontend
node accounts.test.mjs
node profile.test.mjs
npm run build
```
## Duel rules

| Game | How to play |
| --- | --- |
| Grid Wars | On a 7 × 7 board, trap a horizontal or vertical line of enemy tiles between yours to flip them. Most tiles wins when full. |
| Hex | Player 1 connects top to bottom and Player 2 connects left to right. |
| Crown | Join two marked corners, reach three non-corner edges in one group, or surround at least one cell. |
| Delta | Connect all three triangle sides in a single group. A corner counts toward both adjoining sides. |
| Spire | Pick two neighboring spaces. Cover two empty spaces or two single-layer spaces with at least one friendly stone. Join opposite sides with visible stones. |
| Relay | Place pegs to link your colored borders. Knight-distance links form automatically and cannot cross existing links. |

Every duel uses two hues 180 degrees apart, determined by its random room code. The shared battlefield starts with a random selectable color.

Each profile starts at 1,000 in each game. Finished bot and random online games use a local Elo estimate with K = 32 and fixed comparison scores of 750 (Easy), 1,150 (Medium), 1,450 (Hard) and 1,000 (online). Actual opponent ratings are not exchanged. Private, pass-and-play, abandoned and shared battlefield matches do not change ratings.
