import { type BufferGeometry, DynamicDrawUsage, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type Material, Mesh, type PerspectiveCamera, type ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { assetUrl } from '@/services/assetUrl';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { NEON } from '../../city/format';
import type { CityData } from '../../city/source';
import type { Cab } from '../../play/seat';
import { type Chunk, chunkOf } from '../../core/chunk';
import { lightLook, mat, matLook, paintLook, Relief, spriteIndices, sprites, writing } from './CarsLook';
import { postsOf } from './CarsPosts';
import { models } from './CarsModel';
import { avoid, survey } from './CarsRoads';
import { bodies } from './CarsShape';
import { KIND, MODELS, type Pose, Traffic } from './CarsTraffic';
import type { Frame, Layer, Shared } from './shared';

/** Cars in the whole city, and how many of them are drawn at most and how far away, in metres. Within sight are 20 at the lowest level and about 100 at a high one. */
const COUNT = 540, MOST: Readonly<Record<QualityId, number>> = { LOW: 24, MEDIUM: 56, HIGH: 120, ULTRA: 180 }, REACH: Readonly<Record<QualityId, number>> = { LOW: 170, MEDIUM: 245, HIGH: 365, ULTRA: 500 };
/** Metres up to which a car is drawn with all its triangles, and how many at most. */
const CLOSE: Readonly<Record<QualityId, number>> = { LOW: 18, MEDIUM: 24, HIGH: 32, ULTRA: 45 }, CLOSEST = 32, /** taxis of players */ CABS = 20;
/** Metres up to which a car shows in the mirror of the road and lights it up; numbers for each car; seconds in which one comes and goes; milliseconds of a picture that looking for the roads may take. */
const NEAR = 220, EACH = 16, FADE = 1.4, SPARE = 2.5;

/** Paint and neon of each kind: the paint is dark, so that the city shows in it. */
const PAINT: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0.46, 0.39, 0.25]], [[0.05, 0.035, 0.12], [0.02, 0.07, 0.09], [0.11, 0.012, 0.03], [0.02, 0.022, 0.035], [0.13, 0.14, 0.17]], [[0.42, 0.01, 0.13], [0.01, 0.26, 0.3], [0.03, 0.03, 0.05], [0.4, 0.13, 0.01], [0.16, 0.04, 0.42]],
  [[0.06, 0.05, 0.1]], [[0.012, 0.013, 0.02]], [[0.3, 0.33, 0.4]], [[0.6, 0.33, 0.012]],
], TUBE: readonly (readonly number[])[] = [[3], [0, 1, 2, 4], [0, 1, 2, 4, 3], [4], [1], [1], [3, 0]];

/** Roads and cars, with a break after every step. */
function* settle(plan: Parameters<typeof survey>[0]): Generator<void, Traffic> { const traffic = new Traffic(yield* survey(plan), COUNT, 7, false); for (let c = 0; c < COUNT; c++) { traffic.enter(c); if (c % 20 === 19) yield; } return traffic; }
/** Asked for every car in every picture, so no texts here. */
const number = (cx: number, cz: number) => cx * 4096 + cz;

/** Meshes of one shape for many cars, and the numbers that say where they are. */
class Fleet {
  readonly geometry = new InstancedBufferGeometry(); readonly data: Float32Array; readonly mesh: Mesh; count = 0; near = 0;
  private readonly buffer: InstancedInterleavedBuffer; private lens: PerspectiveCamera | null = null;
  constructor(d: Disposer, shape: BufferGeometry, look: Material, room: number, order: number) {
    this.data = new Float32Array(room * EACH); this.buffer = new InstancedInterleavedBuffer(this.data, EACH).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer;
    d.add(shape); this.geometry.index = shape.index; for (const [k, a] of Object.entries(shape.attributes)) this.geometry.setAttribute(k, a);
    for (const [i, k] of ['iAt', 'iTilt', 'iPaint', 'iNeon'].entries()) this.geometry.setAttribute(k, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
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
  private readonly relief: Relief;
  private readonly fleets: Fleet[] = [];
  private readonly of: Fleet[] = []; /** the same with all triangles, once the models are there */ private readonly fine: Fleet[] = [];
  private readonly lights: Fleet; private readonly mats: Fleet;
  private readonly paint: ShaderMaterial;
  private readonly here = new Set<number>();
  /** somebody's own car, which the traffic knows nothing of; `solid` is how much of it is there */
  cab: Cab | null = null;
  /** the same for the other players */
  cabs: readonly Cab[] = [];
  /** null until the roads are found; the sound of the city listens to where the cars are */
  traffic: Traffic | null = null;
  /** looks for the roads and then puts the cars on them, a little in every picture */
  private search: Generator<void, Traffic> | null = null;
  /** pieces of the city whose trees and lamps the lanes do not know yet, and those that they do */
  private readonly unknown: Chunk[] = []; private readonly known = new Set<string>();
  private readonly shown = new Float32Array(COUNT); /** metres to the player, squared */ private readonly far = new Float32Array(COUNT); private readonly order = new Int32Array(COUNT); private readonly colours = new Float32Array(COUNT * 6);
  private readonly pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, there: 0, brake: 0, turn: 0 };
  private readonly spot: [number, number] = [0, 0]; private readonly one = new Float32Array(EACH); private readonly ahead = new Vector3();
  private most = 0; private reach = 0; private close = 0; private gone = false;

  constructor(s: Shared, city: CityData) {
    const { d, root } = this; this.relief = d.add(new Relief());
    this.paint = d.add(paintLook(s, writing(d)));
    for (const { kinds, shape } of bodies()) { const f = new Fleet(d, shape, this.paint, MOST.ULTRA + CABS, 0); this.fleets.push(f); for (const k of kinds) this.of[k] = f; }
    this.mats = new Fleet(d, mat(), d.add(matLook(s, this.relief)), MOST.ULTRA + CABS, 2); this.lights = new Fleet(d, sprites(), d.add(lightLook(s)), MOST.ULTRA + CABS, 6);
    this.fleets.push(this.mats, this.lights); root.userData.layer = true; root.add(...this.fleets.map((f) => f.mesh)); s.world.add(root);
    this.quality(s); void this.dressUp(s).catch((e: unknown) => console.warn('Ohne Modelle bleiben die einfachen Autos', e));
    // without the plan there is no traffic, but still a city
    city.plan().then((plan) => { if (!this.gone) this.search = settle(plan); }, (e: unknown) => console.warn('Ohne Straßenplan keine Autos', e));
  }
  /** The models take the place of the plain bodies as soon as they are there. */
  private async dressUp(s: Shared) {
    const { d, root } = this, [list, body] = await Promise.all([models(), new TextureLoader().loadAsync(assetUrl('assets/cars/cars.webp'))]);
    if (this.gone) { body.dispose(); for (const m of list) { m.near.dispose(); m.far.dispose(); } return; }
    d.add(body); body.colorSpace = SRGBColorSpace; body.anisotropy = Math.min(4, s.q.anisotropy); await s.gr.upload([body]); if (this.gone) return;
    this.paint.uniforms.uBody.value = body;
    for (const f of new Set(this.of)) { this.fleets.splice(this.fleets.indexOf(f), 1); f.mesh.removeFromParent(); }
    for (const { kind, near, far } of list) { this.of[kind] = new Fleet(d, far, this.paint, MOST.ULTRA + CABS, 0); this.fine[kind] = new Fleet(d, near, this.paint, CLOSEST + CABS, 0); for (const f of [this.of[kind], this.fine[kind]]) { this.fleets.push(f); root.add(f.mesh); } }
  }
  quality({ q }: Shared) {
    this.close = CLOSE[q.id]; this.most = MOST[q.id]; this.reach = REACH[q.id]; this.lights.geometry.setDrawRange(0, spriteIndices(q.id !== 'LOW'));
    if (q.detail === 'DETAIL' in this.paint.defines) return;
    this.paint.defines = q.detail ? { DETAIL: 1 } : {}; this.paint.needsUpdate = true;
  }
  add(c: Chunk, key: string) { if (!c.city) return; this.relief.add(c); this.here.add(number(c.cx, c.cz)); if (!this.known.has(key)) { this.known.add(key); this.unknown.push(c); } }
  remove(key: string) { const [cx, cz] = key.split('_'); this.here.delete(number(+cx, +cz)); }
  hidden() { return [this.mats.mesh]; }

  /** The roads first, then what stands beside them, then the cars. */
  private prepare(): Traffic | null {
    if (this.search) {
      const until = performance.now() + SPARE; let r = this.search.next(); while (!r.done && performance.now() < until) r = this.search.next();
      if (r.done) { this.search = null; this.traffic = r.value; this.dress(this.traffic); }
    }
    const { traffic } = this, c = traffic && this.unknown.pop();
    if (traffic && c) { const { posts, lights } = postsOf(c); avoid(traffic.roads, posts); for (let i = 0; i < lights.length; i += 2) traffic.light(lights[i], lights[i + 1]); }
    return this.unknown.length ? null : traffic;
  }
  private dress({ kind }: Traffic) {
    const rng = new Rng(41);
    for (let c = 0; c < COUNT; c++) { const paint = rng.pick(PAINT[kind[c]]), neon = NEON[rng.pick(TUBE[kind[c]])], shade = rng.range(0.85, 1.15); for (let i = 0; i < 3; i++) { this.colours[c * 6 + i] = paint[i] * shade; this.colours[c * 6 + 3 + i] = neon[i]; } }
  }

  private own(c: Cab, eye: Vector3) {
    // nobody looks into it from inside
    const there = c.solid * Math.min(1, Math.max(0, Math.hypot(eye.x - c.x, eye.y - c.y - 0.8, eye.z - c.z) - 2.4)), [r, g, b] = NEON[1]; if (there <= 0.01) return;
    this.one.set([c.x, c.y, c.z, c.yaw, c.pitch, c.bank, there, 0.4, 0.03, 0.2, 0.26, KIND.taxi, r, g, b, 2]); (this.fine[KIND.taxi] ?? this.of[KIND.taxi]).put(this.one, true); this.lights.put(this.one, true); this.mats.put(this.one, true);
  }
  update({ time, dt, x, z, lens }: Frame) {
    const { cab } = this, traffic = this.prepare(); for (const f of this.fleets) f.count = f.near = 0;
    if (cab && cab.solid > 0) this.own(cab, lens.position);
    for (const c of this.cabs) this.own(c, lens.position);
    if (!traffic) { for (const f of this.fleets) f.send(lens); return; }
    const { order, far, shown, spot, one, pose, reach, ahead, fleets, colours } = this, step = Math.min(dt, 0.1), eye = lens.position; let n = 0;
    traffic.step(step, time);
    for (let c = 0; c < COUNT; c++) {
      const there = traffic.spot(c, spot), dx = spot[0] - x, dz = spot[1] - z, d = dx * dx + dz * dz;
      if (!there || d > reach * reach || !this.here.has(number(chunkOf(spot[0]), chunkOf(spot[1])))) { shown[c] = 0; continue; }
      far[c] = d; let i = n++; for (; i && far[order[i - 1]] > d; i--) order[i] = order[i - 1]; order[i] = c;
    }
    lens.getWorldDirection(ahead); const flat = Math.hypot(ahead.x, ahead.z), fx = ahead.x / (flat || 1), fz = ahead.z / (flat || 1), wide = flat > 0.8 ? Math.tan((lens.fov * Math.PI) / 360) * lens.aspect * 1.5 : 50;
    for (let i = 0; i < n; i++) {
      const c = order[i], want = i < this.most ? 1 : 0; shown[c] += Math.max(-step / FADE, Math.min(step / FADE, want - shown[c]));
      if (shown[c] <= 0) continue;
      traffic.spot(c, spot); const front = (spot[0] - eye.x) * fx + (spot[1] - eye.z) * fz, side = Math.abs((spot[0] - eye.x) * fz - (spot[1] - eye.z) * fx);
      if (front < -16 || side > Math.max(0, front) * wide + 16) continue;
      traffic.pose(c, this.relief.at, step, pose);
      const kind = traffic.kind[c], m = MODELS[kind], s = Math.sin(pose.yaw), k = Math.cos(pose.yaw), ex = eye.x - pose.x, ez = eye.z - pose.z, half = kind === KIND.bus ? 1.37 : 1.1, away = Math.sqrt(far[c]);
      // how close the eye is to the body: nobody looks into a car from inside
      const close = Math.hypot(Math.max(0, Math.abs(ex * k - ez * s) - half), Math.max(0, pose.y - eye.y, eye.y - pose.y - m.high), Math.max(0, Math.abs(ex * s + ez * k) - m.long / 2));
      const there = shown[c] * pose.there * Math.min(1, Math.max(0, (reach - away) / (reach * 0.2))) * Math.min(1, Math.max(0, (close - 0.5) / 1.3)); if (there <= 0.01) continue;
      one[0] = pose.x; one[1] = pose.y; one[2] = pose.z; one[3] = pose.yaw; one[4] = pose.pitch; one[5] = pose.bank; one[6] = there; one[7] = traffic.seed[c];
      for (let j = 0; j < 3; j++) { one[8 + j] = colours[c * 6 + j]; one[12 + j] = colours[c * 6 + 3 + j]; }
      one[11] = kind; one[15] = (pose.turn + 1) * 2 + Math.min(0.99, pose.brake);
      const near = away < NEAR, fine = away < this.close ? this.fine[kind] : undefined; (fine && fine.count < CLOSEST ? fine : this.of[kind]).put(one, near); this.lights.put(one, near); if (near) this.mats.put(one, true);
    }
    for (const f of fleets) f.send(lens);
  }
  dispose() { this.gone = true; this.search = null; this.root.removeFromParent(); this.d.dispose(); }
}
