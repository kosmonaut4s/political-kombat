import { describe, expect, it } from 'vitest';
import { AiController } from '@/game/ai/AiController';
import { cloneState, createMatch, hashState, step } from '@/game/combat/sim';
import { parseMessage, REDUNDANCY } from '@/game/net/protocol';
import { MAX_ROLLBACK, Rollback } from '@/game/net/Rollback';
import { Rng } from '@/utils/random';
import { envOf } from './helpers';

const known = { fighters: ['merkel', 'scholz'], arenas: ['bundestag'] };

/** Two machines, a bad line in between. Returns both sessions and the number of compared checksums. */
function connect(frames: number, latency: number, jitter: number, loss: number, seed: number) {
  const env = envOf('merkel', 'lindner'), start = createMatch(env, 'fight'), r = new Rng(seed), peers = [new Rollback(start, env, 0), new Rollback(start, env, 1)] as const;
  const ai = [new AiController(env.def[0], 0.8, seed), new AiController(env.def[1], 0.8, seed + 1)], line: { at: number; to: 0 | 1; from: number; masks: number[] }[] = [];
  const sums = [new Map<number, number>(), new Map<number, number>()];
  let compared = 0, stalled = 0;
  for (let t = 0; peers.some((p) => p.frame < frames) && t < frames * 4; t++) {
    for (const i of [0, 1] as const) {
      const p = peers[i];
      for (const m of line.filter((x) => x.to === i && x.at <= t)) p.receive(m.from, m.masks);
      if (p.frame < frames && !p.advance(ai[i].next(p.state, i, env))) stalled++;
      if (!r.chance(loss)) line.push({ at: t + latency + r.int(jitter + 1), to: (1 - i) as 0 | 1, ...p.packet() });
      const f = p.confirmed - (p.confirmed % 10), h = p.checksum(f);
      if (h !== null) { sums[i].set(f, h); const other = sums[1 - i].get(f); if (other !== undefined) { compared++; expect(h, `Bild ${f}`).toBe(other); } }
    }
    for (let k = line.length - 1; k >= 0; k--) if (line[k].at <= t) line.splice(k, 1);
  }
  return { peers, env, start, compared, stalled };
}

describe('rollback', () => {
  it('snapshots restore a match exactly', () => {
    const env = envOf('habeck', 'gysi'), s = createMatch(env, 'fight'), ai = [new AiController(env.def[0], 0.7, 1), new AiController(env.def[1], 0.7, 2)], log: [number, number][] = [];
    let copy = cloneState(s);
    for (let i = 0; i < 1500; i++) { if (i === 700) copy = cloneState(s); const m: [number, number] = [ai[0].next(s, 0, env), ai[1].next(s, 1, env)]; if (i >= 700) log.push(m); step(s, m, env); }
    for (const m of log) step(copy, m, env);
    expect(hashState(copy)).toBe(hashState(s));
  });
  it.each([[2, 0, 0], [5, 3, 0.05], [7, 4, 0.2]])('both sides stay identical with %i frames latency, %i jitter and packet loss %f', (latency, jitter, loss) => {
    const { peers, compared } = connect(1800, latency, jitter, loss, 11 + latency);
    expect(compared).toBeGreaterThan(100);
    expect(peers[0].frame).toBe(1800);
    expect(peers[1].frame).toBe(1800);
    // the input delay of two frames hides a short line completely, a longer one has to be repaired
    if (latency > 2) expect(peers[0].rewinds).toBeGreaterThan(10); else expect(peers[0].rewinds).toBe(0);
  });
  it('waits instead of running away when the line is dead', () => {
    const env = envOf(), p = new Rollback(createMatch(env, 'fight'), env, 0);
    let n = 0;
    while (p.advance(0) && n < 100) n++;
    expect(p.frame - p.confirmed).toBe(MAX_ROLLBACK + 1);
  });
});

describe('protocol', () => {
  it('accepts valid messages', () => {
    expect(parseMessage('{"t":"input","from":4,"masks":[1,16],"ack":2}', known)).toEqual({ t: 'input', from: 4, masks: [1, 16], ack: 2 });
    // 4112 = LP|SKIP: skipping the intro is a legal input, not a bad message
    expect(parseMessage('{"t":"input","from":4,"masks":[4112],"ack":2}', known)).toEqual({ t: 'input', from: 4, masks: [4112], ack: 2 });
    expect(parseMessage('{"t":"hello","protocol":1,"build":"0.1.0","fighter":"merkel","outfit":1,"extra":true}', known)).toEqual({ t: 'hello', protocol: 1, build: '0.1.0', fighter: 'merkel', outfit: 1 });
  });
  it.each([
    'kein json', '[]', 'null', '{"t":"nope"}', '{"t":"input","from":-1,"masks":[1],"ack":0}', '{"t":"input","from":1,"masks":[8192],"ack":0}', '{"t":"input","from":1,"masks":["1"],"ack":0}',
    `{"t":"input","from":1,"masks":[${Array(REDUNDANCY + 1).fill(0)}],"ack":0}`, '{"t":"hello","protocol":1,"build":"0.1.0","fighter":"__proto__","outfit":0}', '{"t":"start","seed":1,"arena":"../x","side":0}', '{"t":"check","frame":1.5,"hash":1}', `"${'x'.repeat(600)}"`,
  ])('rejects %s', (raw) => { expect(parseMessage(raw, known)).toBeNull(); });
});
