import type { ArenaId } from '@/game/arenas/types';
import { Rng } from '@/utils/random';
import { bossesFor, randomArena, rivalsOf } from './opponents';

/** Share of the maximum health that is restored between two fights. */
export const SURVIVAL_HEAL = 0.2;
/** Every fifth opponent is a boss. */
export const BOSS_EVERY = 5;
export interface SurvivalFight { opponent: string; arena: ArenaId; skill: number }

export function survivalFight(player: string, difficulty: number, seed: number, index: number): SurvivalFight {
  const r = new Rng(seed), rivals = rivalsOf(player, r), bosses = bossesFor(player, r), own = new Rng(seed + 131 * (index + 1)), met = Math.floor(index / BOSS_EVERY);
  const opponent = index % BOSS_EVERY === BOSS_EVERY - 1 ? bosses[met % bosses.length] : rivals[(index - met) % rivals.length];
  return { opponent, arena: randomArena(own), skill: Math.min(1, difficulty * 0.5 + index * 0.055) };
}
export const survivalHealth = (left: number): number => Math.min(1, left + SURVIVAL_HEAL);
