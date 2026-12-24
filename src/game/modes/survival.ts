import type { ArenaId } from '@/game/arenas/types';
import { Rng } from '@/utils/random';
import { randomArena, rivalsOf } from './opponents';

/** Share of the maximum health that is restored between two fights. */
export const SURVIVAL_HEAL = 0.2;
export interface SurvivalFight { opponent: string; arena: ArenaId; skill: number }

export function survivalFight(player: string, difficulty: number, seed: number, index: number): SurvivalFight {
  const r = new Rng(seed), rivals = rivalsOf(player, r), own = new Rng(seed + 131 * (index + 1));
  return { opponent: rivals[index % rivals.length], arena: randomArena(own), skill: Math.min(1, difficulty * 0.5 + index * 0.055) };
}
export const survivalHealth = (left: number): number => Math.min(1, left + SURVIVAL_HEAL);
