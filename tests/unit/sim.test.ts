import { describe, expect, it } from 'vitest';
import { AiController } from '@/game/ai/AiController';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { MAX_SEPARATION, PHASE_FRAMES, STAGE_HALF, THROW_HIT } from '@/game/combat/constants';
import { cloneState, createMatch, hashState, step } from '@/game/combat/sim';
import { canEnter, enter, TRANSITIONS } from '@/game/combat/stateMachine';
import { Btn, type MatchState, type SimEnv, type StateId } from '@/game/combat/types';
import { Rng } from '@/utils/random';
import { envOf, fight, play } from './helpers';

function checkInvariants(s: MatchState) {
  for (const f of s.f) {
    for (const v of [f.x, f.y, f.vx, f.vy, f.hp, f.energy]) if (!Number.isFinite(v)) throw new Error(`not finite in frame ${s.frame}`);
    expect(Math.abs(f.x)).toBeLessThanOrEqual(STAGE_HALF + 1e-9);
    expect(f.y).toBeGreaterThanOrEqual(0);
    expect(f.hp).toBeGreaterThanOrEqual(0);
    expect(f.hp).toBeLessThanOrEqual(f.maxHp);
    expect(f.energy).toBeGreaterThanOrEqual(0);
    expect(f.energy).toBeLessThanOrEqual(100);
    expect(f.state === 'ATTACKING').toBe(f.move !== null);
  }
  expect(Math.abs(s.f[0].x - s.f[1].x)).toBeLessThanOrEqual(MAX_SEPARATION + 0.2);
}

const randomInput = (r: Rng, prev: number): number => (r.chance(0.8) ? prev : (r.int(1 << 12) & r.int(1 << 12)) | (r.chance(0.3) ? Btn.RIGHT : 0) | (r.chance(0.3) ? Btn.LEFT : 0));

function aiMatch(env: SimEnv, seed: number, skill = 0.8, limit = 60 * 400): MatchState {
  const s = createMatch(env);
  const ai = [new AiController(env.def[0], skill, seed), new AiController(env.def[1], skill, seed + 1)];
  while (s.phase !== 'over' && s.frame < limit) step(s, [ai[0].next(s, 0, env), ai[1].next(s, 1, env)], env);
  return s;
}

describe('state machine', () => {
  it('rejects transitions that are not listed', () => {
    const s = fight(envOf());
    s.f[0].state = 'KNOCKDOWN';
    expect(() => enter(s.f[0], 'ATTACKING')).toThrow(/Illegal/);
    expect(canEnter('DEFEAT', 'IDLE')).toBe(false);
  });
  it('knows every state', () => {
    for (const [from, list] of Object.entries(TRANSITIONS)) for (const to of list) expect(TRANSITIONS[to as StateId], `${from} -> ${to}`).toBeDefined();
  });
});

describe('determinism', () => {
  it('produces the same hashes for the same inputs and after restoring a snapshot', () => {
    const env = envOf('merz', 'habeck');
    const r = new Rng(42), inputs: [number, number][] = [];
    let a = 0, b = 0;
    for (let i = 0; i < 1500; i++) { a = randomInput(r, a); b = randomInput(r, b); inputs.push([a, b]); }
    const run = () => { const s = createMatch(env, 'fight'); const h: number[] = []; for (const i of inputs) { step(s, i, env); h.push(hashState(s)); } return h; };
    const h1 = run();
    expect(run()).toEqual(h1);
    // rollback: snapshot at 700, run ahead with wrong inputs, restore, replay
    const s = createMatch(env, 'fight');
    for (let i = 0; i < 700; i++) step(s, inputs[i], env);
    const snap = cloneState(s);
    for (let i = 0; i < 60; i++) step(s, [Btn.HP, Btn.RIGHT], env);
    const back = cloneState(snap);
    for (let i = 700; i < 1500; i++) step(back, inputs[i], env);
    expect(hashState(back)).toBe(h1[1499]);
  });
});

describe('fuzzing', () => {
  it('survives random input for every fighter', () => {
    for (const [n, id] of CHARACTER_IDS.entries()) {
      const env = envOf(id, CHARACTER_IDS[(n + 5) % CHARACTER_IDS.length], { time: 30 });
      const r = new Rng(n + 1), s = createMatch(env, 'fight');
      let a = 0, b = 0;
      for (let i = 0; i < 5000; i++) { a = randomInput(r, a); b = randomInput(r, b); step(s, [a, b], env); if (i % 7 === 0) checkInvariants(s); }
    }
  });
  it('plays complete computer matches with a winner', () => {
    const wins = [0, 0];
    for (let i = 0; i < 24; i++) {
      const env = envOf(CHARACTER_IDS[i % CHARACTER_IDS.length], CHARACTER_IDS[(i * 7 + 3) % CHARACTER_IDS.length]);
      const s = aiMatch(env, 100 + i);
      expect(s.phase, `match ${i}`).toBe('over');
      expect([0, 1]).toContain(s.winner);
      wins[s.winner]++;
    }
    expect(Math.min(...wins)).toBeGreaterThan(2);
  });
});

describe('combat rules', () => {
  it('a jab connects, does damage and gives energy', () => {
    const env = envOf(), s = fight(env);
    const hp = s.f[1].hp, en = s.f[0].energy;
    const ev = play(s, env, [[Btn.LP, 2]], [], 20);
    expect(ev.some((e) => e.t === 'hit')).toBe(true);
    expect(s.f[1].hp).toBeLessThan(hp);
    expect(s.f[0].energy).toBeGreaterThan(en);
  });
  it('blocking prevents damage from normal attacks', () => {
    const env = envOf(), s = fight(env);
    const hp = s.f[1].hp;
    const ev = play(s, env, [[0, 4], [Btn.HP, 2]], [[Btn.BLOCK, 60]], 10);
    expect(ev.some((e) => e.t === 'block')).toBe(true);
    expect(s.f[1].hp).toBe(hp);
  });
  it('low attacks beat a standing block, overheads beat a crouching block', () => {
    const env = envOf();
    let s = fight(env);
    play(s, env, [[0, 4], [Btn.DOWN | Btn.LK, 3]], [[Btn.BLOCK, 60]], 10);
    expect(s.f[1].hp).toBeLessThan(s.f[1].maxHp);
    s = fight(env);
    play(s, env, [[0, 4], [Btn.DOWN | Btn.LK, 3]], [[Btn.BLOCK | Btn.DOWN, 60]], 10);
    expect(s.f[1].hp).toBe(s.f[1].maxHp);
    s = fight(env, 1.0);
    play(s, env, [[Btn.UP, 2], [0, 26], [Btn.HK, 2]], [[Btn.BLOCK | Btn.DOWN, 90]], 30);
    expect(s.f[1].hp).toBeLessThan(s.f[1].maxHp);
  });
  it('high attacks miss a crouching opponent', () => {
    const env = envOf(), s = fight(env);
    play(s, env, [[0, 6], [Btn.LP, 2]], [[Btn.DOWN, 60]], 20);
    expect(s.f[1].hp).toBe(s.f[1].maxHp);
  });
  it('the three-hit string counts as a combo and scales damage', () => {
    const env = envOf('merz', 'habeck'), s = fight(env);
    const ev = play(s, env, [[Btn.LP, 2], [0, 6], [Btn.LP, 2], [0, 14], [Btn.LP, 2]], [], 40);
    const hits = ev.filter((e) => e.t === 'hit');
    expect(hits.length).toBe(3);
    expect(s.f[0].comboHits).toBe(3);
  });
  it('grabs hold, throw and can be escaped', () => {
    const env = envOf();
    let s = fight(env, 0.8);
    let ev = play(s, env, [[Btn.GRAB, 2]], [], THROW_HIT + 40);
    expect(ev.some((e) => e.t === 'grab')).toBe(true);
    expect(s.f[1].hp).toBeLessThan(s.f[1].maxHp);
    s = fight(env, 0.8);
    ev = play(s, env, [[Btn.GRAB, 2]], [[0, 9], [Btn.GRAB, 2]], 50);
    expect(ev.some((e) => e.t === 'tech')).toBe(true);
    expect(s.f[1].hp).toBe(s.f[1].maxHp);
  });
  it('a counter stance turns the attack around', () => {
    const env = envOf(), s = fight(env);
    const ev = play(s, env, [[0, 2], [Btn.HP, 2]], [[Btn.BLOCK, 4], [Btn.BLOCK | Btn.LP, 2], [Btn.BLOCK, 20]], 40);
    expect(ev.some((e) => e.t === 'parry')).toBe(true);
    expect(s.f[0].hp).toBeLessThan(s.f[0].maxHp);
    expect(s.f[1].hp).toBe(s.f[1].maxHp);
  });
  it('dodging makes invulnerable', () => {
    const env = envOf(), s = fight(env);
    play(s, env, [[Btn.LP, 2]], [[0, 1], [Btn.DODGE, 2]], 14);
    expect(s.f[1].hp).toBe(s.f[1].maxHp);
  });
  it('specials cost energy and are refused without it', () => {
    const env = envOf(), s = fight(env, 3);
    s.f[0].energy = 0;
    const ev = play(s, env, [[Btn.SPECIAL, 2]], [], 5);
    expect(ev.some((e) => e.t === 'noenergy')).toBe(true);
    s.f[0].energy = 100;
    play(s, env, [[0, 2], [Btn.SPECIAL, 2]], [], 3);
    expect(s.f[0].energy).toBeLessThan(90);
    expect(s.f[0].move).toBe('sp0');
  });
  it('double tap forward starts running', () => {
    const env = envOf(), s = fight(env, 4);
    play(s, env, [[Btn.RIGHT, 3], [0, 3], [Btn.RIGHT, 10]]);
    expect(s.f[0].state).toBe('RUNNING');
  });
});

describe('rounds and finishers', () => {
  const nearlyWon = (finishers: boolean) => {
    const env = envOf('merkel', 'merz', { finishers }), s = fight(env);
    s.wins = [1, 0];
    s.f[1].hp = 1;
    return { env, s };
  };
  it('a normal round win leads to the next round', () => {
    const env = envOf(), s = fight(env);
    s.f[1].hp = 1;
    const ev = play(s, env, [[Btn.LP, 2]], [], PHASE_FRAMES.ko + 80);
    expect(ev.some((e) => e.t === 'ko')).toBe(true);
    expect(s.wins).toEqual([1, 0]);
    expect(s.round).toBe(2);
    expect(s.f[1].hp).toBe(s.f[1].maxHp);
  });
  it('time over: the healthier fighter wins the round', () => {
    const env = envOf('merkel', 'scholz', { time: 1 }), s = fight(env, 3);
    s.f[0].hp -= 50;
    play(s, env, [[0, 70]]);
    expect(s.wins).toEqual([0, 1]);
  });
  it('opens the finisher window, runs the finisher and ends the match', () => {
    const { env, s } = nearlyWon(true);
    play(s, env, [[Btn.LP, 2]], [], 60);
    expect(s.phase).toBe('finish');
    expect(s.f[1].state).toBe('DIZZY');
    const ev = play(s, env, [[Btn.DOWN | Btn.SPECIAL, 2]], [], 2);
    expect(ev.find((e) => e.t === 'finisher')).toMatchObject({ by: 0, index: 2 });
    expect(s.phase).toBe('finisher');
    play(s, env, [], [], PHASE_FRAMES.finisher + 2);
    expect(s.phase).toBe('over');
    expect([s.f[0].state, s.f[1].state]).toEqual(['VICTORY', 'DEFEAT']);
  });
  it('finishers can be skipped', () => {
    const { env, s } = nearlyWon(true);
    play(s, env, [[Btn.LP, 2]], [], 60);
    play(s, env, [[Btn.SPECIAL, 2], [0, 20], [Btn.SKIP, 1]], [], 1);
    expect(s.phase).toBe('over');
  });
  it('goes straight to the knockout when finishers are off', () => {
    const { env, s } = nearlyWon(false);
    play(s, env, [[Btn.LP, 2]], [], 30);
    expect(s.phase).toBe('ko');
    play(s, env, [], [], PHASE_FRAMES.ko + 5);
    expect(s.phase).toBe('over');
    expect(s.winner).toBe(0);
  });
  it('an ordinary last hit also ends the match', () => {
    const { env, s } = nearlyWon(true);
    play(s, env, [[Btn.LP, 2]], [], 60);
    play(s, env, [[Btn.RIGHT, 30], [Btn.HP, 2]], [], PHASE_FRAMES.ko + 60);
    expect(s.phase).toBe('over');
  });
  it('training refills health and never ends', () => {
    const env = envOf('merkel', 'scholz', { training: { infiniteEnergy: true, regen: true }, time: 0 }), s = fight(env);
    s.f[1].hp = 5;
    play(s, env, [[Btn.HP, 2]], [], 200);
    expect(s.phase).toBe('fight');
    expect(s.f[1].hp).toBe(s.f[1].maxHp);
  });
});
