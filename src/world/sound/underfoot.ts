import type { Ground } from '../core/Ground';
import { cloud } from '../view/city/StreetsTexture';

/** Texels along a side of the noise that says where the old stones have come through, and metres that one tile of it covers: as in the shader of the streets. */
const N = 256, TILE = 331;
let noise: Float32Array | undefined;
const between = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const texel = (v: number) => Math.floor((v / TILE - Math.floor(v / TILE)) * N);

/** Whether somebody stands on cobbles: side streets have kept them in places. The small holes in the asphalt of wide roads are left out, each graphics chip has them elsewhere. */
export function onCobbles(ground: Ground, x: number, z: number): boolean {
  const kerb = ground.kerb(x, z); if (kerb === null || kerb <= 0) return false;
  const wide = kerb + ground.lane(x, z)!; if (wide > 4.5) return false;
  noise ??= cloud(N, 2, 4, 5);
  return (1 - between(3.5, 4.5, wide)) * between(0.4, 0.55, noise[texel(z) * N + texel(x)]) > 0.55;
}
