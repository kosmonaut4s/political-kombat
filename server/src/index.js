// Political Kombat private-room relay server.
//
// This server is a relay and a lobby, nothing more: it pairs two players by
// room code, agrees a seed/arena/roster with them, and forwards their input
// and desync-check messages to each other. It never simulates the match, so
// match results are not trusted server-side — the clients' deterministic
// simulation plus the relayed `check` hashes are what keep a fight honest.
//
// Protocol: JSON over WebSocket, version in validate.js (PROTOCOL).
// Run: node src/index.js   (env: PORT, ALLOWED_ORIGINS, ALLOW_NO_ORIGIN)

import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { chownSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MAX_PAYLOAD_BYTES,
  RateLimiter,
  isOriginAllowed,
  parseAllowedOrigins,
  validateMessage,
} from './validate.js';
import { Cities } from './city.js';
import { createEconomyHandler } from './economyApi.js';
import { RoomManager } from './rooms.js';
import { FeedbackStore, SERVER_VERSION, caller, createFeedbackHandler } from './feedback.js';
import { MAX_IDEAS, createPlacesHandler } from './places.js';
import { ProfileStore, createProfileHandler } from './profiles.js';
import { Daily } from './daily.js';
import { Tally } from './tally.js';

const INPUT_PER_SECOND = 180; // 60 ticks/s plus catch-up bursts on 120 Hz displays
const OTHER_PER_SECOND = 20;
const MAX_BAD_MESSAGES = 5; // close the connection on the 5th bad message
const MAX_RATE_ABUSE = 5; // close after 5 over-limit non-input messages
const MAX_PER_ADDRESS = 40; // open connections; a whole class behind one router still fits
const MAX_WRONG_CODES = 30; // per address and minute, against guessing room codes
const HEARTBEAT_MS = 30_000;
const CLEANUP_MS = 30_000;
const CITY_MS = 100; // how often everybody in Berlin hears where the others are
const TALLY_MS = 3000; // how often everybody hears of new votes for the districts
const MISSION_MS = 500; // how often the server looks who has got somewhere on a mission
const MAX_CONNECTIONS = 500; // 256 MB machine
const ROOMLESS_MS = 60_000; // the game creates or joins a room right after connecting

function send(ws, msg) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Socket died mid-send; its close handler cleans the room up.
    }
  }
}

function sendError(ws, code, message) {
  send(ws, { t: 'error', code, message });
}

/**
 * Creates (but does not listen) the HTTP + WebSocket server.
 * Options: allowedOrigins (array|null), allowNoOrigin, and for tests
 * heartbeatMs, cleanupMs, roomlessMs, maxConnections, roomManager,
 * feedbackStore, env, maxCity (people in one city), maxShards (cities), calm.
 */
export function createGameServer(options = {}) {
  const rooms = options.roomManager ?? new RoomManager();
  const cities = new Cities(options.maxCity, options.maxShards);
  const linked = new Map(); // profile -> playerId of the line that has said last that it is theirs
  const allowedOrigins = options.allowedOrigins ?? null;
  const allowNoOrigin = options.allowNoOrigin ?? false;
  const sockets = new Map(); // playerId -> ws
  const env = options.env ?? process.env;
  const connections = new Map(); // address -> open connections
  const wrongCodes = new Map(); // address -> { n, until }

  const feedbackStore = options.feedbackStore ?? new FeedbackStore(process.env.DATA_DIR || null);
  const feedback = createFeedbackHandler({ store: feedbackStore, env, getRooms: () => rooms.size });
  let profileStore = options.profileStore ?? null;
  try { profileStore ??= new ProfileStore(process.env.DATA_DIR || null); } catch (e) { console.error('profiles cannot be stored:', e.message); }
  const profiles = createProfileHandler({ store: profileStore, env });
  /** Where a profile is in the city: { city, me } with its entry there, or null. */
  const standing = (profile) => { const id = linked.get(profile), city = id && cities.of(id); return city ? { id, city, me: city.all.get(id) } : null; };
  /** Whoever has said who they are is known in the city by that, and does not see whom they have hidden. */
  function know(playerId, profile) {
    const me = cities.of(playerId)?.all.get(playerId);
    if (me) { me.profile = profile; me.hides = profile ? economy.hides(profile) : new Set(); }
  }
  const town = {
    at: (profile) => { const at = standing(profile)?.me.at; return at ? [at[0], at[2]] : null; },
    who: (profile, number) => { const s = standing(profile); return s ? [...s.city.all.values()].find((p) => p.id === number && p !== s.me)?.profile ?? null : null; },
    refresh: (profile) => { const s = standing(profile); if (s) { know(s.id, profile); tellCity(s.id); } },
  };
  /** How far the districts have come back to life; everybody in the city hears of it, once for all that has changed at the same time. */
  const revived = () => ({ t: 'revival', districts: economy.life?.state() ?? [] }); let told;
  const economy = createEconomyHandler({ profiles: profileStore, authed: feedback.authed, env, town, calm: options.calm, onLife: () => { clearImmediate(told); told = setImmediate(() => { const msg = revived(); for (const id of sockets.keys()) if (cities.has(id)) sendTo(id, msg); }); } });
  /** The votes for the districts; everybody in the city hears of new ones together, every few seconds. */
  const tally = new Tally(profileStore?.db), daily = new Daily(profileStore?.db); let counted = false;
  const places = createPlacesHandler({ profiles: profileStore, authed: feedback.authed, env, ideas: (id) => economy.ideas(id, MAX_IDEAS), voted: economy.voted, built: economy.built });
  const httpServer = createServer(async (req, res) => {
    if (await profiles(req, res, allowedOrigins)) return;
    if (await places(req, res, allowedOrigins)) return;
    if (await economy(req, res, allowedOrigins)) return;
    if (await feedback(req, res, allowedOrigins)) return; // answers for its own errors, never throws
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size, version: SERVER_VERSION })); // the version tells whether a deploy has arrived
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: false }));
  });

  const wss = new WebSocketServer({
    server: httpServer,
    maxPayload: MAX_PAYLOAD_BYTES,
    verifyClient: ({ origin }, done) => {
      if (!isOriginAllowed(origin, allowedOrigins, allowNoOrigin)) done(false, 403, 'Forbidden origin');
      else if (wss.clients.size >= (options.maxConnections ?? MAX_CONNECTIONS)) done(false, 503, 'Server full');
      else done(true);
    },
  });

  function broadcastRoom(room) {
    room.players.forEach((player, side) => {
      if (player !== null) {
        const ws = sockets.get(player.id);
        if (ws) send(ws, rooms.roomMessage(room, side));
      }
    });
  }

  function broadcastStart(room, seed) {
    room.players.forEach((player, side) => {
      if (player !== null) {
        const ws = sockets.get(player.id);
        if (ws) send(ws, rooms.startMessage(room, side, seed));
      }
    });
  }

  const sendTo = (id, msg) => { const ws = sockets.get(id); if (ws) send(ws, msg); };
  function broadcastCity(city) { for (const id of city.all.keys()) sendTo(id, city.people(id)); }
  function broadcastHulls(city) { for (const id of city.all.keys()) sendTo(id, city.adrift()); }
  function broadcastWith(city) { for (const id of city.all.keys()) sendTo(id, city.riding()); }
  function broadcastKerb(city) { for (const id of city.all.keys()) sendTo(id, city.parked()); }
  /** Who is there and where they are, for somebody who sees others than before. */
  function tellCity(id) { const city = cities.of(id), all = city.places(id); sendTo(id, city.people(id)); if (all.all.length) sendTo(id, all); }
  function leaveCity(id) { const { city, kerb, hulls } = cities.leave(id); if (city) broadcastCity(city); if (kerb) broadcastKerb(city); if (hulls) broadcastHulls(city); }
  /** Somebody goes on without a profile, or this line is closed. */
  function unlink(playerId, state) { if (state.profile && linked.get(state.profile) === playerId) linked.delete(state.profile); state.profile = null; know(playerId, null); }

  // The room is already deleted when this runs, so closing the peer's socket
  // cannot re-enter here through its own close handler.
  function notifyPeerLeft(peer) {
    if (!peer) return;
    const peerWs = sockets.get(peer.id);
    if (peerWs) {
      send(peerWs, { t: 'peer-left' });
      // whoever has fought in the city walks on
      if (!cities.has(peer.id)) peerWs.close(1000, 'peer left');
    }
  }

  function handleMessage(playerId, ws, state, raw) {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = undefined;
    }
    const type = parsed && typeof parsed === 'object' ? parsed.t : undefined;

    // Rate limits first, so a flood is shed before any real work. Excess
    // input is dropped silently (a lost input packet is already harmless —
    // clients send redundant masks); excess anything else is an error, and
    // repeated abuse closes the connection.
    if (type === 'input' || type === 'at' || type === 'crowd' || type === 'life' || type === 'act' || type === 'bout') {
      if (!state.inputLimiter.tryConsume()) return;
    } else if (!state.otherLimiter.tryConsume()) {
      state.rateAbuse += 1;
      sendError(ws, 'rate', 'too many messages');
      if (state.rateAbuse >= MAX_RATE_ABUSE) ws.close(1008, 'rate limit');
      return;
    }

    const result = parsed === undefined
      ? { ok: false, code: 'bad-message', message: 'message is not valid JSON' }
      : validateMessage(parsed);
    if (!result.ok) {
      sendError(ws, result.code, result.message);
      if (result.code === 'bad-message') {
        state.badMessages += 1;
        if (state.badMessages >= MAX_BAD_MESSAGES) ws.close(1008, 'too many bad messages');
      }
      return;
    }

    const msg = result.msg;
    // Room-logic failures: bad-message ones (wrong phase, host-only, already
    // in a room) count toward the bad-message limit; room-not-found,
    // room-full and not-in-room do not — mistyping a code is not abuse.
    const fail = ({ code, message }) => {
      sendError(ws, code, message);
      if (code === 'bad-message') {
        state.badMessages += 1;
        if (state.badMessages >= MAX_BAD_MESSAGES) ws.close(1008, 'too many bad messages');
      }
    };

    switch (msg.t) {
      case 'create': {
        const r = rooms.create(playerId, msg);
        if (!r.ok) return fail(r);
        if (feedbackStore.data.config.statsEnabled) feedbackStore.count('onlineRoom');
        broadcastRoom(r.room);
        return;
      }
      case 'join': {
        const tries = wrongCodes.get(state.address);
        if (tries && tries.until > Date.now() && tries.n >= MAX_WRONG_CODES) return fail({ code: 'rate', message: 'too many wrong codes' });
        const r = rooms.join(playerId, msg.code, msg);
        if (!r.ok) {
          if (r.code === 'room-not-found') {
            if (tries && tries.until > Date.now()) tries.n += 1;
            else wrongCodes.set(state.address, { n: 1, until: Date.now() + 60_000 });
          }
          return fail(r);
        }
        broadcastRoom(r.room);
        return;
      }
      case 'pick': {
        const r = rooms.pick(playerId, msg);
        if (!r.ok) return fail(r);
        broadcastRoom(r.room);
        return;
      }
      case 'arena': {
        const r = rooms.setArena(playerId, msg.arena);
        if (!r.ok) return fail(r);
        broadcastRoom(r.room);
        return;
      }
      case 'ready': {
        const r = rooms.setReady(playerId, msg.ready);
        if (!r.ok) return fail(r);
        if (r.started) {
          // Final lobby update (both ready flags still set), then the start.
          r.room.players.forEach((player, side) => {
            if (player !== null) {
              const target = sockets.get(player.id);
              if (target) send(target, r.roomBeforeStart[side]);
            }
          });
          broadcastStart(r.room, r.started.seed);
        } else {
          broadcastRoom(r.room);
        }
        return;
      }
      case 'input':
      case 'check': {
        const r = rooms.assertFight(playerId);
        if (!r.ok) return fail(r);
        if (r.peer) {
          const peerWs = sockets.get(r.peer.id);
          if (peerWs) send(peerWs, msg);
        }
        return;
      }
      case 'rematch': {
        const r = rooms.rematch(playerId, msg.accept);
        if (!r.ok) return fail(r);
        if (r.peer) {
          const peerWs = sockets.get(r.peer.id);
          if (peerWs) send(peerWs, { t: 'rematch', accept: msg.accept });
        }
        if (r.started) broadcastStart(r.room, r.started.seed);
        return;
      }
      case 'city': {
        const was = cities.of(playerId), wish = {};
        // nobody is taken out of a fight
        if (!was || !rooms.roomOf(playerId)) {
          wish.shard = msg.shard;
          // only somebody with a profile can look for others, and nobody finds who has hidden them
          const friend = msg.friend !== undefined && state.profile ? profileStore.byNick(msg.friend)?.id : null;
          if (friend && !economy.hides(friend).has(state.profile)) wish.friend = friend;
        }
        const r = cities.enter(playerId, { name: msg.name, look: msg.look, build: msg.build }, wish);
        if (!r) return fail({ code: 'city-full', message: 'the city is full' });
        know(playerId, state.profile);
        if (r.left) { broadcastCity(r.left); if (r.kerb) broadcastKerb(r.left); if (r.hulls) broadcastHulls(r.left); }
        broadcastCity(r.city);
        if (profileStore) sendTo(playerId, revived());
        send(ws, tally.state()); send(ws, daily.state());
        const places = r.city.places(playerId);
        if (was !== r.city && places.all.length) send(ws, places);
        if (was !== r.city) { send(ws, r.city.parked()); send(ws, r.city.adrift()); if (r.city.mates.size) send(ws, r.city.riding()); for (const id of r.city.eggs.keys()) { const show = r.city.show(id); if (show) send(ws, show); } const hunt = r.city.hunted(); if (hunt) send(ws, hunt); }
        return;
      }
      case 'me': {
        const profile = msg.token && profileStore ? profileStore.byToken(msg.token)?.id ?? null : null, hid = cities.of(playerId)?.all.get(playerId)?.hides.size;
        unlink(playerId, state);
        if (profile) {
          // the last device counts: nobody is in two places
          const other = linked.get(profile), otherWs = other && sockets.get(other);
          if (otherWs) unlink(other, otherWs.pkState);
          state.profile = profile; linked.set(profile, playerId); know(playerId, profile);
        }
        send(ws, { t: 'me', ok: !!profile });
        const city = cities.of(playerId);
        // whoever is hidden by somebody, or has hidden somebody, is not seen from now on
        if (city && (hid || city.all.get(playerId).hides.size)) tellCity(playerId);
        if (city) for (const [id, p] of city.all) if (city.hid(p, city.all.get(playerId))) sendTo(id, city.people(id));
        return;
      }
      case 'at': {
        if (!cities.of(playerId)?.move(playerId, msg.at)) fail({ code: 'not-in-city', message: 'enter the city first' });
        return;
      }
      case 'kerb': {
        // whoever was too late is told as well, how it really is
        const city = cities.of(playerId);
        if (city?.park(playerId, msg)) broadcastKerb(city); else if (city) send(ws, city.parked());
        return;
      }
      case 'egg': {
        const city = cities.of(playerId);
        if (!city) return fail({ code: 'not-in-city', message: 'enter the city first' });
        // everybody in the city, since somebody can still come by; whoever was too late is told how it stands
        if (city.egg(playerId, msg.id)) for (const id of city.all.keys()) sendTo(id, city.show(msg.id)); else { const show = city.show(msg.id); if (show) send(ws, show); }
        return;
      }
      case 'fest': {
        const city = cities.of(playerId); if (!city) return fail({ code: 'not-in-city', message: 'enter the city first' });
        const counts = city.touch(playerId, msg.n, undefined, msg.file), hunt = city.hunted(counts ? playerId : null); if (!hunt) return;
        if (!counts) { send(ws, hunt); return; }
        // whoever has helped is paid the moment it is full; `paid` is 0 for somebody without a profile, or who has had enough for today
        for (const [id, p] of city.all) sendTo(id, hunt.won !== undefined && city.fest.hits.has(id) ? { ...hunt, paid: economy.fest(p.profile) } : hunt);
        return;
      }
      case 'tally': {
        // where it was is what the server knows of them, not what they say
        const city = cities.of(playerId), at = city?.all.get(playerId)?.at; if (at && tally.vote(state.profile ?? playerId, at[0], at[2])) counted = true;
        if (city && msg.what) daily.note(state.profile ?? playerId, msg.what);
        return;
      }
      case 'hull': {
        const city = cities.of(playerId);
        if (city?.board(playerId, msg)) broadcastHulls(city); else if (city) send(ws, { ...city.adrift(), ...(msg.take && !city.holds(playerId, msg.take) && { no: 1 }) });
        return;
      }
      case 'with': {
        const city = cities.of(playerId);
        if (city?.ride(playerId, msg.of)) broadcastWith(city); else if (city) send(ws, { ...city.riding(), ...(msg.of !== null && { no: 1 }) });
        return;
      }
      case 'act':
      case 'bout':
      case 'life':
      case 'crowd': {
        const city = cities.of(playerId), from = city?.all.get(playerId).id;
        if (!from) return fail({ code: 'not-in-city', message: 'enter the city first' });
        for (const id of city.near(playerId)) { const target = sockets.get(id); if (target) send(target, { ...msg, from }); }
        return;
      }
      case 'duel': {
        const city = cities.of(playerId);
        if (!city) { send(ws, { t: 'duel', from: msg.to, say: 'gone' }); return; }
        const r = city.duel(playerId, msg, (id) => rooms.roomOf(id) !== null);
        if (!r) return;
        const mine = city.all.get(playerId)?.id;
        if (r.answer) { send(ws, { t: 'duel', from: msg.to, say: r.answer }); return; }
        if (r.key) { const target = sockets.get(r.key); if (target) send(target, { t: 'duel', from: mine, say: r.say }); return; }
        const [a, b] = r.pair, fight = rooms.duel(a.playerId, b.playerId);
        if (!fight.ok) return fail(fight);
        for (const [side, me, foe] of [[0, a, b], [1, b, a]]) {
          const target = sockets.get(me.playerId);
          if (target) send(target, { t: 'match', seed: fight.seed, side, foe: city.all.get(foe.playerId).id, look: foe.look });
        }
        return;
      }
      case 'quit': {
        // the other one may have been faster
        const r = rooms.leave(playerId);
        if (r.ok) notifyPeerLeft(r.peer);
        return;
      }
      case 'leave': {
        const r = rooms.leave(playerId);
        if (!r.ok) return fail(r);
        notifyPeerLeft(r.peer);
        ws.close(1000, 'left room');
        return;
      }
      case 'ping': {
        send(ws, { t: 'pong', at: msg.at });
        return;
      }
      default:
        // validateMessage already rejects unknown types; unreachable.
        return fail({ code: 'bad-message', message: 'unknown message type' });
    }
  }

  wss.on('connection', (ws, req) => {
    const playerId = randomUUID();
    const address = caller(req, env);
    const open = (connections.get(address) ?? 0) + 1;
    connections.set(address, open);
    ws.once('close', () => {
      const left = connections.get(address) - 1;
      if (left > 0) connections.set(address, left); else connections.delete(address);
    });
    if (open > MAX_PER_ADDRESS) { ws.on('error', () => {}); ws.close(1008, 'too many connections'); return; }
    const state = {
      address,
      playerId,
      since: Date.now(),
      badMessages: 0,
      rateAbuse: 0,
      inputLimiter: new RateLimiter(INPUT_PER_SECOND),
      otherLimiter: new RateLimiter(OTHER_PER_SECOND),
      alive: true,
      profile: null,
    };
    sockets.set(playerId, ws);

    ws.on('pong', () => {
      state.alive = true;
    });
    ws.on('message', (data) => {
      // maxPayload already caps frames at 1024 bytes; data is a Buffer.
      // the disk can fail while a profile is looked up; the fights of everybody else go on
      try { handleMessage(playerId, ws, state, data.toString('utf8')); } catch (e) { console.error('message:', e.message); }
    });
    const onGone = () => {
      sockets.delete(playerId);
      const r = rooms.leave(playerId);
      if (r.ok) notifyPeerLeft(r.peer);
      leaveCity(playerId);
      unlink(playerId, state);
    };
    ws.on('close', onGone);
    ws.on('error', () => {
      // 'close' follows an error; cleanup happens there.
    });
    ws.pkState = state;
  });

  // Heartbeat: ping every 30 s, terminate sockets that missed the last pong.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.pkState && !rooms.roomOf(ws.pkState.playerId) && !cities.has(ws.pkState.playerId) && Date.now() - ws.pkState.since > (options.roomlessMs ?? ROOMLESS_MS)) { ws.close(1001, 'no room'); continue; }
      // Two missed pongs before terminating: a phone busy loading fight
      // assets must not be dropped for one slow heartbeat round.
      if (ws.pkState && ws.pkState.alive === false) {
        ws.pkState.missed = (ws.pkState.missed ?? 0) + 1;
        if (ws.pkState.missed >= 2) { ws.terminate(); continue; }
      } else if (ws.pkState) ws.pkState.missed = 0;
      if (ws.pkState) ws.pkState.alive = false;
      try {
        ws.ping();
      } catch {
        ws.terminate();
      }
    }
  }, options.heartbeatMs ?? HEARTBEAT_MS);
  heartbeat.unref();

  const cityTick = setInterval(() => {
    for (const city of cities.list) { for (const [id, msg] of city.tick()) sendTo(id, msg); if (city.parted()) broadcastWith(city); }
  }, CITY_MS);
  cityTick.unref();
  const tallyTick = setInterval(() => { if (!counted) return; counted = false; const msg = tally.state(); for (const id of sockets.keys()) if (cities.has(id)) sendTo(id, msg); }, options.tallyMs ?? TALLY_MS);
  tallyTick.unref();
  const missionTick = setInterval(() => {
    const where = [...linked.keys()].map((profile) => [profile, town.at(profile)]).filter(([, at]) => at).map(([profile, at]) => [profile, ...at]);
    // a full disk must not end the fights
    try { for (const [profile, msg] of economy.tick(where)) sendTo(linked.get(profile), msg); } catch (e) { console.error('missions:', e.message); }
  }, MISSION_MS);
  missionTick.unref();

  // Idle cleanup: lobby rooms after 10 min without activity, fight rooms
  // after 60 min. Both sockets are closed; no peer-left, nobody "left".
  const cleanup = setInterval(() => {
    for (const [address, tries] of wrongCodes) if (tries.until <= Date.now()) wrongCodes.delete(address);
    for (const room of rooms.cleanupIdle()) {
      for (const player of room.players) {
        if (player !== null) {
          const ws = sockets.get(player.id);
          if (ws) ws.close(1001, 'room idle timeout');
        }
      }
    }
  }, options.cleanupMs ?? CLEANUP_MS);
  cleanup.unref();

  return {
    httpServer,
    wss,
    rooms,
    feedbackStore,
    economy,
    listen(port = 8080, host = '0.0.0.0') {
      return new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, host, () => {
          httpServer.removeListener('error', reject);
          resolve(httpServer.address());
        });
      });
    },
    close() {
      clearInterval(heartbeat);
      clearInterval(cleanup);
      feedbackStore.flush();
      clearInterval(cityTick);
      clearInterval(missionTick); clearInterval(tallyTick);
      economy.close(); clearImmediate(told);
      for (const ws of wss.clients) ws.terminate();
      return new Promise((resolve) => {
        wss.close(() => httpServer.close(() => { profileStore?.close(); resolve(); }));
      });
    },
  };
}

/**
 * A fresh Fly volume belongs to root, and an ordinary user cannot write to it. So the container starts as root, hands the data folder over
 * and goes on as `node` (uid 1000) before it listens to anybody.
 */
function leaveRoot(dir, uid = 1000, gid = 1000) {
  if (process.getuid?.() !== 0) return;
  if (dir) {
    try {
      mkdirSync(dir, { recursive: true });
      chownSync(dir, uid, gid);
      for (const f of readdirSync(dir)) if (/^(feedback\.json|profiles\.db)/.test(f)) chownSync(join(dir, f), uid, gid);
    } catch (e) { console.error('data folder:', e.message); }
  }
  process.setgroups([gid]); process.setgid(gid); process.setuid(uid);
}

async function main() {
  leaveRoot(process.env.DATA_DIR);
  const port = Number(process.env.PORT ?? 8080);
  const server = createGameServer({
    allowedOrigins: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),
    allowNoOrigin: process.env.ALLOW_NO_ORIGIN === '1',
  });
  await server.listen(port, '0.0.0.0');
  console.log(`political-kombat relay listening on 0.0.0.0:${port}`);

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);
    // Give close() a bounded chance, then exit anyway.
    setTimeout(() => process.exit(0), 5000).unref();
    server.close().then(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
