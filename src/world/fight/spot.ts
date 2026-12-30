import { STAGE_HALF } from '@/game/combat/constants';
import { MEMORIAL } from '../city/format';
import { toStill } from '../city/places';
import type { Ground } from '../core/Ground';

/** A place for a fight: the middle of its stage on the ground. */
export interface Spot { x: number; y: number; z: number; /** direction of the +x of the fight, as in three's rotation.y */ yaw: number; tilt: number }

/** Metres round the memorial in which nobody fights; the other quiet places have their own, see STILL. */
const CALM = 60;
export const nearMemorial = (x: number, z: number, more = 0): boolean => Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)) < CALM + more || toStill(x, z) < more;

/** Metres from the player, and the middles that are tried at that distance; directions of the fight. */
const RINGS = [[0, 1], [2, 6], [4, 8], [6, 12]] as const, TURNS = 16;
/** Along the stage: every metre, a little beyond its ends. The camera sees it from +z. */
const LINE = Array.from({ length: 15 }, (_, i) => (i / 7 - 1) * (STAGE_HALF + 0.3)), BESIDE = [-6, -4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8, 6], BACK = [1.8, 2.9, 4, 5.1, 6.2, 7.3];
/** Half the width of the stage; what is lower than FLAT is no obstacle; how far the ground may be from the plane of the fight along the stage and beside it; and its steepest slope. */
const WIDE = 1.5, FLAT = 0.05, EVEN = 0.05, ASIDE = 0.12, STEEP = 0.07;
/** Metres from the player up to which something low can be in the picture of a fight, and what it costs there: in the middle of the stage, and before the feet. */
const ROUND = 6 + STAGE_HALF + 8, AMID = 3, BEFORE = 0.8;

/** The best place for a fight within six metres; null where there is none, or where nobody should fight. `prefer`: the yaw that would be the nicest. */
export function findSpot(g: Ground, x: number, z: number, prefer?: number): Spot | null {
  const h = g.height(x, z);
  if (h === null || nearMemorial(x, z)) return null;
  const low = g.low(x, z, ROUND);
  let best: Spot | null = null, least = Infinity;
  for (const [r, n] of RINGS) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, cx = x + Math.sin(a) * r, cz = z + Math.cos(a) * r;
    // and not on the other side of a wall
    if (nearMemorial(cx, cz, STAGE_HALF) || g.sweep(x, h + 1, z, Math.sin(a), 0, Math.cos(a), r, 0.3) < r) continue;
    for (let k = 0; k < TURNS; k++) {
      const yaw = (prefer ?? 0) + (k / TURNS) * Math.PI * 2, cost = r * 0.15 + (prefer === undefined ? 0 : (1 - Math.cos(yaw - prefer)) * 0.5);
      if (cost >= least) continue;
      const s = fit(g, cx, cz, yaw);
      if (!s) continue;
      const all = cost + s.posts * 0.8 + clutter(low, cx, cz, yaw);
      if (all < least) { least = all; best = { x: cx, y: s.y, z: cz, yaw, tilt: s.tilt }; }
    }
  }
  return best;
}

/** Benches and bollards never forbid a fight, but where there is a choice nobody fights through one. */
function clutter(low: readonly (readonly [number, number])[], x: number, z: number, yaw: number): number {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let cost = 0;
  for (const [px, pz] of low) {
    const u = (px - x) * c - (pz - z) * s, v = (px - x) * s + (pz - z) * c;
    if (Math.abs(u) < STAGE_HALF + 0.8 && v > -WIDE && v < 8) cost += v < WIDE ? AMID : BEFORE;
  }
  return cost;
}

/** Lays a stage onto the ground: its height and slope, and how many posts stand before the camera. Null when it does not fit. */
export function fit(g: Ground, x: number, z: number, yaw: number): { y: number; tilt: number; posts: number } | null {
  const c = Math.cos(yaw), s = Math.sin(yaw), px = (u: number, v: number) => x + c * u + s * v, pz = (u: number, v: number) => z - s * u + c * v;
  const high: number[] = [];
  for (const u of LINE) {
    const at = px(u, 0), to = pz(u, 0), h = g.height(at, to);
    if (h === null) return null;
    let free = true;
    g.near(at, to, WIDE, (o) => { if (o.top > h + FLAT && o.base < h + 3) free = false; });
    if (!free) return null;
    high.push(h);
  }
  // the straight line that fits best, lifted so far that nobody sinks into the ground anywhere
  const mean = high.reduce((a, b) => a + b) / high.length, slope = high.reduce((a, h, i) => a + h * LINE[i], 0) / LINE.reduce((a, u) => a + u * u, 0), off = high.map((h, i) => h - mean - slope * LINE[i]), most = Math.max(...off);
  if (Math.abs(slope) > STEEP || most > EVEN || Math.min(...off) < -EVEN) return null;
  const y = mean + most, plane = (u: number) => y + slope * u;
  for (const u of BESIDE) for (const v of [-1.2, 1.2]) { const h = g.height(px(u, v), pz(u, v)); if (h === null || Math.abs(h - plane(u)) > ASIDE) return null; }
  let posts = 0;
  for (const v of BACK) for (const u of BESIDE) {
    const at = px(u, v), to = pz(u, v), h = g.height(at, to), low = plane(u);
    let free = h !== null && h < low + 0.35;
    if (free) g.near(at, to, 0.9, (o) => { if (o.top > low + 0.6 && o.base < low + 2.2) { if (o.thin) posts++; else free = false; } });
    if (!free) return null;
  }
  return { y, tilt: Math.atan(slope), posts };
}

/** Metres before the stage up to which a camera can go back, with neither a wall nor a post between: for a picture higher than wide it needs more than `fit` has looked at. */
export function depth(g: Ground, { x, y, z, yaw, tilt }: Spot): number {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let v = 7.7; v < 21; v += 0.4) for (const u of BESIDE) {
    const low = y + Math.tan(tilt) * u; let free = true;
    g.near(x + c * u + s * v, z - s * u + c * v, 0.9, (o) => { if (o.top > low + 0.6 && o.base < low + 2.4) free = false; });
    if (!free) return v;
  }
  return 21;
}
