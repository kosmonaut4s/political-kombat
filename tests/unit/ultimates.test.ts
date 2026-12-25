import { describe, expect, it } from 'vitest';
import { AiController } from '@/game/ai/AiController';
import { timing } from '@/game/animation/Animator';
import { attackClip } from '@/game/animation/clips';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { ULTIMATES } from '@/game/characters/ultimates';
import { moveLength } from '@/game/combat/baseMoves';
import { ULT_AFTER, ULT_COST } from '@/game/combat/constants';
import { cloneState, hashState, step } from '@/game/combat/sim';
import { Btn, type MatchState, type SimEnv, type SimEvent } from '@/game/combat/types';
import { lookOf } from '@/game/effects/skills/looks';
import { WORLD_MOVES } from '@/game/effects/world/moves';
import { Rng } from '@/utils/random';
import { envOf, fight, play } from './helpers';

const UL = Btn.BLOCK | Btn.SPECIAL;
/** Fight in which both have a full energy bar. */
const ready = (env: SimEnv, gap = 1.6): MatchState => { const s = fight(env, gap); s.f[0].energy = s.f[1].energy = ULT_COST; return s; };
const count = (ev: SimEvent[], t: SimEvent['t'], by?: 0 | 1) => ev.filter((e) => e.t === t && (by === undefined || ('by' in e && e.by === by) || ('who' in e && e.who === by))).length;
const LONG = 260;

describe('every ultimate', () => {
  it.each(CHARACTER_IDS)('%s: own move with a body, an effect and a price', (id) => {
    const env = envOf(id, 'merz'), m = env.def[0].moves.ult, u = ULTIMATES[id];
    expect(m.name).toBe(u.name); expect(m.info).toBeTruthy(); expect(m.cost).toBe(ULT_COST);
    const look = lookOf(m)!;
    expect(look.world?.id).toBe(u.move); expect(WORLD_MOVES[u.move].ultimate).toBe(true);
    expect(() => attackClip(m.anim, 'guard', timing(m))).not.toThrow();
    // the blow comes when the preparation of the effect is over, and there is time to answer it
    expect(Math.abs(m.startup / 60 - WORLD_MOVES[u.move].start)).toBeLessThan(0.02);
    expect(m.startup - m.flash!).toBe(ULT_AFTER);
  });
  it.each(CHARACTER_IDS)('%s: from both sides four blows, and the last one throws the opponent out', (id) => {
    for (const who of [0, 1] as const) {
      const env = who ? envOf('merz', id) : envOf(id, 'merz'), s = ready(env), foe = s.f[who ? 0 : 1], press: [number, number][] = [[0, 2], [UL, 3]];
      const ev = play(s, env, who ? [] : press, who ? press : [], LONG);
      expect(count(ev, 'ultimate', who)).toBe(1);
      expect(count(ev, 'hit', who), `side ${who}`).toBe(4);
      const lost = foe.maxHp - foe.hp;
      expect(lost).toBeGreaterThan(130); expect(lost).toBeLessThan(300);
      expect(s.f[who].hp).toBe(s.f[who].maxHp);
    }
  });
});

describe('rules of the ultimates', () => {
  it('need the whole energy bar and use it up', () => {
    const env = envOf('merz', 'habeck'), s = ready(env);
    s.f[0].energy = 90;
    let ev = play(s, env, [[UL, 3]], [], 5);
    expect(count(ev, 'noenergy', 0)).toBe(1); expect(count(ev, 'ultimate')).toBe(0); expect(s.f[0].energy).toBeGreaterThan(89);
    s.f[0].energy = ULT_COST;
    ev = play(s, env, [[0, 3], [UL, 3]], [], 2);
    expect(count(ev, 'ultimate', 0)).toBe(1); expect(s.f[0].energy).toBeLessThan(5);
  });
  it('the buttons need not come in the same picture, and special alone stays a special', () => {
    const env = envOf('merz', 'habeck');
    for (const keys of [[[Btn.BLOCK, 4], [UL, 2]], [[Btn.SPECIAL | Btn.DODGE, 1], [UL, 2]]] as [number, number][][]) {
      const s = ready(env), ev = play(s, env, keys, [], 1);
      // the second pair begins with a dodge, so the wish waits in the buffer until it is over or runs out
      if (keys[0][0] === Btn.BLOCK) expect(count(ev, 'ultimate', 0)).toBe(1); else expect(s.f[0].great).toBe(true);
    }
    const s = ready(env, 3), ev = play(s, env, [[Btn.SPECIAL, 3]], [], 3);
    expect(count(ev, 'ultimate')).toBe(0); expect(s.f[0].move).toBe('sp0');
  });
  it('everybody else and the clock wait while one is prepared', () => {
    const env = envOf('merkel', 'merz'), s = ready(env, 3), m = env.def[0].moves.ult;
    play(s, env, [[UL, 1]], [[Btn.LEFT, 12]]);
    expect(s.flash).toBeGreaterThan(0);
    const { timer } = s, { x, sf, state } = s.f[1];
    for (let i = s.flash; i > 0; i--) step(s, [0, Btn.LEFT], env);
    expect(s.flash).toBe(0); expect(s.timer).toBe(timer); expect([s.f[1].x, s.f[1].sf, s.f[1].state]).toEqual([x, sf, state]);
    expect(m.startup - s.f[0].mf).toBeLessThanOrEqual(ULT_AFTER);
    step(s, [0, Btn.LEFT], env); expect(s.f[1].x).toBeLessThan(x);
  });
  it('only one at a time: the other one keeps the energy', () => {
    const env = envOf('merkel', 'merz'), s = ready(env, 3), ev = play(s, env, [[UL, 2]], [[UL, 2]], 40);
    expect(count(ev, 'ultimate')).toBe(1); expect(s.f[1].energy).toBe(ULT_COST);
  });
  it('one that meets nobody is over at once', () => {
    const env = envOf('merz', 'habeck'), m = env.def[0].moves.ult, s = ready(env, 4.6);
    let n = 0;
    step(s, [UL, 0], env);
    while (s.f[0].state === 'ATTACKING' && n < 300) { step(s, [0, Btn.RIGHT], env); n++; }
    expect(s.f[1].hp).toBe(s.f[1].maxHp); expect(n).toBeLessThan(m.startup + 4 + m.recovery + 4);
  });
  it('can be blocked, which only costs a little', () => {
    const env = envOf('merz', 'habeck'), s = ready(env), ev = play(s, env, [[UL, 3]], [[0, 20], [Btn.BLOCK, LONG]]);
    expect(count(ev, 'block', 0)).toBe(4); expect(count(ev, 'hit')).toBe(0);
    const lost = s.f[1].maxHp - s.f[1].hp;
    expect(lost).toBeGreaterThan(0); expect(lost).toBeLessThan(45);
  });
  it('can be dodged by whoever moves in the last moment', () => {
    for (const id of ['merz', 'weidel', 'soeder', 'habeck']) {
      const env = envOf(id, 'lindner'), s = ready(env), { startup } = env.def[0].moves.ult;
      play(s, env, [[UL, 3]], [[0, startup - 8], [Btn.DODGE, 3]], LONG);
      expect(s.f[1].hp, id).toBe(s.f[1].maxHp);
    }
  });
  it('cannot be turned around by a counter', () => {
    const env = envOf('merz', 'habeck'), s = ready(env), { startup } = env.def[0].moves.ult;
    const ev = play(s, env, [[UL, 3]], [[0, startup - 10], [Btn.BLOCK, 1], [Btn.BLOCK | Btn.LP, 2], [Btn.BLOCK, 30]], LONG);
    expect(count(ev, 'parry')).toBe(0); expect(s.f[0].hp).toBe(s.f[0].maxHp);
  });
  it('goes through armour', () => {
    // the hammer of Merz has armour while it is lifted
    const env = envOf('merkel', 'merz'), s = ready(env, 1.4), { startup } = env.def[0].moves.ult;
    const ev = play(s, env, [[UL, 3]], [[0, startup - 6], [Btn.DOWN | Btn.SPECIAL, 3]], LONG);
    expect(env.def[1].moves.sp2.armor).toBeTruthy(); expect(count(ev, 'special', 1)).toBe(1); expect(count(ev, 'armor')).toBe(0); expect(count(ev, 'hit', 0)).toBeGreaterThan(2);
  });
  it('nobody goes down before the last blow', () => {
    const env = envOf('merkel', 'merz', { roundsToWin: 1, finishers: false }), s = ready(env);
    s.f[1].hp = 20;
    let hits = 0, ko = -1;
    step(s, [UL, 0], env);
    for (let i = 0; i < 400 && ko < 0; i++) { step(s, [0, 0], env); for (const e of s.events) { if (e.t === 'hit') hits++; if (e.t === 'phase' && e.phase === 'ko') ko = hits; } }
    expect(ko).toBe(4); expect(s.f[1].hp).toBe(0);
  });
  it('is certain after a heavy blow that has just landed, for everybody', () => {
    for (const id of CHARACTER_IDS) {
      const env = envOf(id, 'merz'), s = ready(env, 0.9), ev = play(s, env, [[0, 2], [Btn.HP, 2], [0, 10], [UL, 3]], [[0, 2], [0, 20], [Btn.BLOCK, LONG]], 60);
      expect(count(ev, 'ultimate', 0), id).toBe(1); expect(count(ev, 'block'), id).toBe(0); expect(count(ev, 'hit', 0), id).toBe(5);
    }
  });
  it('the dome of article 1 protects afterwards', () => {
    const env = envOf('habeck', 'merz'), s = ready(env, 1.4);
    play(s, env, [[UL, 3]], [], 120);
    expect(s.f[0].buffDef).toBeGreaterThan(200);
  });
});

describe('ultimates in long fights', () => {
  const wild = (r: Rng, prev: number): number => (r.chance(0.8) ? prev : r.chance(0.25) ? UL : (r.int(1 << 12) & r.int(1 << 12)) | (r.chance(0.3) ? Btn.RIGHT : 0) | (r.chance(0.3) ? Btn.LEFT : 0));
  it('random buttons with a bar that is always full break nothing and repeat exactly', () => {
    for (const [n, id] of CHARACTER_IDS.entries()) {
      const env = envOf(id, CHARACTER_IDS[(n + 4) % CHARACTER_IDS.length]), s = fight(env, 1.4), r = new Rng(77 + n);
      let a = 0, b = 0, twin: MatchState | null = null, great = 0;
      for (let i = 0; i < 1500; i++) {
        s.f[0].energy = s.f[1].energy = ULT_COST; if (twin) twin.f[0].energy = twin.f[1].energy = ULT_COST;
        a = wild(r, a); b = wild(r, b);
        step(s, [a, b], env); if (twin) step(twin, [a, b], env);
        great += count(s.events, 'ultimate');
        for (const f of s.f) if (!Number.isFinite(f.x + f.y + f.hp + f.energy) || f.hp < 0) throw new Error(`${id} broken in frame ${s.frame}`);
        if (i === 700) twin = cloneState(s);
      }
      expect(hashState(twin!), id).toBe(hashState(s)); expect(great, id).toBeGreaterThan(1);
    }
  });
  it('the computer uses them', () => {
    let used = 0;
    for (let k = 0; k < 14; k++) {
      const env = envOf(CHARACTER_IDS[k], CHARACTER_IDS[(k + 6) % 15]), s = fight(env, 2.4), ai = [new AiController(env.def[0], 0.9, k), new AiController(env.def[1], 0.9, k + 50)];
      for (let i = 0; i < 60 * 70 && s.phase === 'fight'; i++) { step(s, [ai[0].next(s, 0, env), ai[1].next(s, 1, env)], env); used += count(s.events, 'ultimate'); }
    }
    expect(used).toBeGreaterThan(5);
  });
  it('a strong computer blocks or dodges one that comes out of the blue, a weak one rarely does', () => {
    const answers = (skill: number) => {
      let n = 0;
      for (let k = 0; k < 30; k++) {
        const env = envOf(CHARACTER_IDS[k % 15], CHARACTER_IDS[(k + 6) % 15]), s = fight(env, 1.4), ai = new AiController(env.def[1], skill, k);
        s.f[0].energy = ULT_COST; s.f[1].energy = 0;
        let got = false, came = false;
        for (let i = 0; i < 170; i++) {
          step(s, [i ? 0 : UL, ai.next(s, 1, env)], env);
          for (const e of s.events) { if (e.t === 'ultimate') came = true; if ((e.t === 'block' && e.move === 'ult') || (e.t === 'dodge' && s.f[0].move === 'ult')) got = true; }
        }
        expect(came).toBe(true); if (got) n++;
      }
      return n;
    };
    expect(answers(0.95)).toBeGreaterThan(18); expect(answers(0.05)).toBeLessThan(12);
  });
  it('the names say what they are, and nobody has two moves of the same name', () => {
    for (const id of CHARACTER_IDS) {
      const c = getCharacter(id), names = [...c.specials.map((m) => m.name), ...c.finishers.map((f) => f.name), ULTIMATES[id].name];
      expect(new Set(names).size, `${id}: ${names.join(', ')}`).toBe(names.length);
      expect(moveLength(envOf(id).def[0].moves.ult)).toBeLessThan(180);
    }
  });
});
