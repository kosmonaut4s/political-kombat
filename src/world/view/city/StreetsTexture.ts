import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { Rng } from '@/utils/random';
import type { Photos } from './StreetsPhotos';

/** What lies in which layer of the picture, and how many metres one tile of it covers. */
export const FINE = { cloud: [0, 1], tar: [1, 1.6], mosaic: [2, 3], slab: [3, 4], grass: [4, 1.7], trace: [5, 16], grit: [6, 0.46], cobble: [7, 1.9], plate: [8, 2.4] } as const;
/** Metres that the distance to a trace of light reaches. */
export const TRACE_REACH = 0.3;

/** Soft noise that repeats itself, stretched so that a threshold says how much of the ground is above it. */
export function cloud(N: number, seed: number, first: number, octaves: number, gain = 0.5): Float32Array {
  const AREA = N * N, out = new Float32Array(AREA), rng = new Rng(seed), left = new Uint16Array(N), right = new Uint16Array(N), part = new Float32Array(N);
  for (let o = 0, n = first, power = 1; o < octaves; o++, n *= 2, power *= gain) {
    const table = Float32Array.from({ length: n * n }, () => rng.next() * power);
    for (let x = 0; x < N; x++) { const u = (x / N) * n, i = Math.floor(u), f = u - i; left[x] = i; right[x] = (i + 1) % n; part[x] = f * f * (3 - 2 * f); }
    for (let y = 0, k = 0; y < N; y++) for (let x = 0, a = left[y] * n, b = right[y] * n, t = part[y]; x < N; x++, k++) {
      const i = left[x], q = right[x], s = part[x], p = table[a + i] + (table[a + q] - table[a + i]) * s; out[k] += p + (table[b + i] + (table[b + q] - table[b + i]) * s - p) * t;
    }
  }
  let mean = 0, wide = 0;
  for (let k = 0; k < AREA; k++) mean += out[k] / AREA;
  for (let k = 0; k < AREA; k++) wide += (out[k] - mean) ** 2 / AREA;
  // the curve turns the bell of the noise into something close to an even share for every value
  const steep = -1.7 / Math.sqrt(wide);
  for (let k = 0; k < AREA; k++) out[k] = 1 / (1 + Math.exp((out[k] - mean) * steep));
  return out;
}

/** Grains pressed against each other, `n` along a side: for every texel how far it lies inside of its grain (0 at the edge), and which one that is. */
function grains(N: number, n: number, rng: Rng): { inside: Float32Array; id: Uint16Array } {
  const inside = new Float32Array(N * N), id = new Uint16Array(N * N), at = Float32Array.from({ length: n * n * 2 }, () => rng.range(0.1, 0.9));
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9;
    for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
      const c = ((q + n) % n) * n + ((p + n) % n), dx = u - p - at[c * 2], dy = v - q - at[c * 2 + 1], d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; id[k] = c; } else if (d < b) b = d;
    }
    inside[k] = Math.sqrt(b) - Math.sqrt(a);
  }
  return { inside, id };
}

/** The fine structure of all kinds of ground in one picture: normal in red and green, brightness in blue, height in alpha. The clouds and the traces of light have a meaning of their own. `N` texels along a side, a power of two. What there is a photograph of is not worked out. */
export function finePoints(N: number, photos: Photos = {}): Uint8Array<ArrayBuffer> {
  const AREA = N * N, wrap = (i: number) => i & (N - 1), px = new Uint8Array(AREA * 4 * Object.keys(FINE).length), soft = cloud(N, 1, 4, 6), wide = cloud(N, 2, 4, 5), grain = cloud(N, 3, 128, 2), rough = cloud(N, 4, 32, 3, 0.6), blades = cloud(N, 5, 64, 2, 0.9);
  /** `steep` is how much a full step of the height tilts the surface between two texels. */
  const relief = (layer: number, height: Float32Array, tone: Float32Array, steep: number) => {
    steep *= Math.max(1, N / 512);
    for (let y = 0, k = 0, o = layer * AREA * 4; y < N; y++) for (let x = 0; x < N; x++, k++, o += 4) {
      px[o] = 128 + Math.max(-1, Math.min(1, (height[y * N + wrap(x - 1)] - height[y * N + wrap(x + 1)]) * steep)) * 127;
      px[o + 1] = 128 + Math.max(-1, Math.min(1, (height[wrap(y - 1) * N + x] - height[wrap(y + 1) * N + x]) * steep)) * 127;
      px[o + 2] = Math.min(1, tone[k]) * 255; px[o + 3] = height[k] * 255;
    }
  };
  /** true when there is one, which has been put in then */
  const photo = (name: keyof Photos): boolean => { const four = photos[name]; if (four) for (let c = 0, from = FINE[name][0] * AREA * 4; c < 4; c++) for (let k = 0; k < AREA; k++) px[from + k * 4 + c] = four[c][k]; return !!four; };
  for (let k = 0, o = 0; k < AREA; k++, o += 4) { px[o] = soft[k] * 255; px[o + 1] = wide[k] * 255; px[o + 2] = grain[k] * 255; px[o + 3] = rough[k] * 255; }
  const height = new Float32Array(AREA), tone = new Float32Array(AREA), rng = new Rng(11);

  // split stones of a centimetre in black bitumen: some stand out of it, some have sunk, one in nine is pale
  if (!photo('tar')) {
    const chips = grains(N, 104, new Rng(41)), lot = Float32Array.from({ length: 104 * 104 * 2 }, () => rng.next());
    for (let k = 0; k < AREA; k++) {
      const c = chips.id[k] * 2, out = lot[c], top = Math.min(1, chips.inside[k] * 2.6) * (0.35 + 0.65 * out), stone = Math.max(0, Math.min(1, top * 3 - 0.75));
      height[k] = 0.12 + 0.72 * top + 0.16 * grain[k]; tone[k] = 0.24 + 0.1 * rough[k] + stone * (lot[c + 1] > 0.89 ? 0.62 : 0.06 + 0.3 * lot[c + 1]) + 0.06 * grain[k];
    }
    relief(FINE.tar[0], height, tone, 0.75);
  }

  // granite from close by: quartz and feldspar in all greys, one crystal in nine is dark mica
  if (!photo('grit')) {
    const own = grains(N, 118, new Rng(43)), kind = Float32Array.from({ length: 118 * 118 }, () => rng.next());
    for (let k = 0; k < AREA; k++) { const c = kind[own.id[k]], g = grain[k]; height[k] = 0.45 * Math.min(1, own.inside[k] * 2.2) * (0.4 + 0.6 * c) + 0.3 * rough[k] + 0.25 * g; tone[k] = (c < 0.11 ? 0.16 + 1.5 * c : 0.4 + 0.34 * c) * (0.82 + 0.18 * Math.min(1, own.inside[k] * 3)) + 0.14 * (g - 0.5); }
    relief(FINE.grit[0], height, tone, 0.8);
  }

  // small stones, set by hand: every one a little out of line, with its own grey
  const paved = photo('mosaic'), laid = photo('cobble'); if (!paved || !laid) {
    const n = 24, sx = new Float32Array(n * n), sy = new Float32Array(n * n), grey = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) { sx[i] = 0.5 + rng.range(-0.17, 0.17); sy[i] = 0.5 + rng.range(-0.17, 0.17); grey[i] = rng.chance(0.12) ? 0.95 : rng.range(0.4, 0.72); }
    for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
      // the rows run in shallow bows
      const v = (y / N) * n + 0.5 * Math.sin((x / N) * Math.PI * 4), j = Math.floor(v), u0 = (x / N) * n;
      let a = 9, b = 9, id = 0;
      for (let q = j - 1; q <= j + 1; q++) {
        const row = (q + n) % n, u = u0 + (row & 1) * 0.5, i = Math.floor(u);
        for (let p = i - 1; p <= i + 1; p++) { const c = row * n + ((p + n) % n), dx = Math.abs(u - p - sx[c]), dy = Math.abs(v - q - sy[c]), d = Math.max(dx, dy) * 0.7 + Math.sqrt(dx * dx + dy * dy) * 0.3; if (d < a) { b = a; a = d; id = c; } else if (d < b) b = d; }
      }
      const edge = Math.min(1, (b - a) / 0.3); height[k] = edge * (2 - edge) * (0.9 + 0.1 * grain[k]); tone[k] = (0.25 + 0.75 * Math.min(1, edge * 2)) * grey[id] * (0.85 + 0.3 * rough[k]);
    }
    if (!paved) relief(FINE.mosaic[0], height, tone, 1.6);
    if (!laid) relief(FINE.cobble[0], height, tone, 1.6);
  }
  // plates of metal with a groove around each
  if (!photo('plate')) {
    for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const u = (x / N) * 6 % 1, v = (y / N) * 6 % 1; height[k] = Math.min(1, Math.min(u, 1 - u, v, 1 - v) / 0.06) * 0.8; tone[k] = 0.2 + 0.4 * height[k]; }
    relief(FINE.plate[0], height, tone, 0.6);
  }

  // slabs of a metre, each row moved by half of one
  const stone = Float32Array.from({ length: 16 }, () => rng.range(0.5, 0.86));
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const v = (y / N) * 4, j = Math.floor(v), u = (x / N) * 4 + (j & 1) * 0.5, i = Math.floor(u) & 3, edge = Math.min(u - Math.floor(u), Math.floor(u) + 1 - u, v - j, j + 1 - v), flat = Math.min(1, edge / 0.02);
    height[k] = flat * (0.94 + 0.06 * grain[k]); tone[k] = (0.3 + 0.7 * flat) * stone[j * 4 + i] * (0.8 + 0.25 * rough[k] + 0.2 * grain[k]);
  }
  relief(FINE.slab[0], height, tone, 1.1);

  for (let k = 0; k < AREA; k++) { height[k] = blades[k]; tone[k] = 0.15 + 0.85 * blades[k] * (0.5 + 0.5 * rough[k]); }
  relief(FINE.grass[0], height, tone, 1.8);

  traces(N, px.subarray(FINE.trace[0] * AREA * 4), new Rng(29));
  return px;
}
export function fineTexture(N: number, px: Uint8Array<ArrayBuffer> | null = finePoints(N)): DataArrayTexture {
  const t = new DataArrayTexture(px, N, N, Object.keys(FINE).length);
  t.format = RGBAFormat; t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Lines like those of a circuit board, along the joints of the slabs: the distance to the next one with the side on which it lies, so that it runs straight through zero, how far along it a place is, which one it is, and the distance without a side. */
function traces(N: number, px: Uint8Array, rng: Rng) {
  const AREA = N * N, wrap = (i: number) => i & (N - 1), M = FINE.trace[1], taken = new Uint8Array(M * M), best = new Float32Array(AREA).fill(TRACE_REACH), per = N / M, reach = Math.ceil(TRACE_REACH * per);
  const TURN = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], spot = (x: number, y: number) => (((y % M) + M) % M) * M + (((x % M) + M) % M);
  for (let k = 0; k < AREA; k++) px[k * 4] = px[k * 4 + 3] = 255;
  for (let line = 0; line < 26; line++) {
    let x = rng.int(M), y = rng.int(M), dir = rng.int(4) * 2;
    const path: number[][] = [];
    for (let part = 0; part < 5 && !taken[spot(x, y)]; part++) {
      for (let i = part % 2 ? 1 + rng.int(2) : 2 + rng.int(4); i > 0 && !taken[spot(x, y)]; i--) { taken[spot(x, y)] = 1; path.push([x, y]); x += TURN[dir][0]; y += TURN[dir][1]; }
      dir = (dir + (rng.chance(0.5) ? 1 : 7)) & 7;
    }
    if (path.length < 4) { for (const [a, b] of path) taken[spot(a, b)] = 0; continue; }
    const id = 40 + rng.int(200), put = (X: number, Y: number, signed: number, along: number, over = false) => { const k = wrap(Y) * N + wrap(X), d = Math.abs(signed); if (over || d < best[k]) { best[k] = d; px[k * 4] = 127.5 + (signed / TRACE_REACH) * 127; px[k * 4 + 3] = (d / TRACE_REACH) * 255; px[k * 4 + 1] = along * 255; px[k * 4 + 2] = id; } };
    for (let s = 1; s < path.length; s++) {
      const [ax, ay] = path[s - 1], [bx, by] = path[s], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
      for (let Y = Math.min(ay, by) * per - reach; Y <= Math.max(ay, by) * per + reach; Y++) for (let X = Math.min(ax, bx) * per - reach; X <= Math.max(ax, bx) * per + reach; X++) {
        const qx = X / per - ax, qy = Y / per - ay, t = Math.max(0, Math.min(1, (qx * dx + qy * dy) / l)); put(X, Y, Math.sqrt((qx - dx * t) ** 2 + (qy - dy * t) ** 2) * (qx * dy > qy * dx ? 1 : -1), (s - 1 + t) / path.length);
      }
    }
    // a ring at both ends, with nothing in it
    for (const [e, along] of [[path[0], 0], [path[path.length - 1], 1]] as const) for (let Y = -reach; Y <= reach; Y++) for (let X = -reach; X <= reach; X++) { const d = Math.hypot(X, Y) / per - 0.11; put(e[0] * per + X, e[1] * per + Y, d, along, d < 0); }
  }
}
