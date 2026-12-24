import type { ArenaId } from '@/game/arenas/types';
import { Rng } from '@/utils/random';
import { arenaTour, rivalsOf } from './opponents';

export const ARCADE_STAGES = 8;
const TITLES = ['Ortsverein', 'Kreisverband', 'Landesparteitag', 'Landtagswahl', 'Sondierung', 'Koalitionsrunde', 'Stichwahl', 'Kanzlerduell'] as const;
/** The last opponent is always one of the heavyweights. */
const FINALISTS = ['merkel', 'merz', 'scholz', 'soeder'];

export interface ArcadeStage { title: string; opponent: string; arena: ArenaId; skill: number }

/** Eight fights with rising skill. `difficulty` 0..1 moves the whole curve. */
export function arcadeStages(player: string, difficulty: number, seed: number): ArcadeStage[] {
  const r = new Rng(seed), boss = r.pick(FINALISTS.filter((f) => f !== player)), rivals = rivalsOf(player, r).filter((c) => c !== boss).slice(0, ARCADE_STAGES - 1), arenas = arenaTour(ARCADE_STAGES, r);
  return [...rivals, boss].map((opponent, i) => ({ title: TITLES[i], opponent, arena: arenas[i], skill: Math.min(1, 0.05 + difficulty * 0.45 + (i / (ARCADE_STAGES - 1)) * (0.25 + difficulty * 0.35)) }));
}
