import { MEMORIAL, SIGN, SURF, SURF_LAYERS, SURF_STEP } from '../city/format';
import { toStill, WAR_MEMORIAL, WAR_PLAN } from '../city/places';
import { STALLS } from '../city/stalls';
import { CHUNK, type Chunk, chunkOf, type Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';

export interface Body { x: number; z: number }

/** Metres from which on nothing near is heard any more, and the height of the ears. */
const FAR = 60, EAR = 1.6;
/** Around the memorial for the murdered Jews of Europe there is only wind and rain up to here, and from there on it takes so many metres until the city is back. */
const QUIET = 60, BACK = 40;
/** Where stairs lead down to a train: at the Gate, at Potsdamer Platz and at the Bundestag. */
const STATIONS = [[110, 290], [-170, 1040], [-428, -140]] as const;
/** The Gate and Pariser Platz belong to those who walk, whatever the survey calls a road there; the cars know that as well. */
const ON_FOOT = { x0: -102, z0: 215, x1: 60, z1: 370 };
/** The layers of the picture of the ground that make a sound. */
const WATER = SURF_LAYERS.indexOf('water'), ROAD = SURF_LAYERS.indexOf('road');
/** Places around the listener at which the ground is looked at. From each of them its picture knows an edge up to `BLIND` metres away. */
const RINGS = [0, 7, 18, 32], TURNS = 8, BLIND = 127 / SURF_STEP;
const SIN = Array.from({ length: TURNS }, (_, i) => Math.sin((i / TURNS) * Math.PI * 2)), COS = Array.from({ length: TURNS }, (_, i) => Math.cos((i / TURNS) * Math.PI * 2));

const number = (cx: number, cz: number) => cx * 4096 + cz;
/** 1 up to `full` metres, then less as in the open air, and nothing at `most`. */
const near = (d: number, full: number, most: number): number => (d <= full ? 1 : d >= most ? 0 : (full / d) * (1 - (d - full) / (most - full)));
const rise = (v: number, from: number, to: number): number => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };

/** Everything of one kind that can be heard: how loud, from 0 to 1, and how far to the east and the south its middle is. */
export class Heard {
  level = 0; dx = 0; dz = 0;
  clear() { this.level = this.dx = this.dz = 0; }
  /** One more. Sounds that have nothing to do with each other add up like their powers. */
  put(level: number, dx: number, dz: number) { const p = level * level; this.level += p; this.dx += dx * p; this.dz += dz * p; }
  sum() { const p = this.level; if (p > 0) { this.dx /= p; this.dz /= p; this.level = Math.min(1, Math.sqrt(p)); } }
}

/** What there is to hear at a place in the city, from the pieces that are loaded. No sound here, so that a test can walk through Berlin and ask. */
export class Surroundings {
  readonly neon = new Heard(); readonly screen = new Heard(); readonly water = new Heard(); readonly road = new Heard(); readonly stall = new Heard(); readonly crowd = new Heard(); readonly station = new Heard();
  private readonly all = [this.neon, this.screen, this.water, this.road, this.stall, this.crowd, this.station];
  /** from 0 to 1: rain that falls on leaves, a roof over the head, and the silence of a memorial */
  leaves = 0; roof = 0; calm = 0;
  /** the nearest of the people, for their steps, and how far away they are */
  walker: Body | null = null; away = 0;
  private readonly chunks = new Map<number, Chunk>();
  private head = 0;

  constructor(private readonly ground: Ground) {}

  add(c: Chunk): void { if (c.city) this.chunks.set(number(c.cx, c.cz), c); }
  remove(key: string): void { const [cx, cz] = key.split('_'); this.chunks.delete(number(+cx, +cz)); }
  /** Not in the city at all. */
  get empty(): boolean { return this.chunks.size === 0; }

  listen(x: number, z: number, people: readonly Body[]): void {
    const { neon, screen, crowd, stall, station } = this, ear = (this.ground.height(x, z) ?? 0) + EAR;
    for (const h of this.all) h.clear();
    let under = 0, wood = 0;
    for (const { cx, cz, city } of this.chunks.values()) {
      const lx = x - cx * CHUNK, lz = z - cz * CHUNK, { signs, lamps, trees } = city!.a;
      if (lx < -FAR || lz < -FAR || lx > CHUNK + FAR || lz > CHUNK + FAR) continue;
      for (let k = 0; k < signs.length; k += 9) {
        const dx = signs[k] / 100 - lx, dz = signs[k + 2] / 100 - lz, type = signs[k + 6]; if (Math.abs(dx) > FAR || Math.abs(dz) > FAR) continue;
        const d = Math.hypot(dx, dz, signs[k + 1] / 100 - ear);
        if (type === SIGN.band || type === SIGN.blade) neon.put(near(d, 4, 30), dx, dz); else screen.put(near(d, 12, FAR), dx, dz);
      }
      for (let k = 0; k < lamps.length; k += 6) { const dx = lamps[k] / 100 - lx, dz = lamps[k + 2] / 100 - lz; if (Math.abs(dx) < 9 && Math.abs(dz) < 9) neon.put(0.2 * near(Math.hypot(dx, dz), 1.5, 9), dx, dz); }
      for (let k = 0; k < trees.length; k += 6) {
        // metres to the edge of its crown
        const d = Math.hypot(trees[k] / 100 - lx, trees[k + 2] / 100 - lz) - trees[k + 4] / 20; if (d > 20) continue;
        under = Math.max(under, Math.min(1, (1 - d) / 2.5)); wood += near(d, 2, 20) ** 2;
      }
    }
    this.leaves = Math.max(under, 0.5 * Math.min(1, Math.sqrt(wood) * 0.45));
    this.seek(WATER, x, z, this.water, 4, 34); this.seek(ROAD, x, z, this.road, 6, 40);
    for (const s of STALLS) if (s.kind !== 'kaffee') { const dx = s.x - x, dz = s.z - z; stall.put(near(Math.hypot(dx, dz), 2.5, 24), dx, dz); }
    for (const [sx, sz] of STATIONS) station.put(near(Math.hypot(sx - x, sz - z), 14, 110), sx - x, sz - z);
    this.walker = null; this.away = 10;
    for (const p of people) {
      const dx = p.x - x, dz = p.z - z; if (Math.abs(dx) > 32 || Math.abs(dz) > 32) continue;
      const d = Math.hypot(dx, dz); crowd.put(0.4 * near(d, 3, 32), dx, dz);
      if (d < this.away) { this.away = d; this.walker = p; }
    }
    for (const h of this.all) h.sum();
    this.roof = 0; this.head = ear + 0.5; this.ground.near(x, z, 0.05, this.covers);
    const memorial = Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)), war = Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z);
    this.calm = 1 - Math.min(rise(memorial, QUIET, QUIET + BACK), rise(war, WAR_PLAN.quiet, WAR_PLAN.quiet + BACK), rise(toStill(x, z), 0, BACK));
  }
  private readonly covers = (s: Solid, e: { readonly d: number }): void => { if (e.d < 0 && s.base > this.head) this.roof = 1; };

  /** The nearest place where the ground is of one kind. */
  private seek(layer: number, x: number, z: number, out: Heard, full: number, most: number) {
    let best = most, least = Infinity, way = 0;
    for (const r of RINGS) for (let i = 0; i < (r ? TURNS : 1); i++) {
      const px = x + SIN[i] * r, pz = z + COS[i] * r, c = this.chunks.get(number(chunkOf(px), chunkOf(pz)));
      if (!c || (layer === ROAD && px > ON_FOOT.x0 && px < ON_FOOT.x1 && pz > ON_FOOT.z0 && pz < ON_FOOT.z1)) continue;
      const u = Math.round((px - c.cx * CHUNK) * 2), v = Math.round((pz - c.cz * CHUNK) * 2), edge = (128 - c.city!.a.surf[(layer * SURF + v) * SURF + u]) / SURF_STEP; if (edge >= BLIND) continue;
      best = Math.min(best, Math.max(0, r + edge));
      // inside of it the way to the edge is negative, so the ring is lowest where it lies
      if (r && r + edge < least) { least = r + edge; way = i; }
    }
    out.put(near(best, full, most), SIN[way] * best, COS[way] * best);
  }
}
