import { MEMORIAL, SIGN, SURF, SURF_LAYERS, SURF_STEP } from '../city/format';
import { BASIN } from '../city/fountain';
import { FOUNTAIN } from '../city/life';
import { toStill, WAR_MEMORIAL, WAR_PLAN } from '../city/places';
import { STALLS } from '../city/stalls';
import { CHUNK, type Chunk, chunkOf, type Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';

/** Somebody in the street. Without `clip` nobody knows what they are doing, and they say nothing. `avatar`: which one of CAST; `guest`: from 0 on one of the heroes. */
export interface Body { x: number; z: number; clip?: string; avatar?: number; own?: number; guest?: number }

/** Metres from which on nothing near is heard any more, and the height of the ears. */
const FAR = 60, EAR = 1.6;
/** Around the memorial for the murdered Jews of Europe there is only wind and rain up to here, and from there on it takes so many metres until the city is back. */
const QUIET = 60, BACK = 40;
/** Where stairs lead down to a train: at the Gate, at Potsdamer Platz, at the Bundestag, at Friedrichstraße and under Alexanderplatz. */
const STATIONS = [[110, 290], [-170, 1040], [-428, -140], [649, -30], [2300, -270]] as const;
/** The arches of the S-Bahn, about, from Hauptbahnhof over Friedrichstraße and Hackescher Markt to Alexanderplatz and on; the square with the clock; and what somebody does who is talking. */
const ARCHES = [[-645, -690], [-62, -500], [560, -130], [1125, -250], [1600, -360], [2210, -225], [2650, 450]] as const, SQUARE = [2322, -302] as const, TALKS: ReadonlySet<string | undefined> = new Set(['talk', 'phone', 'laugh']);
/** Metres from which houses catch the wind, and how high they are for that; and every so manieth shop has a fan over its door. */
const HOUSES = 12, HIGH = 7, FANS = 5;
/** The Gate and Pariser Platz belong to those who walk, whatever the survey calls a road there; the cars know that as well. */
const ON_FOOT = { x0: -102, z0: 215, x1: 60, z1: 370 };
/** The layers of the picture of the ground that make a sound. */
const WATER = SURF_LAYERS.indexOf('water'), ROAD = SURF_LAYERS.indexOf('road'), GREEN = SURF_LAYERS.indexOf('green');
/** Places around the listener at which the ground is looked at. From each of them its picture knows an edge up to `BLIND` metres away. */
const RINGS = [0, 7, 18, 32], TURNS = 8, BLIND = 127 / SURF_STEP;
const SIN = Array.from({ length: TURNS }, (_, i) => Math.sin((i / TURNS) * Math.PI * 2)), COS = Array.from({ length: TURNS }, (_, i) => Math.cos((i / TURNS) * Math.PI * 2));

const number = (cx: number, cz: number) => cx * 4096 + cz;
/** 1 up to `full` metres, then less as in the open air, and nothing at `most`. */
export const near = (d: number, full: number, most: number): number => (d <= full ? 1 : d >= most ? 0 : (full / d) * (1 - (d - full) / (most - full)));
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
  readonly green = new Heard(); readonly vent = new Heard(); readonly arches = new Heard(); readonly clock = new Heard(); readonly fountain = new Heard();
  private readonly all = [this.neon, this.screen, this.water, this.road, this.stall, this.crowd, this.station, this.green, this.vent, this.arches, this.clock, this.fountain];
  /** from 0 to 1: rain that falls on leaves or grass, a roof over the head, the silence of a memorial, trees all around, and houses that catch the wind */
  leaves = 0; roof = 0; calm = 0; wood = 0; walls = 0;
  /** the nearest of the people, for their steps, and how far away they are */
  walker: Body | null = null; away = 0;
  /** the same for somebody who is talking */
  speaker: Body | null = null; apart = 0;
  private readonly chunks = new Map<number, Chunk>();
  private head = 0;

  constructor(private readonly ground: Ground) {}

  add(c: Chunk): void { if (c.city) this.chunks.set(number(c.cx, c.cz), c); }
  remove(key: string): void { const [cx, cz] = key.split('_'); this.chunks.delete(number(+cx, +cz)); }
  /** Not in the city at all. */
  get empty(): boolean { return this.chunks.size === 0; }

  listen(x: number, z: number, people: readonly Body[]): void {
    const { neon, screen, crowd, stall, station, vent } = this, ear = (this.ground.height(x, z) ?? 0) + EAR;
    for (const h of this.all) h.clear();
    let under = 0, wood = 0;
    for (const { cx, cz, city } of this.chunks.values()) {
      const lx = x - cx * CHUNK, lz = z - cz * CHUNK, { signs, lamps, trees } = city!.a;
      if (lx < -FAR || lz < -FAR || lx > CHUNK + FAR || lz > CHUNK + FAR) continue;
      for (let k = 0; k < signs.length; k += 9) {
        const dx = signs[k] / 100 - lx, dz = signs[k + 2] / 100 - lz, type = signs[k + 6]; if (Math.abs(dx) > FAR || Math.abs(dz) > FAR) continue;
        const d = Math.hypot(dx, dz, signs[k + 1] / 100 - ear);
        if (type === SIGN.band || type === SIGN.blade) { neon.put(near(d, 4, 30), dx, dz); if ((k / 9) % FANS === 0) vent.put(0.8 * near(d, 2.5, 16), dx, dz); } else screen.put(near(d, 12, FAR), dx, dz);
      }
      for (let k = 0; k < lamps.length; k += 6) { const dx = lamps[k] / 100 - lx, dz = lamps[k + 2] / 100 - lz; if (Math.abs(dx) < 9 && Math.abs(dz) < 9) neon.put(0.2 * near(Math.hypot(dx, dz), 1.5, 9), dx, dz); }
      for (let k = 0; k < trees.length; k += 6) {
        // metres to the edge of its crown
        const d = Math.hypot(trees[k] / 100 - lx, trees[k + 2] / 100 - lz) - trees[k + 4] / 20; if (d > 20) continue;
        under = Math.max(under, Math.min(1, (1 - d) / 2.5)); wood += near(d, 2, 20) ** 2;
      }
    }
    this.wood = Math.min(1, Math.sqrt(wood) * 0.45);
    this.seek(WATER, x, z, this.water, 4, 34); this.seek(ROAD, x, z, this.road, 6, 40); this.seek(GREEN, x, z, this.green, 2, 30);
    this.leaves = Math.max(under, 0.5 * this.wood, this.green.level === 1 ? 0.55 : 0);
    for (const s of STALLS) if (s.kind !== 'kaffee') { const dx = s.x - x, dz = s.z - z; stall.put(near(Math.hypot(dx, dz), 2.5, 24), dx, dz); }
    for (const [sx, sz] of STATIONS) station.put(near(Math.hypot(sx - x, sz - z), 14, 110), sx - x, sz - z);
    this.clock.put(near(Math.hypot(SQUARE[0] - x, SQUARE[1] - z), 30, 170), SQUARE[0] - x, SQUARE[1] - z); this.track(x, z);
    this.fountain.put(near(Math.max(0, Math.hypot(FOUNTAIN.x - x, FOUNTAIN.z - z) - BASIN.step), 12, 55), FOUNTAIN.x - x, FOUNTAIN.z - z);
    this.walker = this.speaker = null; this.away = this.apart = 10;
    for (const p of people) {
      const dx = p.x - x, dz = p.z - z; if (Math.abs(dx) > 32 || Math.abs(dz) > 32) continue;
      const d = Math.hypot(dx, dz); crowd.put(0.4 * near(d, 3, 32), dx, dz);
      if (d < this.away) { this.away = d; this.walker = p; }
      if (d < this.apart && TALKS.has(p.clip) && !(p.guest! >= 0)) { this.apart = d; this.speaker = p; }
    }
    for (const h of this.all) h.sum();
    this.roof = 0; this.head = ear + 0.5; this.ground.near(x, z, 0.05, this.covers); this.head = ear + HIGH; this.walls = 0; this.ground.near(x, z, HOUSES, this.catches); this.walls = Math.min(1, this.walls);
    const memorial = Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)), war = Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z);
    this.calm = 1 - Math.min(rise(memorial, QUIET, QUIET + BACK), rise(war, WAR_PLAN.quiet, WAR_PLAN.quiet + BACK), rise(toStill(x, z), 0, BACK));
  }
  private readonly covers = (s: Solid, e: { readonly d: number }): void => { if (e.d < 0 && s.base > this.head) this.roof = 1; };

  private readonly catches = (s: Solid, e: { readonly d: number }): void => { if (s.top > this.head) this.walls += 0.7 * (1 - Math.max(0, e.d) / HOUSES); };
  /** The nearest place of the arches. */
  private track(x: number, z: number) {
    let best = Infinity, bx = 0, bz = 0;
    for (let i = 1; i < ARCHES.length; i++) {
      const [ax, az] = ARCHES[i - 1], dx = ARCHES[i][0] - ax, dz = ARCHES[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))), px = ax + dx * u - x, pz = az + dz * u - z, d = Math.hypot(px, pz);
      if (d < best) { best = d; bx = px; bz = pz; }
    }
    this.arches.put(near(best, 40, 900), bx, bz);
  }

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
