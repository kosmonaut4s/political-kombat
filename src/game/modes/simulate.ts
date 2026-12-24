import { AiController } from '@/game/ai/AiController';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import { createMatch, step } from '@/game/combat/sim';
import type { SimEnv } from '@/game/combat/types';

export interface SimResult { winner: 0 | 1; wins: [number, number]; frames: number }

/** Lets two computer players fight a complete match without picture and sound. Player b may have another level or be a boss. */
export function simulateMatch(a: string, b: string, skill: number, seed: number, roundsToWin = 2, skillB = skill, boss = false): SimResult {
  const env: SimEnv = { def: [buildFighterDef(getCharacter(a)), buildFighterDef(getCharacter(b))], rules: { roundsToWin, time: 60, finishers: false, boss: boss ? [false, true] : undefined } };
  const s = createMatch(env, 'fight'), ai = [new AiController(env.def[0], skill, seed), new AiController(env.def[1], skillB, seed + 7919)];
  let n = 0;
  while (s.phase !== 'over' && n < 60 * 600) { step(s, [ai[0].next(s, 0, env), ai[1].next(s, 1, env)], env); n++; }
  const w = s.winner === 0 || s.winner === 1 ? s.winner : s.f[0].hp / s.f[0].maxHp >= s.f[1].hp / s.f[1].maxHp ? 0 : 1;
  return { winner: w as 0 | 1, wins: [...s.wins], frames: n };
}
