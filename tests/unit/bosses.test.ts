import { beforeEach, describe, expect, it } from 'vitest';
import { BOSS_IDS, CHARACTER_IDS } from '@/game/characters/roster';
import { BOSS_HP, ENERGY_MAX, FURY_AT, FURY_FRAMES, MAX_SEPARATION } from '@/game/combat/constants';
import { createMatch, step } from '@/game/combat/sim';
import { Btn, type MatchState, type SimEnv, type SimEvent } from '@/game/combat/types';
import { ARCADE_STAGES, arcadeStages } from '@/game/modes/arcade';
import { simulateMatch } from '@/game/modes/simulate';
import { STORY } from '@/game/modes/story';
import { BOSS_EVERY, survivalFight } from '@/game/modes/survival';
import { createTournament } from '@/game/modes/tournament';
import { useRun } from '@/store/run';
import { envOf, fight, play } from './helpers';

const boss = (id = 'putin') => envOf('merkel', id, { boss: [false, true] });
const has = (ev: SimEvent[], t: SimEvent['t']) => ev.filter((e) => e.t === t).length;
/** Boss on the right, one hit away from the fury. */
function angry(env: SimEnv, gap = 0.9): MatchState {
  const s = fight(env, gap);
  s.f[1].hp = Math.floor(s.f[1].maxHp * FURY_AT) + 1;
  return s;
}

describe('boss rule', () => {
  it('gives more health to the boss only, in every round', () => {
    const env = boss(), s = fight(env), plain = env.def[1].stats.maxHp;
    expect(s.f.map((f) => f.maxHp)).toEqual([env.def[0].stats.maxHp, Math.round(plain * BOSS_HP)]);
    expect(createMatch(envOf('merkel', 'putin')).f[1]).toMatchObject({ maxHp: plain, fury: 0 });
    s.f[0].hp = 1;
    play(s, env, [], [[Btn.LP, 2]], 260);
    expect(s.round).toBe(2);
    expect(s.f[1]).toMatchObject({ maxHp: Math.round(plain * BOSS_HP), fury: -1 });
  });
  it('the fury comes once per round, breaks the combo and fills the energy', () => {
    const env = boss(), s = angry(env);
    const ev = play(s, env, [[Btn.LP, 2], [0, 6], [Btn.LP, 2], [0, 14], [Btn.LP, 2]], [], 20);
    expect(has(ev, 'fury')).toBe(1);
    expect(has(ev, 'hit')).toBe(1);
    expect(s.f[1]).toMatchObject({ state: 'ATTACKING', move: 'fury', energy: ENERGY_MAX });
    const later = play(s, env, [], [], FURY_FRAMES + 60);
    expect(has(later, 'shock')).toBe(1);
    expect(s.f[1].fury).toBe(0);
    s.f[1].hp = 5;
    expect(has(play(s, env, [], [], 60), 'fury')).toBe(0);
  });
  it('waits until the boss stands on the ground', () => {
    const env = boss(), s = angry(env, 3);
    play(s, env, [], [[Btn.UP, 2]], 8);
    expect(s.f[1].y).toBeGreaterThan(0);
    s.f[1].hp = 100;
    expect(has(play(s, env, [], [], 4), 'fury')).toBe(0);
    expect(has(play(s, env, [], [], 60), 'fury')).toBe(1);
  });
  it('the shock wave can be blocked, jumped over and outrun', () => {
    const env = boss();
    const answer = (input: [number, number][], gap = 1.6) => {
      const s = angry(env, gap);
      s.f[1].hp--;
      const ev = play(s, env, input, [], 120);
      expect(has(ev, 'shock')).toBe(1);
      return s.f[0].maxHp - s.f[0].hp;
    };
    expect(answer([])).toBeGreaterThan(30);
    expect(answer([[0, 20], [Btn.BLOCK, 60]])).toBeLessThan(20);
    expect(answer([[0, 32], [Btn.UP, 3]])).toBe(0);
    expect(answer([], MAX_SEPARATION - 0.2)).toBe(0);
  });
  it('is repeatable and lets a boss win more often, but not always', () => {
    expect(simulateMatch('merz', 'trump', 0.6, 5, 2, 0.6, true)).toEqual(simulateMatch('merz', 'trump', 0.6, 5, 2, 0.6, true));
    let won = 0;
    const rivals = CHARACTER_IDS.filter((id) => !BOSS_IDS.includes(id)), n = rivals.length * BOSS_IDS.length * 2;
    for (let i = 0; i < n; i++) won += simulateMatch(rivals[i % rivals.length], BOSS_IDS[Math.floor(i / rivals.length) % BOSS_IDS.length], 0.7, 300 + i * 7, 2, 0.7, true).winner;
    expect(won / n).toBeGreaterThan(0.6);
    expect(won / n).toBeLessThan(0.97);
  });
  it('never touches a match without bosses', () => {
    const env = envOf('merz', 'trump'), s = angry(env);
    s.f[1].hp = 10;
    const ev: SimEvent[] = [];
    for (let i = 0; i < 200; i++) { step(s, [0, 0], env); ev.push(...s.events); }
    expect(has(ev, 'fury')).toBe(0);
  });
});

describe('where bosses appear', () => {
  beforeEach(() => { useRun.setState({ run: null, fight: null }); useRun.getState().pick(0, { id: 'habeck', outfit: 0 }); });
  it.each(CHARACTER_IDS)('%s meets the bosses at the end of the arcade ladder', (id) => {
    const s = arcadeStages(id, 0.5, 11).map((x) => x.opponent), others = BOSS_IDS.filter((b) => b !== id);
    expect(s.slice(ARCADE_STAGES - others.length).sort()).toEqual([...others].sort());
    expect(s.slice(0, ARCADE_STAGES - others.length).some((x) => BOSS_IDS.includes(x))).toBe(false);
  });
  it('every fifth survival opponent is a boss', () => {
    const list = Array.from({ length: BOSS_EVERY * 4 }, (_, i) => survivalFight('merz', 0.5, 77, i).opponent);
    list.forEach((id, i) => expect(BOSS_IDS.includes(id), `Kampf ${i + 1}`).toBe(i % BOSS_EVERY === BOSS_EVERY - 1));
    // nobody meets the same opponent twice in a row
    for (let i = 1; i < list.length; i++) expect(list[i]).not.toBe(list[i - 1]);
  });
  it('the cup is played without bosses', () => {
    for (let seed = 1; seed < 12; seed++) expect(createTournament('weidel', 0.5, seed).rounds.flat().flatMap((m) => [m.a, m.b]).some((id) => BOSS_IDS.includes(id))).toBe(false);
  });
  it('the story ends with all of them', () => {
    expect(STORY.slice(-3).map((c) => c.opponent).sort()).toEqual([...BOSS_IDS].sort());
  });
  it('only a boss played by the computer gets the rule', () => {
    const start = (mode: 'versus' | 'duel' | 'training', id: string) => { useRun.getState().setMode(mode); useRun.getState().pick(1, { id, outfit: 0 }); useRun.getState().begin(); return useRun.getState().fight!.rules.boss; };
    expect(start('versus', 'trump')).toEqual([false, true]);
    expect(start('versus', 'merz')).toBeUndefined();
    expect(start('duel', 'trump')).toBeUndefined();
    expect(start('training', 'trump')).toBeUndefined();
  });
});
