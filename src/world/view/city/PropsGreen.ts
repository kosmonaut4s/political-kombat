import { Rng } from '@/utils/random';
import { ARENAS } from '../../city/arenas';
import { PROP, SURF } from '../../city/format';
import { BOARDS, toStill, WAR_MEMORIAL, WAR_PLAN } from '../../city/places';
import { STALLS } from '../../city/stalls';
import { CHUNK, type Chunk, type Solid } from '../../core/chunk';
import { RIVALS } from '../../fight/rivalList';
import { DOOR } from '../../guide/door';
import { POSTERS } from '../../guide/posters';
import { toMemorial } from './BuildingsShape';
import { BUSH } from './PropsTreesShape';

/** Metres around a stage, a stall, an opponent, a board and an election poster in which nothing grows. */
const FREE = [...ARENAS.map((a) => [a.x, a.z, 13]), ...STALLS.map((s) => [s.x, s.z, 4.5]), ...RIVALS.map((r) => [r.x, r.z, 3]), ...BOARDS.map((b) => [b.x, b.z, 3]), ...POSTERS.map((p) => [p.x, p.z, 5.5]), [DOOR.x, DOOR.z, 8]] as const;
/** Whether something may grow there as far as the places are concerned that somebody has to get to. */
export const open = (x: number, z: number): boolean => FREE.every(([a, b, r]) => Math.abs(x - a) > r || Math.abs(z - b) > r || Math.hypot(x - a, z - b) > r) && toStill(x, z) > 4 && Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) > WAR_PLAN.quiet && toMemorial(x, z) > 6;
/** Most bushes in a piece of the city. */
const MOST = 170;

/**
 * Bushes along the paths of the parks, under the trees and on the lawns in front of houses, and tubs with plants between road and pavement. In the lists of
 * things: x, y, z, turn, height, half the width, shape and light. `taken` are the things that are there already, x and z in the piece in turn.
 */
export function bushesOf(c: Chunk, ground: (x: number, z: number, plane?: number) => number, height: (x: number, z: number) => number, taken: readonly number[]): { bush: number[]; planter: number[] } {
  const rng = new Rng((c.cx + 64) * 389 + (c.cz + 64) * 1543), ox = c.cx * CHUNK, oz = c.cz * CHUNK, bush: number[] = [], planter: number[] = [], solids = c.solids.filter((s) => !s.thin), { trees } = c.city!.a;
  const near = (list: readonly number[], x: number, z: number, r: number, step = 2) => { for (let i = 0; i < list.length; i += step) if (Math.abs(list[i] - x) < r && Math.abs(list[i + 1] - z) < r && Math.hypot(list[i] - x, list[i + 1] - z) < r) return true; return false; };
  const boxes = solids.map(({ ring }) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); } return [x0, z0, x1, z1]; });
  /** Whether a circle on the ground touches a wall or lies in a house. */
  const built = (x: number, z: number, r: number) => solids.some(({ ring }, k) => {
    const [x0, z0, x1, z1] = boxes[k]; if (x < x0 - r || x > x1 + r || z < z0 - r || z > z1 + r) return false; let inside = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const ax = ring[j], az = ring[j + 1], dx = ring[i] - ax, dz = ring[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < r) return true;
      if (az > z !== az + dz > z && x < (dx * (z - az)) / dz + ax) inside = !inside;
    }
    return inside;
  });
  const SIZE = { [BUSH.box]: [0.8, 1.3, 0.55, 0.8], [BUSH.hazel]: [1.5, 2.7, 0.9, 1.4], [BUSH.fern]: [0.8, 1.2, 0.45, 0.65], [BUSH.yew]: [1.1, 2, 0.65, 1] } as const, places: number[] = [];
  const grow = (x: number, z: number, shape: keyof typeof SIZE, scale = 1): boolean => {
    const [h0, h1, r0, r1] = SIZE[shape], r = rng.range(r0, r1) * scale, h = rng.range(h0, h1) * scale, turn = rng.next() * 6.28;
    // all of it over the lawn, on ground that this piece knows
    if (bush.length >= MOST * 8 || x < 2 || z < 2 || x > CHUNK - 2 || z > CHUNK - 2 || ground(x, z, 1) < 129 + r * 6 || ground(x, z) > 118 || ground(x, z, 2) > 116 || !open(ox + x, oz + z) || near(places, x, z, r * 0.9) || near(taken, x, z, r + 0.7) || built(x, z, r * 0.8)) return false;
    bush.push(ox + x, height(x, z) - 0.06, oz + z, turn, h, r, shape, 0); places.push(x, z); return true;
  };
  const kinds = [BUSH.box, BUSH.hazel, BUSH.yew, BUSH.hazel] as const;

  // in front of the houses, where there is a lawn: a row of one kind, with gaps
  for (const { ring, base, top } of solids) {
    if (top - base < 3.5) continue;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const dx = ring[i] - ring[j], dz = ring[i + 1] - ring[j + 1], long = Math.hypot(dx, dz); if (long < 5) continue;
      const shape = kinds[rng.int(3)], step = shape === BUSH.hazel ? 2.2 : 1.35;
      for (let u = 1.5; u < long - 1.5; u += step * rng.range(0.85, 1.25)) { if (rng.chance(0.18)) { u += rng.range(2, 6); continue; } for (const side of [-1, 1]) grow(ring[j] + (dx * u) / long - (dz / long) * side * 1.35, ring[j + 1] + (dz * u) / long + (dx / long) * side * 1.35, shape); }
    }
  }
  // beside the paths: short rows that follow the edge
  for (let i = 0; i < 260; i++) {
    let x = rng.next() * CHUNK, z = rng.next() * CHUNK; const g = ground(x, z, 1); if (g < 136 || g > 152 || rng.chance(0.35)) continue;
    const shape = kinds[rng.int(4)], n = 2 + rng.int(5), way = rng.chance(0.5) ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const gx = ground(x + 1, z, 1) - ground(x - 1, z, 1), gz = ground(x, z + 1, 1) - ground(x, z - 1, 1), l = Math.hypot(gx, gz); if (l < 4) break;
      grow(x + rng.range(-0.25, 0.25), z + rng.range(-0.25, 0.25), shape); const step = rng.range(1.1, 1.7) * (shape === BUSH.hazel ? 1.5 : 1); x += (-gz / l) * step * way; z += (gx / l) * step * way;
    }
  }
  // under the trees: thickets of different kinds, the largest in the middle
  for (let i = 0; i < trees.length; i += 6) {
    if (!rng.chance(0.13)) continue; const x = trees[i] / 100, z = trees[i + 2] / 100; if (ground(x, z, 1) < 150) continue;
    const a = rng.next() * 6.28, mx = x + Math.cos(a) * 2.6, mz = z + Math.sin(a) * 2.6, n = 2 + rng.int(5);
    for (let k = 0; k < n; k++) { const b = rng.next() * 6.28, r = k ? rng.range(0.9, 2.4) : 0; grow(mx + Math.cos(b) * r, mz + Math.sin(b) * r, rng.pick(kinds), k ? rng.range(0.65, 0.95) : 1.1); }
  }

  // Tubs on the strip beside the kerb where masts and trees stand as well, never near a wall: there are the doors. Every third has the plant that shines a little.
  const tubs: number[] = [], lights: number[] = [], { props } = c.city!.a; for (let i = 0; i < props.length; i += 5) if (props[i + 4] === PROP.signal) lights.push(props[i] / 100, props[i + 2] / 100);
  for (let i = 0; i < 500 && planter.length < 7 * 8; i++) {
    const x = rng.range(3, CHUNK - 3), z = rng.range(3, CHUNK - 3), d = ground(x, z); if (d < 108 || d > 117 || ground(x, z, 1) > 116 || ground(x, z, 2) > 100) continue;
    if (toMemorial(ox + x, oz + z) < 75 || toStill(ox + x, oz + z) < 15 || !open(ox + x, oz + z) || near(taken, x, z, 1.9) || near(tubs, x, z, 9) || near(lights, x, z, 7) || built(x, z, 3)) continue;
    // with its long side along the road; at a corner there is none
    const a = ground(x + 2, z) - ground(x - 2, z), b = ground(x, z + 2) - ground(x, z - 2); if (Math.hypot(a, b) < 26) continue;
    const turn = Math.atan2(a, b), y = height(x, z), glows = planter.length % 24 === 0; tubs.push(x, z); planter.push(ox + x, y, oz + z, turn, 1, 1, 0, rng.next());
    for (const e of [-0.34, 0.34]) bush.push(ox + x + Math.cos(turn) * e, y + 0.34, oz + z - Math.sin(turn) * e, rng.next() * 6.28, rng.range(0.5, 0.95), rng.range(0.34, 0.46), glows ? BUSH.fern : e > 0 ? BUSH.box : BUSH.yew, 0);
  }
  return { bush, planter };
}

/** The tubs of a list within `r` metres as something to run into, with their corners in the world. */
export function tubsNear(list: ArrayLike<number>, x: number, z: number, r: number, out: Solid[]): void {
  for (let i = 0; i < list.length; i += 8) {
    const px = list[i], pz = list[i + 2]; if (Math.abs(px - x) > r || Math.abs(pz - z) > r) continue;
    const c = Math.cos(list[i + 3]), s = Math.sin(list[i + 3]); out.push({ ring: [[-0.73, -0.3], [0.73, -0.3], [0.73, 0.3], [-0.73, 0.3]].flatMap(([a, b]) => [px + a * c + b * s, pz - a * s + b * c]), base: list[i + 1] - 1, top: list[i + 1] + 0.85, thin: true });
  }
}

/** For every half metre of the ground of a piece, row by row: how far a place is within the lawn, in eighths of a metre above 128, less wherever the road, its kerb or a stage lies over it; and the same for the road. */
export function lawnOf(c: Chunk): Uint8Array {
  const { surf } = c.city!.a, n = SURF * SURF, out = new Uint8Array(n * 2), ox = c.cx * CHUNK, oz = c.cz * CHUNK, stages = ARENAS.filter((a) => a.x > ox - 14 && a.x < ox + CHUNK + 14 && a.z > oz - 14 && a.z < oz + CHUNK + 14);
  // half a metre beside the road belongs to the kerb and its line of light
  for (let k = 0; k < n; k++) { out[k * 2] = Math.min(surf[n + k], 252 - surf[k], 256 - surf[2 * n + k], 255); out[k * 2 + 1] = surf[k]; }
  for (const a of stages) for (let j = 0; j < SURF; j++) for (let i = 0; i < SURF; i++) { const d = Math.hypot(ox + i / 2 - a.x, oz + j / 2 - a.z) - 11, k = (j * SURF + i) * 2; if (d < 2) out[k] = Math.min(out[k], Math.max(0, 128 + d * 8)); }
  return out;
}
