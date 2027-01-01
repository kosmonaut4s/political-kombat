import { BufferAttribute, DataTexture, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, type Material, Mesh, NearestFilter, type Object3D, RGBAFormat } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { Cab } from '../../play/seat';
import { SPRITE, type Sprites } from './LifeSprites';
import { LIGHT, sheetOf, taxiLooks } from './RoboTaxiLook';
import { type Pack, partsOf, readTaxi, shapeTaxi } from './RoboTaxiModel';
import { moveOf, PART, type Rig, rigOf } from './RoboTaxiMoves';
import { type Shared, uStill } from './shared';

/** So many can be there at once, the own one and those of the others, and puffs of dust that each of them may raise. */
export const CABS = 6, DUST = 14;
/** Metres above the ground at which it waits in guide/Taxi.ts, up to which its wheels lie flat, from which it is drawn in full, and in which its door opens for somebody. */
const FLOAT = 0.35, UP = 1.7, NEAR = 26, OPENS = 7;
/** Numbers for each taxi as a whole, behind those of its parts. */
const SELF = 12;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

/** What is only remembered here and never told to anybody: it follows from where the taxi is. */
interface State { morph: number; way: number; doors: [number, number]; spin: number; x: number; y: number; z: number; yaw: number; bank: number; pitch: number; brake: number; speed: number; stood: number }

/** The surfaces that are only light, as corners of quads: where they are, their part and kind, where on them, and a number or three of their own. */
export function lightsOf(parts: readonly string[], { boxes, plates, sign }: Pack['info']): { geometry: InstancedBufferGeometry; /** indices before the sparks */ calm: number } {
  const at: number[] = [], what: number[] = [], seed: number[] = [], index: number[] = [], no = (name: string) => parts.indexOf(name);
  const quad = (part: number, type: number, corners: readonly (readonly [x: number, y: number, z: number, u: number, v: number])[], own: readonly [number, number, number, number] = [0, 0, 0, 0]) => { const n = at.length / 3; for (const [x, y, z, u, v] of corners) { at.push(x, y, z); what.push(part, type, u, v); seed.push(...own); } index.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  // on the ground first: everything else is in front of it
  quad(no('car'), LIGHT.ground, [[-4.6, 0, -4.6, 0, 0], [4.6, 0, -4.6, 1, 0], [4.6, 0, 8, 1, 1], [-4.6, 0, 8, 0, 1]]);
  for (const name of ['wheelFL', 'wheelFR', 'wheelBL', 'wheelBR']) {
    const s = name.endsWith('L') ? 1 : -1, p = no(name), r = 0.37; quad(p, LIGHT.blade, [[s * 0.15, -r, -r, -1, -1], [s * 0.15, -r, r, 1, -1], [s * 0.15, r, r, 1, 1], [s * 0.15, r, -r, -1, 1]]);
    for (const [a, b] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]]) quad(p, LIGHT.jet, [[s * 0.15, a * 0.27, b * 0.27, 1, 0], [s * 0.15, -a * 0.27, -b * 0.27, -1, 0], [s * 1.45, -a * 0.5, -b * 0.5, -1, 1], [s * 1.45, a * 0.5, b * 0.5, 1, 1]]);
  }
  for (const s of [1, -1]) for (const [a, b] of [[1, 0], [0, 1]]) quad(no('car'), LIGHT.beam, [[s * 0.64 - a * 0.1, 0.655 - b * 0.03, 2.2, -1, 0], [s * 0.64 + a * 0.1, 0.655 + b * 0.03, 2.2, 1, 0], [s * 0.8 + a * 1.1, 0.35 + b * 0.6, 8.5, 1, 1], [s * 0.8 - a * 1.1, 0.35 - b * 0.6, 8.5, -1, 1]]);
  const on = no('sign'), middle = [0, sign.y + 0.35, sign.z, 0] as const, w = 0.51, h = 0.153;
  quad(on, LIGHT.fan, [[-0.36, -0.33, -0.05, -1, 0], [0.36, -0.33, -0.05, 1, 0], [w, h, -0.05, 1, 1], [-w, h, -0.05, -1, 1]], middle);
  for (const z of [-0.035, -0.02, -0.005, 0.01, 0.03]) quad(on, LIGHT.sign, [[-w, -h, z, 0, 0], [w, -h, z, 1, 0], [w, h, z, 1, 1], [-w, h, z, 0, 1]], middle);
  const ring = 48, R = 0.495; for (let i = 0; i < ring; i++) { const a = (i / ring) * Math.PI * 2, b = ((i + 1) / ring) * Math.PI * 2, u = ((i * 2) % ring) / ring, v = u + 2 / ring; quad(on, LIGHT.news, [[Math.sin(a) * R, -0.0425, Math.cos(a) * R, u, 0], [Math.sin(b) * R, -0.0425, Math.cos(b) * R, v, 0], [Math.sin(b) * R, 0.0425, Math.cos(b) * R, v, 1], [Math.sin(a) * R, 0.0425, Math.cos(a) * R, u, 1]], [0, sign.y + 0.11, sign.z, 0]); }
  const calm = index.length; let dice = 7; const any = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  for (const [p, name] of parts.entries()) {
    if (name === 'car' || name === 'sign') continue; const wheel = name.startsWith('wheel'), [low, high] = boxes[plates.indexOf(wheel ? 'wheel' : name)], out = wheel ? [name.endsWith('L') ? 1 : -1, 0, 0] : [0, 1, 2].map((c) => Math.sign(moveOf(name).snap?.[c] ?? 0));
    for (let i = 0; i < 11; i++) {
      // from somewhere along an edge of the plate, out of the joint and up
      const edge = Math.floor(any() * 3), spot = [0, 1, 2].map((c) => (c === edge ? low[c] + (high[c] - low[c]) * any() : any() < 0.5 ? low[c] : high[c])), v = [0, 1, 2].map((c) => (any() - 0.5) * 3.4 + out[c] * 2.2 + (c === 1 ? 1.7 : 0));
      quad(p, LIGHT.spark, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [spot[0], spot[1], spot[2], a, b] as const), [v[0], v[1], v[2], any()]);
    }
  }
  const g = new InstancedBufferGeometry(); g.setIndex(index); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aWhat', new BufferAttribute(new Float32Array(what), 4)); g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seed), 4)); return { geometry: g, calm };
}

/** All taxis that were a robot. What they look like follows from the numbers in `Cab`, so those of the others look the same as the own one. */
export class RoboTaxis {
  readonly root = new Group();
  /** not in the mirror: glass and light would only cost time there */
  readonly unseen: Object3D[] = [];
  private readonly rig: Rig; private readonly moves: DataTexture; private readonly told: Float32Array; private readonly row: number;
  private readonly fine: { meshes: Mesh<InstancedBufferGeometry>[]; cab: InstancedBufferAttribute } | null; private readonly plain: { meshes: Mesh<InstancedBufferGeometry>[]; cab: InstancedBufferAttribute }; private readonly ghost: Mesh<InstancedBufferGeometry>; private readonly lights: Mesh<InstancedBufferGeometry>; private readonly calm: number; private readonly all: InstancedBufferAttribute;
  private readonly states = new WeakMap<Cab, State>();
  constructor(s: Shared, d: Disposer, near: Pack | null, mid: Pack) {
    const parts = partsOf(mid.info), { info } = mid, wide = parts.length * 4 + SELF / 4; this.row = wide * 4; this.told = new Float32Array(this.row * CABS);
    this.moves = d.add(new DataTexture(this.told, wide, CABS, RGBAFormat, FloatType)); this.moves.minFilter = this.moves.magFilter = NearestFilter; this.moves.generateMipmaps = false; this.moves.needsUpdate = true;
    this.rig = rigOf(parts, (name) => info.boxes[info.plates.indexOf(name)], info.axles); const looks = taxiLooks(s, d, this.moves, sheetOf(d), parts.length, info.axles);
    const mesh = (g: InstancedBufferGeometry, m: Material, order: number) => { const o = new Mesh(d.add(g), m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; this.root.add(o); return o; };
    const make = (p: Pack) => { const { solid, glass, ghost, cab } = shapeTaxi(p, p.levels[0], CABS), meshes = [mesh(solid, looks.body, 0), mesh(glass, looks.glass, 11)]; this.unseen.push(meshes[1]); return { meshes, cab, ghost }; };
    this.fine = near && make(near); const plain = make(mid); this.plain = plain; this.ghost = mesh(plain.ghost, looks.ghost, 12);
    const { geometry, calm } = lightsOf(parts, info); this.calm = calm; this.all = new InstancedBufferAttribute(Float32Array.from({ length: CABS }, (_, i) => i), 1); geometry.setAttribute('aCab', this.all); this.lights = mesh(geometry, looks.lights, 13);
    // the outline is drawn for every taxi, near or far
    this.ghost.geometry.setAttribute('aCab', this.all); this.unseen.push(this.ghost, this.lights);
  }
  private state(c: Cab): State { let s = this.states.get(c); if (!s) this.states.set(c, (s = { morph: c.morph, way: 1, doors: [0, 0], spin: 0, x: c.x, y: c.y, z: c.z, yaw: c.yaw, bank: 0, pitch: 0, brake: 0, speed: 0, stood: 0 })); return s; }

  update(cabs: readonly Cab[], time: number, dt: number, eye: { x: number; y: number; z: number }, height: (x: number, z: number) => number | null, dust: Sprites) {
    let n = 0, near = 0, far = 0, busy = false; const { told, row, rig, fine, plain } = this, self = rig.parts.length * PART;
    for (const c of cabs) {
      if (c.morph <= 0 || c.solid <= 0.01 && c.morph >= 1 || n === CABS) continue;
      const s = this.state(c), low = height(c.x, c.z) ?? c.y - FLOAT, up = c.y - low - FLOAT, lift = soft(up / UP), slope = (u: number, v: number) => ((height(c.x + u, c.z + v) ?? low) - (height(c.x - u, c.z - v) ?? low)) / (2 * (u + v)), east = slope(1, 0), south = slope(0, 1), sin = Math.sin(c.yaw), cos = Math.cos(c.yaw);
      if (c.morph !== s.morph) { s.way = c.morph > s.morph ? 1 : -1; s.morph = c.morph; }
      // those of the others only say where they are: how they lie in a bend follows from it
      const t = Math.max(dt, 1e-3), vx = (c.x - s.x) / t, vz = (c.z - s.z) / t, fast = Math.min(80, vx * sin + vz * cos), turn = Math.atan2(Math.sin(c.yaw - s.yaw), Math.cos(c.yaw - s.yaw)) / t, k = Math.min(1, dt * 3), slower = Math.max(0, Math.min(1, (s.speed - fast) / t / 9));
      s.bank += (Math.max(-0.4, Math.min(0.4, turn * fast * 0.02)) * lift - s.bank) * k; s.pitch += (Math.max(-0.14, Math.min(0.14, (s.speed - fast) / t * 0.012)) * lift - s.pitch) * k; s.brake += (slower - s.brake) * Math.min(1, dt * 8); s.speed += (fast - s.speed) * Math.min(1, dt * 6); s.spin = (s.spin + dt * lift * (uStill.value ? 2 : 19)) % (Math.PI * 2); const falls = (c.y - s.y) / t; s.x = c.x; s.y = c.y; s.z = c.z; s.yaw = c.yaw;
      // it stands, and somebody comes: the door on their side opens
      const stands = c.morph >= 1 && c.solid > 0.99 && up < 0.03; s.stood = stands ? s.stood + dt : 0; const ex = eye.x - c.x, ez = eye.z - c.z, left = ex * cos - ez * sin > 0, comes = s.stood > 0.35 && Math.hypot(ex, ez) < OPENS; for (const i of [0, 1] as const) s.doors[i] += Math.max(-dt * 2.4, Math.min(dt * 1.5, (comes && left === !i ? 1 : 0) - s.doors[i]));
      const lie = 1 - lift, /* the nose goes up with it, and its left side down */ pitch = -(c.pitch || s.pitch) - Math.atan(east * sin + south * cos) * lie, bank = -(c.bank || s.bank) + Math.atan(east * cos - south * sin) * lie, o = n * row, last = Math.max(0, c.morph - 0.34) * 3.2, sink = c.morph < 1 && !uStill.value ? -0.035 * Math.exp(-last * 5) * Math.sin(last * 19) * (last > 0 ? 1 : 0) : 0;
      rig.pose({ x: c.x, y: c.y - FLOAT * lie + sink + lift * Math.sin(time * 1.7 + c.x) * 0.02, z: c.z, yaw: c.yaw, pitch, bank, morph: c.morph, lift, doors: [soft(s.doors[0]), soft(s.doors[1])], spin: s.spin, way: s.way }, told, o);
      told.set([c.morph, c.solid, lift, soft((up - 0.1) / 0.8), c.yaw, low, east, south, Math.abs(Math.sin(c.x * 12.9 + c.z * 4.1)), s.way, c.morph < 1 ? soft((c.morph - 0.5) / 0.45) : c.solid, s.brake], o + self);
      const away = Math.hypot(ex, eye.y - c.y, ez); if (fine && away < NEAR) (fine.cab.array as Float32Array)[near++] = n; else (plain.cab.array as Float32Array)[far++] = n; busy ||= c.morph < 1; n++;
      this.raise(c, low, time, up, falls, dust);
    }
    const show = ({ meshes, cab }: { meshes: Mesh<InstancedBufferGeometry>[]; cab: InstancedBufferAttribute }, many: number) => { for (const m of meshes) { m.visible = many > 0; m.geometry.instanceCount = many; } if (many) cab.needsUpdate = true; };
    if (fine) show(fine, near); show(plain, far); this.lights.visible = n > 0; this.ghost.visible = busy; this.lights.geometry.instanceCount = this.ghost.geometry.instanceCount = n; this.lights.geometry.setDrawRange(0, busy ? Infinity : this.calm); if (n) this.moves.needsUpdate = true;
  }
  /** Dust around it: while the plates press onto the stones, and when it takes off or comes down. */
  private raise(c: Cab, low: number, time: number, up: number, falls: number, dust: Sprites) {
    const much = c.morph < 1 ? soft(c.morph * 6) * soft((0.95 - c.morph) * 3) * 0.8 : up < 3.2 && Math.abs(falls) > 0.15 ? soft((3.2 - up) / 2) : 0; if (much < 0.03) return;
    for (let i = 0; i < DUST; i++) { const t = time * (0.55 + 0.06 * (i % 4)) + i * 0.618, l = t - Math.floor(t), a = i * 2.39996 + Math.floor(t) * 1.7, r = 1.1 + l * 2.6; dust.put(SPRITE.steam, c.x + Math.sin(a) * r, low + 0.08 + l * 0.35, c.z + Math.cos(a) * r, 0.17 * much, 0.22 * much, 0.3 * much, (0.35 + l * 1.3) * (0.4 + 0.6 * much), Math.min(0.98, 0.25 + l * 0.75)); }
  }
}
/** Both files, or only the one that every device needs. */
export async function loadTaxis(s: Shared, d: Disposer, gone: () => boolean): Promise<RoboTaxis | null> {
  const [mid, near] = await Promise.all([readTaxi('taxi'), s.q.id === 'LOW' ? null : readTaxi('taxi-near').catch(() => null)]); return gone() ? null : new RoboTaxis(s, d, near, mid);
}
