import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import { createMatch, step } from '@/game/combat/sim';
import type { MatchRules, MatchState, SimEnv, SimEvent } from '@/game/combat/types';

export const RULES: MatchRules = { roundsToWin: 2, time: 99, finishers: true };
export const envOf = (a = 'merkel', b = 'scholz', rules: Partial<MatchRules> = {}): SimEnv => ({
  def: [buildFighterDef(getCharacter(a)), buildFighterDef(getCharacter(b))], rules: { ...RULES, ...rules },
});

/** Match that starts directly in the fight phase, fighters `gap` metres apart. */
export function fight(env: SimEnv, gap = 0.9): MatchState {
  const s = createMatch(env, 'fight');
  s.f[0].x = -gap / 2;
  s.f[1].x = gap / 2;
  return s;
}

/** Feeds a script of `[mask, frames]` pairs for one player and collects all events. */
export function play(s: MatchState, env: SimEnv, p1: [number, number][], p2: [number, number][] = [], tail = 0): SimEvent[] {
  const expand = (l: [number, number][]) => l.flatMap(([m, n]) => Array<number>(n).fill(m));
  const a = expand(p1), b = expand(p2), out: SimEvent[] = [];
  for (let i = 0; i < Math.max(a.length, b.length) + tail; i++) { step(s, [a[i] ?? 0, b[i] ?? 0], env); out.push(...s.events); }
  return out;
}
