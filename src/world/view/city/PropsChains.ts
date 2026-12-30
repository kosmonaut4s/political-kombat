import { luckAt } from './LifeField';
import { GLOW, GLOW_MOST, NEON } from '../../city/format';
import { CHUNK, type Chunk } from '../../core/chunk';
import { fromMemorial, room, wallsOf } from './AirMist';
import { EACH, HEAD, type Things } from './PropsNear';

/** Metres between two lamps that a chain can hang on, between two bulbs, from the memorial; how deep it hangs, as a share of its length; and bulbs of a piece at most. */
const NEAR = 9, FAR = 30, BULB = 0.8, APART = 80, SAG = 0.045, MOST = 1000;
/** Warm light, and two in the colours of the signs. */
const WARM = [1, 0.56, 0.2] as const, THEMES = [[WARM, WARM], [WARM, NEON[0]], [NEON[1], NEON[3]], [NEON[0], NEON[1]]] as const;

/** Adds a pool of light to the picture of the light on the ground of a piece; x and z in its own metres. */
export function shine(light: Uint8Array, x: number, z: number, hue: readonly number[], bright: number, reach: number): void {
  const n = GLOW * GLOW;
  for (let v = Math.max(0, Math.ceil((z - reach) / 2)); v <= Math.min(GLOW - 1, (z + reach) / 2); v++) for (let u = Math.max(0, Math.ceil((x - reach) / 2)); u <= Math.min(GLOW - 1, (x + reach) / 2); u++) {
    const f = 1 - ((u * 2 - x) ** 2 + (v * 2 - z) ** 2) / reach ** 2;
    // it is stored as a root, so the squares are what adds up
    if (f > 0) for (let p = 0, k = v * GLOW + u; p < 3; p++, k += n) light[k] = Math.min(255, Math.sqrt(light[k] ** 2 + (255 ** 2 * bright * hue[p] * f * f) / GLOW_MOST));
  }
}

/** Chains of light from lamp to lamp in every second street or so: glows in the order of PropsLights, the wires, and their light on the ground, which is added to `light`. */
export function chainsOf(c: Chunk, t: Things, light: Uint8Array): { glows: number[]; wires: number[] } {
  const ox = c.cx * CHUNK, oz = c.cz * CHUNK, glows: number[] = [], wires: number[] = [], walls = wallsOf(c), posts: { x: number; y: number; z: number; n: number }[] = [];
  for (const [list, high] of [[t.lantern, HEAD.lantern], [t.whip, HEAD.whip]] as const) for (let i = 0; i < list.length; i += EACH) if (!list[i + 6] && fromMemorial(list[i], list[i + 2]) > APART) posts.push({ x: list[i], y: list[i + 1] + high - 0.25, z: list[i + 2], n: 0 });
  for (let i = 0; i < posts.length; i++) {
    const a = posts[i], block = Math.abs(Math.floor(a.x / 90) * 7 + Math.floor(a.z / 90) * 13); if (block % 5 > 2) continue;
    const near = posts.filter((b, j) => j > i && b.n < 2 && Math.abs(b.y - a.y) < 1.5).map((b) => ({ b, d: Math.hypot(b.x - a.x, b.z - a.z) })).filter(({ d }) => d > NEAR && d < FAR).sort((p, q) => p.d - q.d);
    for (const { b, d } of near) {
      if (a.n > 1 || glows.length > MOST * EACH) break;
      const at = (k: number) => [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - SAG * d * 4 * k * (1 - k), a.z + (b.z - a.z) * k] as const;
      if ([0.1, 0.25, 0.4, 0.55, 0.7, 0.9].some((k) => { const [x, y, z] = at(k); return room(walls, x - ox, z - oz, y - 2, 1) < 0.8; })) continue;
      a.n++; b.n++;
      const theme = THEMES[block % THEMES.length], n = Math.round(d / BULB); let [px, py, pz] = at(0);
      for (let k = 1; k <= n; k++) { const [x, y, z] = at(k / n); wires.push(px, py, pz, x, y, z); px = x; py = y; pz = z; if (k < n) { const hue = theme[k % 2]; glows.push(x, y - 0.09, z, luckAt(a.x, a.z), hue[0] * 1.3, hue[1] * 1.3, hue[2] * 1.3, 0.7); } }
      for (const k of [0.2, 0.5, 0.8]) { const [x, , z] = at(k); shine(light, x - ox, z - oz, theme[k === 0.5 ? 1 : 0], 0.5, 9); }
    }
  }
  return { glows, wires };
}
