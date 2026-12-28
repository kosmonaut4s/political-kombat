/** Fighting styles of the own figure: everything at once, or exactly what one of the fighters can do. */
import type { ComboRoute } from '@/game/combat/types';
import { useSettings } from '@/store/settings';
import { getCharacter, hudName, ROSTER } from './roster';
import type { CharacterConfig } from './types';

export interface Style { id: string; name: string }

// roster.ts imports this file as well: the roster may only be read inside of functions
export const styles = (): readonly Style[] => [{ id: 'alle', name: 'Alle Kombos' }, ...ROSTER.map((c) => ({ id: c.id, name: hudName(c, useSettings.getState().game.fictional) }))];

/** The most striking version of each sequence that several fighters share; where none has a blow of its own, the first one stands for all. */
const SHOWPIECES = ['s1', 's2', 'h2', 'x1', 'g1', 'g2', 'l1', 'l2', 'k3'];

const key = (r: ComboRoute): string => r.seq.join();

/** Every sequence of the game once. None of them is the beginning of another one, so all of them can be reached. */
function everyCombo(): ComboRoute[] {
  const found = new Map<string, ComboRoute>();
  for (const r of ROSTER.flatMap((c) => c.combos)) if (!found.has(key(r)) || SHOWPIECES.includes(r.id)) found.set(key(r), r);
  return [...found.values()];
}

/** Who fights with this sequence; the one whose version it is comes first. */
export const owners = (r: ComboRoute): CharacterConfig[] => ROSTER.filter((c) => c.combos.some((x) => key(x) === key(r)))
  .sort((a, b) => Number(b.combos.includes(r)) - Number(a.combos.includes(r)));

/** Body, values and closing words stay those of `c`. The ultimate goes by the id of the figure, see store/style.ts. */
export function styled(c: CharacterConfig, style: string): CharacterConfig {
  if (style === 'alle') return { ...c, combos: everyCombo() };
  const { specials, answer, combos } = getCharacter(style);
  return { ...c, specials, answer, combos };
}
