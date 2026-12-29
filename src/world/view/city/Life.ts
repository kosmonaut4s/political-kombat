import { Group, type Object3D } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { GLOW, GLOW_MOST, SURF, SURF_STEP } from '../../city/format';
import { toStill, WAR_MEMORIAL, WAR_PLAN } from '../../city/places';
import { STALLS } from '../../city/stalls';
import { CHUNK, type Chunk, chunkOf, keyOf } from '../../core/chunk';
import { Ground } from '../../core/Ground';
import { toMemorial } from './BuildingsShape';
import { Fox, makeFox, type Woods } from './LifeFox';
import { Flocks, makePigeons, type Terrain } from './LifePigeons';
import { makeRobots, Robots } from './LifeRobots';
import type { Copies } from './LifeShape';
import { SPRITE, Sprites } from './LifeSprites';
import { HUES, makeStalls, showStalls, type Stalls } from './LifeStalls';
import type { Frame, Layer, Shared } from './shared';

/** For each level: metres up to which a stall is drawn, flocks, birds in each of them, and robots. */
const LEVEL: Readonly<Record<QualityId, readonly [far: number, flocks: number, birds: number, robots: number]>> = { LOW: [130, 1, 8, 1], MEDIUM: [160, 2, 11, 2], HIGH: [190, 3, 14, 4], ULTRA: [220, 3, 14, 5] };
/** Metres up to which a stall steams, from the memorials to whatever lives here, and x of the last grass that is a park. */
const STEAM = 60, QUIET = 60, PARK = -95;

/** The ground as those who live on it see it. */
export class Haunts implements Terrain, Woods {
  private readonly ground = new Ground();
  private readonly chunks = new Map<string, Chunk>();
  add(c: Chunk) { this.ground.add(c); this.chunks.set(keyOf(c.cx, c.cz), c); }
  remove(key: string) { this.ground.remove(key); this.chunks.delete(key); }
  height(x: number, z: number) { return this.ground.height(x, z); }
  /** Metres into the road (0), the grass (1) or the water (2), below 0 outside of it. */
  private into(plane: number, x: number, z: number): number {
    const cx = chunkOf(x), cz = chunkOf(z), a = this.chunks.get(keyOf(cx, cz))?.city?.a.surf;
    return a ? (a[(plane * SURF + Math.round((z - cz * CHUNK) * 2)) * SURF + Math.round((x - cx * CHUNK) * 2)] - 128) / SURF_STEP : plane === 1 ? -99 : 99;
  }
  /** Nothing stands within `r` metres, and nobody is to be left in peace here. */
  private open(x: number, z: number, r: number): boolean {
    const h = this.height(x, z); if (h === null || toMemorial(x, z) < QUIET || Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) < WAR_PLAN.quiet || toStill(x, z) < 0) return false;
    let free = true; this.ground.near(x, z, r, (s) => { if (s.base < h + 2.4 && s.top > h + 0.12) free = false; });
    return free;
  }
  free(x: number, z: number, r: number): boolean {
    if (this.into(0, x, z) > -r || this.into(1, x, z) > -r || this.into(2, x, z) > -r || !this.open(x, z, r) || this.ground.low(x, z, r + 0.2).length || STALLS.some((s) => Math.hypot(s.x - x, s.z - z) < 3.6 + r)) return false;
    // not on the stairs down to a station
    const h = this.height(x, z)!; return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => Math.abs((this.height(x + a, z + b) ?? 99) - h) < 0.1 + r * 0.12);
  }
  green(x: number, z: number): boolean { return x < PARK && this.into(1, x, z) > 1 && this.open(x, z, 0.5); }
}

/** What else lives and steams in the streets: stalls, pigeons, little robots, a fox. */
export class Life implements Layer {
  private readonly root = new Group();
  private readonly haunts = new Haunts();
  private d = new Disposer();
  private level: QualityId | null = null;
  private stalls!: Stalls; private sprites!: Sprites; private birds!: Copies; private carts!: Copies; private hide!: Copies;
  private flocks!: Flocks; private robots!: Robots;
  private readonly fox = new Fox();
  private unseen: Object3D[] = [];

  constructor(private readonly s: Shared) { this.root.userData.layer = true; s.world.add(this.root); }

  quality() {
    const { s, root } = this, { q } = s;
    if (this.level === q.id) return;
    this.level = q.id; this.clear();
    const d = this.d = new Disposer(), fine = q.density > 0.5, [, flocks, birds, robots] = LEVEL[q.id];
    this.stalls = makeStalls(d, s, fine); this.sprites = new Sprites(d, s, 220); this.flocks = new Flocks(flocks, birds); this.robots = new Robots(robots);
    this.birds = makePigeons(d, s, fine, flocks * birds); this.carts = makeRobots(d, s, this.stalls.art, fine, robots); this.hide = makeFox(d, s, fine);
    root.add(this.stalls.solid.mesh, this.stalls.light.mesh, this.birds.mesh, this.carts.mesh, this.hide.mesh, this.sprites.all.mesh);
    // the ground is too rough in the grass, and what is soft would only cost time in the mirror
    this.unseen = [this.stalls.light.mesh, this.hide.mesh, this.sprites.all.mesh];
  }

  add(c: Chunk) { this.haunts.add(c); pour(this.s, c); }
  remove(key: string) { this.haunts.remove(key); }

  /** where two fight on the pavement: the robots keep away from there */
  fight: { x: number; z: number } | null = null;
  update({ time, dt: real, x, z }: Frame) {
    const { stalls, sprites, haunts, flocks, robots, fox, birds, carts, hide, s } = this, dt = Math.min(real, 0.1), far = LEVEL[s.q.id][0], fine = s.q.density > 0.5;
    showStalls(stalls, haunts, x, z, far); this.steam(time, x, z, far, fine);
    flocks.update(dt, haunts, x, z); birds.show(flocks.write(birds.data)); robots.update(dt, haunts, x, z, this.fight); carts.show(robots.write(carts.data)); fox.update(dt, haunts, x, z);
    for (const f of flocks.flocks) if (f.there && f.air < 0) for (const b of f.birds) sprites.put(SPRITE.shade, b.x, b.y + 0.02, b.z, 0.62, 0, 0, 0.42);
    for (const b of robots.all) if (b.there) {
      const sx = Math.sin(b.yaw), cz = Math.cos(b.yaw); sprites.put(SPRITE.shade, b.x, b.y + 0.02, b.z, 0.85, 0, 0, 1.15);
      sprites.put(SPRITE.pool, b.x + sx * 0.95, b.y + 0.03, b.z + cz * 0.95, 0.22, 0, 0, 1.6); sprites.put(SPRITE.glow, b.x + sx * 0.36, b.y + 0.38 + b.tilt * 0.5, b.z + cz * 0.36, 0.05, 0.4, 0.6, 0.75);
    }
    if (fox.seen > 0) {
      hide.data.set([fox.x, fox.y, fox.z, fox.yaw, fox.phase % 1000, Math.min(1, fox.pace / 1.7), fox.head, fox.seen]); sprites.put(SPRITE.shade, fox.x, fox.y + 0.03, fox.z, 0.6 * fox.seen, 0, 0, 1);
      const a = fox.yaw + fox.head, e = Math.max(0, Math.cos(a - Math.atan2(x - fox.x, z - fox.z))) * fox.seen; sprites.put(SPRITE.glow, fox.x + Math.sin(fox.yaw) * 0.25 + Math.sin(a) * 0.2, fox.y + 0.53, fox.z + Math.cos(fox.yaw) * 0.25 + Math.cos(a) * 0.2, 0.22 * e, 0.42 * e, 0.07 * e, 0.34);
    }
    hide.show(fox.seen > 0 ? 1 : 0); sprites.show();
  }

  /** Everything soft around the stalls: their shade, the light before them, and the steam that takes the colour of the neon. */
  private steam(time: number, x: number, z: number, far: number, fine: boolean) {
    const { sprites, haunts } = this;
    for (const { x: sx, z: sz, turn, kind } of STALLS) {
      const y = haunts.height(sx, sz), away = Math.hypot(sx - x, sz - z);
      if (y === null || away > far) continue;
      const c = Math.cos(turn), n = Math.sin(turn), [one, two] = HUES[kind], put = (what: number, a: number, h: number, b: number, r: number, g: number, l: number, size: number, life?: number) => sprites.put(what, sx + a * c + b * n, y + h, sz + b * c - a * n, r, g, l, size, life);
      const h = (u: number, v: number) => haunts.height(sx + u, sz + v) ?? y, east = (h(2, 0) - h(-2, 0)) / 4, south = (h(0, 2) - h(0, -2)) / 4;
      put(SPRITE.shade, 0, 0.03, 0, 0.9, east, south, 4.8);
      if (fine) { put(SPRITE.pool, 0, 0.04 + (east * n + south * c) * 2.2, 2.2, 0.5, east, south, 9); put(SPRITE.glow, 0, 3.2, 0.5, one[0] * 0.11, one[1] * 0.11, one[2] * 0.11, 8); put(SPRITE.glow, 0, 1.7, 1.4, 0.09, 0.04, 0.012, 6); }
      if (away > STEAM) continue;
      // out of the chimney past the neon, and off the grill
      const all = fine ? 9 : 4, few = fine ? 5 : 2;
      for (let i = 0; i < all; i++) { const t = time * 0.2 + i / all + sx, l = t - Math.floor(t), w = Math.floor(t) * 2.4 + i; put(SPRITE.steam, 1.15 - l * l * 1.9 + Math.sin(w) * 0.1, 3.1 + l * 3.4, -0.4 + l * 0.7, 0.12 + one[0] * 0.5, 0.1 + one[1] * 0.5, 0.18 + one[2] * 0.5, 0.5 + l * 2.5, l); }
      for (let i = 0; i < few; i++) { const t = time * 0.36 + i / few + sz, l = t - Math.floor(t); put(SPRITE.steam, -0.6 + Math.sin(i * 2.4) * 0.3 + l * 0.2, 1.2 + l * 0.95, 0.62 + l * 0.75, 0.7 + two[0] * 0.1, 0.42 + two[1] * 0.1, 0.24 + two[2] * 0.1, 0.22 + l * 0.75, l); }
    }
  }
  hidden() { return this.unseen; }
  /** Every kind of copy has a geometry of its own around the shared shape, and nobody else puts that one away. */
  private clear() { for (const o of this.root.children) (o as { geometry?: { dispose(): void } }).geometry?.dispose(); this.root.clear(); this.d.dispose(); }
  dispose() { this.root.removeFromParent(); this.clear(); }
}

/** Metres that the light of a stall reaches on the ground before it, and how bright it is. */
const REACH = 11, BRIGHT = 2.6, WARM = [1, 0.5, 0.16];
/** Adds the light of the stalls to that of the lamps, so that the wet ground, the walls and whoever queues have it on them. Props has put its own into the same picture before. */
function pour(s: Shared, c: Chunk) {
  const { image } = s.glow.texture, data = image.data as Uint8Array, tiles = image.width / GLOW, wrap = (v: number) => (((v % tiles) + tiles) % tiles) * GLOW, ox = c.cx * CHUNK, oz = c.cz * CHUNK;
  let some = false;
  for (const { x, z, turn } of STALLS) {
    const mx = x + Math.sin(turn) * 1.9 - ox, mz = z + Math.cos(turn) * 1.9 - oz;
    for (let j = Math.max(0, Math.ceil((mz - REACH) / 2)); j <= Math.min(GLOW - 1, (mz + REACH) / 2); j++) for (let i = Math.max(0, Math.ceil((mx - REACH) / 2)); i <= Math.min(GLOW - 1, (mx + REACH) / 2); i++) {
      const f = 1 - ((i * 2 - mx) ** 2 + (j * 2 - mz) ** 2) / REACH ** 2, o = ((wrap(c.cz) + j) * image.width + wrap(c.cx) + i) * 4;
      // it is stored as a root, so the squares are what adds up
      if (f > 0) for (let p = 0; p < 3; p++) { data[o + p] = Math.min(255, Math.sqrt(data[o + p] ** 2 + (255 ** 2 * BRIGHT * WARM[p] * f ** 3) / GLOW_MOST)); some = true; }
    }
  }
  if (some) s.glow.texture.needsUpdate = true;
}
