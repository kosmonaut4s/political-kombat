import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Float32BufferAttribute, type Mesh, PlaneGeometry, TorusGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from '@/services/assetUrl';
import { BARS, postOf, steers } from '../../play/cabin';
import { extras, PART } from './CarsShape';
import { KIND } from './CarsTraffic';
import { DARK, GLOWS, part } from './PropsFurniture';

type Name = keyof typeof KIND;
/** What stands at the kerb. */
export type Kerb = 'scooter' | 'bike' | 'moto' | 'hover';

/** One file for the cars above the streets and for what stands at the kerb, and one for the tram and the boats; each is only read once. */
const files: Partial<Record<'cars' | 'rides', Promise<Map<string, BufferGeometry>>>> = {};
export const read = (what: 'cars' | 'rides' = 'cars') => (files[what] ??= new GLTFLoader().loadAsync(assetUrl(`assets/cars/${what}.glb`)).then(({ scene }) => { const all = new Map<string, BufferGeometry>(); scene.traverse((o) => { if ((o as Mesh).isMesh) all.set(o.userData.name ?? o.name, (o as Mesh).geometry); }); return all; })
  .catch((e: unknown) => { delete files[what]; throw e; }));

/** From millimetres to metres, and only what the shaders of this city ask for. */
export function own(all: Map<string, BufferGeometry>, name: string): BufferGeometry {
  // the loader takes dots out of names
  const from = all.get(name) ?? all.get(name.replace('.', '')); if (!from) throw new Error(`Modell fehlt: ${name}`);
  const g = new BufferGeometry(), { position: p, normal, color, _info: info } = from.attributes, n = p.count, at = new Float32Array(n * 3), up = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { at.set([p.getX(i) / 1000, p.getY(i) / 1000, p.getZ(i) / 1000], i * 3); up.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 3); }
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(up, 3)); g.index = from.index!.clone();
  if (info) { const f = new Float32Array(n * 4); for (let i = 0; i < n; i++) f.set([info.getX(i), /* shade and wheel, see tools/cars/shade.py */ info.getX(i) === PART.skin ? info.getY(i) : 0, info.getX(i) === PART.window ? at[i * 3 + 2] : info.getZ(i) / 65535, info.getW(i) / 65535], i * 4); g.setAttribute('aInfo', new BufferAttribute(f, 4)); }
  if (color) { const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([color.getX(i) + 0.02, color.getY(i) + 0.022, color.getZ(i) + 0.03], i * 3); g.setAttribute('color', new BufferAttribute(c, 3)); g.setAttribute('aGlow', new BufferAttribute(new Float32Array(n), 1)); }
  return g;
}

/** How far out a body reaches at a height: to the front or back at `u` metres from its middle, or to the sides at `u` metres along it. */
export type Reach = (way: 'front' | 'back' | 'side', u: number, y: number) => number;
export function reachOf(g: BufferGeometry): Reach {
  const p = g.attributes.position, index = g.index!;
  return (way, u, y) => {
    const a = way === 'side' ? 2 : 0, b = way === 'side' ? 0 : 2, sign = way === 'back' ? -1 : 1; let far = 0;
    for (let i = 0; i < index.count; i += 3) {
      const [q, r, s] = [0, 1, 2].map((k) => { const v = index.getX(i + k); return [p.getComponent(v, a), p.getY(v), p.getComponent(v, b) * sign]; }), area = (r[0] - q[0]) * (s[1] - q[1]) - (s[0] - q[0]) * (r[1] - q[1]); if (Math.abs(area) < 1e-9) continue;
      const v = ((u - q[0]) * (s[1] - q[1]) - (s[0] - q[0]) * (y - q[1])) / area, w = ((r[0] - q[0]) * (y - q[1]) - (u - q[0]) * (r[1] - q[1])) / area;
      if (v >= 0 && w >= 0 && v + w <= 1) far = Math.max(far, q[2] + (r[2] - q[2]) * v + (s[2] - q[2]) * w);
    }
    return far * sign;
  };
}

/** The bodies for all kinds, near and far, each with its plates, signs and lamps. */
export async function models(): Promise<{ kind: number; near: BufferGeometry; far: BufferGeometry }[]> {
  const all = await read();
  return (Object.keys(KIND) as Name[]).map((name) => {
    const near = own(all, `${name}.near`), far = own(all, `${name}.far`), more = extras(KIND[name], reachOf(near)), n = more.attributes.position.count;
    more.setIndex(Array.from({ length: n }, (_, i) => i)); const both = [near, far].map((g) => { const whole = mergeGeometries([g, more]); g.dispose(); return whole; }); more.dispose();
    return { kind: KIND[name], near: both[0], far: both[1] };
  });
}
/** Metres to both wheels and the radius of the ring of light on each, and the strips: side (0 is where the body ends), height, middle, length. */
const NEON: Readonly<Record<Kerb, { rings: readonly (readonly [z: number, y: number, r: number])[]; strips: readonly (readonly [x: number, y: number, z: number, l: number])[]; glow: number; /** rings that lie flat: middle, height, radius */ flat?: readonly (readonly [z: number, y: number, r: number])[] }>> = {
  hover: { rings: [], strips: [], glow: GLOWS.magenta, flat: [[0.88, 0.25, 0.37], [-0.86, 0.25, 0.33], [0.88, 0.465, 0.375], [-0.86, 0.465, 0.335]] },
  moto: { rings: [[0.83, 0.34, 0.27], [-0.86, 0.34, 0.27]], strips: [[0, 0.3, -0.05, 0.7]], glow: GLOWS.cyan },
  bike: { rings: [[0.515, 0.36, 0.3], [-0.515, 0.36, 0.3]], strips: [], glow: GLOWS.magenta },
  scooter: { rings: [], strips: [[0.075, 0.13, -0.05, 0.56]], glow: GLOWS.magenta },
};
/** What whoever rides it has before them: grips where the hands are, a lever ahead of each, and the instruments between them. They turn as one with the bars or stay with the body, so each comes with how much it turns. */
export function cockpit(name: Kerb, body: BufferGeometry): { shape: BufferGeometry; turns: number; /** a lever is pulled around this many metres from the middle */ joint?: number }[] {
  const { wheel: [, y, z], r } = postOf(name)!, slope = 1, out: ReturnType<typeof cockpit> = [], add = (g: BufferGeometry, turns: number, glow: number = GLOWS.none, joint?: number) => { out.push({ shape: part(g, DARK, glow), turns, joint }); };
  for (const x of [-1, 1]) {
    const turns = steers(name, x * r, y, z), lever = (long: number, at: number, ahead: number, lean: number) => new CylinderGeometry(0.0055, 0.0075, long, 6).rotateZ(Math.PI / 2).rotateY(x * lean).translate(x * at, y - 0.012, z + ahead);
    add(new CylinderGeometry(0.019, 0.019, 0.13, 10).rotateZ(Math.PI / 2).translate(x * r, y, z), turns); add(new CylinderGeometry(0.024, 0.024, 0.012, 10).rotateZ(Math.PI / 2).translate(x * (r - 0.07), y, z), turns);
    add(lever(0.15, r - 0.005, 0.062, 0.12), turns, GLOWS.none, r - 0.08); add(new BoxGeometry(0.03, 0.028, 0.075).translate(x * (r - 0.085), y - 0.006, z + 0.03), turns);
  }
  // on top of the body, where that is higher than the bars
  const p = body.attributes.position, thin = name === 'bike' || name === 'scooter', at = z + (thin ? 0.02 : 0.1), [w, h] = thin ? [0.085, 0.05] : [0.17, 0.08]; let top = y;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < w / 2 && Math.abs(p.getZ(i) - at) < 0.09) top = Math.max(top, p.getY(i));
  const turns = steers(name, 0, y, at), put = (g: BufferGeometry, up: number) => g.translate(0, 0, up).rotateX(-slope).rotateY(Math.PI).translate(0, top + 0.035, at);
  add(put(new BoxGeometry(w + 0.02, h + 0.02, 0.022), 0), turns); add(put(new PlaneGeometry(w, h), 0.0125), turns, GLOWS.dial); return out;
}
/** What stands at the kerb, with rings and strips of neon. */
export async function kerbside(name: Kerb): Promise<BufferGeometry> {
  const g = own(await read(), name), reach = reachOf(g), { rings, strips, glow, flat = [] } = NEON[name], parts = [g], turning = new Set<BufferGeometry>(), fixed = new Map<BufferGeometry, number>(), joints = new Map<BufferGeometry, number>(), wheel = (p: BufferGeometry) => { turning.add(p); return p; };
  for (const [z, y, r] of flat) parts.push(wheel(part(new TorusGeometry(r, 0.014, 5, 32).rotateX(Math.PI / 2).translate(0, y, z), DARK, GLOWS.wheel)));
  if (name === 'hover') parts.push(part(new BoxGeometry(0.075, 0.03, 0.05).translate(0, 0.69, 1.285), DARK, GLOWS.white));
  for (const x of [-1, 1]) {
    for (const [z, y, r] of rings) parts.push(wheel(part(new TorusGeometry(r, 0.011, 5, 28).rotateY(Math.PI / 2).translate(x * (name === 'bike' ? 0.022 : Math.max(...[[r, 0], [-r, 0], [0, r]].map(([a, b]) => reach('side', z + a, y + b))) + 0.008), y, z), DARK, GLOWS.wheel)));
    for (const [w, y, z, l] of strips) parts.push(part(new BoxGeometry(0.014, 0.018, l).translate(x * (w || reach('side', z, y) + 0.008), y, z), DARK, glow));
  }
  const from = BARS[name], hue = name === 'moto' ? 1 : 2; // a lever says its colour in tens, and behind them where its joint is
  for (const { shape, turns, joint } of cockpit(name, g)) { parts.push(wheel(shape)); fixed.set(shape, turns); if (joint) joints.set(shape, 10 * hue + joint); }
  for (const p of parts) {
    // boxes and rings bring places for a picture along: around a ring it says how far one has gone
    const at = p.getAttribute('position'), n = at.count, steer = new Float32Array(n * 3);
    if (!turning.has(p)) p.setAttribute('uv', new Float32BufferAttribute(new Float32Array(n * 2), 2));
    for (let i = 0; i < n; i++) { steer.set([fixed.get(p) ?? steers(name, at.getX(i), at.getY(i), at.getZ(i)), from, joints.get(p) ?? hue], i * 3); }
    p.setAttribute('aSteer', new Float32BufferAttribute(steer, 3));
  }
  const whole = mergeGeometries(parts); for (const p of parts) p.dispose(); return whole;
}
