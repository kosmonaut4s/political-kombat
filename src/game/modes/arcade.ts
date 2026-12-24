import type { ArenaId } from '@/game/arenas/types';
import { Rng } from '@/utils/random';
import { arenaTour, bossesFor, isBoss, rivalsOf } from './opponents';

export const ARCADE_STAGES = 8;
const ROAD = ['Ortsverein', 'Kreisverband', 'Landesparteitag', 'Landtagswahl', 'Stichwahl'], SUMMIT = ['Staatsbesuch', 'Krisengipfel', 'Weltbühne'];
/** Whoever plays a boss meets one of the heavyweights instead of a third boss. */
const HEAVYWEIGHTS = ['merkel', 'merz', 'scholz', 'soeder'];

export interface ArcadeStage { title: string; opponent: string; arena: ArenaId; skill: number }

/** Five rivals, then the bosses, with rising skill. `difficulty` 0..1 moves the whole curve. */
export function arcadeStages(player: string, difficulty: number, seed: number): ArcadeStage[] {
  const r = new Rng(seed), summit = bossesFor(player, r), titles = [...ROAD, ...SUMMIT];
  if (isBoss(player)) { summit.unshift(r.pick(HEAVYWEIGHTS)); titles[ROAD.length] = 'Kanzlerduell'; }
  const rivals = rivalsOf(player, r).filter((c) => !summit.includes(c)).slice(0, ARCADE_STAGES - summit.length), arenas = arenaTour(ARCADE_STAGES, r);
  return [...rivals, ...summit].map((opponent, i) => ({ title: titles[i], opponent, arena: arenas[i], skill: Math.min(1, 0.05 + difficulty * 0.45 + (i / (ARCADE_STAGES - 1)) * (0.25 + difficulty * 0.35)) }));
}
