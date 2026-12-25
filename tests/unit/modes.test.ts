import { beforeEach, describe, expect, it } from 'vitest';
import { ARENAS } from '@/game/arenas';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { ARCADE_STAGES, arcadeStages } from '@/game/modes/arcade';
import { simulateMatch } from '@/game/modes/simulate';
import { survivalFight, survivalHealth } from '@/game/modes/survival';
import { advanceTournament, createTournament, isChampion, opponentOf } from '@/game/modes/tournament';
import { fightFor, useRun } from '@/store/run';

describe('arcade', () => {
  it.each(CHARACTER_IDS)('%s meets eight different opponents of rising strength', (id) => {
    const s = arcadeStages(id, 0.5, 42);
    expect(s).toHaveLength(ARCADE_STAGES);
    expect(new Set(s.map((x) => x.opponent)).size).toBe(ARCADE_STAGES);
    expect(s.map((x) => x.opponent)).not.toContain(id);
    for (let i = 1; i < s.length; i++) { expect(s[i].skill).toBeGreaterThan(s[i - 1].skill); expect(s[i].arena).not.toBe(s[i - 1].arena); }
  });
});

describe('tournament', () => {
  it('leads through three rounds to the title', () => {
    let t = createTournament('gysi', 0.5, 7);
    const met = new Set<string>();
    for (let i = 0; i < 3; i++) { expect(t.round).toBe(i); const o = opponentOf(t); expect(o).not.toBe('gysi'); expect(met.has(o)).toBe(false); met.add(o); t = advanceTournament(t, true, [2, 1]); }
    expect(isChampion(t)).toBe(true);
    expect(t.rounds.map((r) => r.length)).toEqual([4, 2, 1]);
    expect(t.rounds.flat().every((x) => x.winner && x.score && Math.max(...x.score) === 2)).toBe(true);
  });
  it('ends with a defeat', () => {
    const t = advanceTournament(createTournament('merz', 0.5, 9), false, [0, 2]);
    expect(t.out).toBe(true);
    expect(isChampion(t)).toBe(false);
  });
});

describe('survival', () => {
  it('gets harder and gives back some health', () => {
    const skill = [0, 5, 10].map((i) => survivalFight('scholz', 0.5, 3, i).skill);
    expect(skill[1]).toBeGreaterThan(skill[0]);
    expect(skill[2]).toBeGreaterThan(skill[1]);
    expect(survivalFight('scholz', 0.5, 3, 200).skill).toBe(1);
    expect(survivalHealth(0.5)).toBeCloseTo(0.7);
    expect(survivalHealth(0.95)).toBe(1);
  });
});

describe('running mode', () => {
  beforeEach(() => { useRun.setState({ run: null, fight: null }); useRun.getState().pick(0, { id: 'habeck', outfit: 1 }); });
  it('arcade moves on after a win and repeats after a defeat', () => {
    useRun.getState().setMode('arcade');
    useRun.getState().begin();
    const first = useRun.getState().fight!.players[1].id;
    useRun.getState().finish(false, [1, 2], 0);
    useRun.getState().next();
    expect(useRun.getState().fight!.players[1].id).toBe(first);
    useRun.getState().finish(true, [2, 0], 0.5);
    useRun.getState().next();
    expect(useRun.getState().fight!.players[1].id).not.toBe(first);
  });
  it('nobody is introduced twice: neither after a scene of the story nor in a rematch', () => {
    const { begin, setMode, next, finish, pick } = useRun.getState(), met = () => useRun.getState().fight!.met;
    setMode('story'); begin(2); expect(met()).toBe(false); begin(2, true); expect(met()).toBe(true);
    finish(false, [0, 2], 0); next(); expect(met()).toBe(true);
    setMode('versus'); begin(); expect(met()).toBe(false); next(); expect(met()).toBe(true);
    pick(1, { id: 'soeder', outfit: 0 }); next(); expect(met()).toBe(false);
    setMode('arcade'); begin(); finish(true, [2, 0], 1); next(); expect(met()).toBe(false);
  });
  it('survival carries the remaining health over', () => {
    useRun.getState().setMode('survival');
    useRun.getState().begin();
    useRun.getState().finish(true, [1, 0], 0.4);
    useRun.getState().next();
    expect(useRun.getState().fight!.rules.startHp![0]).toBeCloseTo(0.6);
    useRun.getState().finish(false, [0, 1], 0);
    expect(useRun.getState().run).toMatchObject({ mode: 'survival', over: true, won: 1 });
  });
  it('every mode yields a fight in an existing arena', () => {
    for (const m of ['versus', 'duel', 'arcade', 'survival', 'tournament', 'story', 'training'] as const) {
      useRun.getState().setMode(m);
      useRun.getState().begin();
      const { run, p1, p2, fight } = useRun.getState();
      expect(ARENAS.some((a) => a.id === fight!.arena), m).toBe(true);
      const random = fightFor(run!, p1, p2, 'random').arena;
      expect(ARENAS.some((a) => a.id === random), m).toBe(true);
      expect(fight!.players[0].control, m).toBe('human');
      expect(fight!.players[1].control, m).toBe(m === 'duel' ? 'human' : m === 'training' ? 'dummy' : 'cpu');
    }
  });
});

describe('computer opponent', () => {
  it('a stronger computer beats a weaker one most of the time', () => {
    // same fighters, only the level differs
    let strong = 0;
    for (let i = 0; i < 24; i++) strong += simulateMatch('weidel', 'weidel', 0.9, 100 + i, 1, 0.15).winner === 0 ? 1 : 0;
    expect(strong).toBeGreaterThanOrEqual(19);
  });
  it('matches end on their own and repeat exactly with the same seed', () => {
    const a = simulateMatch('lauterbach', 'pistorius', 0.6, 5), b = simulateMatch('lauterbach', 'pistorius', 0.6, 5);
    expect(a).toEqual(b);
    expect(Math.max(...a.wins)).toBe(2);
  });
  it('no fighter is hopeless or unbeatable', () => {
    const wins = new Map(CHARACTER_IDS.map((id) => [id, 0])), n = 4;
    CHARACTER_IDS.forEach((a, i) => CHARACTER_IDS.slice(i + 1).forEach((b, k) => { for (let m = 0; m < n; m++) { const r = simulateMatch(m % 2 ? b : a, m % 2 ? a : b, 0.7, i * 1000 + k * 50 + m); const w = (r.winner === 0) === !(m % 2) ? a : b; wins.set(w, wins.get(w)! + 1); } }));
    for (const [id, w] of wins) { const q = w / ((CHARACTER_IDS.length - 1) * n); expect(q, `${id} gewinnt ${Math.round(q * 100)} %`).toBeGreaterThan(0.25); expect(q, `${id} gewinnt ${Math.round(q * 100)} %`).toBeLessThan(0.75); }
  });
});
