import { type BufferGeometry, Group, Mesh, type ShaderMaterial, SRGBColorSpace } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { readSheet } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { NEON } from '../../city/format';
import { toStill } from '../../city/places';
import type { Held } from '../../play/cabin';
import { type Adrift, type Driven, type Gates, type HullRide, isHull, type Lent, type Lies, type SkyRide } from '../../play/seat';
import { type Chunk, chunkOf, keyOf, type Solid } from '../../core/chunk';
import { Fleet } from './Cars';
import type { Offer } from './CarsTaken';
import { lightLook, mat, matLook, paintLook, type Relief, spriteIndices, sprites, writing } from './CarsLook';
import { toMemorial } from './CarsRoads';
import { Helms } from './Helms';
import { railLook, rails, wake, wakeLook } from './RidesLook';
import { rides } from './RidesModel';
import { BOAT, early, outline, put, RETURNS, RIDE, ROUND, services, type Spot, SPOTS, spots, TRAM, TRAMS } from './RidesPlan';
import type { Frame, Layer, Shared } from './shared';

/** Metres up to which they are drawn, and up to which with all their triangles. */
const REACH: Readonly<Record<QualityId, number>> = { LOW: 175, MEDIUM: 255, HIGH: 370, ULTRA: 510 }, CLOSE: Readonly<Record<QualityId, number>> = { LOW: 26, MEDIUM: 30, HIGH: 45, ULTRA: 70 };
/** Metres within which somebody hears them, or may run into them. */
const HEARD = 160, TOUCH = 40, NEAR = 160;
/** Paint and neon of each kind. */
const LOOKS = { tram: [[0.5, 0.3, 0.02], NEON[1]], taxi: [[0.5, 0.29, 0.012], NEON[3]], police: [[0.02, 0.09, 0.36], [0.03, 0.25, 1]] } as const;
const ease = (v: number) => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };

/** What passes by, as the ear wants to know it. */
export interface Passing { kind: Spot['kind']; x: number; y: number; z: number; speed: number }

const RIDES: Readonly<Record<Spot['kind'], HullRide>> = { taxi: 'boat-taxi', police: 'boat-police', tram: 'tram' }, KINDS: Readonly<Record<HullRide, Spot['kind']>> = { 'boat-taxi': 'taxi', 'boat-police': 'police', tram: 'tram' };
/** All of them in the order of their numbers. */
const NAMES = services().flatMap(({ kinds }) => kinds.map((k) => RIDES[k]));
/** One that somebody drives or has left; `n` is its number in the timetable. */
interface Loose extends Spot { n: number; /** the doors for whoever is taken along, and that this is the player */ gates?: Gates; mine?: boolean; /** somebody is seen at its helm, and the player looks out through their eyes */ held?: Held | null; within?: boolean; /** where it has been put in this picture: the figure and the body have to agree on that */ lies?: Lies | null }
/** Metres from which a boat hears somebody at the bank, from which one gets into a boat that lies there, and to the front of a tram. */
export const CALLS = 32; const LIES = 15, FRONT = 6.5;
/** What a player does with one. */
export type Boarding = { take: readonly [HullRide | SkyRide, number] } | { leave: readonly number[] | null };

/** A tram on its ring, and boats on the Spree and on both canals. Where they are follows from the time of the city alone (RidesPlan). */
export class Rides implements Layer {
  private readonly d = new Disposer(); private readonly root = new Group();
  private readonly paint: ShaderMaterial; private readonly rail: ShaderMaterial; private readonly track: Mesh;
  /** by kind; empty until the models are there */
  private readonly near3: Fleet[] = []; private readonly far3: Fleet[] = []; private readonly lights: Fleet; private readonly mats: Fleet; private readonly wakes: Fleet; private readonly all: Fleet[];
  /** height of the water in every piece that is there */
  private readonly here = new Map<string, number | null>();
  private readonly now: Spot[] = []; private readonly soon: Spot[] = []; private readonly one = new Float32Array(24); private readonly helms: Helms; private readonly shapes: BufferGeometry[] = []; private clock = 0;
  private reach = 0; private close = 0; private gone = false;
  /** those within earshot, the nearest first; the same list in every picture */
  readonly near: Passing[] = [];

  /** those that are not in their timetable, by number; the one that the player drives, and those of the others */
  private away = new Map<number, Adrift & { kind: HullRide } & { /** a tram: seconds it was ahead of the timetable when it was left */ ahead: number }>(); private own: Loose | null = null; private readonly lent = new Set<Loose>();
  onMove: ((b: Boarding) => void) | null = null;

  constructor(s: Shared, private readonly relief: Relief) {
    const { d, root } = this;
    // they do not vanish at a place of silence, only their neon does
    const still = { ...s, uniforms: { ...s.uniforms, uCalm: { value: 0 } } }; this.helms = new Helms(s, d); root.add(this.helms.root);
    this.paint = d.add(paintLook(still, writing(d))); this.rail = d.add(railLook(s, relief));
    this.lights = new Fleet(d, sprites(), d.add(lightLook(still)), SPOTS * 2, 6); this.mats = new Fleet(d, mat(), d.add(matLook(still, relief)), SPOTS, 2); this.wakes = new Fleet(d, wake(), d.add(wakeLook(s)), SPOTS, 2);
    this.track = new Mesh(d.add(rails(services()[0].line)), this.rail); this.track.frustumCulled = false; this.track.renderOrder = 2;
    this.all = [this.lights, this.mats, this.wakes]; root.userData.layer = true; root.add(this.track, ...this.all.map((f) => f.mesh)); s.world.add(root);
    this.quality(s); void this.dressUp(s).catch((e: unknown) => console.warn('Ohne Modelle keine Straßenbahn und keine Boote', e));
  }
  private async dressUp(s: Shared) {
    const { d, root } = this, [list, body] = await Promise.all([rides(), readSheet(assetUrl('assets/cars/rides.webp'))]);
    if (this.gone) { body.dispose(); for (const m of list) { m.near.dispose(); m.far.dispose(); } return; }
    d.add(body); body.colorSpace = SRGBColorSpace; body.anisotropy = Math.min(4, s.q.anisotropy); await s.gr.upload([body]); if (this.gone) { for (const m of list) { m.near.dispose(); m.far.dispose(); } return; }
    this.paint.uniforms.uBody.value = body; this.helms.dress(body); for (const { kind, near } of list) this.shapes[kind] = near;
    for (const { kind, near, far } of list) for (const [to, g] of [[this.near3, near], [this.far3, far]] as const) { const f = to[kind] = new Fleet(d, g, this.paint, SPOTS, 0); this.all.push(f); root.add(f.mesh); }
  }
  quality({ q }: Shared) {
    this.reach = REACH[q.id]; this.close = CLOSE[q.id]; this.rail.uniforms.uReach.value = this.reach; this.lights.geometry.setDrawRange(0, spriteIndices(q.id !== 'LOW'));
    if (q.detail === 'DETAIL' in this.paint.defines) return;
    this.paint.defines = q.detail ? { DETAIL: 1 } : {}; this.paint.needsUpdate = true;
  }
  add(c: Chunk) { if (c.city) this.here.set(keyOf(c.cx, c.cz), c.city.water); }
  remove(key: string) { this.here.delete(key); }
  hidden() { return [this.mats.mesh, this.wakes.mesh, this.track]; }

  // --- for whoever wants to drive one, see WorldSession
  /** What the server says about all of them. */
  moved(all: readonly Adrift[]) {
    const { own } = this, mine = own && this.away.get(own.n); this.away = new Map(all.filter((h): h is Adrift & { kind: HullRide } => isHull(h.kind) && NAMES[h.n] === h.kind).map((h) => [h.n, { ...h, ahead: this.ahead(h) }]));
    if (own && mine) this.away.set(own.n, mine);
  }
  private ahead({ kind, n, at }: Adrift): number { return kind === 'tram' && at ? early(n, services()[0].line.near(at[0], at[2]), at[3]) : 0; }
  /** How a tram is to be found now that somebody has it, or has had it: it slowly gets back into its timetable. */
  private shift(tram: number, time: number): { ahead: number } | { s: number } {
    for (const o of [this.own, ...this.lent]) if (o?.n === tram) return { s: services()[0].line.near(o.x, o.z) };
    const h = this.away.get(tram); if (!h?.at) return { ahead: 0 };
    let age = (((time - h.at[3]) % ROUND) + ROUND) % ROUND; if (age > ROUND - 60) age = 0; if (age > RETURNS) { this.away.delete(tram); return { ahead: 0 }; }
    return { ahead: h.ahead * (1 - age / RETURNS) };
  }
  /** All of them that are not driven by the player. */
  private others(time: number, out: Spot[]): Loose[] {
    const { away, own, lent } = this, all: Loose[] = [...lent], driven = new Set([...lent].map((o) => o.n)); if (own) driven.add(own.n); // none is there twice, not even in the moment when it is left
    for (const [n, o] of spots(time, out, (i) => this.shift(i, time)).entries()) { const h = away.get(n); if (driven.has(n) || (h && !(h.at && n < TRAMS))) continue; all.push(Object.assign(o, { n })); }
    for (const { kind, n, at } of away.values()) if (at && n >= TRAMS && !driven.has(n)) all.push({ kind: KINDS[kind], n, x: at[0], z: at[2], yaw: at[3], back: at[3], bend: 0, speed: 0 });
    return all;
  }
  /** The nearest one that somebody can get into: a tram at its front, a boat that lies at the bank, or one that can be called there. `flies`: that one comes. */
  nearest(time: number, x: number, z: number): Offer<HullRide> | null {
    let best: Loose | null = null, least = Infinity;
    for (const o of this.others(time, this.soon)) {
      if (this.lent.has(o)) continue;
      const lies = this.away.has(o.n) && o.n >= TRAMS, d = o.kind === 'tram' ? Math.hypot(o.x + Math.sin(o.yaw) * 8 - x, o.z + Math.cos(o.yaw) * 8 - z) : Math.hypot(o.x - x, o.z - z); if (d > (o.kind === 'tram' ? FRONT : lies ? LIES : CALLS) || d >= least) continue;
      best = o; least = d;
    }
    if (!best) return null; const o: Loose = best, y = this.floor(o); if (y === null) return null;
    return { kind: RIDES[o.kind], car: o.n, x: o.x, y, z: o.z, yaw: o.yaw, pitch: 0, bank: 0, solid: 1, brake: 0, turn: 0, burn: 0, flies: o.kind !== 'tram' && !this.away.has(o.n), pace: o.speed };
  }
  take(o: Offer<HullRide>): boolean {
    if (this.own || NAMES[o.car] !== o.kind) return false; const h = this.away.get(o.car); if (h && !h.at) return false;
    this.own = { kind: KINDS[o.kind], n: o.car, x: o.x, z: o.z, yaw: o.yaw, back: o.yaw, bend: 0, speed: 0 }; this.lie(this.own, o.x, o.z, o.yaw, 0);
    this.away.set(o.car, { kind: o.kind, n: o.car, at: null, ahead: 0 }); this.onMove?.({ take: [o.kind, o.car] }); return true;
  }
  /** Puts one there; how it bends follows from the way it makes. */
  private lie(o: Loose, x: number, z: number, yaw: number, speed: number) {
    if (o.kind === 'tram') { const { line } = services()[0]; put(o, line, line.near(x, z), 'tram', speed); return; }
    const far = Math.hypot(x - o.x, z - o.z), turn = Math.atan2(Math.sin(yaw - o.yaw), Math.cos(yaw - o.yaw)); if (far > 0.01 && far < 3) o.bend += (Math.max(-0.12, Math.min(0.12, turn / far)) - o.bend) * 0.12;
    o.x = x; o.z = z; o.yaw = o.back = yaw; o.speed = Math.max(0, speed);
  }
  /** Where the own one is now. */
  lead({ x, z, yaw, b, held, within, gates }: Partial<Driven>): Lies | null {
    const { own } = this; if (!own || x === undefined || z === undefined) return null;
    this.lie(own, x, z, yaw ?? own.yaw, b?.speed ?? 2); own.held = held; own.within = within; own.gates = gates; return (own.lies = this.pose(own));
  }
  /** A boat stays there or goes back to its timetable; a tram always goes on by itself. */
  leave(stay: boolean, time: number) {
    const { own } = this; if (!own) return; this.own = null; const kind = RIDES[own.kind], y = this.floor(own) ?? 0, at = stay || kind === 'tram' ? [own.x, y, own.z, kind === 'tram' ? time : own.yaw] : null, h: Adrift & { kind: HullRide } = { kind, n: own.n, at };
    if (at) this.away.set(own.n, { ...h, ahead: this.ahead(h) }); else this.away.delete(own.n);
    this.onMove?.({ leave: at });
  }
  /** The line was lost: the server has to hear again what the player has. */
  again() { const { own } = this; if (own) this.onMove?.({ take: [RIDES[own.kind], own.n] }); }
  /** Somebody else was faster. */
  lose() { this.own = null; }
  /** One more, for somebody else who drives. */
  lend(kind: HullRide, n: number): Lent | null {
    if (NAMES[n] !== kind) return null; const o: Loose = { kind: KINDS[kind], n, x: 0, z: 1e6, yaw: 0, back: 0, bend: 0, speed: 0 }; this.lent.add(o);
    return { kind, get lies() { return o.lies; }, lead: (x, _y, z, _turn, _lean, b, heading, held, guest) => { this.lie(o, x, z, heading, b.speed); Object.assign(o, { held, within: guest?.within, mine: guest?.mine, gates: guest?.gates }); o.lies = this.pose(o); }, end: () => { this.lent.delete(o); } };
  }

  /** Height of the rails or of the water below something; null where that piece of the city is not there. */
  private floor(o: Spot): number | null {
    if (o.kind === 'tram') return this.here.has(keyOf(chunkOf(o.x), chunkOf(o.z))) ? this.relief.at(o.x, o.z) : null;
    // the river falls in small steps from piece to piece; a boat takes them with bow and stern
    const s = Math.sin(o.yaw) * 3, c = Math.cos(o.yaw) * 3, a = this.here.get(keyOf(chunkOf(o.x + s), chunkOf(o.z + c))), b = this.here.get(keyOf(chunkOf(o.x - s), chunkOf(o.z - c)));
    return a === undefined || b === undefined || a === null || b === null ? null : (a + b) / 2;
  }
  /** Where the body of one is and how it lies: a boat moves with the waves, a tram with the street. */
  private pose(o: Loose, time = this.clock): Lies | null {
    const { x, z, yaw } = o, y = this.floor(o); if (y === null) return null;
    if (o.kind === 'tram') return { x, y, z, yaw, pitch: this.end(o, y, yaw, 8), bank: 0 };
    const t = time + o.n * 7; return { x, y: y - BOAT.draft + Math.sin(t * 1.1) * 0.035 + Math.sin(t * 1.9 + 1) * 0.02, z, yaw, pitch: Math.sin(t * 1.3 + 0.7) * 0.014 + Math.min(0.03, o.speed * 0.006), bank: Math.sin(t * 0.9) * 0.028 + Math.max(-0.05, Math.min(0.05, o.bend * o.speed * 0.3)) };
  }
  /** How a car of the tram leans, whose other end is so many metres away. */
  private end(o: Spot, y: number, yaw: number, d: number) { const h = this.relief.at(o.x + Math.sin(yaw) * d, o.z + Math.cos(yaw) * d); return Math.atan2((h - y) * Math.sign(d), Math.abs(d)); }
  /** What of them is in the way of somebody there. */
  solids(time: number, x: number, z: number): readonly Solid[] {
    const out: Solid[] = [];
    for (const o of this.others(time, this.soon)) { if (o.mine || Math.hypot(o.x - x, o.z - z) > TOUCH) continue; const y = this.floor(o); if (y !== null) for (const ring of outline(o)) out.push(o.kind === 'tram' ? { ring, base: y - 1, top: y + TRAM.high } : { ring, base: y - 1, top: y + BOAT.high - BOAT.draft }); }
    return out;
  }

  private put(kind: number, look: readonly [readonly number[], readonly number[]], x: number, y: number, z: number, yaw: number, pitch: number, bank: number, there: number, seed: number, calm: number, brake: number, far: number, driver?: Loose) {
    const { one } = this, [paint, neon] = look, fleet = (far < this.close ? this.near3 : this.far3)[kind]; if (!fleet) return;
    one[0] = x; one[1] = y; one[2] = z; one[3] = yaw; one[4] = pitch; one[5] = bank; one[6] = there; one[7] = seed; one[11] = kind; one[15] = 2 + brake;
    for (let i = 0; i < 3; i++) { one[8 + i] = paint[i]; one[12 + i] = neon[i] * (1 - calm); }
    // close enough one sees who drives, and what is around them
    one[23] = 0; if (driver?.held && far < this.close && this.helms.put(driver.held, kind, this.shapes[kind], { x, y, z, yaw, pitch, bank }, one, driver.speed, driver.gates)) one[23] = driver.within ? 3 : 2;
    const close = far < NEAR; fleet.put(one, close); this.lights.put(one, close); if (kind === RIDE.front && close) this.mats.put(one, true);
  }
  update({ time, x, z, lens }: Frame) {
    this.clock = time; this.helms.begin(); for (const f of this.all) f.count = f.near = 0; let heard = 0; const { near, one } = this;
    for (const o of this.own ? [this.own, ...this.others(time, this.now)] : this.others(time, this.now)) { const i = o.n;
      const far = Math.hypot(o.x - x, o.z - z); if (far > Math.max(this.reach, HEARD) + 12) continue;
      const y = this.floor(o); if (y === null) continue;
      if (far < HEARD && o !== this.own) { const p = (near[heard++] ??= { kind: o.kind, x: 0, y: 0, z: 0, speed: 0 }); p.kind = o.kind; p.x = o.x; p.y = y + 1; p.z = o.z; p.speed = o.speed; }
      const there = ease((this.reach - far) / (this.reach * 0.2)); if (there <= 0.01) continue;
      const calm = 1 - ease(Math.min(toStill(o.x, o.z) / 30, (toMemorial(o.x, o.z) - 20) / 60)), seed = (i * 0.381) % 1, look = LOOKS[o.kind];
      const at = o.lies ?? this.pose(o, time); if (!at) continue;
      if (o.kind === 'tram') {
        const brake = o.speed < 0.6 ? 0.9 : 0;
        this.put(RIDE.front, look, at.x, at.y, at.z, at.yaw, at.pitch, 0, there, seed, calm, brake, far, o); this.put(RIDE.rear, look, o.x, y, o.z, o.back, this.end(o, y, o.back, -8), 0, there, seed, calm, brake, far, o); continue;
      }
      this.put(RIDE[o.kind], look, at.x, at.y, at.z, at.yaw, at.pitch, at.bank, there, seed, calm, 0, far, o);
      one[1] = y; one[4] = o.bend; one[5] = o.speed; this.wakes.put(one, false);
    }
    near.length = heard; near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    this.helms.end(); for (const f of this.all) f.send(lens);
  }
  dispose() { this.gone = true; this.root.removeFromParent(); this.d.dispose(); }
}
