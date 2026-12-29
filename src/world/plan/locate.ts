import type { Ground } from '../core/Ground';
import type { Solid } from '../core/chunk';
import { calm } from '../fight/passerby';
import { MARKS } from './marks';

/** What somebody can say something about: a famous place, the building in front of them, or this corner of the city. */
export interface Located { key: string; title: string; x: number; z: number; /** a place of silence, where nobody votes */ calm: boolean }
/** Metres to a building, metres it seems nearer for whoever looks at it, height of what is one, and metres to a famous place. */
const NEAR = 25, LOOK = 12, TALL = 4, FAMOUS = 60, SQUARE = 100;

export function locate(ground: Ground, x: number, z: number, heading: number, street: string | null): Located {
  let best: Solid | null = null, least = Infinity;
  // every wall of a house looks away from it
  ground.near(x, z, NEAR, (s, e) => { if (s.kind || s.kind === undefined || s.top - s.base < TALL) return; const d = e.d + LOOK * (e.nx * Math.sin(heading) + e.nz * Math.cos(heading)); if (d < least) { least = d; best = s; } });
  let at = { x, z }, key = `p:${Math.floor(x / SQUARE)}:${Math.floor(z / SQUARE)}`;
  const house = best && middle(ground, best, x, z);
  // shortcut: a house that is stored in several parts counts as several; joining them needs the number of the house in the data of the city
  if (house) { at = house; key = keyOf(at); }
  const far = (m: { x: number; z: number }) => Math.min(Math.hypot(m.x - x, m.z - z), Math.hypot(m.x - at.x, m.z - at.z)), mark = MARKS.reduce((a, b) => (far(b) < far(a) ? b : a));
  const famous = far(mark) < FAMOUS;
  return { key: famous ? mark.id : key, title: famous ? mark.title : street ?? 'Berlin', x: famous ? mark.x : at.x, z: famous ? mark.z : at.z, calm: calm(x, z) || (famous && mark.calm) };
}
const keyOf = (at: { x: number; z: number }) => `b:${Math.round(at.x)}:${Math.round(at.z)}`;
/** The place `away` metres before the wall of a building that has been rated from `x`, `z`; for a famous place the nearest building there. Null where it was not about a building. */
export function front(ground: Ground, key: string, x: number, z: number, away: number): { x: number; z: number } | null {
  if (key.startsWith('p:')) return null;
  const house = key.startsWith('b:'); let out: { x: number; z: number } | null = null, least = Infinity;
  ground.near(x, z, NEAR, (s, e) => {
    if (s.thin || s.top - s.base < TALL || e.d >= least || (house && s.kind !== 0)) return;
    const { d, nx, nz } = e, at = house ? middle(ground, s, x, z) : null; if (house && (!at || keyOf(at) !== key)) return;
    least = d; out = { x: x - nx * (d - away), z: z - nz * (d - away) };
  });
  return out;
}
/** The middle of its corners in the world, the same from every piece of the city it reaches into. */
function middle(ground: Ground, s: Solid, x: number, z: number): { x: number; z: number } | null {
  const c = ground.home(s, x, z, NEAR), n = s.ring.length / 2; if (!c) return null;
  let u = 0, v = 0; for (let i = 0; i < s.ring.length; i += 2) { u += s.ring[i]; v += s.ring[i + 1]; }
  return { x: c.x + u / n, z: c.z + v / n };
}
