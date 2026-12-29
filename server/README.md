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
# {"ok":true,"rooms":0,"version":"0.3.2"}
node smoke.mjs http://localhost:8080   # the version in this folder, and does it answer? Used after every deploy
```

## Configuration (environment variables)

| Variable          | Default | Meaning |
| ----------------- | ------- | ------- |
| `PORT`            | `8080`  | Port to listen on (host is always `0.0.0.0`). |
| `ALLOWED_ORIGINS` | unset   | Comma-separated exact origins allowed to open a WebSocket, e.g. `https://pk.pixelmine.online`. Unset means **allow all origins** — fine for local development, not for production. |
| `DATA_DIR`        | unset   | Folder for `feedback.json` (messages, admin settings, counters). `fly.toml` sets it to the volume `/data`. Unset: everything stays in memory and is gone after a restart. When the folder can no longer be written, the server goes on, tries again every five minutes and when it ends; a restart before that brings back what was written last. `/admin/status` says which of the two it is in `storage`. A `feedback.json` that cannot be read is not overwritten: the server starts empty and keeps it next to the new one as `feedback.json.damaged-<time>`. |
| `ADMIN_PASSWORD`  | unset   | Password of the admin page, or `ADMIN_PASSWORD_HASH` (`salt:hex`, scrypt) in its place. Only ever as a Fly secret. Unset: nobody can log in. |
| `ADMIN_SECRET`    | random  | Signs the log-in tokens. Unset means a new one at every start, which ends all sessions. |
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
# {"ok":true,"rooms":0,"version":"0.3.2"}
```

Once the app exists, `.github/workflows/server.yml` deploys every change in this folder that reaches
`main`. It needs the repository secret `FLY_API_TOKEN` ([DEPLOYMENT.md](../DEPLOYMENT.md)).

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
closes the connection). Per address: at most 40 open connections (the next one
is closed with 1008) and 30 wrong room codes a minute (then `error` `rate`).
With IPv6 "address" means the /64 network, which is what one line gets.
In total: at most 500 connections (the next one is refused at the handshake
with `503`), and a connection that is in no room a minute after it was opened
is closed with 1001.

Client → server:

| Message | Fields | Notes |
| ------- | ------ | ----- |
| `create` | `name, fighter, outfit, build, protocol` | Creates a room, sender becomes host (side 0). |
| `join` | `code, name, fighter, outfit, build, protocol` | Code is case-insensitive; spaces/dashes are ignored. Joiner is side 1. |
| `pick` | `fighter, outfit` | Lobby only; resets the sender's `ready`. |
| `arena` | `arena` | Lobby only, host only. One of `regierungsviertel`, `bundestag`, `kanzleramt`, `brandenburg`, `tvstudio`, `presse`. |
| `ready` | `ready` (boolean) | Lobby only. Both ready → `start`. |
| `input` | `from, masks[1..12], ack` | Fight only; relayed to the peer. |
| `check` | `frame, hash` | Fight only; relayed to the peer. |
| `rematch` | `accept` (boolean) | After a fight started; relayed to the peer. Both accept → new `start` with a fresh seed. |
| `leave` | — | Leaves and closes the room; the peer gets `peer-left`. |
| `ping` | `at` (number) | Answered with `pong` carrying the same `at`. |
| `city` | `protocol`, `name`, `look` (string, at most 400 characters), `build` (since 0.5.0) | Comes into Berlin, or changes name and look there. At most 20 people in one city and 10 cities; error `city-full` otherwise. Cities, `me`, `shard` and `friend`: [ECONOMY_API.md](../docs/ECONOMY_API.md). |
| `duel` | `to` (number of somebody in the city), `say` (`ask`, `yes`, `no`), `look` | Asks for a fight or answers. Only within 12 m, one open question at a time, valid for 20 seconds. `yes` counts only for somebody who has asked. |
| `quit` | — | Leaves the fight, stays in the city; the peer gets `peer-left`. |
| `at` | `at`: `[x, y, z, heading, speed, grounded]` | Where somebody in the city is. Shares the limit of `input`. Error `not-in-city` before `city`. |
| `act` | `act`: `[clip, frame, runs, s?, a?, r?, T?]` or null | What the body of somebody does in a fight in the street. Passed on with `from` to everybody within 220 m; only to a server that says `acts` in `city`. |
| `bout` | `at`: `[x, y, z, yaw, tilt]` or null, `f`, `m`, `s`, `foe?`, `who?` | How a fight stands, for those who watch: both fighters, their moves and scenes. Passed on like `act`; the server decides nothing by it. |

`create`/`join` with `protocol !== 2` are rejected with error code
`version`. `name` is trimmed, stripped of `<>&` and control characters,
capped at 20 characters, and defaults to `Spieler` when empty. `fighter`
must match `^[\w-]{1,24}$` (the client validates against the real roster),
`outfit` is an integer 0–7, `build` a word of at most 24 characters.

`build` ends in `-` and eight hex digits, a fingerprint of everything the
simulation computes with. When both players send one and they differ, `join`
is answered with `error` `version`: two versions with different rules would
show each side a different fight. Clients without a fingerprint (up to 0.7.9)
are let in as before.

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
| `duel` | `from`, `say` | `ask` or `no` from somebody else, or why a question of one's own comes to nothing: `no` (busy), `gone`, `wait`, `version`. |
| `match` | `seed, side, foe, look` | Both want to fight: begins at once, then `input` and `check` as in a room. The sockets stay open afterwards. |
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
- Rooms exist only in memory and vanish on restart;
  names, inputs and results of fights are never stored.
- What is stored lies in `DATA_DIR/feedback.json`: messages until the operator
  deletes them, the settings of the admin page, and counters (by day for 60 days).
- What players think of the places in Berlin (`src/places.js`) lies with the profiles in
  `DATA_DIR/profiles.db` and goes with the profile. The text of an idea is only sent to
  its author and to the admin.
- Whoever comes twice on one day is counted once. The server tells that from the
  address and the browser of a request, hashed with a random key of that day. Key
  and hashes are only in memory and are gone at midnight (UTC) or with a restart.
- IP addresses are only kept in memory, against misuse, and are gone a little
  over an hour after the last request. Behind Fly's proxy the server believes
  `Fly-Client-IP` and nothing else: `X-Forwarded-For` begins with whatever the
  caller has written there.
- The container starts as root only to hand a fresh volume over to the user
  `node`, and goes on as `node`.

## Profiles (HTTP)

A nickname, a password if somebody wants one, and the save of the whole game, in `DATA_DIR/profiles.db` (SQLite of Node, 22.13 or newer).
The server keeps hashes of passwords (scrypt) and of tokens (SHA-256), nothing readable. Without a password only the browser that made the
profile gets in. There is no e-mail address, so a forgotten password cannot be reset. Saves come from the browser and are not proof of
anything: nothing of real value or any ranking may be built on them. Credits, shop, market, missions, events, reports and hiding: [ECONOMY_API.md](../docs/ECONOMY_API.md).

| Path | Purpose |
| ---- | ------- |
| `POST /profile` | `{ nick, save }` makes a profile and gives a token; `409` `taken` |
| `POST /profile/login` | `{ nick, password }`; 30 attempts per address and 100 per name in an hour |
| `GET /profile`, `DELETE /profile` | with the token: read it, delete it at once |
| `PUT /profile/save` | `{ save, rev }`; `409` with the newer save if another device was faster |
| `PUT /profile/nick`, `PUT /profile/password` | change; a new password needs the `old` one and ends all other logins |
| `POST /profile/logout` | only with a password set |

## Messages, settings, counters (HTTP)

| Path | Purpose |
| ---- | ------- |
| `GET /config` | announcement, maintenance note and switches for the main menu |
| `POST /feedback`, `GET /feedback/:id` | leave a message, look for the reply to one's own. At most 1000 messages are kept: done ones make room, open ones never do (then `503` `full`). A like without text only raises a counter |
| `POST /stats` | `visit` or `fight` |
| `POST /admin/login` | ten attempts per address and hour, then `429` |
| `GET /places?place=…` | with the token of a profile: how many reactions a place has, the own one, and the own ideas |
| `GET /places/all` | for everybody, without a profile: every place with its reactions, at most 3 seconds old |
| `PUT /places/vote` | `{ place, mood, name, x, z }`; one for each place, `mood` null takes it back |
| `POST /places/idea`, `DELETE /places/idea/<id>` | `{ text, name, x, z, heading }`; `409` `five` with five that are not done yet |
| `/admin/places`, `/admin/places/<id>` | the mailbox of the admin: read all, `PUT` `{ status, reply }`, `DELETE` |
| `/admin/feedback`, `/admin/config`, `/admin/stats`, `/admin/status`, `/admin/export` | the admin page, only with a token from the log-in (`Authorization: Bearer …`) |

When `ALLOWED_ORIGINS` is set, anything but a `GET` that comes with another
`Origin` is answered with `403` `origin`.

How to set this up is described in [ADMIN.md](../ADMIN.md) (German).
