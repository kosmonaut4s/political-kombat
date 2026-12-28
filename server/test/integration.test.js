import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { SERVER_VERSION } from '../src/feedback.js';
import { createGameServer } from '../src/index.js';
import { PROTOCOL, isValidCode } from '../src/validate.js';

const player = (name, fighter, outfit) => ({
  name, fighter, outfit, build: '0.5.4', protocol: PROTOCOL,
});

class TestClient {
  constructor(ws) {
    this.ws = ws;
    this.buffer = [];
    this.waiters = [];
    this.closed = new Promise((resolve) => ws.once('close', (code) => resolve(code)));
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      const index = this.waiters.findIndex((w) => w.predicate(msg));
      if (index === -1) {
        this.buffer.push(msg);
      } else {
        const [waiter] = this.waiters.splice(index, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(msg);
      }
    });
  }

  static connect(url, options) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, options);
      ws.once('open', () => resolve(new TestClient(ws)));
      ws.once('error', reject);
    });
  }

  send(msg) {
    this.ws.send(JSON.stringify(msg));
  }

  sendRaw(raw) {
    this.ws.send(raw);
  }

  waitFor(predicate, label = 'message') {
    const index = this.buffer.findIndex(predicate);
    if (index !== -1) return Promise.resolve(this.buffer.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve, timer: null };
      waiter.timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== waiter);
        reject(new Error(`timed out waiting for ${label}; buffered: ${JSON.stringify(this.buffer)}`));
      }, 3000);
      this.waiters.push(waiter);
    });
  }

  waitType(t) {
    return this.waitFor((m) => m.t === t, t);
  }
}

async function startServer(t, options) {
  const server = createGameServer(options);
  const address = await server.listen(0, '127.0.0.1');
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.ws.terminate();
    await server.close();
  });
  return {
    server,
    httpUrl: `http://127.0.0.1:${address.port}`,
    wsUrl: `ws://127.0.0.1:${address.port}`,
    async connect(wsOptions) {
      const client = await TestClient.connect(`ws://127.0.0.1:${address.port}`, wsOptions);
      clients.push(client);
      return client;
    },
  };
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('integration', () => {
  it('plays a full private-room flow: create/join/pick/arena/ready/start/relay/rematch/disconnect', async (t) => {
    const { httpUrl, connect } = await startServer(t);
    const host = await connect();
    const guest = await connect();

    // Health before any room exists.
    let health = await (await fetch(`${httpUrl}/health`)).json();
    assert.deepEqual(health, { ok: true, rooms: 0, version: SERVER_VERSION });

    // Create: host is side 0, alone in the lobby, default arena.
    host.send({ t: 'create', ...player('Host', 'merz', 0) });
    const created = await host.waitType('room');
    assert.equal(created.side, 0);
    assert.equal(created.arena, 'regierungsviertel');
    assert.equal(isValidCode(created.code), true);
    assert.equal(created.players[0].name, 'Host');
    assert.equal(created.players[1], null);

    // Join with a lowercase, dashed spelling of the code.
    const spelled = `${created.code.slice(0, 3)}-${created.code.slice(3)}`.toLowerCase();
    guest.send({ t: 'join', code: spelled, ...player('Guest', 'weidel', 2) });
    const [hostRoom, guestRoom] = await Promise.all([host.waitType('room'), guest.waitType('room')]);
    assert.equal(hostRoom.side, 0);
    assert.equal(guestRoom.side, 1);
    assert.equal(guestRoom.code, created.code);
    assert.equal(guestRoom.players[0].name, 'Host');
    assert.equal(guestRoom.players[1].name, 'Guest');
    assert.equal(guestRoom.players[1].connected, true);

    health = await (await fetch(`${httpUrl}/health`)).json();
    assert.deepEqual(health, { ok: true, rooms: 1, version: SERVER_VERSION });

    // Pick updates both lobby views.
    guest.send({ t: 'pick', fighter: 'scholz', outfit: 3 });
    const [pickHost, pickGuest] = await Promise.all([host.waitType('room'), guest.waitType('room')]);
    assert.equal(pickHost.players[1].fighter, 'scholz');
    assert.equal(pickGuest.players[1].outfit, 3);

    // Only the host may set the arena.
    guest.send({ t: 'arena', arena: 'presse' });
    const arenaError = await guest.waitType('error');
    assert.equal(arenaError.code, 'bad-message');
    host.send({ t: 'arena', arena: 'bundestag' });
    const [arenaHost, arenaGuest] = await Promise.all([host.waitType('room'), guest.waitType('room')]);
    assert.equal(arenaHost.arena, 'bundestag');
    assert.equal(arenaGuest.arena, 'bundestag');

    // One ready is not enough; both ready starts the fight for both sides.
    host.send({ t: 'ready', ready: true });
    const [readyHost, readyGuest] = await Promise.all([host.waitType('room'), guest.waitType('room')]);
    assert.equal(readyHost.players[0].ready, true);
    assert.equal(readyGuest.players[1].ready, false);

    guest.send({ t: 'ready', ready: true });
    const bothReady = (m) => m.t === 'room' && m.players.every((p) => p !== null && p.ready);
    await Promise.all([host.waitFor(bothReady, 'both ready'), guest.waitFor(bothReady, 'both ready')]);
    const [startHost, startGuest] = await Promise.all([host.waitType('start'), guest.waitType('start')]);
    assert.equal(startHost.side, 0);
    assert.equal(startGuest.side, 1);
    assert.equal(startHost.seed, startGuest.seed);
    assert.ok(Number.isInteger(startHost.seed) && startHost.seed >= 0 && startHost.seed <= 0xffffffff);
    assert.equal(startHost.arena, 'bundestag');
    assert.deepEqual(startHost.players, [
      { name: 'Host', fighter: 'merz', outfit: 0 },
      { name: 'Guest', fighter: 'scholz', outfit: 3 },
    ]);
    assert.deepEqual(startHost.rules, { roundsToWin: 2, time: 99, finishers: true });

    // Input and check are relayed to the peer only, never echoed back.
    // 4112 = LP|SKIP: pressing attack to skip the intro must relay, not
    // count as a bad message (regression: it closed the connection).
    for (let i = 0; i < 6; i += 1) host.send({ t: 'input', from: 120 + i, masks: [4112], ack: 118 });
    for (let i = 0; i < 6; i += 1) {
      assert.deepEqual(await guest.waitType('input'), { t: 'input', from: 120 + i, masks: [4112], ack: 118 });
    }
    guest.send({ t: 'check', frame: 600, hash: 3735928559 });
    assert.deepEqual(await host.waitType('check'), { t: 'check', frame: 600, hash: 3735928559 });
    await delay(100);
    assert.equal(host.buffer.some((m) => m.t === 'input'), false);
    assert.equal(guest.buffer.some((m) => m.t === 'check'), false);

    // Rematch: relayed to the peer, accept:false clears, both true restarts.
    host.send({ t: 'rematch', accept: true });
    assert.deepEqual(await guest.waitType('rematch'), { t: 'rematch', accept: true });
    guest.send({ t: 'rematch', accept: false });
    assert.deepEqual(await host.waitType('rematch'), { t: 'rematch', accept: false });
    host.send({ t: 'rematch', accept: false });
    assert.deepEqual(await guest.waitType('rematch'), { t: 'rematch', accept: false });
    guest.send({ t: 'rematch', accept: true });
    assert.deepEqual(await host.waitType('rematch'), { t: 'rematch', accept: true });
    host.send({ t: 'rematch', accept: true });
    assert.deepEqual(await guest.waitType('rematch'), { t: 'rematch', accept: true });
    const [restartHost, restartGuest] = await Promise.all([host.waitType('start'), guest.waitType('start')]);
    assert.equal(restartHost.side, 0);
    assert.equal(restartGuest.side, 1);
    assert.equal(restartHost.seed, restartGuest.seed);
    assert.equal(restartHost.arena, 'bundestag');

    // Disconnect: the peer is told and its socket is closed, room is gone.
    guest.ws.terminate();
    assert.deepEqual(await host.waitType('peer-left'), { t: 'peer-left' });
    await host.closed;
    health = await (await fetch(`${httpUrl}/health`)).json();
    assert.deepEqual(health, { ok: true, rooms: 0, version: SERVER_VERSION });
  });

  it('reports room-not-found, version and bad messages without closing early', async (t) => {
    const { connect } = await startServer(t);
    const client = await connect();

    client.send({ t: 'join', code: 'ZZZZZZ', ...player('Guest', 'weidel', 2) });
    assert.equal((await client.waitType('error')).code, 'room-not-found');

    client.send({ t: 'create', ...player('Host', 'merz', 0), protocol: PROTOCOL + 1 });
    assert.equal((await client.waitType('error')).code, 'version');

    client.sendRaw('this is not json');
    assert.equal((await client.waitType('error')).code, 'bad-message');

    client.send({ t: 'teleport' });
    assert.equal((await client.waitType('error')).code, 'bad-message');

    client.send({ t: 'pick', fighter: 'merz', outfit: 0 });
    assert.equal((await client.waitType('error')).code, 'not-in-room');

    // Still connected and usable after all of that.
    client.send({ t: 'ping', at: 4242 });
    assert.deepEqual(await client.waitType('pong'), { t: 'pong', at: 4242 });
    client.send({ t: 'create', ...player('Host', 'merz', 0) });
    assert.equal((await client.waitType('room')).side, 0);
  });

  it('rejects a third player with room-full', async (t) => {
    const { connect } = await startServer(t);
    const host = await connect();
    const guest = await connect();
    const third = await connect();

    host.send({ t: 'create', ...player('Host', 'merz', 0) });
    const { code } = await host.waitType('room');
    guest.send({ t: 'join', code, ...player('Guest', 'weidel', 2) });
    await guest.waitType('room');

    third.send({ t: 'join', code, ...player('Third', 'scholz', 1) });
    assert.equal((await third.waitType('error')).code, 'room-full');
  });

  it('leave notifies the peer and closes both sockets', async (t) => {
    const { connect } = await startServer(t);
    const host = await connect();
    const guest = await connect();

    host.send({ t: 'create', ...player('Host', 'merz', 0) });
    const { code } = await host.waitType('room');
    guest.send({ t: 'join', code, ...player('Guest', 'weidel', 2) });
    await Promise.all([host.waitType('room'), guest.waitType('room')]);

    guest.send({ t: 'leave' });
    assert.deepEqual(await host.waitType('peer-left'), { t: 'peer-left' });
    await Promise.all([host.closed, guest.closed]);
  });

  it('closes after 5 bad messages', async (t) => {
    const { connect } = await startServer(t);
    const client = await connect();
    for (let i = 0; i < 5; i += 1) client.send({ t: 'nope' });
    for (let i = 0; i < 5; i += 1) {
      assert.equal((await client.waitType('error')).code, 'bad-message');
    }
    assert.equal(await client.closed, 1008);
  });

  it('rate-limits non-input messages and closes after repeated abuse', async (t) => {
    const { connect } = await startServer(t);
    const client = await connect();
    // Bucket is 20/sec; 30 pings at once means 10 over the limit, and the
    // connection is closed after 5 of those.
    for (let i = 0; i < 30; i += 1) {
      try {
        client.send({ t: 'ping', at: i });
      } catch {
        break;
      }
    }
    const error = await client.waitFor((m) => m.t === 'error' && m.code === 'rate', 'rate error');
    assert.equal(error.code, 'rate');
    assert.equal(await client.closed, 1008);
  });

  it('enforces ALLOWED_ORIGINS when configured', async (t) => {
    const { wsUrl, connect } = await startServer(t, {
      allowedOrigins: ['https://pk.pixelmine.online'],
    });
    // No Origin header (non-browser) is rejected by default...
    await assert.rejects(TestClient.connect(wsUrl), /403/);
    // ...as is a foreign origin...
    await assert.rejects(
      TestClient.connect(wsUrl, { origin: 'https://evil.example' }),
      /403/,
    );
    // ...while the game origin connects and works.
    const client = await connect({ origin: 'https://pk.pixelmine.online' });
    client.send({ t: 'ping', at: 1 });
    assert.deepEqual(await client.waitType('pong'), { t: 'pong', at: 1 });
  });

  it('closes what one address opens beyond the limit, and lets it in again afterwards', async (t) => {
    const { connect } = await startServer(t);
    const all = [];
    for (let i = 0; i < 40; i += 1) all.push(await connect());
    const extra = await connect();
    assert.equal(await extra.closed, 1008);
    all[0].send({ t: 'ping', at: 7 });
    assert.deepEqual(await all[0].waitType('pong'), { t: 'pong', at: 7 });
    all[1].ws.close();
    await all[1].closed;
    await new Promise((r) => { setTimeout(r, 50); });
    const next = await connect();
    next.send({ t: 'ping', at: 8 });
    assert.deepEqual(await next.waitType('pong'), { t: 'pong', at: 8 });
  });

  it('stops somebody who tries out room codes', async (t) => {
    const { connect } = await startServer(t);
    const answers = [];
    // a new connection every ten attempts, so that the limit per connection is not what stops them
    for (let c = 0; c < 4; c += 1) {
      const client = await connect();
      for (let i = 0; i < 10; i += 1) client.send({ t: 'join', code: 'AAAAAA', ...player('X', 'merz', 0) });
      for (let i = 0; i < 10; i += 1) answers.push((await client.waitType('error')).code);
      client.ws.close();
    }
    assert.deepEqual(answers.slice(0, 30), Array(30).fill('room-not-found'));
    assert.deepEqual(answers.slice(30), Array(10).fill('rate'));
  });
});
