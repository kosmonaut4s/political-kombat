import { describe, expect, it, vi } from 'vitest';
import { OnlineClient } from '@/game/net/OnlineClient';
import { ONLINE_RULES, parseServerMessage } from '@/game/net/protocol';
import { createBufferedTransport } from '@/game/net/transport';

const known = { fighters: ['merkel', 'merz'], arenas: ['regierungsviertel', 'bundestag'] };

describe('server messages', () => {
  it('accepts room and start', () => {
    const room = parseServerMessage(JSON.stringify({
      t: 'room', code: 'ABC123', side: 1, arena: 'bundestag',
      players: [{ name: 'Anna', fighter: 'merkel', outfit: 0, ready: true, connected: true }, null],
    }), known);
    expect(room).toMatchObject({ t: 'room', code: 'ABC123', side: 1 });
    const start = parseServerMessage(JSON.stringify({
      t: 'start', seed: 42, arena: 'regierungsviertel', side: 0,
      players: [{ name: 'A', fighter: 'merkel', outfit: 0 }, { name: 'B', fighter: 'merz', outfit: 1 }],
      rules: ONLINE_RULES,
    }), known);
    expect(start).toMatchObject({ t: 'start', seed: 42 });
  });
  it.each([
    '{"t":"room","code":"ABC123","side":2,"arena":"bundestag","players":[null,null]}',
    '{"t":"room","code":"ABC123","side":0,"arena":"nope","players":[null,null]}',
    '{"t":"room","code":"ABC123","side":0,"arena":"bundestag","players":[{"name":"<b>x</b>","fighter":"merkel","outfit":0,"ready":true,"connected":true},null]}',
    '{"t":"start","seed":1,"arena":"bundestag","side":0,"players":[{"name":"A","fighter":"unknown","outfit":0},{"name":"B","fighter":"merz","outfit":0}],"rules":{"roundsToWin":2,"time":99,"finishers":true}}',
    '{"t":"start","seed":1,"arena":"bundestag","side":0,"players":[{"name":"A","fighter":"merkel","outfit":0},{"name":"B","fighter":"merz","outfit":0}],"rules":{"roundsToWin":1,"time":99,"finishers":true}}',
    '{"t":"error","code":"x","message":"' + 'y'.repeat(300) + '"}',
    '{"t":"rematch","accept":"yes"}',
  ])('rejects %s', (raw) => { expect(parseServerMessage(raw, known)).toBeNull(); });
});

class FakeSocket {
  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  send(data: string) { this.sent.push(data); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.(); }
  emit(data: string) { this.onmessage?.({ data }); }
}

describe('input masks', () => {
  it('accepts the SKIP bit (intro/finisher skip) and rejects wider masks', () => {
    // 4112 = LP|SKIP, 8191 = all 13 bits
    expect(parseServerMessage('{"t":"input","from":10,"masks":[0,4112,8191],"ack":9}', known))
      .toMatchObject({ t: 'input', masks: [0, 4112, 8191] });
    expect(parseServerMessage('{"t":"input","from":10,"masks":[8192],"ack":9}', known)).toBeNull();
  });
});

describe('buffered transport', () => {
  it('replays inputs that arrived before the fight session listened', () => {
    const transport = createBufferedTransport(() => {}, () => {});
    transport.receiveInput(0, [16], -1);
    transport.receiveInput(1, [4112], 0);
    transport.receiveCheck(0, 123);
    const inputs: unknown[] = [], checks: unknown[] = [];
    transport.onInput = (from, masks, ack) => inputs.push([from, masks, ack]);
    transport.onCheck = (frame, hash) => checks.push([frame, hash]);
    expect(inputs).toEqual([[0, [16], -1], [1, [4112], 0]]);
    expect(checks).toEqual([[0, 123]]);
    transport.receiveInput(2, [0], 1);
    expect(inputs).toHaveLength(3);
    transport.reset();
    transport.receiveInput(3, [0], 2);
    expect(inputs).toHaveLength(3); // reset forgets handlers and buffer
  });
});

describe('online client', () => {
  it('connects, validates messages and measures ping', async () => {
    const fake = new FakeSocket();
    const client = new OnlineClient(() => fake as unknown as WebSocket);
    const seen: string[] = [];
    client.onMessage = (m) => seen.push(m.t);
    const connecting = client.connect('ws://example.invalid');
    fake.open();
    await connecting;
    expect(fake.sent.some((s) => s.includes('"ping"'))).toBe(true);
    fake.emit('{"t":"peer-left"}');
    fake.emit('not json');
    fake.emit('{"t":"room","code":"ABC123","side":0,"arena":"nope","players":[null,null]}');
    expect(seen).toEqual(['peer-left']);
    const ping = JSON.parse(fake.sent.find((s) => s.includes('"ping"'))!) as { at: number };
    fake.emit(JSON.stringify({ t: 'pong', at: ping.at }));
    expect(client.rtt).not.toBeNull();
    client.close();
  });
  it('reports a lost connection once', async () => {
    const fake = new FakeSocket();
    const client = new OnlineClient(() => fake as unknown as WebSocket);
    const onClose = vi.fn();
    client.onClose = onClose;
    const connecting = client.connect('ws://example.invalid');
    fake.open();
    await connecting;
    fake.onclose?.();
    fake.onerror?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    client.close();
  });
  it('an attempt that was given up does not cut off the next one', async () => {
    vi.useFakeTimers();
    try {
      const sockets: FakeSocket[] = [], client = new OnlineClient(() => { const s = new FakeSocket(); sockets.push(s); return s as unknown as WebSocket; });
      const onClose = vi.fn(); client.onClose = onClose;
      void client.connect('ws://example.invalid').catch(() => { });
      vi.advanceTimersByTime(3000);
      client.close();
      const second = client.connect('ws://example.invalid');
      sockets[1].open(); await second;
      vi.advanceTimersByTime(12_000);
      expect(sockets[1].readyState).toBe(1);
      expect(onClose).not.toHaveBeenCalled();
      client.close();
    } finally { vi.useRealTimers(); }
  });
});
