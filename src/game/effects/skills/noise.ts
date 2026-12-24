import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';

/** Small random number generator; the same seed always gives the same row. */
export function rng(seed: number): () => number {
  let x = seed | 0;
  return () => ((x = (Math.imul(x, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
}

const S = 128, clamp = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, soft = (t: number) => t * t * (3 - 2 * t);

/** Tiling picture the shaders read instead of computing noise for every pixel, which phones cannot afford. */
function build(): DataTexture {
  const r = rng(1977), grid = (n: number) => Float32Array.from({ length: n * n }, r), grids = [8, 16, 32, 64].map((n) => ({ n, g: grid(n) }));
  const value = ({ n, g }: { n: number; g: Float32Array }, u: number, v: number) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), f = soft(x - i), h = soft(y - j), at = (a: number, b: number) => g[(b % n) * n + (a % n)];
    return mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), h);
  };
  const C = 8, px = grid(C), py = grid(C), d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, w = grids.map((g) => value(g, u, v)), cx = Math.floor(u * C), cy = Math.floor(v * C), o = (y * S + x) * 4;
    let d1 = 9, d2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const k = ((cy + j + C) % C) * C + ((cx + i + C) % C), e = Math.hypot(cx + i + px[k] - u * C, cy + j + py[k] - v * C);
      if (e < d1) { d2 = d1; d1 = e; } else if (e < d2) d2 = e;
    }
    const cloud = w[0] * 0.5 + w[1] * 0.27 + w[2] * 0.15 + w[3] * 0.08;
    d[o] = 255 * w[0]; d[o + 1] = 255 * w[1]; d[o + 2] = 255 * clamp((cloud - 0.5) * 1.75 + 0.5); d[o + 3] = 255 * clamp(d2 - d1);
  }
  const t = new DataTexture(d, S, S, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = NoColorSpace; t.needsUpdate = true;
  return t;
}
let shared: DataTexture | null = null;
export const noiseTexture = (): DataTexture => (shared ??= build());
