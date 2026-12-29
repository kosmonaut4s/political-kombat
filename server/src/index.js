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
import { pathToFileURL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MAX_PAYLOAD_BYTES,
  RateLimiter,
  isOriginAllowed,
  parseAllowedOrigins,
  validateMessage,
} from './validate.js';
import { City } from './city.js';
import { RoomManager } from './rooms.js';
import { FeedbackStore, clientIp, createFeedbackHandler } from './feedback.js';

const INPUT_PER_SECOND = 180; // 60 ticks/s plus catch-up bursts on 120 Hz displays
const OTHER_PER_SECOND = 20;
const MAX_BAD_MESSAGES = 5; // close the connection on the 5th bad message
const MAX_RATE_ABUSE = 5; // close after 5 over-limit non-input messages
const HEARTBEAT_MS = 30_000;
const CLEANUP_MS = 30_000;
const CITY_MS = 100; // how often everybody in Berlin hears where the others are
const MAX_CONNECTIONS = 500; // 256 MB machine
const MAX_PER_IP = 40; // a school class behind one address still fits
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
 * heartbeatMs, cleanupMs, roomlessMs, maxConnections, maxPerIp, roomManager,
 * feedbackStore, env.
 */
export function createGameServer(options = {}) {
  const rooms = options.roomManager ?? new RoomManager();
  const city = new City(options.maxCity);
  const allowedOrigins = options.allowedOrigins ?? null;
  const allowNoOrigin = options.allowNoOrigin ?? false;
  const sockets = new Map(); // playerId -> ws
  const perIp = new Map(); // address -> open connections
  const env = options.env ?? process.env;

  const feedbackStore = options.feedbackStore ?? new FeedbackStore(process.env.DATA_DIR || null);
  const feedback = createFeedbackHandler({ store: feedbackStore, env, getRooms: () => rooms.size });
  const httpServer = createServer(async (req, res) => {
    try {
      if (await feedback(req, res, allowedOrigins)) return;
    } catch (error) {
      console.error(`request failed: ${error.message}`);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: false }));
      return;
    }
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: false }));
  });

  const wss = new WebSocketServer({
    server: httpServer,
    maxPayload: MAX_PAYLOAD_BYTES,
    verifyClient: ({ origin, req }, done) => {
      if (!isOriginAllowed(origin, allowedOrigins, allowNoOrigin)) done(false, 403, 'Forbidden origin');
      else if (wss.clients.size >= (options.maxConnections ?? MAX_CONNECTIONS)) done(false, 503, 'Server full');
      else if ((perIp.get(clientIp(req, env)) ?? 0) >= (options.maxPerIp ?? MAX_PER_IP)) done(false, 429, 'Too many connections');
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

  function broadcastCity() {
    for (const id of city.all.keys()) {
      const ws = sockets.get(id);
      if (ws) send(ws, city.people(id));
    }
  }

  // The room is already deleted when this runs, so closing the peer's socket
  // cannot re-enter here through its own close handler.
  function notifyPeerLeft(peer) {
    if (!peer) return;
    const peerWs = sockets.get(peer.id);
    if (peerWs) {
      send(peerWs, { t: 'peer-left' });
      peerWs.close(1000, 'peer left');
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
    if (type === 'input' || type === 'at') {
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
        const r = rooms.join(playerId, msg.code, msg);
        if (!r.ok) return fail(r);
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
        const known = city.has(playerId);
        if (!city.enter(playerId, msg)) return fail({ code: 'city-full', message: 'the city is full' });
        broadcastCity();
        const places = city.places(playerId);
        if (!known && places.all.length) send(ws, places);
        return;
      }
      case 'at': {
        if (!city.move(playerId, msg.at)) fail({ code: 'not-in-city', message: 'enter the city first' });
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
    const ip = clientIp(req, env);
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    const state = {
      playerId,
      since: Date.now(),
      badMessages: 0,
      rateAbuse: 0,
      inputLimiter: new RateLimiter(INPUT_PER_SECOND),
      otherLimiter: new RateLimiter(OTHER_PER_SECOND),
      alive: true,
    };
    sockets.set(playerId, ws);

    ws.on('pong', () => {
      state.alive = true;
    });
    ws.on('message', (data) => {
      // maxPayload already caps frames at 1024 bytes; data is a Buffer.
      handleMessage(playerId, ws, state, data.toString('utf8'));
    });
    const onGone = () => {
      sockets.delete(playerId);
      const left = perIp.get(ip) - 1;
      if (left > 0) perIp.set(ip, left); else perIp.delete(ip);
      const r = rooms.leave(playerId);
      if (r.ok) notifyPeerLeft(r.peer);
      if (city.leave(playerId)) broadcastCity();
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
      if (ws.pkState && !rooms.roomOf(ws.pkState.playerId) && !city.has(ws.pkState.playerId) && Date.now() - ws.pkState.since > (options.roomlessMs ?? ROOMLESS_MS)) { ws.close(1001, 'no room'); continue; }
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
    for (const [id, msg] of city.tick()) {
      const ws = sockets.get(id);
      if (ws) send(ws, msg);
    }
  }, CITY_MS);
  cityTick.unref();

  // Idle cleanup: lobby rooms after 10 min without activity, fight rooms
  // after 60 min. Both sockets are closed; no peer-left, nobody "left".
  const cleanup = setInterval(() => {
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
      clearInterval(cityTick);
      for (const ws of wss.clients) ws.terminate();
      return new Promise((resolve) => {
        wss.close(() => httpServer.close(() => resolve()));
      });
    },
  };
}

async function main() {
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
