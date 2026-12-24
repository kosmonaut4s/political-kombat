import { ARENAS } from '@/game/arenas';
import type { ArenaId } from '@/game/arenas/types';
import { CHARACTER_IDS } from '@/game/characters/roster';
import type { Rng } from '@/utils/random';

export function shuffled<T>(list: readonly T[], r: Rng): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = r.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const rivalsOf = (id: string, r: Rng): string[] => shuffled(CHARACTER_IDS.filter((c) => c !== id), r);
export const randomArena = (r: Rng): ArenaId => r.pick(ARENAS).id;
/** Arenas in random order without two identical ones in a row. */
export function arenaTour(n: number, r: Rng): ArenaId[] {
  const out: ArenaId[] = [];
  while (out.length < n) { const round = shuffled(ARENAS.map((a) => a.id), r); if (round[0] === out.at(-1)) round.push(round.shift()!); out.push(...round); }
  return out.slice(0, n);
}
