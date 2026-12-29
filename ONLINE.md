# Online: private room with a code (phase 1)

Two people, one private room, no accounts. The game itself stays a static site
(GitHub Pages, `pk.pixelmine.online`); only a small WebSocket relay runs on Fly.io.
Both machines simulate the whole fight locally with rollback netcode
(`src/game/net/Rollback.ts`); the relay only forwards inputs and checksums and
never counts a result.

## How a match runs

1. Online → **Create room**: the server makes a 6-character code.
2. Share the code or the link (`#/online?room=CODE`).
3. Both pick a fighter (and outfit), the host picks the arena.
4. Both press **Ready** → the server sends seed, arena and sides → fight.
   Fixed rules: 2 round wins, 99 seconds, finishers on. No pause online.
5. After the fight both can accept a rematch; leaving or disconnecting ends the room.

## What keeps both sides together (since 0.8.0)

- **Common start.** Nobody calculates a single frame before both have loaded. Until
  then a card says that the other person is awaited, with a button to leave.
- **Pace.** The side that is ahead runs up to 10 % slower until both are level again.
- **Ledger** (`src/game/net/Ledger.ts`). The simulation guesses the other person's input
  and calculates again when the guess was wrong. Every hit, special or closing word is
  shown exactly once, whichever calculation it comes from. A knock-out, a new phase and
  a finisher are only shown once the inputs of both sides are there. The winner's own
  finisher begins at once: after the knock-out only the winner's buttons count. The
  result table counts final frames only, so both sides read the same numbers.
- **Rules.** Both report a fingerprint of everything the simulation computes with. If it
  differs, the room says so before the fight.
- **Decided is decided.** When one side leaves after the last blow, the other one still
  gets the winner scene and the result.

## Run locally

```sh
cd server && npm install && npm start   # relay on ws://localhost:8080
npm run dev                              # game; on localhost it finds the relay automatically
```

Open the game in two browser windows (or phone + computer on the same network
with `VITE_ONLINE_URL=ws://<computer-ip>:8080`), create a room in one, join in the other.

## Deploy the relay on Fly.io

**Use a separate Fly app for the relay, e.g. `political-kombat-online`.**
Do not reuse the existing `political-kombat` app: that app auto-deploys from
the repository root on every push to `main`, so a root `fly.toml` for the relay
would fight with the game deploys and could break them. The game does not need
Fly at all — it is hosted on GitHub Pages. A separate app keeps both apart.

```sh
cd server
fly launch --name political-kombat-online --region fra --no-deploy
fly deploy
fly secrets set ALLOWED_ORIGINS=https://pk.pixelmine.online
curl https://political-kombat-online.fly.dev/health
```

After that, pushing a change in `server/` to `main` deploys the relay by itself, provided the
repository has the secret `FLY_API_TOKEN` ([DEPLOYMENT.md](DEPLOYMENT.md)); without it the old
version keeps running until somebody runs `fly deploy` again. [ADMIN.md](ADMIN.md) says what the
current version brings.

`server/fly.toml` already points at the right port and region (Frankfurt, for
low ping in Germany). It keeps **one small machine always running**
(`min_machines_running = 1`, auto-stop off) so creating a room never waits for
a cold start; that costs a few euros a month. If that is too much, set
`min_machines_running = 0` and accept a few seconds' wait for the first room.

The game already defaults to this relay: without `VITE_ONLINE_URL` it uses
`ws://localhost:8080` on localhost and
`wss://political-kombat-online.fly.dev` everywhere else, so the GitHub Pages
build works as-is once the Fly app exists. Set `VITE_ONLINE_URL` (e.g. as a
GitHub Actions variable or local `.env`) only to override that default.

## Limits of phase 1

- Relay only: results are not verified by the server, so no rankings yet.
  A modified client can only spoil its own match; checksum mismatches are shown.
- No reconnect: a dropped connection ends the room.
- Rollback covers 10 frames (167 ms) one way. In a simulated network with 200 ms one
  way no hit was lost and nothing stood still, but at most 21 of about 280 hits and
  blocks were shown that did not happen. Frankfurt keeps German players far below that.
- No spectators, no public matchmaking, no accounts — those are later phases.

## Reconciling with the Fly-generated files (inspected 2026-12-26)

Fly launch created branch `flyio-new-files` with a root `fly.toml`
(app `political-kombat`, region `iad`, auto-stop, min 0 machines) and a root
`Dockerfile` that serves the whole repository as static files
(`pierrezemb/gostatic`, `COPY . /srv/http/`). **Do not merge that branch as-is:**
it would publish the repository source as a website on
`political-kombat.fly.dev` and auto-deploy it on every push to `main` — it is
neither the game (that is GitHub Pages) nor the relay server.

Recommended: ignore/delete `flyio-new-files`, create the separate
`political-kombat-online` app from `server/` as above, and either delete the
unused `political-kombat` Fly app or leave it stopped. If the existing app
must be reused for the relay instead, replace its root `fly.toml`/`Dockerfile`
with the `server/` ones (build context `server/`, region `fra`,
`min_machines_running = 1`), set `ALLOWED_ORIGINS`, and use
`VITE_ONLINE_URL=wss://political-kombat.fly.dev` — knowing that every push to
`main` then redeploys the relay and drops open rooms.
