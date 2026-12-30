import type { ArenaPlace } from '@/world/city/arenas';
import { ARENAS } from '@/world/city/arenas';
import { heroOf, foe, NEVER, trait } from '@/world/fight/passerby';
import type { ArenaBout, Passer } from '@/world/fight/rivalList';
import { CAST } from '@/world/people/cast';
import { LEVELS, today, useGuide } from './guide';

/** How strong the computer plays on each level. The last one is one of the great figures. */
const SKILLS = [0.3, 0.45, 0.6, 0.75, 0.9];
const FIT = CAST.map((_, i) => i).filter((i) => !NEVER.includes(CAST[i].id));

/** 170 gives the most different names. Who waits in an arena: always the same one until they are beaten, then somebody stronger, and at the end the champion again and again. */
export function opponentOf(place: ArenaPlace, mine?: string): { skill: number; bout: ArenaBout; show(): void } {
  const had = useGuide.getState().arenas[place.id], level = Math.min(LEVELS, (had?.wins ?? 0) + 1), own = trait((ARENAS.indexOf(place) + 1) / 170, level), avatar = FIT[Math.floor(trait(own, 21) * FIT.length)];
  return { skill: SKILLS[level - 1], bout: { place, level, pays: had?.day !== today() }, show: () => foe({ own, avatar }, level === LEVELS ? heroOf(own, mine) : undefined) };
}
export const arenaPasser = (o: ReturnType<typeof opponentOf>): Passer => ({ how: 'arena', masked: false, arena: o.bout, begin: o.show });

/** The one place where a fight in an arena begins: both stand there and the fight runs. A fee for the owner of the arena belongs in here. */
export function arenaBegins(bout: ArenaBout): void { void bout; }
/** The one place where it ends, once for every beginning, unless cheats were used: won, or lost (also a draw or who leaves). */
export function arenaEnds({ place, level, pays }: ArenaBout, won: boolean): void {
  if (!won) return;
  const { arenas, mark } = useGuide.getState();
  mark({ arenas: { ...arenas, [place.id]: { wins: level, day: pays ? today() : arenas[place.id]?.day ?? 0 } } });
}
