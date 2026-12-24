import { ARENAS } from '@/game/arenas';
import type { ArenaId } from '@/game/arenas/types';
import { BOSS_IDS, CHARACTER_IDS } from '@/game/characters/roster';
import type { Rng } from '@/utils/random';

export function shuffled<T>(list: readonly T[], r: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = r.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const isBoss = (id: string): boolean => BOSS_IDS.includes(id);
/** Everybody except the bosses, who only appear where a mode asks for them. */
export const rivalsOf = (id: string, r: Rng): string[] => shuffled(CHARACTER_IDS.filter((c) => c !== id && !isBoss(c)), r);
export const bossesFor = (id: string, r: Rng): string[] => shuffled(BOSS_IDS.filter((c) => c !== id), r);
/** The boss rule (more health, one fury per round) only helps the computer: people play every figure on equal terms. */
export const bossRule = (opponent: string): [boolean, boolean] | undefined => (isBoss(opponent) ? [false, true] : undefined);
export const randomArena = (r: Rng): ArenaId => r.pick(ARENAS).id;
/** Arenas in random order without two identical ones in a row. */
export function arenaTour(n: number, r: Rng): ArenaId[] {
  const out: ArenaId[] = [];
  while (out.length < n) { const round = shuffled(ARENAS.map((a) => a.id), r); if (round[0] === out.at(-1)) round.push(round.shift()!); out.push(...round); }
  return out.slice(0, n);
}
