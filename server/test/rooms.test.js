import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGHT_IDLE_MS,
  LOBBY_IDLE_MS,
  RoomManager,
  generateRoomCode,
  generateSeed,
} from '../src/rooms.js';
import { CODE_ALPHABET, isValidCode } from '../src/validate.js';

const host = { name: 'Host', fighter: 'merz', outfit: 0, build: '0.5.4' };
const guest = { name: 'Guest', fighter: 'weidel', outfit: 2, build: '0.5.4' };

function managerWithRoom() {
  let at = 1_000_000;
  let seed = 100;
  const rooms = new RoomManager({ now: () => at, makeSeed: () => { seed += 1; return seed; } });
  const created = rooms.create('host-id', host);
  assert.equal(created.ok, true);
  return {
    rooms,
    code: created.room.code,
    advance: (ms) => { at += ms; },
    now: () => at,
  };
}

function managerInFight() {
  const ctx = managerWithRoom();
  assert.equal(ctx.rooms.join('guest-id', ctx.code, guest).ok, true);
  ctx.rooms.setReady('host-id', true);
  const started = ctx.rooms.setReady('guest-id', true);
  assert.ok(started.started);
  return { ...ctx, seed: started.started.seed };
}

describe('room codes and seeds', () => {
  it('generates 6-char codes from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateRoomCode();
      assert.equal(code.length, 6);
      assert.equal(isValidCode(code), true);
      for (const ch of code) assert.ok(CODE_ALPHABET.includes(ch));
    }
  });

  it('generates uint32 seeds', () => {
    for (let i = 0; i < 50; i += 1) {
      const seed = generateSeed();
      assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff);
    }
  });

  it('keeps codes unique among live rooms', () => {
    const codes = ['AAAAAA', 'AAAAAA', 'BBBBBB'];
    const rooms = new RoomManager({ makeCode: () => codes.shift() });
    assert.equal(rooms.create('a', host).room.code, 'AAAAAA');
    assert.equal(rooms.create('b', host).room.code, 'BBBBBB');
  });
});

describe('create/join', () => {
  it('creates a lobby with the host on side 0 and the default arena', () => {
    const { rooms, code } = managerWithRoom();
    const room = rooms.roomOf('host-id');
    assert.equal(room.phase, 'lobby');
    assert.equal(room.arena, 'regierungsviertel');
    assert.deepEqual(rooms.roomMessage(room, 0), {
      t: 'room',
      code,
      side: 0,
      arena: 'regierungsviertel',
      players: [
        { name: 'Host', fighter: 'merz', outfit: 0, ready: false, connected: true },
        null,
      ],
    });
  });

  it('joins as side 1 and reports the recipient side in room messages', () => {
    const { rooms, code } = managerWithRoom();
    const joined = rooms.join('guest-id', code, guest);
    assert.equal(joined.ok, true);
    assert.equal(joined.side, 1);
    assert.equal(rooms.roomMessage(joined.room, 1).side, 1);
    assert.equal(rooms.roomMessage(joined.room, 1).players[1].name, 'Guest');
  });

  it('rejects unknown and malformed codes as room-not-found', () => {
    const { rooms } = managerWithRoom();
    assert.equal(rooms.join('x', 'ZZZZZZ', guest).code, 'room-not-found');
    assert.equal(rooms.join('x', 'nope', guest).code, 'room-not-found');
  });

  it('rejects a third player as room-full', () => {
    const { rooms, code } = managerWithRoom();
    rooms.join('guest-id', code, guest);
    const third = rooms.join('third-id', code, guest);
    assert.equal(third.ok, false);
    assert.equal(third.code, 'room-full');
  });

  it('rejects create/join while already in a room', () => {
    const { rooms, code } = managerWithRoom();
    assert.equal(rooms.create('host-id', host).code, 'bad-message');
    assert.equal(rooms.join('host-id', code, guest).code, 'bad-message');
  });
});

describe('lobby actions', () => {
  it('pick changes fighter/outfit and resets own ready only', () => {
    const { rooms, code } = managerWithRoom();
    rooms.join('guest-id', code, guest);
    rooms.setReady('host-id', true);
    const r = rooms.pick('host-id', { fighter: 'scholz', outfit: 3 });
    assert.equal(r.ok, true);
    assert.equal(r.room.players[0].fighter, 'scholz');
    assert.equal(r.room.players[0].outfit, 3);
    assert.equal(r.room.players[0].ready, false);
  });

  it('only the host may change the arena, and it keeps ready flags', () => {
    const { rooms, code } = managerWithRoom();
    rooms.join('guest-id', code, guest);
    rooms.setReady('host-id', true);
    assert.equal(rooms.setArena('guest-id', 'bundestag').code, 'bad-message');
    const r = rooms.setArena('host-id', 'bundestag');
    assert.equal(r.ok, true);
    assert.equal(r.room.arena, 'bundestag');
    assert.equal(r.room.players[0].ready, true);
  });

  it('reports not-in-room for lobby actions without a room', () => {
    const rooms = new RoomManager();
    assert.equal(rooms.pick('nobody', { fighter: 'merz', outfit: 0 }).code, 'not-in-room');
    assert.equal(rooms.setArena('nobody', 'bundestag').code, 'not-in-room');
    assert.equal(rooms.setReady('nobody', true).code, 'not-in-room');
    assert.equal(rooms.assertFight('nobody').code, 'not-in-room');
    assert.equal(rooms.rematch('nobody', true).code, 'not-in-room');
    assert.equal(rooms.leave('nobody').code, 'not-in-room');
  });

  it('does not start with one player, or with only one ready', () => {
    const { rooms, code } = managerWithRoom();
    assert.equal(rooms.setReady('host-id', true).started, undefined);
    rooms.join('guest-id', code, guest);
    assert.equal(rooms.roomOf('host-id').phase, 'lobby');
    rooms.setReady('host-id', false);
    assert.equal(rooms.setReady('guest-id', true).started, undefined);
    assert.equal(rooms.roomOf('host-id').phase, 'lobby');
  });
});

describe('start and rematch', () => {
  it('starts when both are ready, with seed, rules and reset flags', () => {
    const { rooms, seed } = managerInFight();
    const room = rooms.roomOf('host-id');
    assert.equal(room.phase, 'fight');
    assert.deepEqual(rooms.startMessage(room, 1, seed), {
      t: 'start',
      seed,
      arena: 'regierungsviertel',
      side: 1,
      players: [
        { name: 'Host', fighter: 'merz', outfit: 0 },
        { name: 'Guest', fighter: 'weidel', outfit: 2 },
      ],
      rules: { roundsToWin: 2, time: 99, finishers: true },
    });
    assert.equal(room.players[0].ready, false);
    assert.equal(room.players[1].ready, false);
  });

  it('rejects lobby actions and allows fight traffic during a fight', () => {
    const { rooms } = managerInFight();
    assert.equal(rooms.pick('host-id', { fighter: 'merz', outfit: 0 }).code, 'bad-message');
    assert.equal(rooms.setArena('host-id', 'presse').code, 'bad-message');
    assert.equal(rooms.setReady('host-id', true).code, 'bad-message');
    const fight = rooms.assertFight('host-id');
    assert.equal(fight.ok, true);
    assert.equal(fight.peer.id, 'guest-id');
  });

  it('rejects fight traffic and rematch in the lobby', () => {
    const { rooms, code } = managerWithRoom();
    rooms.join('guest-id', code, guest);
    assert.equal(rooms.assertFight('host-id').code, 'bad-message');
    assert.equal(rooms.rematch('host-id', true).code, 'bad-message');
  });

  it('rematch needs both accepts, then starts again with a new seed', () => {
    const { rooms, seed } = managerInFight();
    const first = rooms.rematch('host-id', true);
    assert.equal(first.ok, true);
    assert.equal(first.started, undefined);
    assert.equal(first.peer.id, 'guest-id');
    const second = rooms.rematch('guest-id', true);
    assert.ok(second.started);
    assert.notEqual(second.started.seed, seed);
    assert.equal(rooms.roomOf('host-id').players[0].rematch, false);
    assert.equal(rooms.roomOf('host-id').players[1].rematch, false);
  });

  it('rematch accept:false clears the own flag', () => {
    const { rooms } = managerInFight();
    rooms.rematch('host-id', true);
    rooms.rematch('host-id', false);
    const r = rooms.rematch('guest-id', true);
    assert.equal(r.started, undefined);
  });
});

describe('leave and idle cleanup', () => {
  it('leaving deletes the room and names the peer to notify', () => {
    const { rooms, code } = managerWithRoom();
    rooms.join('guest-id', code, guest);
    const r = rooms.leave('guest-id');
    assert.equal(r.ok, true);
    assert.equal(r.peer.id, 'host-id');
    assert.equal(rooms.size, 0);
    assert.equal(rooms.roomOf('host-id'), null);
    assert.equal(rooms.join('late-id', code, guest).code, 'room-not-found');
  });

  it('leaving alone has no peer', () => {
    const { rooms } = managerWithRoom();
    const r = rooms.leave('host-id');
    assert.equal(r.ok, true);
    assert.equal(r.peer, null);
    assert.equal(rooms.size, 0);
  });

  it('cleans up idle lobby rooms after 10 minutes, not before', () => {
    const { rooms, advance, now } = managerWithRoom();
    advance(LOBBY_IDLE_MS - 1);
    assert.deepEqual(rooms.cleanupIdle(now()), []);
    advance(2);
    const removed = rooms.cleanupIdle(now());
    assert.equal(removed.length, 1);
    assert.equal(rooms.size, 0);
    assert.equal(rooms.roomOf('host-id'), null);
  });

  it('gives fight rooms 60 minutes, refreshed by activity', () => {
    const { rooms, advance, now } = managerInFight();
    advance(LOBBY_IDLE_MS + 1);
    assert.deepEqual(rooms.cleanupIdle(now()), []);
    // Fight traffic counts as activity and pushes the deadline out.
    advance(FIGHT_IDLE_MS - LOBBY_IDLE_MS - 2);
    assert.equal(rooms.assertFight('host-id').ok, true);
    advance(FIGHT_IDLE_MS - 1);
    assert.deepEqual(rooms.cleanupIdle(now()), []);
    advance(2);
    assert.equal(rooms.cleanupIdle(now()).length, 1);
  });
});

describe('versions', () => {
  const as = (build) => ({ ...guest, build });
  it('turns away a guest whose game calculates differently', () => {
    const rooms = new RoomManager(), { room } = rooms.create('host-id', { ...host, build: '0.8.0-1a2b3c4d' });
    const r = rooms.join('guest-id', room.code, as('0.9.0-99999999'));
    assert.deepEqual([r.ok, r.code], [false, 'version']);
    // and the room is still there for somebody else
    assert.equal(rooms.join('guest-id', room.code, as('0.8.1-1a2b3c4d')).ok, true);
  });
  it('lets older versions in that do not send a fingerprint', () => {
    const rooms = new RoomManager(), { room } = rooms.create('host-id', { ...host, build: '0.7.9' });
    assert.equal(rooms.join('guest-id', room.code, as('0.8.0-1a2b3c4d')).ok, true);
  });
});
