import type { Solid } from '../../core/chunk';
import type { Ground } from '../../core/Ground';

/** Metres of a floor and of a field of the scaffold, its depth, and how far it is from the wall. */
export const LEVEL = 2.1, BAY = 2.4, DEEP = 1.25, GAP = 0.3;
/** Metres from the place that is looked at to the furthest part that still belongs to the object; metres below which a part is only a step and needs no scaffold; floors at most. */
const REACH = 95, STEP = 2.2, MOST = 44;
/** One field of the scaffold from its feet to its last floor: x and z are its left end at the wall for whoever looks at it, `turn` is where it looks to, `end` is the last one of its side. */
export interface Bay { x: number; z: number; turn: number; wide: number; low: number; levels: number; end: boolean }
export interface Body { ring: [number, number][]; base: number; top: number }

/** Leaves out corners that are less than `off` metres away from the line between the others: a curved wall has hundreds of them. */
function plain(ring: [number, number][], off: number): [number, number][] {
  const line = (a: number, b: number): [number, number][] => {
    const [ax, az] = ring[a], [bx, bz] = ring[b % ring.length], l = Math.hypot(bx - ax, bz - az) || 1; let far = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const d = l > 1.0001 || l < 0.9999 ? Math.abs((ring[i][0] - ax) * (bz - az) - (ring[i][1] - az) * (bx - ax)) / l : Math.hypot(ring[i][0] - ax, ring[i][1] - az); if (d > far) { far = d; at = i; } }
    return far > off ? [...line(a, at), ...line(at, b)] : [ring[a]];
  };
  let far = 1; for (let i = 1; i < ring.length; i++) if (Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]) > Math.hypot(ring[far][0] - ring[0][0], ring[far][1] - ring[0][1])) far = i;
  return [...line(0, far), ...line(far, ring.length)];
}
const inside = (ring: [number, number][], x: number, z: number) => { let is = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) is = !is; } return is; };

/** Everything that belongs to what stands at a place: a landmark or a house that stands alone with all its parts, but of a row of houses only the one house. */
export function objectAt(g: Ground, x: number, z: number): Body[] {
  // the first one is the tallest at the place, everything after it has to touch what is there already
  let first: Solid | null = null; g.near(x, z, 0.8, (s) => { if (!s.thin && !g.moving.includes(s) && (!first || s.top > first.top)) first = s; }); if (!first) return [];
  const all = new Map<string, Body>(), seen = new Set<Solid>(), todo: [number, number][] = [], kind = (first as Solid).kind; let row = false;
  const take = (s: Solid, at: [number, number]) => {
    if (seen.has(s) || s.thin || s.kind !== kind || g.moving.includes(s)) return; seen.add(s); const home = g.home(s, ...at, 1); if (!home) return;
    const ring: [number, number][] = []; for (let i = 0; i < s.ring.length; i += 2) ring.push([s.ring[i] + home.x, s.ring[i + 1] + home.z]);
    // what reaches into another piece of the city is in both
    const key = ring.map((p) => p.map((v) => v.toFixed(1)).join()).join(); if (all.has(key)) return; all.set(key, { ring, base: s.base, top: s.top });
    const add = (a: number, b: number) => { if (Math.hypot(a - x, b - z) < REACH) todo.push([a, b]); else row = true; };
    ring.forEach(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(c - a, d - b) / 2); for (let k = 0; k < n; k++) add(a + ((c - a) * k) / n, b + ((d - b) * k) / n); });
    // a tower in the middle of a roof does not touch the edge
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]); for (let a = Math.min(...xs) + 1; a < Math.max(...xs); a += 2) for (let b = Math.min(...zs) + 1; b < Math.max(...zs); b += 2) if (inside(ring, a, b)) add(a, b);
  };
  take(first, [x, z]); const one = [...all.values()];
  while (todo.length && !(row && kind !== undefined)) { const at = todo.pop()!; g.near(...at, 0.5, (s) => take(s, at)); }
  return row && kind !== undefined ? one : [...all.values()];
}

/** A scaffold around all of it, up to the top of every part. On a lower part, and on a lower house next to it, it stands on the roof. Null as long as the ground around it is not loaded. */
export function wrap(g: Ground, x: number, z: number, anyway = false): Bay[] | null {
  const parts = objectAt(g, x, z); if (!anyway && parts.some((p) => p.ring.some(([a, b]) => [-3, 3].some((d) => g.height(a + d, b) === null || g.height(a, b + d) === null)))) return null;
  const bays: Bay[] = [], size = ({ ring }: Body) => Math.abs(ring.reduce((a, [px, pz], i) => { const [qx, qz] = ring[(i + 1) % ring.length]; return a + px * qz - qx * pz; }, 0));
  /** Whether two of them would stand in each other. */
  const meet = (a: Bay, b: Bay) => { const c = Math.cos(b.turn), s = Math.sin(b.turn), q = Math.cos(a.turn), r = Math.sin(a.turn); return [0.15, 0.5, 0.85].some((u) => [GAP + 0.15, GAP + DEEP - 0.15].some((v) => { const x = a.x + q * a.wide * u + r * v - b.x, z = a.z - r * a.wide * u + q * v - b.z, along = c * x - s * z, out = s * x + c * z; return along > 0.1 && along < b.wide - 0.1 && out > GAP && out < GAP + DEEP; })); };
  /** From where to where there is room for a scaffold at a place. */
  const room = (mx: number, mz: number, top: number): { low: number; high: number } => {
    const h = g.height(mx, mz), all: Solid[] = []; if (h === null) return { low: top, high: top }; let low = h, high = top;
    g.near(mx, mz, 0.4, (s) => { if (!s.thin && !g.moving.includes(s)) all.push(s); });
    // below a roof of its own there is nothing that anybody sees
    for (const s of all.sort((a, b) => a.base - b.base)) if (s.base <= low + STEP) low = Math.max(low, s.top); else if (s.base < top + 1) high = low;
    return { low, high };
  };
  // the largest first: what is only an ornament on it finds the place taken
  for (const { ring, top } of [...parts].sort((a, b) => size(b) - size(a))) {
    const line = plain(ring, 0.45), area = line.reduce((a, [px, pz], i) => { const [qx, qz] = line[(i + 1) % line.length]; return a + px * qz - qx * pz; }, 0), xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    // columns and posts carry something that has a scaffold of its own
    if (line.length < 3 || Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) < 3.5) continue;
    if (area > 0) line.reverse();
    const mid = GAP + DEEP / 2, sides = line.map(([ax, az], i) => { const [bx, bz] = line[(i + 1) % line.length], l = Math.hypot(bx - ax, bz - az); return { ax, az, l, dx: (bx - ax) / l, dz: (bz - az) / l }; });
    sides.forEach(({ ax, az, l, dx, dz }, i) => {
      if (l < 0.9) return;
      // round a corner that sticks out it goes on if there is room on the next side, in one that goes in it leaves room for it
      const next = sides[(i + 1) % sides.length], bend = Math.atan2(dx * next.dz - dz * next.dx, dx * next.dx + dz * next.dz), to = room(next.ax + next.dx * 0.9 - next.dz * mid, next.az + next.dz * 0.9 + next.dx * mid, top);
      const long = l + (bend < -0.9 ? (to.high - to.low < STEP ? 0 : 1) : bend > 0.9 ? -1 : 0) * (GAP + DEEP), n = Math.max(1, Math.round(long / BAY)), wide = long / n; if (wide < 0.8) return;
      let last: Bay | null = null;
      for (let k = 0; k < n; k++) {
        const px = ax + dx * wide * k, pz = az + dz * wide * k, [a, b, c] = [0.5, 0.1, 0.9].map((u) => room(px + dx * wide * u - dz * mid, pz + dz * wide * u + dx * mid, top)), most = Math.max(a.low, b.low, c.low), least = Math.min(a.low, b.low, c.low), low = most - least < STEP ? least : most, high = Math.min(a.high, b.high, c.high);
        const levels = Math.min(MOST, Math.round((high - low) / LEVEL)), bay: Bay = { x: px, z: pz, turn: Math.atan2(-dz, dx), wide, low, levels, end: k === n - 1 };
        if (levels < 1 || high - low < STEP || bays.some((o) => o.low < low + levels * LEVEL && low < o.low + o.levels * LEVEL && (meet(bay, o) || meet(o, bay)))) { if (last) last.end = true; last = null; } else bays.push(last = bay);
      }
    });
  }
  return bays;
}
