// Pure room logic for private-room multiplayer. No sockets in here: players
// are opaque ids, and every method returns plain data describing what
// happened, so the whole state machine is unit-testable without a network.
// src/index.js owns the sockets and turns these results into wire messages.

import { randomBytes, randomInt } from 'node:crypto';
import { CODE_ALPHABET, CODE_LENGTH, DEFAULT_ARENA, isValidCode } from './validate.js';

export const LOBBY_IDLE_MS = 10 * 60 * 1000;
export const FIGHT_IDLE_MS = 60 * 60 * 1000;
export const RULES = Object.freeze({ roundsToWin: 2, time: 99, finishers: true });

export function generateRoomCode() {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export function generateSeed() {
  return randomBytes(4).readUInt32LE(0);
}

const err = (code, message) => ({ ok: false, code, message });

/** "0.8.0-1a2b3c4d": the fingerprint of the rules a client calculates with. Versions before 0.8.0 do not send one. */
const rulesOf = (build) => /-([0-9a-f]{8})$/.exec(build ?? '')?.[1] ?? null;

function makePlayer(id, { name, fighter, outfit, build }) {
  return { id, name, fighter, outfit, build, ready: false, connected: true, rematch: false };
}

export class RoomManager {
  /**
   * Options exist for tests: `now` (clock), `makeCode`, `makeSeed`.
   */
  constructor({ now = () => Date.now(), makeCode = generateRoomCode, makeSeed = generateSeed } = {}) {
    this.now = now;
    this.makeCode = makeCode;
    this.makeSeed = makeSeed;
    this.rooms = new Map(); // code -> room
    this.byPlayer = new Map(); // playerId -> room
  }

  get size() {
    return this.rooms.size;
  }

  roomOf(playerId) {
    return this.byPlayer.get(playerId) ?? null;
  }

  sideOf(room, playerId) {
    return room.players.findIndex((p) => p !== null && p.id === playerId);
  }

  peerOf(room, playerId) {
    const side = this.sideOf(room, playerId);
    return side === -1 ? null : room.players[1 - side];
  }

  #uniqueCode() {
    // 31^6 ≈ 887M codes; a collision among live rooms is vanishingly rare,
    // but loop anyway so uniqueness is guaranteed, not just likely.
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const code = this.makeCode();
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('could not allocate a unique room code');
  }

  create(playerId, fields) {
    if (this.byPlayer.has(playerId)) return err('bad-message', 'already in a room');
    const at = this.now();
    const room = {
      code: this.#uniqueCode(),
      arena: DEFAULT_ARENA,
      phase: 'lobby', // 'lobby' | 'fight' (rematch is tracked inside 'fight')
      players: [makePlayer(playerId, fields), null],
      createdAt: at,
      lastActivityAt: at,
      seed: null,
    };
    this.rooms.set(room.code, room);
    this.byPlayer.set(playerId, room);
    return { ok: true, room, side: 0 };
  }

  join(playerId, code, fields) {
    if (this.byPlayer.has(playerId)) return err('bad-message', 'already in a room');
    if (!isValidCode(code)) return err('room-not-found', 'no room with that code');
    const room = this.rooms.get(code);
    if (!room) return err('room-not-found', 'no room with that code');
    if (room.players[0] !== null && room.players[1] !== null) {
      return err('room-full', 'that room already has two players');
    }
    // two clients that calculate differently would drift apart within a round
    const [mine, theirs] = [fields.build, room.players.find((p) => p !== null)?.build].map(rulesOf);
    if (mine && theirs && mine !== theirs) return err('version', 'both players need the same version of the game');
    // The creator is always side 0 and a room only exists while its creator
    // is in it, so the free slot is side 1; findIndex keeps this honest even
    // if that ever changes.
    const side = room.players.findIndex((p) => p === null);
    room.players[side] = makePlayer(playerId, fields);
    room.lastActivityAt = this.now();
    this.byPlayer.set(playerId, room);
    return { ok: true, room, side };
  }

  /** Two people who have met in the city: a room without a lobby, the fight begins at once. */
  duel(first, second) {
    if (this.byPlayer.has(first) || this.byPlayer.has(second)) return err('bad-message', 'already in a room');
    const at = this.now(), fields = { name: 'Spieler', fighter: 'storyhero', outfit: 0, build: null };
    const room = { code: this.#uniqueCode(), arena: DEFAULT_ARENA, phase: 'lobby', players: [makePlayer(first, fields), makePlayer(second, fields)], createdAt: at, lastActivityAt: at, seed: null };
    this.rooms.set(room.code, room);
    this.byPlayer.set(first, room); this.byPlayer.set(second, room);
    return { ok: true, room, seed: this.#startFight(room) };
  }

  /** Lobby only. Changing fighter/outfit resets the player's own ready flag. */
  pick(playerId, { fighter, outfit }) {
    const found = this.#inRoom(playerId);
    if (!found.ok) return found;
    const { room, side } = found;
    if (room.phase !== 'lobby') return err('bad-message', 'pick is only allowed in the lobby');
    const player = room.players[side];
    player.fighter = fighter;
    player.outfit = outfit;
    player.ready = false;
    room.lastActivityAt = this.now();
    return { ok: true, room, side };
  }

  /** Lobby only, host (side 0) only. Does not reset anyone's ready flag. */
  setArena(playerId, arena) {
    const found = this.#inRoom(playerId);
    if (!found.ok) return found;
    const { room, side } = found;
    if (room.phase !== 'lobby') return err('bad-message', 'arena is only allowed in the lobby');
    if (side !== 0) return err('bad-message', 'only the host can change the arena');
    room.arena = arena;
    room.lastActivityAt = this.now();
    return { ok: true, room, side };
  }

  /**
   * Lobby only. When both players are present and ready, the fight starts:
   * phase flips to 'fight', a fresh seed is drawn, ready/rematch flags reset.
   * The result carries `started: { seed }` plus `roomBeforeStart`, a snapshot
   * message payload with the ready flags still set, so the caller can send a
   * final lobby update before the start message.
   */
  setReady(playerId, ready) {
    const found = this.#inRoom(playerId);
    if (!found.ok) return found;
    const { room, side } = found;
    if (room.phase !== 'lobby') return err('bad-message', 'ready is only allowed in the lobby');
    room.players[side].ready = ready;
    room.lastActivityAt = this.now();
    if (room.players.every((p) => p !== null && p.ready)) {
      const roomBeforeStart = [0, 1].map((s) => this.roomMessage(room, s));
      const seed = this.#startFight(room);
      return { ok: true, room, side, started: { seed }, roomBeforeStart };
    }
    return { ok: true, room, side };
  }

  /** Phase gate for relayed fight traffic (input/check). */
  assertFight(playerId) {
    const found = this.#inRoom(playerId);
    if (!found.ok) return found;
    if (found.room.phase !== 'fight') {
      return err('bad-message', 'that message is only allowed during a fight');
    }
    found.room.lastActivityAt = this.now();
    return { ok: true, room: found.room, side: found.side, peer: this.peerOf(found.room, playerId) };
  }

  /**
   * Only after a fight has started. Tracks both players' accepts; when both
   * are true a new fight starts with a fresh seed. accept:false clears the
   * player's own flag. The caller relays {t:'rematch', accept} to the peer.
   */
  rematch(playerId, accept) {
    const found = this.#inRoom(playerId);
    if (!found.ok) return found;
    const { room, side } = found;
    if (room.phase !== 'fight') return err('bad-message', 'rematch is only allowed after a fight');
    room.players[side].rematch = accept;
    room.lastActivityAt = this.now();
    const peer = this.peerOf(room, playerId);
    if (accept && peer !== null && peer.rematch) {
      const seed = this.#startFight(room);
      return { ok: true, room, side, peer, started: { seed } };
    }
    return { ok: true, room, side, peer };
  }

  /**
   * Removes the player and deletes the whole room (a private room does not
   * survive either player leaving). Returns the peer to notify, if any.
   */
  leave(playerId) {
    const room = this.byPlayer.get(playerId);
    if (!room) return err('not-in-room', 'not in a room');
    const peer = this.peerOf(room, playerId);
    this.#deleteRoom(room);
    return { ok: true, room, peer };
  }

  /**
   * Deletes rooms idle longer than their phase allows (lobby 10 min, fight
   * 60 min). Returns the removed rooms so the caller can close their sockets.
   */
  cleanupIdle(at = this.now()) {
    const removed = [];
    for (const room of this.rooms.values()) {
      const limit = room.phase === 'lobby' ? LOBBY_IDLE_MS : FIGHT_IDLE_MS;
      if (at - room.lastActivityAt > limit) removed.push(room);
    }
    for (const room of removed) this.#deleteRoom(room);
    return removed;
  }

  /** Wire shape: {t:'room', code, side, arena, players:[...|null, ...]} */
  roomMessage(room, side) {
    return {
      t: 'room',
      code: room.code,
      side,
      arena: room.arena,
      players: room.players.map((p) => (p === null
        ? null
        : {
          name: p.name,
          fighter: p.fighter,
          outfit: p.outfit,
          ready: p.ready,
          connected: p.connected,
        })),
    };
  }

  /** Wire shape: {t:'start', seed, arena, side, players:[{...},{...}], rules} */
  startMessage(room, side, seed) {
    return {
      t: 'start',
      seed,
      arena: room.arena,
      side,
      players: room.players.map((p) => ({ name: p.name, fighter: p.fighter, outfit: p.outfit })),
      rules: { ...RULES },
    };
  }

  #startFight(room) {
    room.phase = 'fight';
    room.seed = this.makeSeed() >>> 0;
    room.lastActivityAt = this.now();
    for (const p of room.players) {
      if (p !== null) {
        p.ready = false;
        p.rematch = false;
      }
    }
    return room.seed;
  }

  #inRoom(playerId) {
    const room = this.byPlayer.get(playerId);
    if (!room) return err('not-in-room', 'not in a room');
    return { ok: true, room, side: this.sideOf(room, playerId) };
  }

  #deleteRoom(room) {
    this.rooms.delete(room.code);
    for (const p of room.players) {
      if (p !== null && this.byPlayer.get(p.id) === room) this.byPlayer.delete(p.id);
    }
  }
}
