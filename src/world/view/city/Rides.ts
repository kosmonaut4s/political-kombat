import { Group, Mesh, type ShaderMaterial, SRGBColorSpace, TextureLoader } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { assetUrl } from '@/services/assetUrl';
import { NEON } from '../../city/format';
import { toStill } from '../../city/places';
import { type Chunk, chunkOf, keyOf, type Solid } from '../../core/chunk';
import { Fleet } from './Cars';
import { lightLook, mat, matLook, paintLook, type Relief, spriteIndices, sprites, writing } from './CarsLook';
import { toMemorial } from './CarsRoads';
import { railLook, rails, wake, wakeLook } from './RidesLook';
import { rides } from './RidesModel';
import { BOAT, outline, RIDE, services, type Spot, SPOTS, spots, TRAM } from './RidesPlan';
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

/** A tram on its ring, and boats on the Spree and on both canals. Where they are follows from the time of the city alone (RidesPlan). */
export class Rides implements Layer {
  private readonly d = new Disposer(); private readonly root = new Group();
  private readonly paint: ShaderMaterial; private readonly rail: ShaderMaterial; private readonly track: Mesh;
  /** by kind; empty until the models are there */
  private readonly near3: Fleet[] = []; private readonly far3: Fleet[] = []; private readonly lights: Fleet; private readonly mats: Fleet; private readonly wakes: Fleet; private readonly all: Fleet[];
  /** height of the water in every piece that is there */
  private readonly here = new Map<string, number | null>();
  private readonly now: Spot[] = []; private readonly soon: Spot[] = []; private readonly one = new Float32Array(16);
  private reach = 0; private close = 0; private gone = false;
  /** those within earshot, the nearest first; the same list in every picture */
  readonly near: Passing[] = [];

  constructor(s: Shared, private readonly relief: Relief) {
    const { d, root } = this;
    // they do not vanish at a place of silence, only their neon does
    const still = { ...s, uniforms: { ...s.uniforms, uCalm: { value: 0 } } };
    this.paint = d.add(paintLook(still, writing(d))); this.rail = d.add(railLook(s, relief));
    this.lights = new Fleet(d, sprites(), d.add(lightLook(still)), SPOTS * 2, 6); this.mats = new Fleet(d, mat(), d.add(matLook(still, relief)), SPOTS, 2); this.wakes = new Fleet(d, wake(), d.add(wakeLook(s)), SPOTS, 2);
    this.track = new Mesh(d.add(rails(services()[0].line)), this.rail); this.track.frustumCulled = false; this.track.renderOrder = 2;
    this.all = [this.lights, this.mats, this.wakes]; root.userData.layer = true; root.add(this.track, ...this.all.map((f) => f.mesh)); s.world.add(root);
    this.quality(s); void this.dressUp(s).catch((e: unknown) => console.warn('Ohne Modelle keine Straßenbahn und keine Boote', e));
  }
  private async dressUp(s: Shared) {
    const { d, root } = this, [list, body] = await Promise.all([rides(), new TextureLoader().loadAsync(assetUrl('assets/cars/rides.webp'))]);
    if (this.gone) { body.dispose(); for (const m of list) { m.near.dispose(); m.far.dispose(); } return; }
    d.add(body); body.colorSpace = SRGBColorSpace; body.anisotropy = Math.min(4, s.q.anisotropy); await s.gr.upload([body]); if (this.gone) { for (const m of list) { m.near.dispose(); m.far.dispose(); } return; }
    this.paint.uniforms.uBody.value = body;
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

  /** Height of the rails or of the water below something; null where that piece of the city is not there. */
  private floor(o: Spot): number | null {
    if (o.kind === 'tram') return this.here.has(keyOf(chunkOf(o.x), chunkOf(o.z))) ? this.relief.at(o.x, o.z) : null;
    // the river falls in small steps from piece to piece; a boat takes them with bow and stern
    const s = Math.sin(o.yaw) * 3, c = Math.cos(o.yaw) * 3, a = this.here.get(keyOf(chunkOf(o.x + s), chunkOf(o.z + c))), b = this.here.get(keyOf(chunkOf(o.x - s), chunkOf(o.z - c)));
    return a === undefined || b === undefined || a === null || b === null ? null : (a + b) / 2;
  }
  /** What of them is in the way of somebody there. */
  solids(time: number, x: number, z: number): readonly Solid[] {
    const out: Solid[] = [];
    for (const o of spots(time, this.soon)) { if (Math.hypot(o.x - x, o.z - z) > TOUCH) continue; const y = this.floor(o); if (y !== null) for (const ring of outline(o)) out.push(o.kind === 'tram' ? { ring, base: y - 1, top: y + TRAM.high } : { ring, base: y - 1, top: y + BOAT.high - BOAT.draft }); }
    return out;
  }

  private put(kind: number, look: readonly [readonly number[], readonly number[]], x: number, y: number, z: number, yaw: number, pitch: number, bank: number, there: number, seed: number, calm: number, brake: number, far: number) {
    const { one } = this, [paint, neon] = look, fleet = (far < this.close ? this.near3 : this.far3)[kind]; if (!fleet) return;
    one[0] = x; one[1] = y; one[2] = z; one[3] = yaw; one[4] = pitch; one[5] = bank; one[6] = there; one[7] = seed; one[11] = kind; one[15] = 2 + brake;
    for (let i = 0; i < 3; i++) { one[8 + i] = paint[i]; one[12 + i] = neon[i] * (1 - calm); }
    const close = far < NEAR; fleet.put(one, close); this.lights.put(one, close); if (kind === RIDE.front && close) this.mats.put(one, true);
  }
  update({ time, x, z, lens }: Frame) {
    for (const f of this.all) f.count = f.near = 0; let heard = 0; const { near, one, relief } = this;
    for (const [i, o] of spots(time, this.now).entries()) {
      const far = Math.hypot(o.x - x, o.z - z); if (far > Math.max(this.reach, HEARD) + 12) continue;
      const y = this.floor(o); if (y === null) continue;
      if (far < HEARD) { const p = (near[heard++] ??= { kind: o.kind, x: 0, y: 0, z: 0, speed: 0 }); p.kind = o.kind; p.x = o.x; p.y = y + 1; p.z = o.z; p.speed = o.speed; }
      const there = ease((this.reach - far) / (this.reach * 0.2)); if (there <= 0.01) continue;
      const calm = 1 - ease(Math.min(toStill(o.x, o.z) / 30, (toMemorial(o.x, o.z) - 20) / 60)), seed = (i * 0.381) % 1, look = LOOKS[o.kind];
      if (o.kind === 'tram') {
        const end = (yaw: number, d: number) => { const h = relief.at(o.x + Math.sin(yaw) * d, o.z + Math.cos(yaw) * d); return Math.atan2((h - y) * Math.sign(d), Math.abs(d)); }, brake = o.speed < 0.6 ? 0.9 : 0;
        this.put(RIDE.front, look, o.x, y, o.z, o.yaw, end(o.yaw, 8), 0, there, seed, calm, brake, far); this.put(RIDE.rear, look, o.x, y, o.z, o.back, end(o.back, -8), 0, there, seed, calm, brake, far); continue;
      }
      const t = time + i * 7, up = Math.sin(t * 1.1) * 0.035 + Math.sin(t * 1.9 + 1) * 0.02;
      this.put(RIDE[o.kind], look, o.x, y - BOAT.draft + up, o.z, o.yaw, Math.sin(t * 1.3 + 0.7) * 0.014 + Math.min(0.03, o.speed * 0.006), Math.sin(t * 0.9) * 0.028 + Math.max(-0.05, Math.min(0.05, o.bend * o.speed * 0.3)), there, seed, calm, 0, far);
      one[1] = y; one[4] = o.bend; one[5] = o.speed; this.wakes.put(one, false);
    }
    near.length = heard; near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    for (const f of this.all) f.send(lens);
  }
  dispose() { this.gone = true; this.root.removeFromParent(); this.d.dispose(); }
}
