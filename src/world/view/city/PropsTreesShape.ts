import { BufferGeometry, DataArrayTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, type Texture, Vector3 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { cloud } from './StreetsTexture';

/**
 * The kinds of plants, by the number that the shader makes of a record: twice the shape, and one more for the second kind of that shape. The register says how
 * a tree is shaped and not what it is, so the kinds are ours: linden, maple, chestnut, oak, hornbeam, birch, spruce, pine; then the bushes box, hazel, the lamp fern of the city of tomorrow and yew.
 */
export const SPECIES = 12, BUSH = { box: 4, hazel: 4.25, fern: 5, yew: 5.25 } as const;
/** What is added to the shape for the second kind of it. */
export const SECOND = 0.25;
/** What a crown is built on: wide, gnarled, airy, whorls of needles; and for bushes a mound and a spray of stems. */
export const FRAMES = ['broad', 'gnarled', 'airy', 'needle', 'mound', 'spray'] as const;
export type FrameId = (typeof FRAMES)[number];
/** Which of them a record in the list of things has. A tree with a chain of lamps always has the one that the chain is made for. */
export const frameOf = (shape: number): FrameId => { const s = Math.floor(shape), two = shape - s > 0.1; return s === 3 ? 'needle' : s > 3 ? (shape === BUSH.box || shape === BUSH.yew ? 'mound' : 'spray') : !two ? 'broad' : s === 2 ? 'airy' : 'gnarled'; };

// --- leaves
type Pen = CanvasRenderingContext2D;
/** Outlines of one leaf, one unit long from its stalk, the upper half only: x and y in turn. The other half is its mirror image. */
const LEAVES: readonly (readonly number[])[] = [
  /* linden: a heart */ [0, 0, -0.1, 0.24, 0.08, 0.44, 0.34, 0.46, 0.62, 0.3, 0.84, 0.1, 1.05, 0],
  /* maple: five points */ [0, 0, 0.02, 0.2, -0.1, 0.42, 0.14, 0.36, 0.24, 0.6, 0.38, 0.44, 0.42, 0.26, 0.56, 0.24, 0.7, 0.3, 0.72, 0.14, 1, 0],
  /* chestnut: one finger of the hand */ [0, 0, 0.3, 0.06, 0.6, 0.17, 0.8, 0.15, 1, 0],
  /* oak: round lobes */ [0, 0, 0.12, 0.1, 0.2, 0.2, 0.3, 0.18, 0.34, 0.12, 0.44, 0.26, 0.56, 0.27, 0.6, 0.16, 0.7, 0.26, 0.84, 0.24, 0.86, 0.12, 1, 0.1, 1.02, 0],
  /* hornbeam: a long egg */ [0, 0, 0.1, 0.2, 0.34, 0.3, 0.6, 0.26, 0.84, 0.12, 1, 0],
  /* birch: a small rhombus */ [0, 0, 0.12, 0.3, 0.34, 0.38, 0.5, 0.28, 0.76, 0.1, 1, 0],
];
function leafOn(c: Pen, kind: number, l: number, g: number, hue: number): void {
  const p = LEAVES[kind];
  // it is folded a little along its middle, so that one half is darker than the other
  for (const e of [1, -1]) {
    c.fillStyle = `rgb(255,${Math.round(g * (e > 0 ? 1 : 0.68))},${hue})`; c.beginPath(); c.moveTo(0, 0);
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i] * l, p[i + 1] * l * e);
    c.closePath(); c.fill();
  }
  c.strokeStyle = `rgb(255,${Math.round(Math.min(255, g * 1.25))},${hue})`; c.lineWidth = l * 0.035; c.beginPath(); c.moveTo(0, 0); c.lineTo(l * 0.94, 0);
  if (kind !== 5) for (const u of [0.25, 0.5]) for (const e of [1, -1]) { c.moveTo(l * u, 0); c.lineTo(l * (u + 0.2), l * 0.16 * e); }
  c.stroke();
}
/** Length of a leaf in parts of the picture, and how close they sit on a twig. */
const SIZE = [0.068, 0.082, 0.095, 0.076, 0.055, 0.047], GAP = [0.088, 0.105, 0.2, 0.1, 0.07, 0.07];

/** Leaves on their twigs, one picture for each kind of tree: red is where there are some, green how bright and blue how yellow. */
export function foliage(d: Disposer, size: number): Texture {
  const t = canvasTexture(d, size, size / 2, (c, w) => {
    const rng = new Rng(12), s = w / 4;
    c.fillStyle = 'rgb(0,110,120)'; c.fillRect(0, 0, w, w); c.lineCap = 'round';
    for (let k = 0; k < 8; k++) {
      c.save(); c.translate((k % 4) * s, Math.floor(k / 4) * s); c.beginPath(); c.rect(1, 1, s - 2, s - 2); c.clip(); c.scale(s, s);
      const pine = k > 5, twigs = pine ? (k === 6 ? 24 : 15) : 13;
      // the leaves at the back first, and in their own shade
      for (const front of [0, 1]) for (let i = 0; i < twigs; i++) {
        const a = ((i + front * 0.5) / twigs) * 6.283 + rng.next() * 0.7, long = (front ? 0.2 : 0.28) + rng.next() * 0.17, x = 0.5 + Math.cos(a) * 0.07 * rng.next(), y = 0.5 + Math.sin(a) * 0.07 * rng.next(), bend = (rng.next() - 0.5) * 1.3;
        const at = (u: number): [number, number, number] => [x + Math.cos(a + bend * u) * long * u, y + Math.sin(a + bend * u) * long * u, a + bend * u], bright = () => Math.round(front ? 95 + rng.next() * 160 : 24 + rng.next() * 70);
        c.strokeStyle = 'rgb(255,22,100)'; c.lineWidth = 0.006; c.beginPath(); c.moveTo(x, y); for (let u = 0.2; u <= 1.01; u += 0.2) { const p = at(u); c.lineTo(p[0], p[1]); } c.stroke();
        if (pine) {
          const l = k === 6 ? 0.045 : 0.085;
          for (let u = 0.1; u < 1.02; u += k === 6 ? 0.03 : 0.04) for (const e of [-1, -0.45, 0.45, 1]) { const [px, py, pa] = at(u), n = pa + e * (0.8 + rng.next() * 0.3); c.strokeStyle = `rgb(255,${bright()},${Math.round(50 + rng.next() * 60)})`; c.lineWidth = 0.0055; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(n) * l, py + Math.sin(n) * l); c.stroke(); }
          continue;
        }
        for (let u = 0.2, n = 0; u <= 1.02; u += GAP[k] / long * 0.5, n++) {
          const [px, py, pa] = at(Math.min(1, u)), l = SIZE[k] * (0.75 + rng.next() * 0.45), end = u > 0.93, turn = pa + (end ? 0 : (n % 2 ? 1 : -1) * (0.6 + rng.next() * 0.7)), hue = Math.round(35 + rng.next() * 150 + (rng.next() < 0.04 ? 70 : 0));
          for (const f of k === 2 ? [-1.25, 1.25, -0.65, 0.65, 0] : [0]) { c.save(); c.translate(px, py); c.rotate(turn + f); leafOn(c, k, l * (1 - Math.abs(f) * 0.22), bright(), hue); c.restore(); }
        }
      }
      c.restore();
    }
  });
  t.colorSpace = NoColorSpace;
  return t;
}

/** Three kinds of bark, twice round a trunk and 1.6 m high: deep furrows, plates, and the white skin of a birch. Slope in red and green, height in blue, brightness in alpha. */
export function barkPoints(N: number): Uint8Array<ArrayBuffer> {
  const px = new Uint8Array(N * N * 4 * 3), rng = new Rng(31), warp = cloud(N, 41, 5, 4), fine = cloud(N, 42, 40, 3), h = new Float32Array(N * N), tone = new Float32Array(N * N), mod = (v: number, n: number) => ((v % n) + n) % n;
  for (let layer = 0; layer < 3; layer++) {
    const [nx, ny] = [[11, 4], [8, 7], [1, 1]][layer], cells = Array.from({ length: nx * ny }, () => [rng.next(), rng.next(), rng.next()]);
    // places where a branch once was
    const knots = Array.from({ length: layer === 2 ? 5 : 2 }, (_, i) => [rng.next(), (i + rng.next() * 0.8) / (layer === 2 ? 5 : 2), 0.03 + rng.next() * 0.022]), dashes = Array.from({ length: 90 }, () => [rng.next(), rng.next(), 0.012 + rng.next() * rng.next() * 0.12, 0.0016 + rng.next() * 0.003]);
    const marks = new Float32Array(N * N);
    if (layer === 2) for (const [u, v, l, t] of dashes) for (let y = Math.floor((v - t) * N); y <= (v + t) * N; y++) for (let x = Math.floor((u - l) * N); x <= (u + l) * N; x++) { const k = mod(y, N) * N + mod(x, N); marks[k] = Math.max(marks[k], 1 - ((x / N - u) / l) ** 2); }
    for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
      const n = warp[k] - 0.5, g = fine[k];
      if (layer < 2) {
        const u = mod((x / N) * nx + n * 1.5, nx), v = mod((y / N) * ny + n * 1.2, ny), iu = Math.floor(u), iv = Math.floor(v); let a = 9, b = 9, own = 0;
        for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = cells[mod(iv + q, ny) * nx + mod(iu + p, nx)], d = Math.hypot(iu + p + c[0] - u, (iv + q + c[1] - v) * (layer ? 1 : 0.8)); if (d < a) { b = a; a = d; own = c[2]; } else if (d < b) b = d; }
        const edge = Math.min(1, (b - a) / (layer ? 0.16 : 0.42)); h[k] = edge * (2 - edge) * (0.72 + 0.16 * own) + 0.12 * g; tone[k] = (0.2 + 0.55 * edge) * (0.7 + 0.5 * own) + 0.22 * g - 0.05;
      } else { h[k] = 0.8 - 0.35 * marks[k] + 0.06 * g; tone[k] = 0.95 - 0.16 * g - 0.85 * marks[k] - 0.3 * Math.max(0, n * 2.2); }
      for (const [u, v, r] of knots) {
        const du = mod(x / N - u + 0.5, 1) - 0.5, dv = mod(y / N - v + 0.5, 1) - 0.5, d = Math.hypot(du * (layer === 2 ? 0.55 : 1), dv * (layer === 2 ? 1.5 : 0.75)) / r + n * 0.5;
        if (d < 2) { const m = Math.min(1, (2 - d) * 1.4), ring = 0.5 + 0.5 * Math.sin(d * 11); h[k] += (d < 0.7 ? 0.18 : 0.62 + 0.24 * ring - h[k]) * m; tone[k] += ((layer === 2 ? 0.06 : d < 0.7 ? 0.08 : 0.3 + 0.25 * ring) - tone[k]) * m; }
      }
    }
    for (let y = 0, k = 0, o = layer * N * N * 4; y < N; y++) for (let x = 0; x < N; x++, k++, o += 4) {
      const steep = N / 230, slope = (v: number) => 128 + Math.max(-1, Math.min(1, v * steep)) * 127;
      px[o] = slope(h[y * N + mod(x - 1, N)] - h[y * N + mod(x + 1, N)]); px[o + 1] = slope(h[mod(y - 1, N) * N + x] - h[mod(y + 1, N) * N + x]);
      px[o + 2] = Math.max(0, Math.min(1, h[k])) * 255; px[o + 3] = Math.max(0, Math.min(1, tone[k])) * 255;
    }
  }
  return px;
}
export function barks(N: number, px: Uint8Array<ArrayBuffer> | null = barkPoints(N)): DataArrayTexture {
  const t = new DataArrayTexture(px, N, N, 3);
  t.format = RGBAFormat; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// --- what holds the leaves
type Limb = [Vector3, number][];
/** A bunch of leaves in a ball around the middle of the crown, which has the radius 1: where, how wide, and how much higher than wide. */
interface Bunch { at: Vector3; r: number; high: number }
export interface Skeleton { bunches: Bunch[]; limbs: Limb[] }
/** The space of the crown is a ball there and gets its height between 0 and 1 here. */
const up = (v: Vector3): [number, number, number] => [v.x, Math.max(0.01, (v.y + 0.84) / 1.84), v.z];
const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Trunk, big branches and twigs of a kind of crown, and the leaves at their ends. Nothing of it is wider than the ball: cars fly by at that distance. */
export function skeleton(id: FrameId): Skeleton {
  const rng = new Rng(({ broad: 4, gnarled: 9, airy: 15, needle: 23, mound: 37, spray: 41 })[id]), bunches: Bunch[] = [], limbs: Limb[] = [];
  const bunch = (at: Vector3, r: number, high = 1) => { const most = 1 - r * 0.85, l = at.length(); bunches.push({ at: l > most ? at.clone().multiplyScalar(most / l) : at.clone(), r, high }); return bunches[bunches.length - 1].at; };
  /** From the trunk at a height up to a bunch, first steeply and then outwards. */
  const branch = (from: number, to: Vector3, thick: number, lift = 0.62, crook = 0) => {
    const e = up(to), mid = v3(e[0] * 0.5 + rng.range(-crook, crook), from + (e[1] - from) * lift, e[2] * 0.5 + rng.range(-crook, crook)); limbs.push([[v3(0.02 * (from + 0.2), from, 0), thick], [mid, thick * 0.62], [v3(...e), thick * 0.2]]); return mid;
  };
  const twig = (from: Vector3, to: Vector3, thick: number) => limbs.push([[from, thick], [v3(...up(to)), thick * 0.35]]);

  if (id === 'mound') {
    for (let i = 0; i < 15; i++) { const y = 0.85 - (1.6 * (i + 0.5)) / 15, r = Math.sqrt(1 - y * y), a = i * 2.4 + rng.next() * 0.6, k = rng.range(0.5, 0.8); bunch(v3(Math.cos(a) * r * k, y * k, Math.sin(a) * r * k), rng.range(0.26, 0.36), 0.9); }
    return { bunches, limbs };
  }
  if (id === 'spray') {
    for (let i = 0; i < 11; i++) { const a = i * 2.4 + rng.next(), lean = rng.range(0.16, 0.62), y = rng.range(0.35, 0.95) - lean * 0.5; for (const u of [0.3, 0.65, 1]) bunch(v3(Math.cos(a) * lean * u, -0.84 + (y + 0.84) * u, Math.sin(a) * lean * u), 0.15 + 0.08 * u, 1.25); }
    return { bunches, limbs };
  }
  // the trunk: never quite straight, with a foot that spreads into the roots
  const bow = id === 'gnarled' ? 0.05 : 0.018, top = id === 'airy' || id === 'needle' ? 0.93 : 0.66;
  limbs.push([[v3(0, -1.06, 0), 1.9], [v3(0, -0.965, 0), 1.3], [v3(bow * 0.3, -0.86, 0), 1.04], [v3(bow, -0.55, bow * 0.7), 0.92], [v3(-bow * 0.6, -0.2, bow), 0.86], [v3(0, 0.02, 0), 0.76], [v3(bow, 0.3, -bow), 0.5], [v3(-bow, top, 0), 0.12]]);
  if (id === 'needle') {
    const tiers = 8;
    for (let t = 0; t < tiers; t++) {
      const y = -0.74 + (1.6 * t) / tiers, wide = Math.sqrt(1 - y * y), n = 6 - (t >> 2);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + t * 0.9 + rng.next() * 0.5, k = rng.range(0.62, 0.86) * wide, e = bunch(v3(Math.cos(a) * k, y - 0.05, Math.sin(a) * k), 0.19, 0.55); bunch(v3(Math.cos(a) * k * 0.45, y + 0.02, Math.sin(a) * k * 0.45), 0.16, 0.6); if (t < 6) limbs.push([[v3(0, Math.max(0.01, up(e)[1] + 0.03), 0), 0.2], [v3(...up(e)), 0.05]]); }
    }
    bunch(v3(0, 0.86, 0), 0.13, 1.4); return { bunches, limbs };
  }
  if (id === 'airy') {
    for (let i = 0; i < 15; i++) {
      const t = (i + 0.5) / 15, y = -0.5 + 1.28 * t, r = Math.sqrt(1 - y * y) * rng.range(0.42, 0.7), a = i * 2.4 + rng.next() * 0.7, e = bunch(v3(Math.cos(a) * r, y, Math.sin(a) * r), 0.2, 1.1), from = Math.max(0, up(e)[1] - 0.2), mid = branch(from, e, 0.26 * (1.1 - 0.5 * t), 0.8);
      // the thin ends hang down
      const low = bunch(v3(Math.cos(a + 0.35) * r * 1.2, y - 0.2, Math.sin(a + 0.35) * r * 1.2), 0.15, 1.9); limbs.push([[mid, 0.09], [v3(...up(e)), 0.05], [v3(...up(low)), 0.02]]);
    }
    bunch(v3(0, 0.8, 0), 0.17, 1.3); return { bunches, limbs };
  }
  const wild = id === 'gnarled', n = wild ? 7 : 10;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = -0.52 + 1.2 * t + rng.range(-1, 1) * (wild ? 0.14 : 0.06), r = Math.sqrt(1 - Math.min(0.96, y * y)) * (1.08 - 0.56 * t * t) * (wild ? rng.range(0.42, 0.8) : rng.range(0.56, 0.74)), a = i * 2.4 + rng.next() * (wild ? 1 : 0.5);
    const e = bunch(v3(Math.cos(a) * r, y, Math.sin(a) * r), wild ? rng.range(0.22, 0.3) : 0.28, 0.85), mid = branch(-0.05 + 0.5 * t, e, (wild ? 0.62 : 0.48) * (1.1 - 0.5 * t), 0.6, wild ? 0.1 : 0.03);
    for (const s of wild ? [-1, 0.2, 1] : [-1, 1]) { const b = a + s * rng.range(0.45, 0.8), k = r * rng.range(0.7, 1.12), to = bunch(v3(Math.cos(b) * k, y + rng.range(-0.24, 0.2), Math.sin(b) * k), rng.range(0.17, 0.25) * (1.1 - 0.35 * t), 0.85); twig(mid, to, 0.19); }
  }
  bunch(v3(0.06, 0.74, -0.05), 0.24); bunch(v3(-0.16, 0.6, 0.14), 0.22); bunch(v3(-0.1, 0.18, 0.12), 0.3); if (!wild) bunch(v3(0.12, -0.2, -0.1), 0.28);
  return { bunches, limbs };
}

const geometry = (parts: readonly (readonly [string, ArrayLike<number>, number])[], index: number[]) => { const g = new BufferGeometry(); for (const [name, list, size] of parts) g.setAttribute(name, new Float32BufferAttribute(Array.from(list), size)); g.setIndex(index); return g; };

/** The first `count` of `all` cards with leaves, `wide` times as large as usual. A tree that is farther away does with fewer but larger ones, so every part of the order has some of every bunch. */
export function leaves({ bunches }: Skeleton, all: number, count: number, wide = 1): BufferGeometry {
  const at: number[] = [], normal: number[] = [], edge: number[] = [], uv: number[] = [], rank: number[] = [], index: number[] = [], sums: number[] = [], rng = new Rng(77), out = new Vector3(), p = new Vector3(), n = new Vector3(), a = new Vector3(), b = new Vector3(), e = new Vector3();
  const dir = () => { const y = rng.range(-1, 1), t = rng.next() * 6.283, r = Math.sqrt(1 - y * y); return e.set(Math.cos(t) * r, y, Math.sin(t) * r); };
  bunches.reduce((s, c, i) => (sums[i] = s + c.r * c.r * c.high), 0);
  for (let i = 0; i < count; i++) {
    const pick = ((i * 0.618034) % 1) * sums[sums.length - 1], c = bunches[sums.findIndex((s) => pick < s)];
    out.copy(dir()).addScaledVector(n.copy(c.at).normalize(), 0.5).normalize(); p.copy(out).multiplyScalar(c.r * (0.55 + rng.next() * 0.5)); p.y *= c.high; p.add(c.at);
    const deep = p.length(), light = Math.min(1, 0.2 + 0.92 * Math.max(0, deep - 0.28)) * (0.66 + 0.34 * out.y);
    n.copy(out).multiplyScalar(0.75).addScaledVector(p, 0.5 / (deep || 1)).normalize();
    a.copy(dir()).cross(out).normalize(); b.copy(out).addScaledVector(dir(), 0.7).normalize().cross(a).normalize(); a.copy(b).cross(out).normalize();
    const big = wide * (0.75 + rng.next() * 0.5) * (0.62 + c.r * 1.4), place = up(p), turn = rng.int(4), flip = rng.chance(0.5);
    for (let k = 0; k < 4; k++) {
      const sx = k % 2 ? 1 : -1, sy = k < 2 ? -1 : 1, [u, w] = [[sx, sy], [-sy, sx], [-sx, -sy], [sy, -sx]][turn];
      at.push(...place); normal.push(n.x, n.y, n.z); e.set(0, 0, 0).addScaledVector(a, sx * big).addScaledVector(b, sy * big); edge.push(e.x, e.y, e.z);
      uv.push(((flip ? -u : u) + 1) / 2, (w + 1) / 2); rank.push(i / all, light);
    }
    index.push(...[0, 1, 2, 2, 1, 3].map((k) => i * 4 + k));
  }
  return geometry([['position', at, 3], ['normal', normal, 3], ['aEdge', edge, 3], ['uv', uv, 2], ['aRank', rank, 2]], index);
}

/** Trunk and branches: rings around a line. The line is in the space of the tree, the thickness in parts of that of the trunk. A plain one has fewer of them. */
export function wood({ limbs }: Skeleton, fine: boolean): BufferGeometry {
  const at: number[] = [], normal: number[] = [], thick: number[] = [], uv: number[] = [], index: number[] = [], t = new Vector3(), a = new Vector3(), b = new Vector3();
  (fine ? limbs : limbs.filter((l, i) => !i || (l.length > 2 && i % 2))).forEach((line, limb) => {
    const first = at.length / 3, around = limb ? (fine && line.length > 2 ? 5 : 3) : fine ? 14 : 5;
    line.forEach(([p, r], i) => {
      t.copy(line[Math.min(i + 1, line.length - 1)][0]).sub(line[Math.max(i - 1, 0)][0]).normalize(); a.set(1, 0, 0.3).cross(t).normalize(); b.copy(t).cross(a);
      for (let k = 0; k <= around; k++) {
        const w = (k / around) * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), root = limb || !fine ? 1 : 1 + [0.34, 0.24, 0.1, 0.04][Math.min(3, i)] * Math.sin(w * 5 + 0.6) + 0.05 * Math.sin(w * 3 + i * 1.3);
        at.push(p.x, p.y, p.z); normal.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s); thick.push(r * root); uv.push(k / around, i);
      }
    });
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < around; k++) { const q = first + i * (around + 1) + k, o = q + around + 1; index.push(q, q + 1, o, o, q + 1, o + 1); }
  });
  return geometry([['position', at, 3], ['normal', normal, 3], ['aThick', thick, 1], ['uv', uv, 2]], index);
}

/** Small lamps that are wound round the trunk and hang in the crown. */
export function chain({ bunches }: Skeleton, count: number): BufferGeometry {
  const at: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], rng = new Rng(21), p = new Vector3();
  for (let i = 0; i < count; i++) {
    const own = i / count, on = own < 0.26, w = i * 0.62;
    if (on) p.set(0, -0.86 + (own / 0.26) * 0.98, 0); else { const c = rng.pick(bunches).at; p.set(...up(p.copy(c).multiplyScalar(0.98 + rng.next() * 0.34).add(new Vector3(rng.range(-0.2, 0.2), rng.range(-0.34, 0.08), rng.range(-0.2, 0.2))))); }
    for (let k = 0; k < 4; k++) { at.push(p.x, p.y, p.z); normal.push(on ? Math.cos(w) : 0, own, on ? Math.sin(w) : 0); uv.push(k % 2 ? 1 : -1, k < 2 ? -1 : 1); }
    index.push(...[0, 1, 2, 2, 1, 3].map((k) => i * 4 + k));
  }
  return geometry([['position', at, 3], ['normal', normal, 3], ['uv', uv, 2]], index);
}

/** Leaves by the month, 0 for January: how far they have turned yellow and red, and how fresh they are. No tree of this city is ever bare: its winters are mild. */
export const season = (month: number): { autumn: number; fresh: number } => ({ autumn: [0.3, 0.2, 0.1, 0, 0, 0, 0, 0.05, 0.3, 0.8, 1, 0.4][month], fresh: [0, 0, 0.5, 1, 1, 0.6, 0.3, 0.1, 0, 0, 0, 0][month] });
