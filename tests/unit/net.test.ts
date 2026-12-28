import { describe, expect, it } from 'vitest';
import { AiController } from '@/game/ai/AiController';
import { cloneState, createMatch, hashState, step } from '@/game/combat/sim';
import { Btn, type SimEvent } from '@/game/combat/types';
import { parseMessage, REDUNDANCY } from '@/game/net/protocol';
import { Ledger } from '@/game/net/Ledger';
import { MAX_ROLLBACK, RING, Rollback } from '@/game/net/Rollback';
import { buildWord, rulesStamp } from '@/game/net/stamp';
import { Rng } from '@/utils/random';
import { envOf, fight } from './helpers';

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

describe('what is told about a past that can change', () => {
  /** Both stand in front of each other, side 1 has one point of health left, and side 0 strikes while nothing is heard of the other one. */
  function lastBlow() {
    const env = envOf(), s = fight(env); s.f[1].hp = 1; s.wins = [1, 0];
    const rb = new Rollback(s, env, 0), ledger = new Ledger(), told: SimEvent[] = [], ask = () => { const { news, sure } = ledger.read(rb); told.push(...news); return sure; };
    for (let f = 0; f < 11; f++) { rb.advance(f === 0 ? Btn.LP : 0); ask(); }
    return { rb, told, ask };
  }
  const kinds = (told: SimEvent[]) => told.map((e) => (e.t === 'phase' ? e.phase : e.t));
  it('a defeat that is only guessed is kept back until it is certain', () => {
    const { rb, told, ask } = lastBlow();
    expect(rb.state.phase, 'the guess: the blow has landed').toBe('finish');
    expect(kinds(told)).toContain('hit');
    expect(kinds(told)).not.toContain('ko'); expect(kinds(told)).not.toContain('finish');
    rb.receive(2, Array<number>(10).fill(0)); rb.advance(0); ask();
    expect(kinds(told).filter((k) => k === 'ko' || k === 'finish')).toEqual(['ko', 'finish']);
  });
  it('and never told when the other side has blocked after all', () => {
    const { rb, told, ask } = lastBlow();
    rb.receive(2, Array<number>(10).fill(Btn.BLOCK)); rb.advance(0); const sure = ask();
    expect(rb.state.phase).toBe('fight');
    expect(kinds(told)).toContain('block');
    expect(kinds(told)).not.toContain('ko');
    expect(sure.flatMap((q) => kinds(q.events))).not.toContain('hit');
  });
  it('which finisher it is, is only told once the direction is known that chooses it', () => {
    const env = envOf('merkel', 'trump'), wrong: string[] = []; let cases = 0;
    const start = () => { const s = fight(env); s.wins = [0, 1]; s.f[0].hp = 1; return s; };
    // the winner jumps, asks for the finisher before the feet are back on the ground, and shows which one a moment later
    for (const dir of [Btn.DOWN, Btn.LEFT]) for (const after of [1, 3]) for (let k = 90; k < 108; k++) {
      const keys = (f: number) => (f >= 3 && f < 6 ? Btn.LP : 0) | (f >= 60 && f < 63 ? Btn.UP : 0) | (f >= k && f < k + 6 ? Btn.SPECIAL : 0) | (f >= k + after && f < k + after + 12 ? dir : 0);
      const real = start(), rb = new Rollback(start(), env, 0), ledger = new Ledger(), told: number[] = [], shown: string[] = []; let truth = -1;
      for (let f = 0; f < 200; f++) {
        step(real, [0, keys(f)], env); for (const e of real.events) if (e.t === 'finisher') truth = e.index;
        const last = f - 4, from = Math.max(0, last - REDUNDANCY + 1); if (last >= 0) rb.receive(from, Array.from({ length: last - from + 1 }, (_, i) => keys(from + i)));
        rb.advance(0); for (const e of ledger.read(rb).news) if (e.t === 'finisher') told.push(e.index); else if (e.t === 'phase') shown.push(e.phase);
      }
      if (truth < 0) continue;
      cases++;
      if (told.length !== 1 || told[0] !== truth || shown.filter((p) => p === 'finisher').length !== 1) wrong.push(`${k}+${after}: ${told.join('/')} statt ${truth}`);
    }
    expect(cases).toBeGreaterThan(30);
    expect(wrong).toEqual([]);
  });
  it("one's own finisher begins in the very picture in which it is asked for, however late the line is", () => {
    const env = envOf('merkel', 'trump'), late: string[] = [];
    for (const lag of [2, 5, 9]) for (const [index, dir] of [0, Btn.LEFT, Btn.DOWN].entries()) {
      const s = fight(env); s.wins = [1, 0]; s.f[1].hp = 1;
      const rb = new Rollback(s, env, 0), ledger = new Ledger(), told: string[] = [];
      // whoever has lost hammers on all the buttons; that changes nothing any more
      const theirs = (f: number) => (f < 60 ? 0 : f % 3 ? Btn.SPECIAL | Btn.RIGHT : Btn.HP | Btn.UP);
      for (let f = 0; f < 200; f++) {
        const last = f - lag, from = Math.max(0, last - REDUNDANCY + 1); if (last >= 0) rb.receive(from, Array.from({ length: last - from + 1 }, (_, i) => theirs(from + i)));
        rb.advance((f >= 3 && f < 6 ? Btn.LP : 0) | (f >= 110 && f < 116 ? Btn.SPECIAL | dir : 0));
        const now = rb.state.events.find((e) => e.t === 'finisher'); if (now) told.push(`soll ${f}/${index}`);
        for (const e of ledger.read(rb).news) if (e.t === 'finisher') told.push(`ist ${f}/${e.index}`); else if (e.t === 'phase' && e.phase === 'finisher') told.push(`Phase ${f}`);
      }
      const at = told[0]?.match(/\d+/)?.[0];
      if (told.join() !== `soll ${at}/${index},ist ${at}/${index},Phase ${at}`) late.push(`${lag} Bilder: ${told.join(', ') || 'nichts'}`);
    }
    expect(late).toEqual([]);
  });
  it('nothing is told twice when a correction only moves it', () => {
    const env = envOf(), rb = new Rollback(fight(env), env, 0), ledger = new Ledger(), told: SimEvent[] = [];
    for (let f = 0; f < 60; f++) {
      if (f > 8) rb.receive(f - 7, [f % 9 < 4 ? Btn.LEFT : 0]);
      rb.advance(f === 3 ? Btn.LP : 0); told.push(...ledger.read(rb).news);
    }
    expect(rb.rewinds).toBeGreaterThan(5);
    expect(told.filter((e) => e.t === 'move')).toHaveLength(1);
    expect(told.filter((e) => e.t === 'whiff' || e.t === 'hit').length).toBeLessThanOrEqual(2);
  });
});

describe('the end of a match', () => {
  it('is reached alone when the other side is no longer heard', () => {
    const { peers } = connect(200, 2, 0, 0, 5), rb = peers[0];
    rb.alone();
    for (let i = 0; i < RING * 3; i++) expect(rb.advance(0)).toBe(true);
    const at = rb.state.frame;
    rb.receive(rb.frame - 5, [Btn.HP, Btn.HP, Btn.HP]);
    expect(rb.state.frame).toBe(at);
    expect(rb.checksum(rb.confirmed), 'no comparison with somebody who is gone').toBeNull();
  });
  it('nobody has to be waited for once it is over', () => {
    const env = envOf(), s = createMatch(env, 'over'), rb = new Rollback(s, env, 1);
    rb.receive(0, [0, 0, 0]);
    expect(rb.solo).toBe(true);
    for (let i = 0; i < 100; i++) expect(rb.advance(0)).toBe(true);
  });
  it('a straggler of the match before does not count as the other side being there', () => {
    const env = envOf(), rb = new Rollback(createMatch(env, 'intro'), env, 0);
    rb.receive(5400, [0, 0, 0], 5400);
    expect(rb.met).toBe(false);
    rb.receive(0, [0, 0], 1);
    expect(rb.met).toBe(true);
  });
});

describe('versions', () => {
  it('the fingerprint of the rules is a word the server takes', () => {
    expect(rulesStamp()).toBe(rulesStamp());
    expect(buildWord('0.8.0')).toMatch(/^0\.8\.0-[0-9a-f]{8}$/);
    expect(buildWord('10.20.30-beta.12345678').length).toBeLessThanOrEqual(24);
    expect(buildWord('10.20.30-beta.12345678').slice(-9)).toBe(buildWord('0.8.0').slice(-9));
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
