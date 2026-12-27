import { create } from 'zustand';
import type { ArenaId } from '@/game/arenas/types';
import type { Control, FightConfig } from '@/game/core/FightSession';
import { type ArcadeStage, arcadeStages } from '@/game/modes/arcade';
import { bossRule, isBoss, randomArena } from '@/game/modes/opponents';
import { STORY } from '@/game/modes/story';
import { STORY_HERO } from '@/game/characters/storyAvatar';
import { survivalFight, survivalHealth } from '@/game/modes/survival';
import { advanceTournament, createTournament, opponentOf, type Tournament } from '@/game/modes/tournament';
import { Rng } from '@/utils/random';
import { useSettings } from './settings';

export type ModeId = 'versus' | 'duel' | 'arcade' | 'survival' | 'tournament' | 'story' | 'training' | 'online';
export interface Pick { id: string; outfit: number }
export const STORY_PICK: Pick = { id: STORY_HERO, outfit: 0 };
export type ArenaChoice = ArenaId | 'random';

export type Run =
  | { mode: 'versus' | 'duel' | 'training' | 'online' }
  | { mode: 'arcade'; seed: number; stages: ArcadeStage[]; stage: number; losses: number }
  | { mode: 'survival'; seed: number; won: number; health: number; over: boolean }
  | { mode: 'tournament'; cup: Tournament }
  | { mode: 'story'; chapter: number; won: boolean };

interface RunStore {
  mode: ModeId;
  p1: Pick;
  p2: Pick;
  arena: ArenaChoice;
  run: Run | null;
  fight: FightConfig | null;
  setMode(m: ModeId): void;
  pick(player: 0 | 1, p: Pick): void;
  setArena(a: ArenaChoice): void;
  /** starts a versus or training fight, or the first fight of a longer mode; `met`: a scene of the story has just introduced both */
  begin(chapter?: number, met?: boolean): void;
  /** Starts an online private-room fight whose config both peers agreed on through the relay. */
  beginOnline(fight: FightConfig): void;
  /** Enters the result of the finished fight into the running mode. */
  finish(won: boolean, wins: [number, number], health: number): void;
  /** prepares the next (or the repeated) fight */
  next(): void;
}

const newSeed = () => (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;

/** Turns the state of a mode into the next fight. Bosses played by the computer bring their own rule. */
export function fightFor(run: Run, p1: Pick, p2: Pick, arena: ArenaChoice): FightConfig {
  const c = plan(run, p1, p2, arena), boss = c.players[1].control === 'cpu' ? bossRule(c.players[1].id) : undefined;
  return boss ? { ...c, rules: { ...c.rules, boss } } : c;
}

function plan(run: Run, p1: Pick, p2: Pick, arena: ArenaChoice): FightConfig {
  const g = useSettings.getState().game, seed = newSeed(), r = new Rng(seed);
  const rules = { roundsToWin: g.rounds as number, time: g.time as number, finishers: g.finishers };
  const place = arena === 'random' ? randomArena(r) : arena;
  const cpu = (id: string, skill: number, control: Control = 'cpu') => ({ id, outfit: id === p1.id ? (p1.outfit ? 0 : 1) : 0, control, skill });
  const me = { ...p1, control: 'human' as const, skill: 0 };
  switch (run.mode) {
    case 'online': return { arena: place, seed, rules, players: [me, { ...p2, control: 'remote', skill: 0 }] };
    case 'duel': return { arena: place, seed, rules, players: [me, { ...p2, control: 'human', skill: 0 }] };
    case 'versus': return { arena: place, seed, rules, players: [me, { ...p2, control: 'cpu', skill: g.difficulty }] };
    case 'training': return { arena: place, seed, skipIntro: true, rules: { roundsToWin: 99, time: 0, finishers: false, training: { infiniteEnergy: true, regen: true } }, players: [me, { ...p2, control: 'dummy', skill: g.difficulty }] };
    case 'arcade': { const s = run.stages[run.stage]; return { arena: s.arena, seed, rules, players: [me, cpu(s.opponent, s.skill)] }; }
    case 'survival': { const s = survivalFight(p1.id, g.difficulty, run.seed, run.won); return { arena: s.arena, seed, rules: { roundsToWin: 1, time: isBoss(s.opponent) ? 90 : 60, finishers: false, startHp: [run.health, 1] }, players: [me, cpu(s.opponent, s.skill)] }; }
    case 'tournament': return { arena: run.cup.arenas[run.cup.round], seed, rules, players: [me, cpu(opponentOf(run.cup), run.cup.skill)] };
    case 'story': {
      const c = STORY[run.chapter], t = c.twist;
      return { arena: c.arena, seed, rules: { ...rules, roundsToWin: t?.rounds ?? rules.roundsToWin, time: t?.time ?? 99, startHp: t?.startHp, startEnergy: t?.energy ? 100 : undefined }, players: [me, cpu(c.opponent, Math.min(1, c.skill * (0.6 + g.difficulty * 0.8)))] };
    }
  }
}

export const useRun = create<RunStore>()((set, get) => ({
  mode: 'versus',
  p1: { id: 'merkel', outfit: 0 },
  p2: { id: 'merz', outfit: 0 },
  arena: 'regierungsviertel',
  run: null,
  fight: null,
  setMode: (mode) => set({ mode, run: null, fight: null }),
  pick: (player, p) => set(player ? { p2: p } : { p1: p }),
  setArena: (arena) => set({ arena }),
  begin: (chapter = 0, met = false) => {
    const { mode, p1, p2, arena } = get(), seed = newSeed(), d = useSettings.getState().game.difficulty;
    const run: Run = mode === 'arcade' ? { mode, seed, stages: arcadeStages(p1.id, d, seed), stage: 0, losses: 0 }
      : mode === 'survival' ? { mode, seed, won: 0, health: 1, over: false }
        : mode === 'tournament' ? { mode, cup: createTournament(p1.id, d, seed) }
          : mode === 'story' ? { mode, chapter, won: false } : { mode };
    set({ run, fight: { ...fightFor(run, run.mode === 'story' ? STORY_PICK : p1, p2, arena), met } });
  },
  beginOnline: (fight) => set({ mode: 'online', run: { mode: 'online' }, fight }),
  finish: (won, wins, health) => {
    const { run } = get();
    if (!run) return;
    if (run.mode === 'arcade') set({ run: won ? { ...run, stage: run.stage + 1 } : { ...run, losses: run.losses + 1 } });
    if (run.mode === 'survival') set({ run: won ? { ...run, won: run.won + 1, health: survivalHealth(health) } : { ...run, over: true } });
    if (run.mode === 'tournament') set({ run: { ...run, cup: advanceTournament(run.cup, won, wins) } });
    if (run.mode === 'story') set({ run: { ...run, won } });
  },
  next: () => {
    const { run, p1, p2, arena, fight: last } = get(); if (!run) return;
    // whoever meets again at once has been introduced already
    const fight = fightFor(run, run.mode === 'story' ? STORY_PICK : p1, p2, arena), met = !!last && last.arena === fight.arena && last.players.every((p, i) => p.id === fight.players[i].id);
    set({ fight: { ...fight, met } });
  },
}));
