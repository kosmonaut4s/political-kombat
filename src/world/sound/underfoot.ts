import type { Ground } from '../core/Ground';
import { dice } from '../view/city/StreetsDice';
import { cloud } from '../view/city/StreetsTexture';

// What lies below the feet of the player. All of it follows the numbers by which StreetsShader.ts draws the ground: whoever changes them there has to change them here.

/** Texels along a side of the noise that says where the old stones have come through, and metres that one tile of it covers. */
const N = 128, TILE = 331;
let noise: Float32Array | undefined;
const between = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const texel = (v: number) => Math.floor((v / TILE - Math.floor(v / TILE)) * N);

/** Side streets have kept their cobbles in places. The small holes in the asphalt of wide roads are left out, each graphics chip has them elsewhere. */
function cobbles(ground: Ground, x: number, z: number, kerb: number): boolean {
  const wide = kerb + ground.metres(x, z, 'lane')!; if (wide > 4.5) return false;
  noise ??= cloud(N, 2, 4, 5);
  return (1 - between(3.5, 4.5, wide)) * between(0.4, 0.55, noise[texel(z) * N + texel(x)]) > 0.55;
}
/** One field in seven of a square is a floor of metal. */
function floor(ground: Ground, x: number, z: number, kerb: number): boolean {
  if (kerb > -6 || ground.metres(x, z, 'green')! > -2) return false;
  const u = (0.9954 * x - 0.0958 * z) / 8, v = (0.0958 * x + 0.9954 * z) / 8, i = Math.floor(u), j = Math.floor(v);
  return dice(i + 3, j + 3)[0] >= 0.86 && Math.max(Math.abs(u - i - 0.5), Math.abs(v - j - 0.5)) * 8 < 3.66;
}
/** Along the kerb there is a piece of it every 24 metres, 2.4 long and 1.2 wide. */
function piece(ground: Ground, x: number, z: number, kerb: number): boolean {
  if (Math.abs(kerb + 0.95) > 0.6) return false;
  const at = (dx: number, dz: number) => ground.kerb(x + dx, z + dz) ?? kerb, gx = at(1.2, 0) - at(-1.2, 0), gz = at(0, 1.2) - at(0, -1.2), firm = Math.hypot(gx, gz); if (firm < 1.3) return false;
  const along = (Math.abs(gx) > Math.abs(gz) ? z - (gz / firm) * (kerb + 0.15) : -x + (gx / firm) * (kerb + 0.15)) / 24, n = Math.floor(along);
  return Math.abs(along - n - 0.5) * 24 < 1.2 && dice(n, gx * 0.6 + gz * 0.8 >= 0 ? 1 : 0)[1] >= 0.3;
}

/** What somebody stands on, if it sounds different from stone. `pieces`: whether the ones along the kerb are drawn. */
export function underfoot(ground: Ground, x: number, z: number, pieces = true): 'cobble' | 'plate' | 'turf' | null {
  const kerb = ground.kerb(x, z); if (kerb === null) return null;
  if (kerb > 0) return cobbles(ground, x, z, kerb) ? 'cobble' : null;
  if (kerb < -0.33 && ground.metres(x, z, 'green')! > 0) return 'turf';
  return floor(ground, x, z, kerb) || (pieces && piece(ground, x, z, kerb)) ? 'plate' : null;
}
