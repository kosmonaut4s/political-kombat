import { DECK, railNear } from '../../city/hochbahn';
import { tr } from '@/i18n';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Object3D, Vector3 } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { GLOW, GLOW_MOST, SURF, SURF_STEP } from '../../city/format';
import { toStill, WAR_MEMORIAL, WAR_PLAN } from '../../city/places';
import { ARENAS } from '../../city/arenas';
import { STALLS } from '../../city/stalls';
import { CHUNK, type Chunk, chunkOf, keyOf } from '../../core/chunk';
import { Ground } from '../../core/Ground';
import { FILES } from '../../guide/guide';
import { Taxi } from '../../guide/Taxi';
import { DRONE, Drones } from '../../guide/drones';
import { Press } from '../../guide/Press';
import { WORKER, Workers } from '../../guide/workers';
import { toMemorial } from './BuildingsShape';
import { Fox, makeFox, type Woods } from './LifeFox';
import { Flocks, makePigeons, type Terrain } from './LifePigeons';
import { CAB, FOX, type Ghost, Ghosts, PIGEON, ROBOT, type Row } from '../../online/creatures';
import type { Cab } from '../../play/seat';
import { type Carts, dressRobots } from './LifeRobotLook';
import { Poses } from './LifeRobotPose';
import { CLEAR, type Robot, Robots } from './LifeRobots';
import { type Copies, EACH, warm } from './LifeShape';
import { SPRITE, Sprites } from './LifeSprites';
import { HUES, makeStalls, showStalls, type Stalls } from './LifeStalls';
import { CABS, DUST, loadTaxis, type RoboTaxis } from './RoboTaxi';
import { type Frame, type Layer, type Shared, uStill } from './shared';
import { DRONE_SPRITES, DroneShow } from './DroneShow';
import { WORKER_SPRITES, WorkerShow } from './Workers';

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
  sweep(...way: Parameters<Ground['sweep']>) { return this.ground.sweep(...way); }
  /** Metres into the road (0), the grass (1) or the water (2), below 0 outside of it. */
  private into(plane: number, x: number, z: number): number {
    const cx = chunkOf(x), cz = chunkOf(z), a = this.chunks.get(keyOf(cx, cz))?.city?.a.surf;
    return a ? (a[(plane * SURF + Math.round((z - cz * CHUNK) * 2)) * SURF + Math.round((x - cx * CHUNK) * 2)] - 128) / SURF_STEP : plane === 1 ? -99 : 99;
  }
  private hushed(x: number, z: number): boolean { return toMemorial(x, z) < QUIET || Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) < WAR_PLAN.quiet || toStill(x, z) < 0; }
  /** Nothing stands within `r` metres, and nobody is to be left in peace here. */
  private open(x: number, z: number, r: number): boolean {
    const h = this.height(x, z); if (h === null || this.hushed(x, z)) return false;
    let free = true; this.ground.near(x, z, r, (s) => { if (s.base < h + 2.4 && s.top > h + 0.12) free = false; });
    return free;
  }
  free(x: number, z: number, r: number): boolean {
    if (this.into(0, x, z) > -r || this.into(1, x, z) > -r || this.into(2, x, z) > -r || !this.open(x, z, r) || this.ground.low(x, z, r + 0.2).length || STALLS.some((s) => Math.hypot(s.x - x, s.z - z) < 3.6 + r) || ARENAS.some((s) => Math.hypot(s.x - x, s.z - z) < 8 + r)) return false;
    // not on the stairs down to a station
    const h = this.height(x, z)!; return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => Math.abs((this.height(x + a, z + b) ?? 99) - h) < 0.1 + r * 0.12);
  }
  /** What a metre costs a robot that shows somebody the way: it may cross roads and grass, but no water, no stairs and no memorial. */
  roll(x: number, z: number): number | null {
    const h = this.height(x, z); if (h === null || this.into(2, x, z) > -0.6 || this.hushed(x, z) || STALLS.some((s) => Math.hypot(s.x - x, s.z - z) < 3) || ARENAS.some((s) => Math.hypot(s.x - x, s.z - z) < 7)) return null;
    if ([[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, b]) => Math.abs((this.height(x + a, z + b) ?? 99) - h) > 0.3)) return null;
    let free = !this.ground.low(x, z, 0.6).length; if (free) this.ground.near(x, z, 0.45, (s) => { if (s.base < h + 1.3 && s.top > h + 0.12) free = false; });
    return free ? (this.into(0, x, z) > 0 ? 1.6 : this.into(1, x, z) > 0 ? 1.3 : 1) : null;
  }
  /** Room for a taxi and whoever gets out of it: nothing beside it and nothing above. */
  dock(x: number, z: number): boolean {
    const h = this.height(x, z); if (h === null || this.roll(x, z) === null) return false;
    let free = true; this.ground.near(x, z, 3.1, (s) => { if (s.top > h + 0.25) free = false; });
    return free && !this.ground.low(x, z, 3.1).length && Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).every((a) => this.roll(x + Math.sin(a) * 2.4, z + Math.cos(a) * 2.4) !== null) && railNear(x, z).away > DECK + 3;
  }
  green(x: number, z: number): boolean { return x < PARK && this.into(1, x, z) > 1 && this.open(x, z, 0.5); }
}

/** Room for what belongs to the other players, and metres up to which it counts as being here. */
const GUESTS = { birds: 126, robots: 24 }, FORGOTTEN = 60;
/** For each level: metres up to which a robot is drawn in full, and how many of them at most. */
const CLOSE: Readonly<Record<QualityId, readonly [far: number, most: number]>> = { LOW: [5, 1], MEDIUM: [9, 2], HIGH: [15, 4], ULTRA: [22, 6] };
/** What else lives and steams in the streets: stalls, pigeons, little robots, a fox. */
export class Life implements Layer {
  private readonly root = new Group();
  private readonly haunts = new Haunts();
  private d = new Disposer();
  private level: QualityId | null = null;
  private stalls!: Stalls; private sprites!: Sprites; private birds!: Copies; private hide!: Copies;
  /** the robots, as soon as their model is there, and how each of them moves on its wheels */
  private carts: Carts | null = null; private readonly poses = new Poses();
  private flocks!: Flocks; readonly robots = new Robots(0);
  readonly taxi = new Taxi(this.robots, this.haunts); /** how those who are a taxi now are drawn, once their model is there */ private taxis: RoboTaxis | null = null;
  /** the robots that work, and how they are drawn */
  readonly workers = new Workers(); readonly drones = new Drones(); readonly press = new Press(); private show: WorkerShow | null = null; private flies: DroneShow | null = null; /** the small robot whose parcel somebody looks into, and since when */ private looks = { id: -1, at: 0 }; private clock = 0; private readonly pieces = new Map<string, Chunk>();
  /** secret files that nobody has found yet, one mesh for each */
  private files = new Group();
  found: readonly string[] = [];
  private readonly fox = new Fox();
  private unseen: Object3D[] = [];

  constructor(private readonly s: Shared) { this.root.userData.layer = true; s.world.add(this.root); this.robots.workers = this.workers.all; }

  quality() {
    const { s, root } = this, { q } = s;
    if (this.level === q.id) return;
    this.level = q.id; this.clear();
    const d = this.d = new Disposer(), fine = q.density > 0.5, [, flocks, birds, robots] = LEVEL[q.id];
    this.stalls = makeStalls(d, s, fine); this.sprites = new Sprites(d, s, 220 + GUESTS.birds + (GUESTS.robots + robots) * 8 + CABS * (3 + DUST) + WORKER_SPRITES + DRONE_SPRITES); this.flocks = new Flocks(flocks, birds); this.robots.resize(robots);
    this.birds = makePigeons(d, s, fine, flocks * birds + GUESTS.birds); this.hide = makeFox(d, s, fine);
    this.files = files(d); root.add(this.files);
    root.add(this.stalls.solid.mesh, this.stalls.light.mesh, this.birds.mesh, this.hide.mesh, this.sprites.all.mesh);
    // the ground is too rough in the grass, and what is soft would only cost time in the mirror
    this.unseen = [this.stalls.light.mesh, this.hide.mesh, this.sprites.all.mesh];
    const show = this.show = new WorkerShow(s, d, this.workers, () => this.d !== d); root.add(show.root); for (const [key, c] of this.pieces) show.add(c, key); root.add((this.flies = new DroneShow(s, d, this.drones, this.press, () => this.d !== d)).root);
    // nobody talks to a robot that cannot be seen
    void this.dress(d, CLOSE[q.id][1], robots + GUESTS.robots).catch((e: unknown) => { console.warn('robot.glb', e); if (this.d === d) this.robots.resize(0); });
  }
  /** Loads the robots and has their shader made beside the pictures: the world is not drawn straight onto the screen, and other colours need another program. */
  private async dress(d: Disposer, close: number, most: number) {
    const { s, root } = this, gone = () => this.d !== d, carts = await dressRobots(d, s, gone, close, most); if (!carts) return;
    await warm(s, root, carts.near.mesh); if (gone()) { carts.near.mesh.geometry.dispose(); carts.far.mesh.geometry.dispose(); return; }
    root.add(carts.near.mesh, carts.far.mesh); this.carts = carts;
    const taxis = await loadTaxis(s, d, gone); if (!taxis) return; root.add(taxis.root); this.unseen.push(...taxis.unseen); this.taxis = taxis;
  }

  add(c: Chunk, key: string) { this.haunts.add(c); pour(this.s, c); this.pieces.set(key, c); this.show?.add(c, key); }
  remove(key: string) { this.haunts.remove(key); this.pieces.delete(key); this.show?.remove(key); }

  /** Whether somebody small on wheels gets there, see Haunts. */
  roll(x: number, z: number): number | null { return this.haunts.roll(x, z); }

  // --- the other players, see online/Others.ts: everybody sees the creatures of all of them
  private readonly ghosts = new Ghosts();
  /** Where the others are who are near. */
  set others(list: readonly { x: number; z: number }[]) { this.flocks.others = this.robots.others = this.fox.others = this.company = list; }
  private company: readonly { x: number; z: number }[] = [];
  /** the taxis of the others as they are drawn, see online/Others.ts, and what one of them has told of theirs */
  cabs: readonly Cab[] = [];
  cabOf(from: number): Ghost | undefined { return this.ghosts.all.get(`${from}/${CAB}/0`); }
  hear(from: number, rows: readonly Row[]) { this.ghosts.hear(from, rows.filter((r) => r.kind !== WORKER && r.kind !== DRONE)); this.workers.hear(from, rows); this.drones.hear(from, rows); }
  tell(): Row[] {
    const { robots, fox, taxi } = this, row = { turn: 0, busy: false, up: false, a: 0, b: 0, c: 0 }, out: Row[] = [...this.workers.tell(), ...this.drones.tell()];
    for (const b of robots.all) if (b.there) out.push({ ...row, kind: ROBOT, id: b.id, turn: b.turn, busy: robots.busy(b), x: b.x, y: b.y, z: b.z, yaw: b.yaw, a: b.mood, b: b.tilt });
    if (taxi.phase !== 'none') out.push({ ...row, kind: CAB, id: 0, x: taxi.x, y: taxi.y, z: taxi.z, yaw: taxi.yaw, a: taxi.solid, b: taxi.morph });
    if (fox.seen > 0) out.push({ ...row, kind: FOX, id: 0, x: fox.x, y: fox.y, z: fox.z, yaw: fox.yaw, a: Math.min(1, fox.pace / 1.7), b: fox.head, c: fox.seen });
    this.flocks.flocks.forEach((f, i) => { if (f.there) f.birds.forEach((b, k) => { const up = f.air > b.wait && !!b.bank; out.push({ ...row, kind: PIGEON, id: i * 32 + k, up, x: b.x, y: b.y, z: b.z, yaw: b.yaw, a: up ? b.bank : 0, b: b.peck, c: b.walk }); }); });
    return out;
  }
  /** Draws the pigeons and foxes of the others behind the own ones. */
  private mirror(dt: number, x: number, z: number, pigeons: number) {
    const { ghosts, birds, hide, sprites, fight } = this, flocks = new Set<string>(); let n = pigeons, foxes = this.fox.seen > 0 ? 1 : 0; this.fox.theirs = false;
    for (const g of ghosts.all.values()) {
      const near = Math.hypot(g.x - x, g.z - z) < FORGOTTEN;
      if (g.kind === PIGEON) {
        if (near) flocks.add(`${g.from}/${g.id >> 5}`);
        g.gone += dt * (g.up ? 6.4 + 3 * g.b : g.b > 0.5 ? 1.7 : 3.1); if ((n + 1) * EACH > birds.data.length) continue;
        birds.data.set([g.x, g.y, g.z, g.yaw, g.up ? 2 + g.a : 0, g.gone % 1000, g.b, g.c], n++ * EACH); if (!g.up) sprites.put(SPRITE.shade, g.x, g.y + 0.02, g.z, 0.62, 0, 0, 0.42);
      } else if (g.kind === FOX && !(fight && Math.hypot(g.x - fight.x, g.z - fight.z) < CLEAR)) {
        this.fox.theirs ||= near; g.phase = ((g.phase ?? 0) + dt * 2.1 * g.a) % 1000; if ((foxes + 1) * EACH > hide.data.length) continue;
        hide.data.set([g.x, g.y, g.z, g.yaw, g.phase, g.a, g.b, g.c], foxes++ * EACH); sprites.put(SPRITE.shade, g.x, g.y + 0.03, g.z, 0.6 * g.c, 0, 0, 1);
      }
    }
    this.flocks.theirs = flocks.size; birds.show(n); hide.show(foxes);
  }

  /** where two fight on the pavement: the robots keep away from there */
  fight: { x: number; z: number } | null = null; private readonly ahead = new Vector3();
  update({ time, dt: real, x, z, lens }: Frame) {
    const { stalls, sprites, haunts, flocks, robots, fox, birds, carts, poses, hide, s } = this, dt = Math.min(real, 0.1), far = LEVEL[s.q.id][0], fine = s.q.density > 0.5;
    showStalls(stalls, haunts, x, z, far); this.steam(time, x, z, far, fine);
    // what was last heard of a robot is still there when it has long been a car
    this.ghosts.update(dt); const all = [...this.ghosts.all.values()], cars = all.filter((g) => g.kind === CAB && g.b > 0.1);
    robots.hear(all.filter((g) => g.kind === ROBOT && !cars.some((c) => Math.hypot(g.x - c.x, g.z - c.z) < 1.5) && !(this.fight && Math.hypot(g.x - this.fight.x, g.z - this.fight.z) < CLEAR)));
    flocks.update(dt, haunts, x, z); const pigeons = flocks.write(birds.data); robots.update(dt, haunts, x, z, this.fight); fox.update(dt, haunts, x, z);
    for (const f of flocks.flocks) if (f.there && f.air < 0) for (const b of f.birds) sprites.put(SPRITE.shade, b.x, b.y + 0.02, b.z, 0.62, 0, 0, 0.42);
    const seen = robots.seen; this.eye = lens.position; poses.update(dt, seen, (u, v) => haunts.height(u, v), time, x, z);
    if (carts) { poses.show(seen, carts.near, carts.far, this.eye, CLOSE[s.q.id][0]); for (const b of seen) if (b.there) this.shine(b, time, fine); }
    const cabs = [this.taxi, ...this.cabs].slice(0, CABS); this.taxis?.update(cabs, time, dt, this.eye, (u, v) => haunts.height(u, v), sprites);
    for (const taxi of cabs) if (taxi.morph > 0) {
      const y = haunts.height(taxi.x, taxi.z) ?? taxi.y, k = Math.sin(Math.PI * taxi.morph), low = Math.max(0, 1 - (taxi.y - y) / 8);
      sprites.put(SPRITE.shade, taxi.x, y + 0.03, taxi.z, 0.9 * taxi.solid * low, 0, 0, 3.4); sprites.put(SPRITE.burst, taxi.x, taxi.y + 0.7, taxi.z, 0.03 * k, 0.2 * k, 0.26 * k, 3 + 2 * k); sprites.put(SPRITE.glow, taxi.x, taxi.y - 0.1, taxi.z, 0.02, 0.22 * taxi.solid, 0.3 * taxi.solid, 4.5);
    }
    FILES.forEach((f, i) => {
      const o = this.files.children[i], y = haunts.height(f.x, f.z); o.visible = y !== null && !this.found.includes(f.id) && Math.hypot(f.x - x, f.z - z) < FILE_SEEN; if (!o.visible) return;
      o.position.set(f.x, y! + 0.95 + Math.sin(time * 1.7 + i) * 0.07, f.z); o.rotation.y = time * 0.9 + i;
      sprites.put(SPRITE.glow, f.x, y! + 0.95, f.z, 0.8, 0.5, 0.12, 2.4); sprites.put(SPRITE.pool, f.x, y! + 0.03, f.z, 0.5, 0, 0, 3);
    });
    if (fox.seen > 0) {
      hide.data.set([fox.x, fox.y, fox.z, fox.yaw, fox.phase % 1000, Math.min(1, fox.pace / 1.7), fox.head, fox.seen]); sprites.put(SPRITE.shade, fox.x, fox.y + 0.03, fox.z, 0.6 * fox.seen, 0, 0, 1);
      const a = fox.yaw + fox.head, e = Math.max(0, Math.cos(a - Math.atan2(x - fox.x, z - fox.z))) * fox.seen; sprites.put(SPRITE.glow, fox.x + Math.sin(fox.yaw) * 0.25 + Math.sin(a) * 0.2, fox.y + 0.53, fox.z + Math.cos(fox.yaw) * 0.25 + Math.cos(a) * 0.2, 0.22 * e, 0.42 * e, 0.07 * e, 0.34);
    }
    this.workers.update(dt, time, (u, v) => haunts.height(u, v), x, z, this.company); this.show?.update(time, dt, this.eye, (u, v) => haunts.height(u, v), sprites, this.fight && { ...this.fight, r: CLEAR }); this.clock = time;
    const ring = this.press.ring; this.press.update(dt, ring && haunts.height(ring.x, ring.z), (...way) => haunts.sweep(...way));
    this.drones.update(dt, (u, v) => haunts.height(u, v), (...way) => haunts.sweep(...way)); this.flies?.update(time, this.eye, lens.getWorldDirection(this.ahead), (u, v) => haunts.height(u, v), sprites, this.found); this.flies?.shown();
    if (this.show) { for (const b of seen) if (b.there && b !== robots.cab && robots.lead?.who !== b && robots.busy(b) && Math.hypot(b.x - this.eye.x, b.z - this.eye.z) < 30) this.show.parcel(b, time, b.id === this.looks.id ? time - this.looks.at : 99); this.show.shown(); }
    this.mirror(dt, x, z, pigeons); sprites.show();
  }

  /** What a robot throws onto the street: its shade, the light of its lamps, the sweep of the one on its mast, and the wet dust behind it when it hurries. */
  private shine(b: Robot, time: number, fine: boolean) {
    const p = this.poses.all.get(b.id); if (!p) return;
    const { sprites, haunts } = this, s = Math.sin(b.yaw), c = Math.cos(b.yaw), ground = haunts.height(b.x, b.z) ?? b.y, up = Math.max(0, b.y - ground), dim = Math.max(0, 1 - up);
    const put = (kind: number, side: number, y: number, ahead: number, r: number, g: number, l: number, size: number, life?: number) => sprites.put(kind, b.x + side * c + ahead * s, y, b.z + ahead * c - side * s, r, g, l, size, life);
    const slope = (u: number, v: number) => ((haunts.height(b.x + u, b.z + v) ?? ground) - (haunts.height(b.x - u, b.z - v) ?? ground)) / (2 * (u + v)), east = slope(0.4, 0), south = slope(0, 0.4), lay = (kind: number, side: number, ahead: number, k: number, size: number) => put(kind, side, ground + 0.025 + (side * c + ahead * s) * east + (ahead * c - side * s) * south, ahead, k, east, south, size);
    lay(SPRITE.shade, 0, 0, 0.95 * dim, 1.25); lay(SPRITE.beam, 0, 1.05, 0.34 * dim, 1.9); if (!fine) return;
    lay(SPRITE.beam, 0, -0.62, 0.1 * dim, 0.9); put(SPRITE.glow, 0, b.y + 0.48 + p.lift.at + p.pitch.at * 0.4, 0.44, 0.008, 0.07, 0.11, 0.6);
    // the lamp on the mast turns: it is bright when it looks this way
    const { x, y, z } = this.eye, mx = b.x - 0.125 * c - 0.28 * s, mz = b.z - 0.28 * c + 0.125 * s, turn = b.yaw + (uStill.value ? 0 : time * 5.2) + (b.id % 64) * 0.29 * 9, k = 0.25 + 0.75 * Math.max(0, Math.cos(turn - Math.atan2(x - mx, z - mz))) ** 3;
    if (Math.hypot(x - mx, y - b.y, z - mz) > 1.2) put(SPRITE.glow, -0.125 + p.bendX.at, b.y + 1.035 + p.lift.at - p.pitch.at * 0.28, -0.28 + p.bendZ.at, 0.9 * k, 0.28 * k, 0.02 * k, 0.55 + 0.35 * k);
    if (p.v > 2 && dim === 1) for (const side of [-0.257, 0.257]) { const t = time * 2.3 + side + b.id, l = t - Math.floor(t); put(SPRITE.steam, side * (1 + l * 0.5), ground + 0.05 + l * 0.16, -0.42 - l * 0.7, 0.22, 0.27, 0.36, 0.12 + l * 0.4, 0.35 + l * 0.6); }
  }
  /** where the camera is */
  private eye: { readonly x: number; readonly y: number; readonly z: number } = { x: 0, y: 0, z: 0 };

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
  /** The flap of its parcel opens. */
  parcel(b: { id: number }) { this.looks = { id: b.id, at: this.clock }; }
  hidden() { return [...this.unseen, ...(this.show?.unseen ?? []), ...(this.flies?.unseen ?? [])]; }
  /** Every kind of copy has a geometry of its own around the shared shape, and nobody else puts that one away. */
  private clear() { for (const o of this.root.children) (o as { geometry?: { dispose(): void } }).geometry?.dispose(); this.root.clear(); this.d.dispose(); this.carts = this.taxis = this.show = this.flies = null; }
  dispose() { this.root.removeFromParent(); this.clear(); this.d = new Disposer(); }
}

/** Metres from which on a secret file is seen. */
const FILE_SEEN = 70;
/** A red folder with a stamp for every file. */
function files(d: Disposer): Group {
  const map = canvasTexture(d, 256, 320, (c, w, h) => {
    c.fillStyle = '#a5121f'; c.fillRect(0, 0, w, h); c.fillStyle = '#c92a36'; c.fillRect(14, 14, w - 28, h - 28); c.fillStyle = '#f4ead2'; c.fillRect(44, 46, w - 88, 64);
    c.fillStyle = '#2a1210'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 34px "Arial Black", sans-serif'; c.fillText(tr('AKTE'), w / 2, 80, w - 100);
    c.save(); c.translate(w / 2, h * 0.64); c.rotate(-0.25); c.strokeStyle = c.fillStyle = '#ffd76a'; c.lineWidth = 7; c.strokeRect(-98, -48, 196, 96); c.font = '900 40px "Arial Black", sans-serif'; c.fillText(tr('STRENG'), 0, -20, 176); c.fillText(tr('GEHEIM'), 0, 22, 176); c.restore();
  }), g = new Group(), shape = d.add(new BoxGeometry(0.4, 0.5, 0.05)), look = d.add(new MeshBasicMaterial({ map }));
  for (let i = 0; i < FILES.length; i++) { const m = new Mesh(shape, look); m.visible = false; g.add(m); }
  return g;
}

/** Metres that the light of a stall reaches on the ground before it, and how bright it is. */
const REACH = 11, BRIGHT = 2.6, WARM = [1, 0.5, 0.16];
/** Adds the light of the stalls to that of the lamps, so that the wet ground, the walls and whoever queues have it on them. Props has put its own into the same picture before. */
function pour(s: Shared, c: Chunk) {
  const { image } = s.glow.texture, tiles = image.width / GLOW, wrap = (v: number) => (((v % tiles) + tiles) % tiles) * GLOW, ox = c.cx * CHUNK, oz = c.cz * CHUNK;
  let some = false;
  for (const { x, z, turn } of STALLS) {
    const mx = x + Math.sin(turn) * 1.9 - ox, mz = z + Math.cos(turn) * 1.9 - oz;
    for (let j = Math.max(0, Math.ceil((mz - REACH) / 2)); j <= Math.min(GLOW - 1, (mz + REACH) / 2); j++) for (let i = Math.max(0, Math.ceil((mx - REACH) / 2)); i <= Math.min(GLOW - 1, (mx + REACH) / 2); i++) {
      const f = 1 - ((i * 2 - mx) ** 2 + (j * 2 - mz) ** 2) / REACH ** 2, o = ((wrap(c.cz) + j) * image.width + wrap(c.cx) + i) * 4;
      // it is stored as a root, so the squares are what adds up
      if (f > 0) { s.glow.pour(o, WARM.map((c) => (255 ** 2 * BRIGHT * c * f ** 3) / GLOW_MOST)); some = true; }
    }
  }
  if (some) s.glow.texture.needsUpdate = true;
}
