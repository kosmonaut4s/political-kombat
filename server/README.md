# Political Kombat — Online Relay Server

WebSocket relay for private-room online multiplayer: one player creates a
room and gets a 6-character code, the other joins with that code, both pick a
fighter/outfit, the host picks the arena, and when both are ready the server
hands both clients the same seed and then simply forwards their input and
desync-check messages to each other.

The server is deliberately **only a lobby and a relay**. It never simulates
the match, so match results are not trusted server-side: the clients run the
same deterministic simulation from the shared seed, and the relayed `check`
hashes are how they notice a desync. Do not build rankings, rewards or
anything else that matters on results reported by clients.

- Node.js ≥ 22, ES modules, one dependency (`ws`), no build step.
- Protocol version `2` (matches `PROTOCOL` in the game's
  `src/game/net/protocol.ts`).

## Run locally

```sh
cd server
npm install
npm start          # listens on 0.0.0.0:8080
npm test           # unit + integration tests (node --test)
```

Health check:

```sh
curl http://localhost:8080/health
# {"ok":true,"rooms":0}
```

## Configuration (environment variables)

| Variable          | Default | Meaning |
| ----------------- | ------- | ------- |
| `PORT`            | `8080`  | Port to listen on (host is always `0.0.0.0`). |
| `ALLOWED_ORIGINS` | unset   | Comma-separated exact origins allowed to open a WebSocket, e.g. `https://pk.pixelmine.online`. Unset means **allow all origins** — fine for local development, not for production. |
| `DATA_DIR`        | unset   | Folder for feedback, settings and statistics (`feedback.json`). Unset means they are kept in memory only. |
| `ADMIN_PASSWORD` / `ADMIN_PASSWORD_HASH` | unset | Password of the admin page. Without one the admin page is closed. |
| `ADMIN_SECRET`    | random  | Signs admin logins. Unset means a login lasts until the server restarts. |
| `ALLOW_NO_ORIGIN` | unset   | Set to `1` to also accept connections without an `Origin` header (non-browser clients, e.g. tests or a native build) when `ALLOWED_ORIGINS` is set. Browsers always send an origin, so leave this unset in production unless you know you need it. |

## Deploy on Fly.io

Use a **separate Fly app named `political-kombat-online`** for this server
(that is the app name already set in this folder's `fly.toml`). Do **not**
reuse the existing `political-kombat` Fly app: the game itself stays on
GitHub Pages, and that app's GitHub deployment from the repo's `main` branch
must not be repurposed for the game hosting. If the existing app were used
for this WebSocket server instead, the root `fly.toml` / auto-deploy from
`main` would need to point at `server/`, which risks breaking the game
deploys. A separate app avoids that entirely — this server is deployed from
this folder, and the game deploys stay untouched.

```sh
cd server
fly launch --no-deploy   # creates the political-kombat-online app; keep the existing fly.toml when asked
fly secrets set ALLOWED_ORIGINS="https://pk.pixelmine.online"
fly deploy
curl https://political-kombat-online.fly.dev/health
# {"ok":true,"rooms":0}
```

(Fly app names are globally unique. If `political-kombat-online` turns out
to be taken by someone else, `fly launch` will offer another name — update
`app = "..."` in this folder's `fly.toml` to match, and use that hostname in
the client.)

Notes:

- The template uses region `fra` (Frankfurt), a `shared-cpu-1x` machine with
  256 MB RAM, `force_https = true`, and an HTTP health check on `/health`.
- `min_machines_running = 1` with `auto_stop_machines = "off"` keeps one
  machine always on, so creating a room never waits for a cold start. That
  machine runs — and costs money — around the clock, even with nobody
  playing. If you would rather save the money, set `min_machines_running = 0`
  and `auto_stop_machines = "stop"` and accept a few seconds of cold start
  for the first player.
- Rooms live in the memory of a single machine. That is fine for one small
  machine; do **not** scale to multiple machines without sticky routing,
  because the two players of a room must land on the same machine.
- Set `ALLOWED_ORIGINS` to the real origin the game is served from (scheme +
  host, no path). The client then connects to
  `wss://political-kombat-online.fly.dev`.

## Protocol summary

JSON messages over one WebSocket per player. Max payload 1024 bytes.
Every client message is validated field by field; unknown or malformed
messages get an `error` reply, and the connection is closed after 5 bad
messages. Rate limits per connection: `input` 180/sec (excess dropped
silently), everything else 20/sec (excess → `error` `rate`, repeated abuse
closes the connection). At most 500 connections in total and 40 per address;
a connection that is in no room after a minute is closed.

Client → server:

| Message | Fields | Notes |
| ------- | ------ | ----- |
| `create` | `name, fighter, outfit, build, protocol` | Creates a room, sender becomes host (side 0). |
| `join` | `code, name, fighter, outfit, build, protocol` | Code is case-insensitive; spaces/dashes are ignored. Joiner is side 1. `build` must equal the host's, otherwise `error` `version`. |
| `pick` | `fighter, outfit` | Lobby only; resets the sender's `ready`. |
| `arena` | `arena` | Lobby only, host only. One of `regierungsviertel`, `bundestag`, `kanzleramt`, `brandenburg`, `tvstudio`, `presse`. |
| `ready` | `ready` (boolean) | Lobby only. Both ready → `start`. |
| `input` | `from, masks[1..12], ack` | Fight only; relayed to the peer. |
| `check` | `frame, hash` | Fight only; relayed to the peer. |
| `rematch` | `accept` (boolean) | After a fight started; relayed to the peer. Both accept → new `start` with a fresh seed. |
| `leave` | — | Leaves and closes the room; the peer gets `peer-left`. |
| `ping` | `at` (number) | Answered with `pong` carrying the same `at`. |
| `city` | `protocol`, `name`, `look` (string, at most 400 characters) | Comes into Berlin, or changes name and look there. At most 20 people; error `city-full` otherwise. |
| `at` | `at`: `[x, y, z, heading, speed, grounded]` | Where somebody in the city is. Shares the limit of `input`. Error `not-in-city` before `city`. |

`create`/`join` with `protocol !== 2` are rejected with error code
`version`. `name` is trimmed, stripped of `<>&` and control characters,
capped at 20 characters, and defaults to `Spieler` when empty. `fighter`
must match `^[\w-]{1,24}$` (the client validates against the real roster),
`outfit` is an integer 0–7, `build` a word of at most 24 characters.

Server → client:

| Message | Fields | Notes |
| ------- | ------ | ----- |
| `room` | `code, side, arena, players[2]` | Sent to both players on every lobby change. `side` is the recipient's side; each player entry is `{name, fighter, outfit, ready, connected}` or `null`. |
| `start` | `seed, arena, side, players[2], rules` | Both ready in the lobby, and again when both accept a rematch. `players` entries are `{name, fighter, outfit}`; `rules` is `{roundsToWin: 2, time: 99, finishers: true}`. |
| `input` / `check` / `rematch` | as sent | Relayed to the peer only, never echoed to the sender. |
| `peer-left` | — | The peer disconnected or left. The room is closed and both sockets are closed gracefully; the remaining client should leave the match/lobby. |
| `error` | `code, message` | Codes: `room-not-found`, `room-full`, `bad-message`, `rate`, `version`, `not-in-room`. |
| `pong` | `at` | Answer to `ping`. |
| `city` | `you`, `people` (`id`, `name`, `look`) | Everybody in the city, whenever somebody comes, goes or changes. |
| `at` | `all`: `[[id, x, y, z, heading, speed, grounded], …]` | Everybody else who has moved, at most ten times a second. |

Room lifecycle: max 2 players, no spectators. A room dies when either player
leaves or disconnects. Idle rooms are cleaned up after 10 minutes in the
lobby and 60 minutes in a fight (both sockets closed). The server pings each
socket every 30 seconds and terminates unresponsive ones.

## Security notes

- Relay only: the server does not simulate, so **results are not trusted**.
  A modified client can claim any outcome; the `check` hashes only let the
  two honest clients detect that their simulations diverged.
- All client input is validated field by field (types, ranges, lengths),
  payloads are capped at 1024 bytes, and per-connection rate limits plus a
  bad-message limit shed abusive connections.
- Names are sanitized server-side, but clients must still render them as
  text, never as HTML.
- In production, set `ALLOWED_ORIGINS` to the game's origin so other
  websites cannot open rooms from their visitors' browsers. This is a
  browser-level control, not authentication — anyone can still connect with
  a non-browser client and create/join rooms if they know a code. Room codes
  (6 chars from a 31-character alphabet) are the only access control for a
  private room; treat them like a shared password for the match.
- There are no accounts. Rooms exist only in memory and vanish on restart.
  Feedback, admin settings and statistics (totals and salted hashes of a
  random visitor id) are stored in `DATA_DIR`.
