import { life, woken } from './LifeField';
import { type BufferGeometry, DynamicDrawUsage, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type Material, Mesh, type PerspectiveCamera, type ShaderMaterial, SRGBColorSpace, Vector3 } from 'three';
import { readSheet } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { NEON } from '../../city/format';
import type { CityData } from '../../city/source';
import { carried, DRIVES } from '../../play/drive';
import { type Cab, type CarRide, CARS, type Driven, type Lent } from '../../play/seat';
import { type Chunk, chunkOf, type Solid } from '../../core/chunk';
import { Cabins } from './Cabins';
import { folded } from './CarsFold';
import { lightLook, mat, matLook, paintLook, Relief, spriteIndices, sprites, writing } from './CarsLook';
import { unpackPosts } from './CarsPosts';
import { models } from './CarsModel';
import { avoid, POST, type Roads, survey } from './CarsRoads';
import { bodies } from './CarsShape';
import { type Offer, Taken } from './CarsTaken';
import { KIND, MODELS, type Pose, Traffic } from './CarsTraffic';
import type { Frame, Layer, Shared } from './shared';

/** Cars in the whole city, and how many of them are drawn at most and how far away, in metres. Within sight are 20 at the lowest level and about 100 at a high one. */
const COUNT = 900, MOST: Readonly<Record<QualityId, number>> = { LOW: 24, MEDIUM: 56, HIGH: 120, ULTRA: 180 }, REACH: Readonly<Record<QualityId, number>> = { LOW: 170, MEDIUM: 245, HIGH: 365, ULTRA: 500 };
/** Metres up to which a car is drawn with all its triangles, and how many at most. */
const CLOSE: Readonly<Record<QualityId, number>> = { LOW: 18, MEDIUM: 24, HIGH: 32, ULTRA: 45 }, CLOSEST = 32, /** taxis of players, and cars that they drive or have left */ CABS = 64, /** taxis that turn into something at once */ FOLDS = 8;
/** Metres up to which a car shows in the mirror of the road and lights it up; numbers for each car (what follows after the 16th only the cars of the streets have); seconds in which one comes and goes; milliseconds of a picture that looking for the roads may take. */
const NEAR = 220, EACH = 24, FADE = 1.4, SPARE = 2.5;

/** Paint and neon of each kind: the paint is dark, so that the city shows in it. */
const PAINT: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0.46, 0.39, 0.25]], [[0.05, 0.035, 0.12], [0.02, 0.07, 0.09], [0.11, 0.012, 0.03], [0.02, 0.022, 0.035], [0.13, 0.14, 0.17]], [[0.42, 0.01, 0.13], [0.01, 0.26, 0.3], [0.03, 0.03, 0.05], [0.4, 0.13, 0.01], [0.16, 0.04, 0.42]],
  [[0.06, 0.05, 0.1]], [[0.012, 0.013, 0.02]], [[0.3, 0.33, 0.4]], [[0.6, 0.33, 0.012]],
  [[0.22, 0.42, 0.46], [0.5, 0.43, 0.28], [0.26, 0.4, 0.22], [0.5, 0.5, 0.45], [0.42, 0.13, 0.09]], [[0.7, 0.2, 0.008]], [[0.04, 0.06, 0.24], [0.02, 0.16, 0.13], [0.14, 0.03, 0.2]],
], TUBE: readonly (readonly number[])[] = [[3], [0, 1, 2, 4], [0, 1, 2, 4, 3], [4], [1], [1], [3, 0], [0, 1, 2, 4, 3], [3], [0, 1, 2]];

/** Steps of the traffic a second, the same on every device; seconds after which it begins anew for everybody, so that whoever comes later can catch up; seconds it may be late and still be seen. */
const STEPS = 20, ERA = 896, LATE = 1, /** posts that the lanes learn of in one go */ SOME = 300;
/** The roads and what stands beside them, with a break after every step. */
function* roadsOf(plan: Parameters<typeof survey>[0], posts: readonly number[]): Generator<void, Roads> { const roads = yield* survey(plan); for (let i = 0; i < posts.length; i += SOME * POST) { avoid(roads, posts.slice(i, i + SOME * POST)); yield; } return roads; }
function* settle(roads: Roads, lights: readonly number[], seed: number): Generator<void, Traffic> { const traffic = new Traffic(roads, COUNT, seed, false); for (let i = 0; i < lights.length; i += 2) traffic.light(lights[i], lights[i + 1]); for (let c = 0; c < COUNT; c++) { traffic.enter(c); if (c % 20 === 19) yield; } return traffic; }
/** Asked for every car in every picture, so no texts here. */
const number = (cx: number, cz: number) => cx * 4096 + cz;

/** Meshes of one shape for many cars, and the numbers that say where they are. */
export class Fleet {
  readonly geometry = new InstancedBufferGeometry(); readonly data: Float32Array; readonly mesh: Mesh; count = 0; near = 0;
  private readonly buffer: InstancedInterleavedBuffer; private lens: PerspectiveCamera | null = null;
  constructor(d: Disposer, shape: BufferGeometry, look: Material, room: number, order: number) {
    this.data = new Float32Array(room * EACH); this.buffer = new InstancedInterleavedBuffer(this.data, EACH).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer;
    d.add(shape); this.geometry.index = shape.index; for (const [k, a] of Object.entries(shape.attributes)) this.geometry.setAttribute(k, a);
    for (const [i, k] of ['iAt', 'iTilt', 'iPaint', 'iNeon', 'iMove', 'iHurt'].entries()) this.geometry.setAttribute(k, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
    this.geometry.instanceCount = 0; this.mesh = new Mesh(d.add(this.geometry), look); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
    // the mirror only gets the first ones, which are the nearest
    this.mesh.onBeforeRender = (_r, _s, camera) => { this.geometry.instanceCount = camera === this.lens ? this.count : this.near; };
  }
  put(from: Float32Array, near: boolean) { this.data.set(from, this.count++ * EACH); if (near) this.near = this.count; }
  /** What was put in goes to the graphics chip. */
  send(lens: PerspectiveCamera) { this.lens = lens; this.mesh.visible = this.count > 0; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.count * EACH); this.buffer.needsUpdate = true; }
}

/** The traffic: cars that float above the real streets of the city. */
export class Cars implements Layer {
  private readonly d = new Disposer();
  private readonly root = new Group();
  readonly relief: Relief;
  private readonly fleets: Fleet[] = [];
  private readonly of: Fleet[] = []; /** the same with all triangles, once the models are there */ private readonly fine: Fleet[] = [];
  private readonly lights: Fleet; private readonly mats: Fleet;
  private readonly paint: ShaderMaterial; /** the taxi in plates, for as long as it comes out of a robot */ private readonly plates: ShaderMaterial; private fold: Fleet | null = null; private readonly cabins: Cabins;
  private readonly here = new Set<number>();
  /** somebody's own car, which the traffic knows nothing of; `solid` is how much of it is there */
  cab: Cab | null = null;
  /** the same for the other players */
  cabs: readonly Cab[] = [];
  /** cars that players have taken: what is missing above, what they drive and what they have left */
  readonly taken = new Taken(() => this.miss());
  private readonly bodies: BufferGeometry[] = [];
  private own: Driven | null = null; private readonly lent = new Set<Driven>();
  /** null until the roads are found; the sound of the city listens to where the cars are */
  traffic: Traffic | null = null;
  /** looks for the roads, a little in every picture, and then puts the cars on them */
  private search: Generator<void, Roads> | null = null; private filling: Generator<void, Traffic> | null = null;
  private roads: Roads | null = null; private signals: readonly number[] = [];
  /** which run of the traffic this is, -1 for whoever is alone; steps it has made, and seconds that are still to come */
  private era = NaN; private steps = 0; private owed = 0;
  private readonly shown = new Float32Array(COUNT); /** metres to the player, squared */ private readonly far = new Float32Array(COUNT); private readonly order = new Int32Array(COUNT); private readonly colours = new Float32Array(COUNT * 6);
  private readonly pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, there: 0, brake: 0, turn: 0, steer: 0, spin: 0 };
  private readonly spot: [number, number] = [0, 0]; private readonly one = new Float32Array(EACH); private readonly ahead = new Vector3();
  private most = 0; private reach = 0; private close = 0; private gone = false;

  constructor(private readonly s: Shared, city: CityData) {
    const { d, root } = this; this.relief = d.add(new Relief());
    const sheet = writing(d); this.paint = d.add(paintLook(s, sheet)); this.plates = d.add(paintLook(s, sheet, true)); this.cabins = new Cabins(s, d); root.add(this.cabins.root);
    for (const { kinds, shape } of bodies()) { const f = new Fleet(d, shape, this.paint, MOST.ULTRA + CABS, 0); this.fleets.push(f); for (const k of kinds) this.of[k] = f; }
    this.mats = new Fleet(d, mat(), d.add(matLook(s, this.relief)), MOST.ULTRA + CABS, 2); this.lights = new Fleet(d, sprites(), d.add(lightLook(s)), MOST.ULTRA + CABS, 6);
    this.fleets.push(this.mats, this.lights); root.userData.layer = true; root.add(...this.fleets.map((f) => f.mesh)); s.world.add(root);
    this.quality(s); void this.dressUp(s).catch((e: unknown) => console.warn('Ohne Modelle bleiben die einfachen Autos', e));
    // without the plan there is no traffic, but still a city
    const posts = city.posts().then(unpackPosts, (e: unknown) => { console.warn('Die Autos wissen nichts von Bäumen und Laternen', e); return { posts: [], lights: [] }; });
    Promise.all([city.plan(), posts]).then(([plan, { posts, lights }]) => { if (this.gone) return; this.signals = lights; this.search = roadsOf(plan, posts); }, (e: unknown) => console.warn('Ohne Straßenplan keine Autos', e));
  }
  /** The models take the place of the plain bodies as soon as they are there. */
  private async dressUp(s: Shared) {
    const { d, root } = this, [list, body] = await Promise.all([models(), readSheet(assetUrl('assets/cars/cars.webp'))]);
    if (this.gone) { body.dispose(); for (const m of list) { m.near.dispose(); m.far.dispose(); } return; }
    d.add(body); body.colorSpace = SRGBColorSpace; body.anisotropy = Math.min(4, s.q.anisotropy); await s.gr.upload([body]); if (this.gone) return;
    this.paint.uniforms.uBody.value = this.plates.uniforms.uBody.value = body; this.cabins.dress(body);
    for (const f of new Set(this.of)) { this.fleets.splice(this.fleets.indexOf(f), 1); f.mesh.removeFromParent(); }
    for (const { kind, near, far } of list) { this.of[kind] = new Fleet(d, far, this.paint, MOST.ULTRA + CABS, 0); this.fine[kind] = new Fleet(d, near, this.paint, CLOSEST + CABS, 0); this.bodies[kind] = near; for (const f of [this.of[kind], this.fine[kind]]) { this.fleets.push(f); root.add(f.mesh); } }
    this.fold = new Fleet(d, folded(this.bodies[KIND.taxi]), this.plates, FOLDS, 0); this.fleets.push(this.fold); root.add(this.fold.mesh);
  }
  quality({ q }: Shared) {
    this.close = CLOSE[q.id]; this.most = MOST[q.id]; this.reach = REACH[q.id]; this.lights.geometry.setDrawRange(0, spriteIndices(q.id !== 'LOW'));
    if (q.detail === 'DETAIL' in this.paint.defines) return;
    for (const m of [this.paint, this.plates]) { m.defines = q.detail ? { DETAIL: 1 } : {}; m.needsUpdate = true; }
  }
  add(c: Chunk) { if (!c.city) return; this.relief.add(c); this.here.add(number(c.cx, c.cz)); }
  remove(key: string) { const [cx, cz] = key.split('_'); this.here.delete(number(+cx, +cz)); }
  hidden() { return [this.mats.mesh]; }

  /** The roads first, then the cars, then all the way that these have made before somebody came. Null as long as they are not where they should be. */
  private prepare({ time, dt, together }: Frame): Traffic | null {
    const until = performance.now() + SPARE, era = together ? Math.floor(time / ERA) : -1, due = together ? (time - era * ERA) * STEPS : 0;
    if (this.search) { let r = this.search.next(); while (!r.done && performance.now() < until) r = this.search.next(); if (!r.done) return null; this.search = null; this.roads = r.value; }
    if (!this.roads) return null;
    // whoever is alone again keeps the cars that are there; a film may run a little behind the time
    if (era < 0 && this.traffic) this.era = era;
    if (era !== this.era || together && this.steps - due > 20 * STEPS) { this.era = era; this.traffic = null; this.steps = this.owed = 0; this.filling = settle(this.roads, this.signals, 7 + Math.max(0, era)); }
    if (this.filling) { let r = this.filling.next(); while (!r.done && performance.now() < until) r = this.filling.next(); if (!r.done) return null; this.filling = null; this.traffic = r.value; this.miss(); this.dress(this.traffic); this.shown.fill(0); }
    const { traffic } = this; if (!traffic) return null;
    this.owed = together ? due - this.steps : this.owed + Math.min(dt, 0.1) * STEPS;
    for (; this.owed >= 1; this.owed--) { traffic.step(1 / STEPS, together ? era * ERA + this.steps / STEPS : time); this.steps++; if (together && performance.now() > until) { this.owed--; break; } }
    traffic.rest = Math.max(0, Math.min(1, this.owed)) / STEPS;
    return this.owed > LATE * STEPS ? null : traffic;
  }
  /** three numbers for each car, out of which its colours are made: of the paint, of the neon and how bright */
  private readonly tones = (() => { const rng = new Rng(41); return Float32Array.from({ length: COUNT * 3 }, () => rng.next()); })();
  private tone(c: number, kind: number, out: Float32Array, o: number) {
    const { tones } = this, k = (c % COUNT) * 3, paint = PAINT[kind][Math.floor(tones[k] * PAINT[kind].length)], neon = NEON[TUBE[kind][Math.floor(tones[k + 1] * TUBE[kind].length)]], shade = 0.85 + 0.3 * tones[k + 2];
    for (let i = 0; i < 3; i++) { out[o + i] = paint[i] * shade; out[o + 3 + i] = neon[i]; }
  }
  private dress({ kind }: Traffic) { for (let c = 0; c < COUNT; c++) this.tone(c, kind[c], this.colours, c * 6); }

  // --- cars for whoever wants to drive, see WorldSession
  private miss() { const { traffic, taken, era } = this; if (traffic) for (let c = 0; c < COUNT; c++) traffic.gone[c] = taken.has(c, era) ? 1 : 0; }
  /** The nearest one that can be taken, on the ground or in the air above. */
  nearest(x: number, z: number, reach: number): Offer | null {
    const { traffic, spot, pose } = this; let best: Offer | null = null, least = 3.4;
    for (const p of this.taken.parked()) { const d = Math.hypot(p.x - x, p.z - z) - DRIVES[p.kind].long; if (d < least) { least = d; best = p; } }
    if (best || !traffic) return best;
    least = reach; let c = -1; for (let i = 0; i < COUNT; i++) { if (!this.shown[i] || !traffic.spot(i, spot)) continue; const d = Math.hypot(spot[0] - x, spot[1] - z); if (d < least) { least = d; c = i; } }
    if (c < 0) return null;
    traffic.pose(c, this.relief.at, 0, pose); return pose.there < 0.9 ? null : { kind: CARS[traffic.kind[c]], car: c, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, pitch: pose.pitch, bank: pose.bank, solid: 1, brake: 1, turn: 0, burn: 0, flies: true };
  }
  /** How fast one of the traffic is. */
  pace(car: number): number { return this.traffic?.speed[car] ?? 0; }
  take(o: Offer): boolean { if (!this.taken.take(o, this.era)) return false; this.own = { ...o }; return true; }
  /** Where the own one is now. */
  lead(at: Partial<Driven>) { if (this.own) Object.assign(this.own, at); }
  leave(stay: boolean) { const { own } = this; if (!own) return; this.own = null; this.taken.leave(stay ? new Float32Array([own.x, own.y - DRIVES[own.kind].float, own.z, own.yaw]) : null); }
  /** One more, for somebody else who drives. */
  lend(kind: CarRide, car: number): Lent {
    const p: Driven = { kind, car, x: 0, y: -1000, z: 0, yaw: 0, pitch: 0, bank: 0, solid: 1, brake: 0, turn: 0, burn: 0 }; this.lent.add(p);
    return { kind, lead: (x, y, z, turn, _lean, b, _heading, held, guest) => { Object.assign(p, { held, gate: guest?.gate, within: guest?.within, mine: guest?.mine, x, y: y + DRIVES[kind].float + b.rise, z, yaw: turn }, carried(b)); }, end: () => { this.lent.delete(p); } };
  }
  /** What of them is in somebody's way. */
  solids(x: number, z: number): Solid[] { return this.taken.solids(x, z, [...this.lent]); }

  private float(c: Cab, eye: Vector3) {
    // nobody looks into it from inside
    const there = c.solid * Math.min(1, Math.max(0, Math.hypot(eye.x - c.x, eye.y - c.y - 0.8, eye.z - c.z) - 2.4)), [r, g, b] = NEON[1], folds = c.morph < 1 && this.fold && this.fold.count < FOLDS; if (folds ? c.morph <= 0 : there <= 0.01) return;
    this.one.set([c.x, c.y, c.z, c.yaw, c.pitch, c.bank, folds ? c.morph : there, 0.4, 0.03, 0.2, 0.26, KIND.taxi, r, g, b, 2, 0, 0, 0, 1, 0, 0, 0, 1]); if (folds) { this.fold!.put(this.one, true); if (there <= 0.01) return; this.one[6] = there; } else (this.fine[KIND.taxi] ?? this.of[KIND.taxi]).put(this.one, true); this.lights.put(this.one, true); this.mats.put(this.one, true);
  }
  private readonly hue = new Float32Array(6);
  private put(c: Driven, eye: Vector3, x: number, z: number) {
    const away = Math.hypot(c.x - x, c.z - z), kind = CARS.indexOf(c.kind); if (away > this.reach || !this.of[kind]) return;
    const { one, hue } = this, s = Math.sin(c.yaw), k = Math.cos(c.yaw), ex = eye.x - c.x, ez = eye.z - c.z, d = DRIVES[c.kind], there = c.within && c.held ? c.solid : c.solid * Math.min(1, Math.max(0, (Math.hypot(Math.max(0, Math.abs(ex * k - ez * s) - d.wide), Math.max(0, c.y - eye.y, eye.y - c.y - MODELS[kind].high), Math.max(0, Math.abs(ex * s + ez * k) - MODELS[kind].long / 2)) - 0.2) / 0.8)); if (there <= 0.01) return;
    this.tone(c.car, kind, hue, 0); const power = 1 + 1.3 * c.burn;
    one.set([c.x, c.y, c.z, c.yaw, c.pitch, c.bank, there, this.tones[(c.car % COUNT) * 3], hue[0], hue[1], hue[2], kind, hue[3] * power, hue[4] * power, hue[5] * power, (c.turn + 1) * 2 + Math.min(0.99, c.brake), c.b?.spin ?? 0, (c.b?.wheel ?? 0) * 0.45, -(c.b?.rise ?? 0), 1 - (c.b?.heat ?? 0), c.b?.hurtX ?? 0, c.b?.hurtZ ?? 0, c.b?.speed ?? 0, /* nobody sits in one that stands */ c.b || c.kind === 'car-taxi' ? 1 : 0]);
    const fine = away < this.close * 1.5 ? this.fine[kind] : undefined; if (fine && there > 0.5 && this.cabins.put(c, kind, this.bodies[kind], hue, 3)) { const doors = [c.held?.door ?? 0, c.gate ?? 0]; let cut = 0; for (const [i, open] of doors.entries()) if (open > 0.005) { one[23] = 4 + i + 0.98 * open; fine.put(one, true); cut += 0.3 * (i + 1); } one[23] = (c.within ? 3 : 2) + cut; } (fine ?? this.of[kind]).put(one, true); this.lights.put(one, true); this.mats.put(one, true);
  }
  update(f: Frame) {
    const { time, dt, x, z, lens, together } = f, { cab } = this, traffic = this.prepare(f); this.cabins.begin(); for (const f of this.fleets) f.count = f.near = 0;
    if (cab) this.float(cab, lens.position);
    for (const c of this.cabs) this.float(c, lens.position);
    // the own one first: there is always room for that
    if (this.own) this.put(this.own, lens.position, x, z); let more = CABS - 22; for (const list of [this.lent, this.taken.parked()]) for (const c of list) if (more-- > 0) this.put(c, lens.position, x, z);
    this.cabins.end(); if (!traffic) { for (const f of this.fleets) f.send(lens); return; }
    const { order, far, shown, spot, one, pose, reach, ahead, fleets, colours } = this, step = Math.min(dt, 0.1), eye = lens.position; let n = 0;
    // before all of them begin anew they go, one after the other
    const ends = together && ERA - (time % ERA) < FADE;
    for (let c = 0; c < COUNT; c++) {
      const there = traffic.spot(c, spot), dx = spot[0] - x, dz = spot[1] - z, d = dx * dx + dz * dz;
      if (!there || d > reach * reach || !this.here.has(number(chunkOf(spot[0]), chunkOf(spot[1])))) { shown[c] = 0; continue; }
      far[c] = d; let i = n++; for (; i && far[order[i - 1]] > d; i--) order[i] = order[i - 1]; order[i] = c;
    }
    // in the mirror of a car one sees those behind it too
    const behind = this.s.rear?.on; lens.getWorldDirection(ahead); const flat = Math.hypot(ahead.x, ahead.z), fx = ahead.x / (flat || 1), fz = ahead.z / (flat || 1), wide = flat > 0.8 ? Math.tan((lens.fov * Math.PI) / 360) * lens.aspect * 1.5 : 50;
    for (let i = 0; i < n; i++) {
      const c = order[i]; traffic.spot(c, spot); const want = i < this.most && !ends && woken(life.at(spot[0], spot[1], 'bahn'), (c * 0.618) % 1) > 0.5 ? 1 : 0; shown[c] += Math.max(-step / FADE, Math.min(step / FADE, want - shown[c]));
      if (shown[c] <= 0) continue;
      traffic.spot(c, spot); const front = (spot[0] - eye.x) * fx + (spot[1] - eye.z) * fz, side = Math.abs((spot[0] - eye.x) * fz - (spot[1] - eye.z) * fx);
      if (!behind && (front < -16 || side > Math.max(0, front) * wide + 16)) continue;
      traffic.pose(c, this.relief.at, step, pose);
      const kind = traffic.kind[c], m = MODELS[kind], s = Math.sin(pose.yaw), k = Math.cos(pose.yaw), ex = eye.x - pose.x, ez = eye.z - pose.z, half = kind === KIND.bus ? 1.37 : 1.1, away = Math.sqrt(far[c]);
      // how close the eye is to the body: nobody looks into a car from inside
      const close = Math.hypot(Math.max(0, Math.abs(ex * k - ez * s) - half), Math.max(0, pose.y - eye.y, eye.y - pose.y - m.high), Math.max(0, Math.abs(ex * s + ez * k) - m.long / 2));
      const there = shown[c] * pose.there * Math.min(1, Math.max(0, (reach - away) / (reach * 0.2))) * Math.min(1, Math.max(0, (close - 0.5) / 1.3)); if (there <= 0.01) continue;
      one[0] = pose.x; one[1] = pose.y; one[2] = pose.z; one[3] = pose.yaw; one[4] = pose.pitch; one[5] = pose.bank; one[6] = there; one[7] = traffic.seed[c];
      for (let j = 0; j < 3; j++) { one[8 + j] = colours[c * 6 + j]; one[12 + j] = colours[c * 6 + 3 + j]; }
      one[16] = pose.spin; one[17] = pose.steer; one[18] = one[20] = one[21] = 0; one[19] = one[23] = 1; one[22] = traffic.speed[c]; one[11] = kind; one[15] = (pose.turn + 1) * 2 + Math.min(0.99, pose.brake);
      const near = away < NEAR, fine = away < this.close ? this.fine[kind] : undefined; (fine && fine.count < CLOSEST ? fine : this.of[kind]).put(one, near); this.lights.put(one, near); if (near) this.mats.put(one, true);
    }
    for (const f of fleets) f.send(lens);
  }
  behind() { return [this.cabins.root]; }
  dispose() { this.gone = true; this.search = this.filling = null; this.root.removeFromParent(); this.d.dispose(); }
}
