import { type BufferGeometry, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type Material, Mesh, type PerspectiveCamera, Sphere, Vector3 } from 'three';
import { Rng } from '@/utils/random';
import { PROP, SIGN, SURF, TREE } from '../../city/format';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { bushesOf } from './PropsGreen';
import { SECOND } from './PropsTreesShape';
import { toMemorial } from './BuildingsShape';
import { outward } from './SignsPlace';

/** Numbers for each thing: x, y, z, turn, and four more that mean something else to the shader of every kind. */
export const EACH = 8;
export const KINDS = ['tree', 'lit', 'uplit', 'lantern', 'whip', 'bollard', 'bench', 'column', 'flagpole', 'signal', 'mast', 'lid', 'vending', 'bins', 'site', 'scooter', 'bike', 'moto', 'hover', 'noentry', 'fungi', 'bush', 'planter'] as const;
export type Kind = (typeof KINDS)[number];
export type Things = Record<Kind, Float32Array>;

/** Around the memorial for the murdered Jews of Europe nothing glows, moves or makes a joke. */
const quiet = (x: number, z: number, within = 60): boolean => toMemorial(x, z) < within;
/** Heads of the lamps above their feet and, for the bent ones, in front of them. */
export const HEAD = { lantern: 3.86, whip: 7.86, reach: 2.05 } as const;
/** Seconds of a round of the traffic lights; whoever goes the other way is half of it behind. */
export const ROUND = 28;

/** What stands in a chunk, in metres of the world and sorted by kind. */
export function thingsOf(c: Chunk): Things {
  const { surf, trees, lamps, props, signs } = c.city!.a, ox = c.cx * CHUNK, oz = c.cz * CHUNK, rng = new Rng((c.cx + 64) * 977 + (c.cz + 64) * 131), out = Object.fromEntries(KINDS.map((k) => [k, [] as number[]])) as Record<Kind, number[]>;
  /** The picture of the ground, see SURF_LAYERS; the road when nothing else is asked for. */
  const road = (x: number, z: number, plane = 0) => surf[(plane * SURF + Math.max(0, Math.min(SURF - 1, Math.round(z * 2)))) * SURF + Math.max(0, Math.min(SURF - 1, Math.round(x * 2)))];
  /** Direction of the road from a place next to it. The survey does not say where a mast looks. */
  const towards = (x: number, z: number, other: number) => { const a = road(x + 3, z) - road(x - 3, z), b = road(x, z + 3) - road(x, z - 3); return a || b ? Math.atan2(a, b) : other; };

  for (let i = 0; i < trees.length; i += 6) {
    const x = ox + trees[i] / 100, z = oz + trees[i + 2] / 100, h = trees[i + 3] / 10, wide = trees[i + 4] / 10, shape = trees[i + 5], street = z - 297 + (x + 100) * 0.083;
    // five metres is what the register says when nobody has measured the crown
    const t = [x, trees[i + 1] / 100, z, rng.next() * 6.28, h, Math.max(1.2, wide === 5 && shape !== TREE.slim ? Math.max(5, h * 0.44) : wide) / 2, shape, 0];
    if (x > -60 && z > 250 && z < 322) t[7] = rng.chance(0.14) ? 2 : 1; else if (x < -112 && z < 440 ? Math.abs(street) < 42 && rng.chance(0.6) : x < -210 && rng.chance(0.24) && !quiet(x, z, 170)) t[7] = Math.abs(street) < 42 ? 3 : 3 + rng.int(3);
    out.tree.push(...t); if (t[7]) out[t[7] < 3 ? 'lit' : 'uplit'].push(...t);
    // along a street the trees are mostly of one kind, in a park they stand in groups
    if (!t[7] || t[7] > 2) { const first = (Math.floor(x / 70) * 73 + Math.floor(z / 70) * 151) & 1, odd = (t[3] * 9.7) % 1 < 0.24; if (!!first !== odd) out.tree[out.tree.length - 2] += SECOND; }
  }
  for (let i = 0; i < lamps.length; i += 6) {
    const x = lamps[i] / 100, z = lamps[i + 2] / 100, tall = lamps[i + 4];
    out[tall ? 'whip' : 'lantern'].push(ox + x, lamps[i + 1] / 100, oz + z, towards(x, z, lamps[i + 3] / 1e4), tall ? HEAD.whip : HEAD.lantern, tall ? 1 : 0, lamps[i + 5] || quiet(ox + x, oz + z) ? 1 : 0, rng.next());
  }
  const NAME: Record<number, Kind> = { [PROP.bollard]: 'bollard', [PROP.bench]: 'bench', [PROP.column]: 'column', [PROP.flagpole]: 'flagpole', [PROP.signal]: 'signal', [PROP.mast]: 'mast' }, HIGH: Partial<Record<Kind, number>> = { flagpole: 9, signal: 3.5, mast: 6 };
  for (let i = 0; i < props.length; i += 5) {
    const kind = NAME[props[i + 4]], x = props[i] / 100, z = props[i + 2] / 100;
    let turn = props[i + 3] / 1e4, own = rng.next();
    // whoever waits has the road on the left, and those who cross go the other way half a round later
    if (kind === 'signal') { turn = towards(x, z, 0) + Math.PI / 2; own = Math.abs(Math.sin(turn)) > Math.abs(Math.cos(turn)) ? 0 : ROUND / 2; }
    out[kind].push(ox + x, props[i + 1] / 100, oz + z, turn, HIGH[kind] ?? 1, kind === 'signal' ? 3 : 2, quiet(ox + x, oz + z) ? 1 : 0, own);
  }
  const inside = (v: number) => Math.max(0, Math.min(CHUNK - 0.01, v)), height = (x: number, z: number) => { const u = inside(x) / CHUNK * CELLS, v = inside(z) / CHUNK * CELLS, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, n = CELLS + 1, k = j * n + i, h = c.heights; return a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + n] - h[k]) * b : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - a) + (h[k + 1] - h[k + n + 1]) * (1 - b); };
  for (let i = 0; i < 60 && out.lid.length < 6 * EACH; i++) {
    const x = rng.next() * 249.9, z = rng.next() * 249.9;
    if (road(x, z) > 148 && !quiet(ox + x, oz + z)) out.lid.push(ox + x, height(x, z) + 0.03, oz + z, rng.next() * 6.28, 1, 0, 0, rng.next());
  }
  // What the city of tomorrow has left lying about. A generator of its own, so that nothing above moves when something is added here.
  const more = new Rng((c.cx + 64) * 577 + (c.cz + 64) * 1931), put = (kind: Kind, x: number, z: number, turn: number, own = more.next()) => { if (!quiet(ox + x, oz + z, 75)) out[kind].push(ox + x, height(x, z), oz + z, turn, 1, 1, 0, own); };
  // under the long signs of shops, towards one end: a door is in the middle, and beside the end Signs hangs a notice that people want to read
  const off = outward(c);
  for (let i = 0; i < signs.length; i += 9) {
    const wide = signs[i + 4] / 100, turn = signs[i + 3] / 1e4, kind = (['vending', 'vending', 'bins', 'site', 'site', null] as const)[more.int(6)], s = (more.chance(0.5) ? 1 : -1) * (wide / 2 - (kind === 'vending' ? 1 : 1.7));
    if (signs[i + 6] === SIGN.band && wide > 8 && kind) put(kind, signs[i] / 100 + Math.cos(turn) * s + Math.sin(turn) * (off[i / 9] - 0.08), signs[i + 2] / 100 - Math.sin(turn) * s + Math.cos(turn) * (off[i / 9] - 0.08), turn);
  }
  for (let i = 0, n = 0; i < 80 && n < 8; i++) {
    const x = more.next() * CHUNK, z = more.next() * CHUNK, d = road(x, z);
    if (d > 102 && d < 121 && road(x, z, 1) < 118 && road(x, z, 2) < 100) put((['scooter', 'bike', 'moto', 'hover'] as const)[n++ % 4], x, z, more.next() * 6.28);
  }
  // over the middle one of every row of bollards that closes a road. Most rows on a road only run along its kerb: there it does not get further away from post to post
  const posts: [number, number, number][] = []; for (let i = 0; i < props.length; i += 5) if (props[i + 4] === PROP.bollard) { const x = props[i] / 100, z = props[i + 2] / 100; posts.push([x, z, road(x, z)]); }
  posts.forEach(([x, z, kerb], i) => {
    if (kerb < 132) return;
    let across = 0, middle = true;
    posts.forEach(([u, v, k], j) => { const far = Math.hypot(u - x, v - z); if (i === j || far > 4.5) return; if (far > 0.5 && Math.abs(k - kerb) > 5 * far) across++; if (k > kerb || (k === kerb && j < i)) middle = false; });
    if (across > 1 && middle && !out.noentry.some((v, k, l) => k % 8 === 0 && Math.hypot(v - ox - x, l[k + 2] - oz - z) < 10)) put('noentry', x, z, towards(x, z, 0) + Math.PI / 2);
  });
  // in the woods, away from the roads
  for (let i = 0; i < trees.length && out.fungi.length < 150 * EACH; i += 6) {
    const a = more.next() * 6.28, x = trees[i] / 100 + Math.cos(a), z = trees[i + 2] / 100 + Math.sin(a);
    if (road(x, z, 1) > 134 && road(x, z) < 72 && more.chance(0.5)) put('fungi', x, z, a, 3 + more.int(3));
  }
  // what grows comes last and keeps away from all of this
  const taken = Object.entries(out).flatMap(([k, list]) => (k === 'lid' || k === 'lit' || k === 'uplit' ? [] : list.flatMap((v, i) => (i % EACH === 0 ? [v - ox, list[i + 2] - oz] : []))));
  Object.assign(out, bushesOf(c, road, height, taken));
  return Object.fromEntries(KINDS.map((k) => [k, new Float32Array(out[k])])) as Things;
}

/** Many copies of one shape, each with a place of its own. The shape belongs to the result alone, so that it can be given back as a whole. */
export function copies(shape: BufferGeometry, data: Float32Array): { geometry: InstancedBufferGeometry; buffer: InstancedInterleavedBuffer } {
  const geometry = new InstancedBufferGeometry(), buffer = new InstancedInterleavedBuffer(data, EACH);
  geometry.index = shape.index;
  for (const [name, a] of Object.entries(shape.attributes)) geometry.setAttribute(name, a);
  geometry.setAttribute('aAt', new InterleavedBufferAttribute(buffer, 4, 0)); geometry.setAttribute('aBy', new InterleavedBufferAttribute(buffer, 4, 4));
  geometry.instanceCount = data.length / EACH;
  return { geometry, buffer };
}
/** The ball around all things of a chunk, `above` metres high. */
export function ball(list: Float32Array, above: number): Sphere {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < list.length; i += EACH) { x0 = Math.min(x0, list[i]); x1 = Math.max(x1, list[i]); y0 = Math.min(y0, list[i + 1]); y1 = Math.max(y1, list[i + 1]); z0 = Math.min(z0, list[i + 2]); z1 = Math.max(z1, list[i + 2]); }
  const a = new Vector3(x0, y0, z0), b = new Vector3(x1, y1 + above, z1);
  return new Sphere(a.clone().add(b).multiplyScalar(0.5), a.distanceTo(b) / 2 + 8);
}

/** The part of the ground that the picture shows, as an angle seen from above. */
export interface Look { x: number; z: number; ex: number; ez: number; fx: number; fz: number; cos: number }
const ahead = new Vector3();
/** The nearest thing of these kinds in a list for each chunk, and where it is kept. What has been taken lies deep in the ground. */
export function nearestOf(pieces: Iterable<Partial<Things>>, kinds: readonly Kind[], x: number, z: number, reach: number): { kind: Kind; list: Float32Array; i: number } | null {
  let best: { kind: Kind; list: Float32Array; i: number } | null = null, least = reach;
  for (const p of pieces) for (const kind of kinds) for (let list = p[kind] ?? NONE, i = 0; i < list.length; i += EACH) { const d = Math.hypot(list[i] - x, list[i + 2] - z); if (d < least && list[i + 1] > TAKEN / 2) { least = d; best = { kind, list, i }; } }
  return best;
}
const NONE = new Float32Array();
/** Metres that something is lowered by while somebody has it. */
export const TAKEN = -1000;
export function lookOf(lens: PerspectiveCamera, x: number, z: number): Look {
  const { x: fx, y: fy, z: fz } = lens.getWorldDirection(ahead), flat = Math.hypot(fx, fz), t = Math.tan((lens.fov * Math.PI) / 360), deep = flat - Math.abs(fy) * t;
  // who looks down steeply sees what lies on all sides
  return { x, z, ex: lens.position.x, ez: lens.position.z, fx: fx / (flat || 1), fz: fz / (flat || 1), cos: deep <= 0 ? -2 : deep / Math.hypot(deep, t * lens.aspect) };
}

/** Metres somebody may go before it is found out again what is near. */
export const STEP = 4;
interface NearOptions { from?: number; to: number; /** half its width in metres */ wide?: number; /** most that can be drawn at once */ most?: number; shade?: Material; /** which of the records it shows */ only?: (list: Float32Array, i: number) => boolean }
/** Detailed copies of one kind of thing, only close to the player and only where the picture shows them. */
export class Near {
  readonly mesh: Mesh<InstancedBufferGeometry, Material>;
  private readonly buffer: InstancedInterleavedBuffer;
  private pool = new Float32Array(EACH * 64);
  private n = 0;

  constructor(readonly kinds: readonly Kind[], shape: BufferGeometry, mat: Material, readonly o: NearOptions) {
    const { geometry, buffer } = copies(shape, new Float32Array(EACH * (o.most ?? 256)));
    this.buffer = buffer.setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer; this.mesh = new Mesh(geometry, mat);
    this.mesh.frustumCulled = false;
    if (o.shade) { this.mesh.castShadow = true; this.mesh.customDepthMaterial = o.shade; }
  }
  /** Finds what may come close before this is called again. */
  pick(pieces: Iterable<Partial<Things>>, x: number, z: number) {
    const { only } = this.o, r = this.o.to + STEP;
    this.n = 0;
    for (const p of pieces) for (const k of this.kinds) for (let list = p[k] ?? NONE, i = 0; i < list.length; i += EACH) {
      if (Math.abs(list[i] - x) > r || Math.abs(list[i + 2] - z) > r || (only && !only(list, i))) continue;
      if (this.n === this.pool.length) { const more = new Float32Array(this.n * 2); more.set(this.pool); this.pool = more; }
      for (let j = 0; j < EACH; j++) this.pool[this.n++] = list[i + j];
    }
  }
  show(l: Look) {
    const { pool, buffer, mesh, o: { from = 0, to, wide = 1.5 } } = this, a = buffer.array;
    let k = 0;
    for (let i = 0; i < this.n && k < a.length; i += EACH) {
      const d = Math.hypot(pool[i] - l.x, pool[i + 2] - l.z);
      if (d < from || d >= to) continue;
      const ex = pool[i] - l.ex, ez = pool[i + 2] - l.ez;
      // what is close behind the camera still throws a shadow into the picture
      if (d > (mesh.castShadow ? 14 : 4) + wide && ex * l.fx + ez * l.fz < Math.hypot(ex, ez) * l.cos - wide) continue;
      for (let j = 0; j < EACH; j++) a[k++] = pool[i + j];
    }
    mesh.visible = k > 0; mesh.geometry.instanceCount = k / EACH;
    if (k) { buffer.addUpdateRange(0, k); buffer.needsUpdate = true; }
  }
}
