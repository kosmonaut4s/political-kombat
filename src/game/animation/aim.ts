import { hurtboxes, overlaps, toWorld } from '@/game/combat/boxes';
import { CLOSE_ENOUGH, DODGE_INVULN } from '@/game/combat/constants';
import type { FighterDef, FighterState, HitDef, MoveDef } from '@/game/combat/types';

/** Parts of the opponent's body a blow is meant for. */
export type Spot = 'face' | 'jaw' | 'chin' | 'chest' | 'belly' | 'shin' | 'ankle';

/** What an attack aims at. With several blows the entry of each one, the last holds for the rest. */
const SPOTS: Partial<Record<string, readonly Spot[]>> = {
  jab: ['face'], cross: ['jaw'], elbow: ['chest'], hook: ['jaw'], uppercut: ['chin'], frontkick: ['belly'], roundhouse: ['face'],
  crouchjab: ['belly'], crouchkick: ['shin'], sweep: ['ankle'], airpunch: ['face'], airkick: ['face'],
  palm: ['chest'], lunge: ['chest'], shoulder: ['chest'], rising: ['chin'], spin: ['chest'], vanish: ['jaw'],
  rush: ['chest', 'jaw', 'belly', 'jaw'], coalition: ['chest', 'jaw', 'belly', 'jaw'],
};
export const spotOf = (m: MoveDef, i: number): Spot | null => { const l = SPOTS[m.anim]; return l ? l[Math.min(i, l.length - 1)] : null; };

/** Blows of these come from the two hands in turn. */
const TURNS = new Set(['rush', 'coalition']);
export const otherHand = (m: MoveDef, i: number): boolean => i % 2 === 1 && TURNS.has(m.anim);

/**
 * How far in front of its root, in metres for a body of 1.75, a figure strikes when nothing helps: middle of the fist or of the sole.
 * What is missing up to the opponent is made up for with the whole body. `tests/unit/contact.test.ts` compares it with the clips.
 */
const REACH: Partial<Record<string, number>> = {
  jab: 0.9, cross: 1, elbow: 0.61, hook: 0.79, uppercut: 0.54, frontkick: 1, roundhouse: 0.87, crouchjab: 0.88, crouchkick: 0.78, sweep: 0.91,
  palm: 1.08, lunge: 1.16, shoulder: 0.46, rising: 0.32, spin: 0.61, vanish: 0.86, rush: 1.16, coalition: 1.13,
};
export const reachOf = (m: MoveDef): number => REACH[m.anim] ?? 0.85;

/** The blow that lands next, or the one that has just landed. */
export function strokeOf(m: MoveDef, mf: number): number {
  let i = 0;
  while (i < m.hits.length - 1 && mf > m.hits[i].at + (m.hits[i + 1].at - m.hits[i].at) * 0.45) i++;
  return i;
}

/** Metres the simulation is still going to move the attacker before the blow lands, with an opponent `dist` metres ahead. */
export function advance(m: MoveDef, h: HitDef, mf: number, dist: number): number {
  let way = 0;
  for (const d of m.drive ?? []) way += Math.max(0, Math.min(d.to - 1, h.at) - Math.max(d.from - 1, mf)) * d.vx;
  return dist > 0 ? Math.min(way, Math.max(0, dist - h.box.x1 * CLOSE_ENOUGH)) : way;
}

/** Whether a blow is going to meet the opponent the way both of them stand now. `slack` widens the boxes, in metres. */
export function willMeet(f: FighterState, m: MoveDef, h: HitDef, mf: number, foe: FighterState, def: FighterDef, slack: number): boolean {
  // whoever dodges gets out of the way: a blow that comes while nothing can harm them is not led after them
  const till = Math.max(0, h.at - mf);
  if (foe.state === 'DODGING' && foe.sf + till >= DODGE_INVULN[0] && foe.sf + till + h.dur <= DODGE_INVULN[1]) return false;
  const b = toWorld(h.box, f.x + f.facing * advance(m, h, mf, (foe.x - f.x) * f.facing), f.y, f.facing);
  b.x0 -= slack; b.x1 += slack;
  // somebody who comes down from above gets lower until the blow lands
  if (f.y > 0) b.y0 -= 0.5;
  return hurtboxes(foe, def).some((q) => overlaps(b, toWorld(q, foe.x, foe.y, foe.facing)));
}

/** Highest place at which an opponent can be hit. */
const topOf = (foe: FighterState, def: FighterDef): number => { let top = 0; for (const b of hurtboxes(foe, def)) top = Math.max(top, foe.y + b.y1); return top; };
/** Metres somebody in the air still has to come down before this blow meets an opponent below. */
export const above = (f: FighterState, h: HitDef, foe: FighterState, def: FighterDef): number => Math.max(0, f.y + h.box.y0 - topOf(foe, def));
/** Frames until somebody in the air is `high` metres lower. */
export const untilLow = (f: FighterState, high: number): number => (high <= 0 ? 0 : f.vy > -0.01 ? 99 : high / (0.02 - f.vy));
/** Whether somebody who comes down is going to land on the opponent: above them, not beside them, and before the blow has run out. */
export function willLand(f: FighterState, h: HitDef, mf: number, foe: FighterState, def: FighterDef): boolean {
  const top = topOf(foe, def), n = untilLow(f, f.y + h.box.y0 - top);
  if (f.vy >= 0 || f.contact > 0 || mf + n >= h.at + h.dur || f.y + h.box.y0 < top - 0.3) return false;
  const b = toWorld(h.box, f.x + f.vx * n, 0, f.facing);
  return hurtboxes(foe, def).some((q) => { const o = toWorld(q, foe.x, 0, foe.facing); return b.x0 < o.x1 && b.x1 > o.x0; });
}
