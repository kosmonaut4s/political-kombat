import { life } from './LifeField';
import { type BufferGeometry, type Color, DataTexture, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type Material, Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, Scene, type SkinnedMesh, type Texture, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Disposer } from '@/game/arenas/kit';
import { ACTOR_LAYER } from '@/game/rendering/PlanarReflection';
import type { QualityId } from '@/game/rendering/quality';
import { floatBones } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { GLOW_MOST, NEON } from '../../city/format';
import { type Roof, ROOFS } from '../../city/roofs';
import type { Chunk } from '../../core/chunk';
import { BONES, CAST, type Clip, MOVES } from '../../people/cast';
import { Crowd, type Person } from '../../people/crowd';
import { guestsOf, party, type RoofGuest } from '../../people/roofGuests';
import type { Folk } from '../../under/folk';
import { alike, bake, canHold, FEET, HELD, type Motion, moment, type Rig, rigOf } from './PeopleBake';
import { BODY, bodyLook, bodyShade, PHONE, phone, phoneLook, Saying, SPOT, spot, spotLook, UMBRELLA, umbrella, umbrellaLook } from './PeopleLook';
import { type Frame, type Layer, type Shared, uStill } from './shared';

/** How many people there are, how many of CAST they look like, and how many are drawn finely. */
const LEVELS: Readonly<Record<QualityId, { most: number; kinds: number; fine: number; /** guests of the party on a roof */ party: number; /** the share of those who are below the city */ below: number }>> = { LOW: { most: 14, kinds: 4, fine: 2, party: 8, below: 0.3 }, MEDIUM: { most: 32, kinds: 12, fine: 6, party: 18, below: 0.6 }, HIGH: { most: 60, kinds: CAST.length, fine: 13, party: 30, below: 1 }, ULTRA: { most: 84, kinds: CAST.length, fine: 26, party: 36, below: 1 } };
const ROOM = 150;
/** Nobody is as tall as the next one: a share of the usual height. And one in five has dyed hair (1), some wear bands of light (2) or glowing soles (3). */
const sizeOf = ({ own }: Person): number => 0.94 + 0.11 * ((own * 137.3) % 1), styleOf = ({ own }: Person): number => { const k = (own * 53.7) % 1; return k < 0.2 ? 1 : k < 0.34 ? 2 : k < 0.44 ? 3 : 0; };
/** Metres: up to which somebody is drawn finely, from which on nobody is seen, and within which of the camera nobody is drawn. */
const FINE = 14, FAR = 90, CLOSE = 1.2;
/** Seconds of the living city before the first file is asked for, and in which people appear when theirs has come; milliseconds of a picture for working out the movements. */
const WAIT = 1.2, COME = 0.8, SPARE = 3;
/** How bright the light of an umbrella is, and seconds in which it opens; how bright that of a telephone is in each of the clips that have one; when in its clip a picture is taken. */
const LAMP = 0.85, OPEN = 0.7, /** and how bright the light of a party is on its guests */ PARTY = 0.6, PHONES: Partial<Record<Clip, number>> = { text: 1, sittext: 1, phone: 0.45, photo: 0.5 }, SNAP = 0.45;
/** Metres up to which somebody is seen below the city, and the light of the lamps there. */
const DEEP = 78, LAMPS = 0.64;

/** One shape for many people, and the numbers that tell them apart. */
class Many {
  readonly data: Float32Array; readonly mesh: Mesh; count = 0; /** behind these are those that only the mirror shows */ seen = 0;
  private readonly geometry = new InstancedBufferGeometry(); private readonly buffer: InstancedInterleavedBuffer; private readonly each: number; private lens: PerspectiveCamera | null = null;
  constructor(shape: BufferGeometry, look: Material, names: readonly string[], order = 0) {
    this.each = names.length * 4; this.data = new Float32Array(ROOM * this.each); this.buffer = new InstancedInterleavedBuffer(this.data, this.each).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer;
    this.geometry.index = shape.index; for (const [k, a] of Object.entries(shape.attributes)) this.geometry.setAttribute(k, a);
    for (const [i, k] of names.entries()) this.geometry.setAttribute(k, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
    this.geometry.instanceCount = 0; this.mesh = new Mesh(this.geometry, look); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
    this.mesh.onBeforeRender = (_r, _s, camera) => { this.geometry.instanceCount = camera === this.lens ? this.seen : this.count; };
  }
  /** Room for one more: where its numbers begin. */
  next(): number { return this.count++ * this.each; }
  /** What was put in goes to the graphics chip. */
  send(lens: PerspectiveCamera) { this.lens = lens; this.mesh.visible = this.count > 0; if (!this.count) return; this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, this.count * this.each); this.buffer.needsUpdate = true; }
  dispose() { this.geometry.dispose(); }
}

interface Figure { sex: 'f' | 'm'; motion: Motion; near: Many; far: Many; since: number }
interface Job { work: Generator<void, Motion>; done(m: Motion): void; fail(e: unknown): void }

/** Which corners belong to the head and which to the hands: skin, and not cloth. */
function bare(g: BufferGeometry): Float32BufferAttribute {
  const { skinIndex: k, skinWeight: w } = g.attributes, out = new Float32Array(k.count * 2);
  for (let i = 0; i < k.count; i++) for (let c = 0; c < 4; c++) { const b = BONES[k.getComponent(i, c)]; if (b === 'Head' || b === 'Neck') out[i * 2] += w.getComponent(i, c); else if (/Hand|Finger/.test(b)) out[i * 2 + 1] += w.getComponent(i, c); }
  return new Float32BufferAttribute(out, 2);
}

type Lit = Shared & { uniforms: { uUnder: { value: Vector4 } } };
/** Draws the people of the city: one mesh for everybody who looks alike, moved by the graphics chip. What they do is up to the crowd. */
export class People implements Layer {
  readonly crowd = Object.assign(new Crowd(), { lively: (x: number, z: number) => life.at(x, z, 'leute') });
  private readonly d = new Disposer();
  private readonly root = new Group();
  /** in the order of CAST; null where the file is missing */
  private readonly figures: (Figure | null | undefined)[] = [];
  private readonly motions: { sex: 'f' | 'm'; rig: Rig; motion: Motion }[] = [];
  private readonly files = new Map<string, Promise<Int16Array>>();
  private readonly spots: Many; private readonly umbrellas: Many; private readonly phones: Many;
  private saying: Saying | null = null; private shown = 0;
  private job: Job | null = null;
  private level = LEVELS.LOW;
  /** the roof where people dance near the player, and who they are */
  private roof: Roof | undefined; private guests: RoofGuest[] = [];
  /** others who have come to see something; whoever has asked them moves them */
  watchers: readonly RoofGuest[] = [];
  /** where a film is played on a roof: no guest dances into its picture */ stage: { x: number; z: number } | null = null;
  private mirrors = false; private busy = false; private gone = false;
  private time = 0;
  private readonly order = new Int16Array(ROOM); private readonly away = new Float32Array(ROOM); private readonly there = new Float32Array(ROOM); private readonly fine = new Uint8Array(ROOM); /** how far the umbrella of each of them is open */ private readonly open = new Float32Array(ROOM);
  /** moments of the table for what somebody does and did, and a place that hangs on them */
  private readonly two = new Float32Array(6); private readonly spot = new Float32Array(HELD);
  private readonly ahead = new Vector3(); private readonly over = new Vector3();
  private readonly off: Object3D[] = [];
  private lens: PerspectiveCamera | null = null; /** milliseconds of a picture that go into movements which are still being made */ private spare = SPARE;
  /** the light on them: that of the city, or of the place below it where they are */
  private readonly light: Lit; private readonly room = new DataTexture(new Uint8Array(4).fill(255), 1, 1);

  constructor(private readonly s: Shared) {
    const { d, root } = this, { uTime, uGlow, uCalm } = s.uniforms, own = (this.light = { ...s, uniforms: { ...s.uniforms, uTime: { value: uTime.value }, uGlow: { value: uGlow.value }, uCalm: { value: uCalm.value }, uUnder: { value: new Vector4() } } }),  one = (shape: BufferGeometry, look: Material, names: readonly string[], order = 0) => { d.add(shape); const m = d.add(new Many(shape, d.add(look), names, order)); root.add(m.mesh); return m; }; d.add(this.room);
    this.spots = one(spot(), spotLook(own), SPOT, 3); this.umbrellas = one(umbrella(true), umbrellaLook(own), UMBRELLA, 7); this.phones = one(phone(), phoneLook(own), PHONE);
    // nothing is compiled before the first one is here, and so the start does not wait for any of it
    root.userData.layer = true; root.visible = false; s.world.add(root); this.quality(s);
  }
  quality({ q, reflection }: Shared) {
    this.level = LEVELS[q.id]; this.roof = undefined; this.crowd.most = this.level.most; this.crowd.kinds = this.level.kinds; this.mirrors = !!reflection;
    const look = this.umbrellas.mesh.material as Material; if (q.detail !== 'DETAIL' in (look.defines ?? {})) { look.defines = q.detail ? { DETAIL: 1 } : {}; look.needsUpdate = true; }
    if (this.time > WAIT) void this.load();
  }
  /** Whether somebody can be seen at all: their figure may still be on its way. */
  shows(p: Person): boolean { return this.root.visible && (p.guest >= 0 || !!this.figures[p.avatar]); }
  /** All of it, once somebody is there: whoever draws them in another world has to prepare that. */
  get drawn(): readonly Object3D[] { return this.root.visible ? [this.root] : []; }
  add(c: Chunk) { this.crowd.add(c); }
  remove(key: string) { this.crowd.remove(key); }
  hidden() { return this.off; }

  /** Nobody looks yet: they come at once, and more of the time goes into their movements. */
  hasten(lens: PerspectiveCamera) { this.lens ??= lens; if (this.figures.length < this.level.kinds) { this.spare = SPARE * 3; void this.load(); } }
  /** Whether somebody is still on the way. */
  get waits(): boolean { return this.busy; }
  /** One after the other, so that nobody who walks has to wait for them. */
  private async load() {
    if (this.busy) return;
    this.busy = true;
    for (let i = 0; i < this.level.kinds && !this.gone; i++) if (this.figures[i] === undefined) this.figures[i] = await this.fetch(i).catch((e: unknown) => { console.warn(`Passant ${CAST[i].id} fehlt`, e); return null; });
    this.busy = false; this.spare = SPARE;
  }
  private async fetch(i: number): Promise<Figure | null> {
    const { d, s, root } = this, { id, sex } = CAST[i], { scene } = await new GLTFLoader().loadAsync(assetUrl(`assets/people/${id}.glb`)), part = (name: string) => { const m = scene.getObjectByName(name) as SkinnedMesh | undefined; if (!m) throw new Error(`${id}: ${name} fehlt`); return m; };
    scene.updateMatrixWorld(true);
    const near = part('near'), far = part('far'), skin = d.add((near.material as MeshStandardMaterial).map as Texture), motion = await this.move(sex, rigOf(near.skeleton)), look = d.add(bodyLook(this.light, skin, { value: motion.table })), hands = bare(near.geometry);
    skin.anisotropy = Math.min(4, s.q.anisotropy);
    const make = (m: SkinnedMesh) => { floatBones(m.geometry); m.geometry.setAttribute('aBare', hands); d.add(m.geometry); return d.add(new Many(m.geometry, look, BODY)); }, f: Figure = { sex, motion, near: make(near), far: make(far), since: 0 }, shade = f.far.mesh;
    // the moon only sees the rough figures; wherever there are shadows there is a mirror as well, and so the near ones are among them
    shade.castShadow = true; shade.customDepthMaterial = d.add(bodyShade({ value: motion.table })); shade.onBeforeShadow = () => { (shade.geometry as InstancedBufferGeometry).instanceCount = f.far.count; };
    if (this.gone) { d.dispose(); return null; }
    await s.gr.upload([skin, motion.table]);
    // whoever is near is only drawn roughly in the mirror
    this.off.push(f.near.mesh); if (!this.off.includes(this.spots.mesh)) this.off.push(this.spots.mesh, this.phones.mesh);
    for (const m of [f.far, this.umbrellas]) m.mesh.layers.enable(ACTOR_LAYER);
    root.add(f.near.mesh, f.far.mesh);
    if (!root.visible) { await this.warm(); root.visible = true; }
    f.since = this.time;
    return f;
  }
  /** Everybody with the same bones shares one table. */
  private async move(sex: 'f' | 'm', rig: Rig): Promise<Motion> {
    const known = this.motions.find((m) => m.sex === sex && alike(m.rig, rig));
    if (known) return known.motion;
    const get = (name: string) => { let f = this.files.get(name); if (!f) this.files.set(name, (f = fetch(assetUrl(`assets/people/${name}.bin`)).then(async (r) => { if (!r.ok) throw new Error(`${r.status}`); return new Int16Array(await r.arrayBuffer()); }))); return f; };
    const [list, fights] = await Promise.all([get(`moves_${sex}`), get('blows')]), motion = await new Promise<Motion>((done, fail) => { this.job = { work: bake(sex, rig, list, fights), done, fail }; });
    this.d.add(motion.table); this.motions.push({ sex, rig, motion });
    return motion;
  }
  /** Has the shaders made beside the pictures. The world is not drawn straight onto the screen, and other colours need other programs. */
  private async warm() {
    const { gr } = this.s, target = new WebGLRenderTarget(1, 1), old = gr.gl.getRenderTarget(); let top: Object3D = this.root;
    while (top.parent) top = top.parent;
    gr.gl.setRenderTarget(target); const ready = gr.prepare(this.root, this.lens!, top instanceof Scene ? top : undefined); gr.gl.setRenderTarget(old); target.dispose();
    await ready;
  }
  /** Goes on with the movements for as long as a picture can spare. */
  private say(): Saying { const s = this.d.add(new Saying()); s.sprite.frustumCulled = false; this.root.add(s.sprite); this.off.push(s.sprite); return s; }
  private work() {
    const { job } = this; if (!job) return;
    try { const until = performance.now() + this.spare; let r = job.work.next(); while (!r.done && performance.now() < until) r = job.work.next(); if (r.done) { this.job = null; job.done(r.value); } } catch (e) { this.job = null; job.fail(e); }
  }

  /** A number beside the table for what somebody does now and did before; `now` and `was` say how much each of them counts. */
  private mix(from: Float32Array, each: number, k: number, now: number, was: number): number {
    const { two } = this, a = now ? from[two[0] * each + k] * (1 - two[2]) + from[two[1] * each + k] * two[2] : 0;
    return was ? a * now + (from[two[3] * each + k] * (1 - two[5]) + from[two[4] * each + k] * two[5]) * was : a * now;
  }
  private put(p: Person, m: Many, there: number, mix: number, lamp: number, phone: number) {
    const { two } = this, { data } = m, o = m.next(), neon = NEON[Math.floor(p.own * 997) % 5];
    data[o] = p.x; data[o + 1] = p.y; data[o + 2] = p.z; data[o + 3] = p.heading; data[o + 7] = 1 - mix; data[o + 11] = there; data[o + 15] = phone; data[o + 16] = p.own; data[o + 18] = sizeOf(p); data[o + 19] = styleOf(p);
    for (let i = 0; i < 3; i++) { data[o + 4 + i] = two[i]; data[o + 8 + i] = two[3 + i]; data[o + 12 + i] = p.shine ? p.shine[i] : neon[i] * lamp; }
  }
  /** What somebody carries, and what lies on the ground below them. */
  private carry(p: Person, f: Figure, there: number, mix: number, lamp: number, now: number, was: number) {
    const { spot: at, spots, umbrellas, phones, time } = this, { held, feet } = f.motion, c = Math.cos(p.heading), s = Math.sin(p.heading), size = sizeOf(p), neon = NEON[Math.floor(p.own * 997) % 5];
    let o = spots.next(), d = spots.data;
    for (let i = 0; i < FEET; i++) at[i] = this.mix(feet, FEET, i, 1 - mix, mix) * size;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = there; d[o + 4] = at[0] * c + at[2] * s; d[o + 5] = at[2] * c - at[0] * s; d[o + 6] = at[3] * c + at[5] * s; d[o + 7] = at[5] * c - at[3] * s;
    d[o + 8] = Math.max(0, at[1] - 0.025); d[o + 9] = Math.max(0, at[4] - 0.025); for (let i = 0; i < 3; i++) d[o + 12 + i] = p.shine ? 0 : neon[i] * lamp;
    if (lamp > 0) {
      const w = Math.min(1, now + was); for (let i = 0; i < 3; i++) at[i] = this.mix(held, HELD, i, now / (now + was), was / (now + was)) * size;
      o = umbrellas.next(); d = umbrellas.data; const sway = Math.sin(time * 1.1 + p.own * 40) * 0.035, on = MOVES[f.sex][p.clip].metres > 0 ? 0.11 : 0.03;
      d[o] = p.x + at[0] * c + at[2] * s; d[o + 1] = p.y + at[1]; d[o + 2] = p.z + at[2] * c - at[0] * s; d[o + 3] = there;
      d[o + 4] = s * on + c * (sway + 0.05); d[o + 5] = c * on - s * (sway + 0.05); d[o + 6] = p.heading + p.own * 6.28; d[o + 7] = p.own; d[o + 11] = w; for (let i = 0; i < 3; i++) d[o + 8 + i] = neon[i] * w;
      return;
    }
    // it is put away before the hands let go of it
    const a = PHONES[p.clip] ? 1 - p.mix : 0, b = PHONES[p.from] ? p.mix : 0; if (a + b < 0.9) return;
    for (let i = 0; i < HELD; i++) at[i] = this.mix(held, HELD, i, a / (a + b), b / (a + b)) * (i < 3 ? size : 1);
    o = phones.next(); d = phones.data;
    d[o] = p.x + at[0] * c + at[2] * s; d[o + 1] = p.y + at[1]; d[o + 2] = p.z + at[2] * c - at[0] * s; d[o + 3] = there;
    for (let i = 1; i < 3; i++) { d[o + i * 4] = at[i * 3] * c + at[i * 3 + 2] * s; d[o + i * 4 + 1] = at[i * 3 + 1]; d[o + i * 4 + 2] = at[i * 3 + 2] * c - at[i * 3] * s; }
    // a flash, but not for whoever has asked for calm pictures
    const late = p.clip === 'photo' ? p.at / MOVES[f.sex].photo.seconds - SNAP : 1; d[o + 7] = late > 0 && late < 0.012 ? 1 - uStill.value : 0; d[o + 11] = p.own;
  }

  /** Who dances on the roof that is near, if there is one. */
  private dance(time: number, x: number, y: number, z: number) {
    const roof = ROOFS.find((r) => Math.hypot(r.x - x, r.z - z) < FAR + 10); if (roof !== this.roof) { this.roof = roof; this.guests = roof ? guestsOf(roof, this.level.party, this.level.kinds) : []; }
    party(this.guests, time, x, y, z);
    for (const g of this.guests) g.there = this.stage && Math.hypot(g.px - this.stage.x, g.pz - this.stage.z) < 9 ? 0 : 1;
  }
  /** Goes on with what is still being made; false while nobody can be drawn. */
  private goes(dt: number, lens: PerspectiveCamera): boolean {
    const before = this.time; this.time += dt; this.lens = lens; if (before <= WAIT && this.time > WAIT) void this.load();
    this.work(); return this.root.visible;
  }
  update(f: Frame) {
    const { crowd, s, light: { uniforms: own } } = this, { time, x, y, z } = f; crowd.update(f.dt, x, z, f.lens.position);
    if (!this.goes(f.dt, f.lens)) return;
    own.uTime.value = s.uniforms.uTime.value; own.uGlow.value = s.uniforms.uGlow.value; own.uCalm.value = s.uniforms.uCalm.value; own.uUnder.value.set(0, 0, 0, 0);
    // the guests come first: so everybody keeps their place in the lists
    this.dance(time, x, y, z); const guests = this.watchers.length ? [...this.watchers, ...this.guests] : this.guests; this.draw(f, guests.length ? [...guests, ...crowd.people] : crowd.people, crowd.says, guests.length, FAR);
  }
  /** Everybody goes down into another world, or comes back to the city. */
  dive(to: Object3D | null) { (to ?? this.s.world).add(this.root); this.open.fill(0); }
  /** Below the city the same figures are other people, in the light `glow` of the place. */
  below(folk: Folk, f: Frame, glow: Color) {
    if (!this.goes(f.dt, f.lens)) return;
    const { level, room, light: { uniforms: own } } = this, d = room.image.data as Uint8Array, root = (v: number) => Math.round(255 * Math.sqrt(Math.min(1, (v * 0.55) / GLOW_MOST))), at = [glow.r, glow.g, glow.b].map(root);
    if (at.some((v, i) => v !== d[i])) { d.set(at); room.needsUpdate = true; }
    own.uTime.value = f.time % 3600; own.uGlow.value = room; own.uCalm.value = 0; own.uUnder.value.set(LAMPS + glow.r * 0.12, LAMPS + glow.g * 0.12, LAMPS + glow.b * 0.12, 1);
    const all = folk.near(f.time, f.x, f.y, f.z, DEEP, level.kinds, level.below), club = folk.inside(f.time, f.x, f.y, f.z, level.kinds, level.below); this.draw(f, club.length ? club : all, folk.says, 0, DEEP);
  }
  private draw({ dt, time, lens }: Frame, people: readonly Person[], says: Crowd['says'], guests: number, FAR: number) {
    const { figures, order, away, there, fine, open, ahead, two, level, over } = this, eye = lens.position, behind = this.s.rear?.on; let n = 0, close = 0; lens.getWorldDirection(ahead);
    const flat = Math.hypot(ahead.x, ahead.z), fx = ahead.x / (flat || 1), fz = ahead.z / (flat || 1), wide = flat > 0.8 ? Math.tan((lens.fov * Math.PI) / 360) * lens.aspect * 1.5 : 50;
    for (let i = 0; i < people.length && i < ROOM; i++) {
      const p = people[i], want = p.umbrella ? 1 : 0; open[i] = p.there < 0.05 ? want : open[i] + Math.max(-dt / OPEN, Math.min(dt / OPEN, want - open[i]));
      const f = figures[p.avatar], dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz, Math.max(0, p.y - eye.y, eye.y - p.y - 1.8)), front = dx * fx + dz * fz;
      // guests have a figure of their own
      if (!f || p.guest >= 0 || d > FAR || (!behind && (front < -1.5 || Math.abs(dx * fz - dz * fx) > Math.max(0, front) * wide + 1.5))) continue;
      // whole a little before the crowd says so: its number wavers just below 1, and that would leave holes
      const t = Math.min(1, p.there * 1.4) * Math.min(1, Math.max(0, (d - CLOSE) / 0.35)) * Math.min(1, (FAR - d) / 8) * Math.min(1, (this.time - f.since) / COME); if (t <= 0.01) continue;
      away[i] = d; there[i] = t; let k = n++; for (; k && away[order[k - 1]] > d; k--) order[k] = order[k - 1]; order[k] = i;
    }
    for (let i = 0; i < figures.length; i++) { const f = figures[i]; if (f) f.near.count = f.near.seen = f.far.count = f.far.seen = 0; }
    this.spots.count = this.umbrellas.count = this.phones.count = 0; this.saying ??= this.say(); this.saying.sprite.visible = this.shown < 3 && !!++this.shown; // empty in the first pictures, so that nothing has to be compiled when somebody first speaks
    for (let k = 0; k < n; k++) fine[k] = away[order[k]] < FINE && close < level.fine ? (close++, 1) : 0;
    // first whoever is far away, then the near ones, whom the mirror shows as if they were far away as well
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < n; k++) {
      if (fine[k] !== pass) continue;
      const i = order[k], p = people[i], f = figures[p.avatar]!, o = open[i], light = (PHONES[p.clip] ?? 0) * (1 - p.mix) + (PHONES[p.from] ?? 0) * p.mix, hand = o > 0 && o < 1 && p.mix < 0.01 && canHold(p.clip);
      // whoever opens or closes an umbrella does the same as before, only with the other arm
      const mix = hand ? 1 - o : p.mix, now = o > 0 && canHold(p.clip) ? (hand ? o : o * (1 - p.mix)) : 0, was = !hand && o > 0 && canHold(p.from) ? o * p.mix : 0, lamp = Math.min(1, now + was) * LAMP, lit = i < guests ? PARTY * (0.7 + 0.5 * (1 - uStill.value) * Math.sin(time * Math.PI + p.own * 9)) : lamp;
      moment(f.sex, p.clip, p.at, o > 0, two, 0); if (hand) moment(f.sex, p.clip, p.at, false, two, 3); else moment(f.sex, p.from, p.fromAt, o > 0, two, 3);
      if (pass) { this.put(p, f.near, there[i], mix, lit, light); if (this.mirrors) this.put(p, f.far, there[i], mix, lit, light); } else { this.put(p, f.far, there[i], mix, lit, light); f.far.seen = f.far.count; }
      this.carry(p, f, there[i], mix, lamp, now, was);
      if (says?.who === p && says.left > 0 && away[i] < 30) { this.saying.show(says.text, p.own, says.left, over.set(p.x, p.y + (lamp > 0 ? 2.5 : 1.98), p.z), away[i]); }
    }
    for (let i = 0; i < figures.length; i++) { const f = figures[i]; if (f) { f.near.seen = f.near.count; f.near.send(lens); f.far.send(lens); } }
    for (const m of [this.spots, this.umbrellas, this.phones]) { m.seen = m.count; m.send(lens); }
  }
  dispose() { this.gone = true; this.job = null; this.root.removeFromParent(); this.d.dispose(); }
}
