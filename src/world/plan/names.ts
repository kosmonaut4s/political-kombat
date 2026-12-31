import type { Plan } from '../city/source';

type Area = Plan['area'];
export type Kind = 'street' | 'square' | 'park';
/** A name that is written on the large map: along its lines, or level across the middle of a square. */
export interface Name { text: string; kind: Kind; weight: number; lines: { pts: number[]; far: number[] }[]; x: number; z: number; /** metres from one end to the other */ wide: number }
/** A name at its place: x and z in metres and the turn of each letter. */
export interface Label { text: string; kind: Kind; size: number; at: number[] }
/** Something that no name may lie on: metres, and pixels around that point. */
export interface Block { x: number; z: number; left: number; right: number; up: number; down: number }

const inside = (a: Area, x: number, z: number) => x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1;
const hyp = (l: number[], i: number, j: number) => Math.hypot(l[i] - l[j], l[i + 1] - l[j + 1]);
const turned = (l: number[]) => { const out: number[] = []; for (let i = l.length - 2; i >= 0; i -= 2) out.push(l[i], l[i + 1]); return out; };

/** Puts the pieces of a street together to lines as long as possible: the official data end at every crossing. */
export function join(pieces: readonly number[][]): number[][] {
  const left = pieces.map((p) => [...p]), out: number[][] = [];
  const grow = (l: number[]) => {
    for (;;) {
      const n = l.length, dx = l[n - 2] - l[n - 4], dz = l[n - 1] - l[n - 3];
      let best: number[] | null = null, most = 0.5, who = -1;
      left.forEach((p, i) => { for (const q of [p, turned(p)]) if (Math.hypot(q[0] - l[n - 2], q[1] - l[n - 1]) < 1.5) { const ex = q[2] - q[0], ez = q[3] - q[1], same = (dx * ex + dz * ez) / (Math.hypot(dx, dz) * Math.hypot(ex, ez) || 1); if (same > most) { most = same; best = q; who = i; } } });
      if (!best) return l;
      left.splice(who, 1); l = l.concat((best as number[]).slice(2));
    }
  };
  while (left.length) out.push(turned(grow(turned(grow(left.shift()!)))));
  return out;
}

export function readNames(streets: Plan['streets'], area: Area): Name[] {
  return Object.entries(streets).map(([text, pieces]): Name => {
    const kind: Kind = /Tiergarten$/.test(text) ? 'park' : /platz\b|Platz(?! der| des)|^Platz /.test(text) ? 'square' : 'street', all = pieces.flat().flatMap((v, i, l) => (i % 2 === 0 && inside(area, v, l[i + 1]) ? [[v, l[i + 1]]] : [])), xs = all.map((p) => p[0]), zs = all.map((p) => p[1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
    const lines = kind === 'street' ? join(pieces).map((pts) => { const far = [0]; for (let i = 2; i < pts.length; i += 2) far.push(far[far.length - 1] + hyp(pts, i, i - 2)); return { pts, far }; }).sort((a, b) => b.far[b.far.length - 1] - a.far[a.far.length - 1]) : [];
    const long = pieces.reduce((s, p) => { for (let i = 2; i < p.length; i += 2) s += hyp(p, i, i - 2); return s; }, 0);
    // a square is what people look for, although its lines are short
    return { text, kind, lines, x, z, wide: Math.max(...xs) - Math.min(...xs), weight: kind === 'park' ? 1e4 : kind === 'square' ? 420 + long * 2 : long };
  }).sort((a, b) => b.weight - a.weight);
}

/** Pixels from one middle of the same name to the next, around a letter, and from edge to edge of a name and what lies around it. */
const AGAIN = 430, CELL = 48, GAP = 7;

/** Where every name goes at this zoom. Works for the whole city, so that nothing jumps when somebody moves the map; `measure` says how far into a name its letters reach, for a size of 1. */
export function* place(names: readonly Name[], area: Area, zoom: number, measure: (n: Name) => number[], blocks: readonly Block[]): Generator<void, Label[]> {
  const out: Label[] = [], taken = new Map<number, number[]>();
  const cells = (x: number, y: number, r: number, does: (key: number) => void) => { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) does(i * 65536 + j); };
  const free = (x: number, y: number, r: number) => {
    if (!inside(area, (x - r) / zoom, (y - r) / zoom) || !inside(area, (x + r) / zoom, (y + r) / zoom)) return false;
    if (blocks.some((b) => { const dx = x - b.x * zoom, dy = y - b.z * zoom; return dx > -b.left - r && dx < b.right + r && dy > -b.up - r && dy < b.down + r; })) return false;
    let ok = true;
    cells(x, y, r + 14, (key) => { const l = taken.get(key); if (l) for (let i = 0; ok && i < l.length; i += 3) if (Math.hypot(l[i] - x, l[i + 1] - y) < l[i + 2] + r + GAP) ok = false; });
    return ok;
  };
  const put = (n: Name, size: number, at: number[]) => {
    out.push({ text: n.text, kind: n.kind, size, at });
    for (let i = 0; i < at.length; i += 3) { const x = at[i] * zoom, y = at[i + 1] * zoom, r = size * 0.5; cells(x, y, r, (key) => { const l = taken.get(key); if (l) l.push(x, y, r); else taken.set(key, [x, y, r]); }); }
  };
  for (const n of names) {
    yield;
    const near = Math.max(1, Math.min(1.35, zoom ** 0.22)), size = (n.kind === 'park' ? 17 : n.kind === 'square' ? 14.5 : n.weight > 750 ? 15 : n.weight > 330 ? 13.5 : 12.5) * near, reach = measure(n), long = reach[reach.length - 1] * size, middle = (i: number) => (((i ? reach[i - 1] : 0) + reach[i]) / 2) * size;
    if (n.kind !== 'street') {
      // the park is there from the beginning, a square once it is about as large as its name
      if (n.kind === 'square' && Math.max(n.wide, 60) * zoom < long * 0.55) continue;
      for (const up of [0, -20, 20, -38, 38, -60, 60]) {
        const at = reach.flatMap((_, i) => [n.x + (middle(i) - long / 2) / zoom, n.z + up / zoom, 0]);
        if (reach.every((_, i) => free(at[i * 3] * zoom, at[i * 3 + 1] * zoom, size * 0.5))) { put(n, size, at); break; }
      }
      continue;
    }
    const mids: number[] = [];
    for (const { pts, far } of n.lines) {
      const end = far[far.length - 1] * zoom, slots = Math.max(1, Math.floor(end / Math.max(AGAIN, long + 40)));
      if (end < long + 8) break;
      const on = (d: number): [number, number] => { let k = 1; while (k < far.length - 1 && far[k] < d) k++; const u = (d - far[k - 1]) / (far[k] - far[k - 1] || 1), i = k * 2; return [pts[i - 2] + (pts[i] - pts[i - 2]) * u, pts[i - 1] + (pts[i + 1] - pts[i - 1]) * u]; };
      for (let s = 0; s < slots; s++) {
        yield;
        const half = end / slots / 2, room = half - long / 2 - 4;
        let best: number[] | null = null, least = Infinity;
        // what lies further out costs more: once that alone is dearer than the best one, nothing better comes
        for (let off = 0; off <= room && off * 0.35 < least; off += 14) for (const side of off ? [-off, off] : [0]) {
          const from = half * (2 * s + 1) + side - long / 2, [ax, az] = on(from / zoom), [bx, bz] = on((from + long) / zoom);
          // read from left to right; a street that goes straight up is read upwards
          const back = (bx - ax) + (az - bz) * 0.08 < 0, at: number[] = [];
          let bend = 0, was = 0, ok = true;
          for (let i = 0; ok && i < reach.length; i++) {
            const d = back ? from + long - middle(i) : from + middle(i), [px, pz] = on((d - size * 0.45) / zoom), [qx, qz] = on((d + size * 0.45) / zoom), a = back ? Math.atan2(pz - qz, px - qx) : Math.atan2(qz - pz, qx - px), [x, z] = on(d / zoom), turn = i ? Math.abs(Math.atan2(Math.sin(a - was), Math.cos(a - was))) : 0;
            bend += turn; was = a; at.push(x, z, a);
            ok = turn < 0.4 && bend < 1.1 && free(x * zoom, z * zoom, size * 0.5);
          }
          const cost = bend * 160 + off * 0.35;
          if (ok && cost < least) { least = cost; best = at; }
        }
        if (!best) continue;
        const m = Math.floor(best.length / 6) * 3, x = best[m] * zoom, y = best[m + 1] * zoom;
        // both carriageways of a wide street have lines of their own
        if (mids.some((v, i) => i % 2 === 0 && Math.hypot(v - x, mids[i + 1] - y) < AGAIN * 0.72)) continue;
        mids.push(x, y); put(n, size, best);
      }
    }
  }
  return out;
}
