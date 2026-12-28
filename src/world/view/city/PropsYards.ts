import { GLOW, GLOW_MOST, NEON, SURF } from '../../city/format';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { fromMemorial, room, wallsOf } from './AirMist';

/** Metres between the places that are looked at, from the memorial, from a lamp to the furthest wall it could hang on, from the ground up to it, and how far its light reaches. */
const STEP = 12.5, APART = 75, WALL = 14, HIGH = 3.4, REACH = 10;
/** Below this stored light a place counts as dark; what a lamp adds to it, and the colours of them. */
const DARK = 24, BRIGHT = 0.7, HUES = [1, 0, 3, 2];

/**
 * Coloured lamps on the walls of backyards and courts, where the survey has no lamp and no shop has a sign: their glows in the order of PropsLights, and
 * the light on the ground of this piece with theirs in it. Streets, walls and figures look that up anyway, so it costs nothing in a picture.
 */
export function yardsOf(c: Chunk): { glows: number[]; light: Uint8Array } {
  const { glow, surf } = c.city!.a, light = Uint8Array.from(glow), n = GLOW * GLOW, glows: number[] = [], walls = wallsOf(c), ox = c.cx * CHUNK, oz = c.cz * CHUNK;
  const ground = (plane: number, x: number, z: number) => surf[(plane * SURF + Math.round(z * 2)) * SURF + Math.round(x * 2)], lit = (x: number, z: number) => { const k = Math.round(z / 2) * GLOW + Math.round(x / 2); return Math.max(glow[k], glow[n + k], glow[2 * n + k]); };
  for (let j = 0.5; j < CHUNK / STEP; j++) for (let i = 0.5; i < CHUNK / STEP; i++) {
    const x = i * STEP, z = j * STEP;
    // on paving, a few metres from every road, lawn and water
    if (lit(x, z) > DARK || fromMemorial(ox + x, oz + z) < APART || ground(0, x, z) > 90 || ground(1, x, z) > 110 || ground(2, x, z) > 100) continue;
    const y = c.heights[Math.round((z / CHUNK) * CELLS) * (CELLS + 1) + Math.round((x / CHUNK) * CELLS)], away = room(walls, x, z, y, WALL);
    if (away < 2 || away === WALL) continue;
    // the wall is where the distance to it gets less
    const gx = room(walls, x + 0.5, z, y, WALL) - away, gz = room(walls, x, z + 0.5, y, WALL) - away, l = Math.hypot(gx, gz) || 1, to = (m: number) => [x - (gx / l) * (away - m), z - (gz / l) * (away - m)], [lx, lz] = to(0.4), [mx, mz] = to(3), hue = NEON[HUES[Math.abs(Math.floor((ox + x) / 50) * 3 + Math.floor((oz + z) / 50) * 5) % HUES.length]];
    glows.push(ox + lx, y + HIGH, oz + lz, 0, hue[0] * 0.6, hue[1] * 0.6, hue[2] * 0.6, 2);
    for (let v = Math.max(0, Math.ceil((mz - REACH) / 2)); v <= Math.min(GLOW - 1, (mz + REACH) / 2); v++) for (let u = Math.max(0, Math.ceil((mx - REACH) / 2)); u <= Math.min(GLOW - 1, (mx + REACH) / 2); u++) {
      const f = 1 - ((u * 2 - mx) ** 2 + (v * 2 - mz) ** 2) / REACH ** 2;
      // it is stored as a root, so the squares are what adds up
      if (f > 0) for (let p = 0, k = v * GLOW + u; p < 3; p++, k += n) light[k] = Math.min(255, Math.sqrt(light[k] ** 2 + (255 ** 2 * BRIGHT * hue[p] * f * f) / GLOW_MOST));
    }
  }
  return { glows, light };
}
