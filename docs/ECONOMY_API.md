# Economy and community: the server side

Credits ("PK Coins"), shop, inventory, market, missions, progress, weekly event, reports, hiding and several cities. For whoever writes the client.
Code: `server/src/catalog.js` (all numbers and names), `ledger.js`, `economy.js`, `missions.js`, `community.js`, `arenas.js`, `economyApi.js` (HTTP), `city.js` and `index.js` (socket).
Credits have no value in money and cannot be bought or paid out.

## Run it

```sh
cd server
node --test                      # all tests
PORT=8090 node src/index.js      # 8080 is the default; everything in memory without DATA_DIR
```

Node 22.13 or newer. With `DATA_DIR` everything lies in `profiles.db`, next to the profiles; new tables are made at the start, nothing old is changed.

## Rules for every request

- `Authorization: Bearer <token of the profile>`. Only `GET /shop` and `GET /arenas` also answer without one. Without a profile there is no economy.
- Every `POST` has a JSON body with a **`key`**: 8 to 64 characters `A-Z a-z 0-9 _ -`, a new one (`crypto.randomUUID()`) for every action. When the line fails, send **the same body with the same key** again: it is done once, and the answer comes again with `"again": true`. Keys are kept for 7 days. The same key with another body is `409 key`. A refused request has changed nothing and may be repeated with the same key.
- Every answer to a `POST` has `wallet` (as in `GET /wallet`, without `reputation`), always the present state. Never add up credits in the client.
- Success is `200 { "ok": true, … }`, a refusal `{ "ok": false, "error": "<word>", … }`. Unknown fields are ignored. Times are milliseconds since 1970, days and weeks go by UTC.
- All texts (`nick`, `title`, `text`, `by`) come from players: show them as text, never as HTML.

| Code | `error` | Meaning |
| ---- | ------- | ------- |
| 400 | name of the field, `key`, `body`, `kind`, `claim`, `price` (+ `least`, `most`), `self`, `page`, `before` | the request is wrong |
| 401 | `token`, `login` | no valid profile / admin login |
| 402 | `poor` | not enough credits |
| 402 | `gift` | enough credits, but a part was a gift of the start and cannot go to other players |
| 403 | `level` (+ `level`), `own`, `not-yours`, `bound`, `part`, `origin` | not allowed |
| 404 | `item`, `offer`, `mission`, `job`, `player`, `target`, `part`, `week`, `unknown` | not there (any more); also what hiding keeps apart |
| 409 | `key`, `owned`, `again`, `many`, `full`, `state` (+ `state`), `price`, `goal`, `not-in-city`, `taken`, `one-arena`, `early` | does not fit what is |
| 410 | `late` | the time is over |
| 413 | – | body over 16 kB |
| 429 | `rate`, `soon` (+ `wait` in ms), `day`, `pair` | too many, too soon, limit of the day, limit between the same two |
| 503 | `storage`, `full` | no disk, or the server holds no more |

Requests: 3000 an hour for each address, 900 `POST`s an hour for each profile (in memory). All other limits are counted in the database and survive a restart.

## Wallet

`GET /wallet`

```json
{ "ok": true, "credits": 340, "gift": 300, "xp": 120, "level": 2, "next": 400, "today": { "earned": 120, "cap": 1000 }, "reputation": { "n": 0, "stars": null } }
```

The **first request of a profile** opens the account: `save.wallet.credits` of the save on the server, whole, at least 0 and at most 2000, exactly once; 100 when the save has none. So send the save (`PUT /profile/save`) before the first request. Afterwards the server is right and the local number only something to show offline.

`gift` is the part that came from the start. It pays for everything of the game (shop, robots) and is used up first there, but not for other players (market, rewards of missions). `credits - gift` can go to others. `next`: XP for the next level.

`GET /wallet/history?before=<id>`: `{ "list": [{ "id": 12, "at": …, "amount": -80, "kind": "shop", "ref": "farbe-beamtenbeige", "xp": 0 }], "next": 5 }`, 50 at a time, `next` null at the end.
Kinds: `takeover`, `start`, `win:<kind>`, `loss:<kind>`, `pay:<kind>`, `job`, `shop`, `market`, `fee`, `escrow`, `mission`, `refund`, `takedown`, `event`, `lease`, `arena`, `entry`, `closed`.

`POST /wallet/claim` `{ "key": "…", "kind": "boss", "won": true }` → `{ "moved": 30, "wallet": {…} }`

| kind | win | loss | seconds since the last win of any kind | wins a day |
| ---- | --- | ---- | ---- | ---- |
| fight | 10 | 0 | 20 | 60 |
| boss | 30 | 0 | 40 | 15 |
| rival | 25 | 0 | 30 | 25 |
| player | 20 | 0 | 30 | 25 |
| provoked, offered | 25 | 15 | 20 | 20 each |
| attacked | 35 | 10 | 20 | 15 |
| arena | 40 | 15 | 30 | 10 |
| masked | 120 | 45 | 40 | 4 |
| street | 8 | 15 | 5 | 40 |
| tough | 40 | 15 | 10 | 10 |
| fest (only by the server itself when a shared hunt is won, `403` when a client claims it) | 40 | 0 | 0 | 12, one for each hunt |
| file (+ `"file": "tor"`, the ids of `FILES` in `guide.ts` and `EGGS` in `eggs.ts`) | 30 | – | 5 | 40, each once |
| set (+ `"file": "satz-nord"`, all odd things of a district) | 100 | – | 5 | 5, each once. `409 missing` with `"missing": ["telefon", …]` while not all of them are claimed as `file`: claim those first |
| set (+ `"file": "licht-alexanderplatz"`, everything repaired in a district) | 100 | – | 5 | once for each district. `409 light` while the server has not seen all repairs there |
| tale (+ `"file": "licht"`, the end of the story of the light in `tale.ts`) | 60 | – | 5 | 5, but once for each player: `409 again` after that |

All wins together bring at most 1000 credits a day (`429 day`). A defeat (`"won": false`) takes what is there and no more; `moved` says how much. A draw is not reported.

`POST /wallet/spend` `{ "kind": "taxi" }`: tip 5, tour 10, rival 10, file 20, energy 30, taxi 40, vending 5, stall 10. Do the thing only after the answer.

## City jobs

`POST /jobs/start` `{ "kind": "parcel" }` (`parcel`, `race`, `sign`, `lost`, `rally`, `drift`, `taxi`, `photo`, `drone`, `clues`) → `{ "id": "…", "kind": "parcel", "until": … }`. One at a time: a new one replaces the last.
`POST /jobs/done` `{ "id": "…" }` → `{ "moved": 30, "left": 19 }`. Not within 10 seconds (`soon`), not after 15 minutes (`late`), 20 a day.

## Shop and things

`GET /shop` → `{ "items": [{ "id": "plus-akku", "kind": "upgrade", "name": "Großer Akku", "price": 700, "level": 3, "trade": false, "effect": { "energy": 25 } }, …], "things": [{ "item": "farbe-spreegruen", "bound": false, "worn": true }], "offered": ["muster-karo"] }`. `least` and `most`: limits of the price in the market. Names are German; the client translates by `id`.
`POST /shop/buy` `{ "item": "…" }` → `{ "item": "…", "bound": true }`. Everything once for each player.
`POST /shop/wear` `{ "kind": "colour", "item": "…" }` or `"item": null` → `{ "things": […] }`. Kinds: `skin`, `colour`, `pattern`, `accessory`, `emote`, `title`, one of each.

Upgrades work for whoever owns them and are not worn: `effect.energy` 25 % more energy store, `effect.taxi` 25 % faster taxi (both have to be done by the client), `effect.ideas` one more open idea (already done by the server). None may change a fight.
**Bound** for ever: titles, upgrades, and whatever was paid even in part with `gift`.
How a thing looks for others: put it into `look` as today. The server does not check there whether somebody owns it.

## Market

- `GET /market?kind=&item=&sort=new|price&page=0` → `{ "offers": [{ "id", "item", "kind", "price", "at", "until", "seller" }], "next": 1 }`, 20 a page, without the own ones.
- `GET /market/mine` → `{ "offers": […] }`
- `POST /market/offer` `{ "item": "…", "price": 100 }` → `{ "id", "item", "price": 100, "fee": 5, "until" }`. From level 2, whole credits from 20 % to 200 % of the price in the shop, 10 open ones. The thing leaves the inventory.
- `POST /market/buy` `{ "id": "…", "price": 100 }`: `price` is what the buyer has seen.
- `POST /market/withdraw` `{ "id": "…" }`. After 7 days a thing comes back by itself.

The buyer pays the price, the seller gets it without the fee of 5 % (rounded down, at least 1).

## Missions

Only fixed parts: a type, places, numbers, title and text. There are no scripts. A draft (values of each type below):

```json
{ "key": "…", "type": "transport", "title": "Akte ins Amt bringen", "text": "Bitte zügig.", "points": [{ "x": 0, "z": 300 }, { "x": 400, "z": 300 }], "slots": 5, "reward": 40, "minutes": 10, "days": 3 }
```

| type | places | done when | more fields |
| ---- | ------ | --------- | ----------- |
| `explore` | 1–5 | all visited (15 m), any order | |
| `collect` | 2–10 | all visited (10 m), any order | |
| `transport` | 2 | the first, then the second (15 m) | |
| `search` | 1 | found (8 m) | the players only get `area` `{ x, z, r: 150 }`, never `points` |
| `talk` | 1 | stayed there 10 s (8 m) | |
| `timed` | 2–10 | in order within `seconds` from the first to the last; too slow begins again | `seconds` 20–900 |
| `contest` | 2–10 | in order; the fastest `winners` are paid at the end | `winners` 1–3 (fewer than `slots`), `slots` from 2 |
| `fight` | 1 | stayed there 20 s (25 m), then both sides decide | `wins` 1–5, `slots` up to 5, `reward` up to 50 |

`slots` 1–20, `reward` 5–200 for each person, `minutes` 2–60 for each person, `days` 1–7 open. `title` 3–60 and `text` 0–400 characters, Latin letters, no links, nothing rude. Places: |x|, |z| ≤ 5000, at least 30 m apart (`apart`), not at a memorial or church (`calm`), and the way has to be possible in the time at 20 m/s (`too-fast`). The server does not know houses and water: let people choose places where they stand.

| Request | Body | |
| ------- | ---- | - |
| `POST /missions/draft` | as above, with `id` to change a draft | `{ "mission": {…} }`; 10 drafts |
| `POST /missions/publish` | `id` | lays aside `reward` × `slots` (contest: × `winners`), from `credits - gift`; from level 2; 5 open |
| `POST /missions/cancel` | `id` | nobody new; the rest comes back |
| `GET /missions?type=&page=0` | | open ones of others, 20 a page |
| `GET /missions/mine` | | `{ "made": […], "doing": […] }`, 50 each; `made` with `people` |
| `POST /missions/accept` | `id` | needs a linked line to the city with a position (`409 not-in-city`) |
| `POST /missions/leave` | `id` | give up; may be accepted again |
| `POST /missions/claim` | `id` | `fight` only: "I have won" |
| `POST /missions/decide` | `id`, `nick`, `ok` | `fight` only, by the maker |
| `POST /missions/rate` | `id`, `stars` 1–5 | who was paid, was refused, or lost a contest that is over; once |

A mission as it is shown: `{ id, type, title, text, by, reputation, state, slots, left, reward, minutes, days, until, points | area, seconds?, wins?, winners?, note?, mine, part?: { state, until, seen: [1, 0], began, time, denied }, people?: [{ nick, state, until, time }] }`.

States of a mission: `DRAFT` → `PUBLISHED` → `COMPLETED`, `CANCELLED` or `EXPIRED`. States of somebody who does it: `ACCEPTED` → `IN_PROGRESS` → `COMPLETED` → `REWARDED`, or `CANCELLED`, `EXPIRED`.

What happens to the reward:
- Done: paid at once, except `contest` (when the mission is over or full and nobody is on the way) and `fight` (see below).
- Cancelled or over: whoever is on the way may finish and is paid; everything else goes back to the maker at once.
- `fight`: after `claim` the maker has 24 hours. Yes: paid. No: not paid, the player may rate but not try again. No answer: paid.
- Taken down by the admin: nobody is paid any more, everything goes back (`note` is `moderation`).
- The maker deletes the profile: whoever is on the way is still paid from what was laid aside, the rest goes to the bank.

Limits: three missions at a time, 20 paid a day, and three deals (missions paid and things sold, both directions) a day between the same two profiles.

## Arenas

All numbers are in `ARENA`, all ids in `ARENAS` (`catalog.js`), the same as in `src/world/city/arenas.ts`.

`GET /arenas` → `{ "price": 800, "days": 7, "early": 2, "fee": 10, "share": 8, "each": 3, "cap": 240, "level": 2, "arenas": [{ "id", "name", "owner": "Anna" | null, "until": … | null, "open": false }], "mine": { "id", "since", "until", "extend": false, "today": 24, "total": 80, "visitsToday": 5, "visits": 12 } | null }`. `open`: whoever pays gets it.

| Request | Body | |
| ------- | ---- | - |
| `POST /arenas/buy` | `arena`, `price` (what the buyer has seen) | from level 2; the price goes to the bank. For 7 days nobody can take it (`taken`), after that it stays with the owner until somebody else buys it. One each (`one-arena`); one whose week is over is given up for the new one |
| `POST /arenas/extend` | `arena`, `price` | the owner, in the last 2 days or later (`early`): 7 more days for the same price |
| `POST /arenas/enter` | `arena`, `fee` (what the visitor has seen, 0 when it was free) | once before every fight → `{ "moved": -10 }`. Free without an owner and for the owner. `409 price`: somebody has bought it meanwhile, nothing is paid |

Of the fee of 10 the owner gets 8, the rest goes to `fees`. The owner gets nothing (and the whole fee goes to `fees`) from the fourth visit of the same visitor on one day, above 240 credits a day, and from a visitor who has not got 10 credits that were earned: the gift of the start is not for other players. Income and visits are counted from the ledger.
When the profile of the owner goes, the arena is free at once. `DELETE /admin/arenas/<id>` takes it back without paying anything.

## Progress

XP come only with movements in the ledger: as many as the credits of a win, a job (30) or the event (100), and 40 for a paid mission. Level = 1 + √(XP / 100), rounded down, at most 50. Buying and trading bring none. Reputation is that of a maker: everybody who has rated counts once, with the average of their ratings.

## Weekly event

`GET /events` → `{ "now": { "week": "2026-W53", "from", "until", "id": "botendienst", "name": "…", "goal": 60, "done": 12, "mine": 2, "least": 3, "pay": 100, "taken": false, "board": [{ "nick", "you", "jobs", "missions", "points" }] }, "last": {…} }`
Which of the three challenges it is follows from the week by ISO 8601. The numbers may be 3 seconds old. The board has the 20 best (job 1, mission 3 points) and brings no reward.
`POST /events/claim` `{ "week": "2026-W53" }`: 100 credits, once, when the goal is reached and `mine` is at least 3; until the end of the following week.

## Reports and hiding

- `POST /community/report` `{ "what": "player", "nick": "Bernd", "reason": "insult", "text": "…" }`, or with `"city": 12` (number in the city) in place of `nick`; `{ "what": "mission" | "offer", "id": "…", … }`. Reasons: `insult`, `harassment`, `spam`, `cheating`, `other`. Text up to 300 characters. The same thing once, 10 a day.
- `POST /community/hide` and `/community/unhide` with `nick` or `city`; `GET /community/hidden` → `{ "hidden": [{ "nick", "at" }] }`. Up to 200.

Whoever hides somebody no longer gets their offers and missions, and in the city neither sees nor hears them; neither can ask the other for a fight or take the other's missions. The hidden one is not told. Only profiles can be hidden: `404 player` for somebody without one, hide them in the client until the page is closed.

## Admin

With the token of `/admin/login`. Except for `/admin/credits` these need no `key`: a second time changes nothing.

| Request | |
| ------- | - |
| `GET /admin/reports` | up to 500, new ones first; `content` is what was there when it was reported, `same` how many have reported it |
| `PUT /admin/reports/<id>` | `{ "status": "new" \| "doing" \| "done", "note": "…" }` |
| `DELETE /admin/missions/<id>`, `DELETE /admin/offers/<id>` | takes it down, credits and thing go back |
| `DELETE /admin/arenas/<id>` | the arena is free again, nothing is paid back |
| `PUT /admin/credits` | `{ "nick", "amount": 1 to 100000, "key" }`: from the bank to a player, in the ledger as `admin`. The only one here that needs a `key`: the same one is booked once |
| `GET /admin/ledger?nick=&before=` | account and history of a player |
| `GET /admin/ledger` | `{ "wrong": [] }`: compares every account with the ledger; anything in it is a mistake of the server |

## Socket

Additions to the protocol in `server/README.md`. An older game sends and needs none of them.

- `city` from the server has `"link": 1` (this server knows `me`) and `"shard": "B1"` (which city one is in). **Send `me` only to a server that has said `link`**: an older one counts it as a mistake.
- `{ "t": "me", "token": "…" }` after every connection: says which profile the line belongs to; `null` ends that. Answer `{ "t": "me", "ok": true }`. The last device counts. Send it again after a login or logout.
- `city` to the server may have `"shard": "B2"` (send back the one from before when the line was lost, or one to change to) and `"friend": "<nickname>"` (only after `me`; the city that profile is in). Both are wishes: if there is no room or no such city, one stays or gets into the fullest one with room. `city` with a wish while one is in moves to the other city: a new `you`, new people, and `at` and `kerb` as after coming in. Not during a fight.
- `{ "t": "egg", "id": "telefon" }` to a server that has said `"eggs": 1`: one has set off this odd thing and stands within 6 m of it. Everybody in the city gets `{ "t": "egg", "id": "telefon", "ago": 0, "n": 3 }` (milliseconds since it began, how often it has), whoever comes in later as well. While it runs nobody can start it again: they get how it stands. Who it was is not said.
- `{ "t": "fest", "n": 4013392 }` to a server that has said `"fests": 1`: one has touched the golden piggy bank of hunt `n` and stands beside it. Hunts follow the clock of the server alone (`fests.ts` in the game and `FEST` in `catalog.js` hold the same times and squares, a test compares them), so nothing is sent while nobody touches it. A touch counts once in 1.5 s for each player and only on the square of the hunt (14 m more than its radius). Everybody gets `{ "t": "fest", "n": 4013392, "sum": 3, "goal": 10, "by": 2 }`, whoever comes in later as well; the last one carries `"won": 21.5` (seconds since it began), and whoever has helped and has a profile gets `"paid": 40` or `0` when the day is full.
- `{ "t": "mission", "id": "…", "state": "IN_PROGRESS", "seen": [1, 0], "began"?: …, "time"?: … }`: one has got further. For the new balance ask `GET /wallet`.

20 people a city, 10 cities, `city-full` after that. Cities do not hear each other. An empty one goes, except the last.

## What is certain and what is not

**Certain**, because only the server decides: every balance, every price, who owns what, that nothing is paid twice, that a reward is there before somebody works for it.

**Not certain:**
- **Fights** run in the browser. The server cannot see who has won; `claim` is the word of the player. So are found files and that a city job was really done (only the time is checked). The limits above say how much that can bring, no more. No ranking of skill should be built on it.
- **Places** come from the browser as well. The server follows them itself and wants the time the way takes at 50 m/s, but a changed browser can say it walks where nobody walks. It then needs as long as somebody who really goes.
- **Entry to an arena**: that somebody has fought there is the word of the browser. Whoever says it pays more than the owner gets, so no credits come out of it; they can be passed on to a friend that way, 24 a day at most for each visitor.
- **`fight` missions**: only the presence at the place is seen. The rest is the word of two people, hence small rewards, a decision within a day and the rating.
- **Several profiles of one person** cannot be told apart from several people. The gift of the start, bound things, the level, the limits of prices and those between two profiles keep small what that brings.
- The text check is a list of words. It does not replace reports.

## Data

The ledger is only added to; triggers in the database refuse changes. With a profile its account, things, offers, drafts, ratings and hidden people go. The lines of the ledger stay with a random number that leads to nobody any more; a report keeps the nickname it was about. Missions that are over are deleted after 30 days, if nothing is open.
