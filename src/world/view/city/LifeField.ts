import { DataTexture, LinearFilter, RGBAFormat } from 'three';
import { ALIVE, type Cat, CATS, DISTRICTS, type Levels, within } from '../../city/life';
import { AREA } from '../../city/format';

/** Metres for each point of the picture, and how fast a change runs through a district from its middle, in metres each second, over so many metres. */
const CELL = 12.5, SPEED = 34, WIDE = 60;
const W = Math.ceil((AREA.x1 - AREA.x0) / CELL), H = Math.ceil((AREA.z1 - AREA.z0) / CELL);
const soft = (k: number) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

/** How alive the city is, everywhere: 1 where all is well. A shader reads it with `lifeAt`: red is power, green houses, blue nature, alpha squares. */
export class LifeField {
  private readonly data = new Uint8Array(W * H * 4).fill(255);
  readonly texture = new DataTexture(this.data, W, H, RGBAFormat);
  /** goes up whenever the picture has changed */
  version = 0;
  private readonly runs = DISTRICTS.map((d) => {
    const cells: number[] = []; for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const x = AREA.x0 + (i + 0.5) * CELL, z = AREA.z0 + (j + 0.5) * CELL, w = within(d, x, z); if (w) cells.push(k, w, Math.hypot(x - d.heart.x, z - d.heart.z)); }
    return { d, cells, from: ALIVE, to: ALIVE, t: Infinity };
  });
  constructor() { this.texture.magFilter = this.texture.minFilter = LinearFilter; this.texture.needsUpdate = true; }

  /** `now`: without the wave, for whoever has just come. */
  set(id: string, levels: Levels, now = false): void {
    const r = this.runs.find((k) => k.d.id === id); if (!r || (CATS.every((c) => r.to[c] === levels[c]) && (!now || r.t === Infinity))) return;
    // what is still on its way starts from where it is in the middle
    r.from = now ? levels : Object.fromEntries(CATS.map((c) => [c, this.wave(r, c, r.d.r * 0.5)])) as Record<Cat, number>; r.to = levels; r.t = now ? Infinity : 0; this.paint(r);
  }
  levels(id: string): Levels { return this.runs.find((k) => k.d.id === id)?.to ?? ALIVE; }
  /** Whether a change is still running. */
  moving(id: string): boolean { return (this.runs.find((k) => k.d.id === id)?.t ?? Infinity) < Infinity; }
  private wave(r: LifeField['runs'][number], c: Cat, away: number): number { return r.t === Infinity ? r.to[c] : r.from[c] + (r.to[c] - r.from[c]) * soft((r.t * SPEED - away) / WIDE + 0.15 * r.t); }
  at(x: number, z: number, c: Cat): number { let n = 1; for (const r of this.runs) { const w = within(r.d, x, z); if (w) n = Math.min(n, 1 + (this.wave(r, c, Math.hypot(x - r.d.heart.x, z - r.d.heart.z)) - 1) * w); } return n; }
  update(dt: number): void {
    for (const r of this.runs) { if (r.t === Infinity) continue; r.t += dt; if (r.t * SPEED > r.d.r + WIDE) r.t = Infinity; this.paint(r); }
  }
  private paint(r: LifeField['runs'][number]) {
    for (let i = 0; i < r.cells.length; i += 3) for (let c = 0; c < 4; c++) this.data[r.cells[i] * 4 + c] = Math.round(255 * (1 + (this.wave(r, CATS[c], r.cells[i + 2]) - 1) * r.cells[i + 1]));
    this.texture.needsUpdate = true; this.version++;
  }
}
export const life = new LifeField();
export const uLife = { value: life.texture };

/** A number from 0 to 1 for something at a place; a shader gets the same one. Whole metres only, so that both agree. */
export const luckAt = (x: number, z: number): number => { const v = Math.floor(x + 0.5) * 0.7548777 + Math.floor(z + 0.5) * 0.5698403; return v - Math.floor(v); };
/** Whether something with that number is awake at that level, with a short time in between. Everything is at 1 and nothing at 0. */
export const woken = (level: number, luck: number): number => soft((level - luck * 0.92) / 0.08);
/** Needs the uniform `uLife`. */
export const LIFE_GLSL = /* glsl */`
uniform sampler2D uLife;
vec4 lifeAt( vec2 p ) { return texture2D( uLife, ( p - vec2( ${AREA.x0.toFixed(1)}, ${AREA.z0.toFixed(1)} ) ) / vec2( ${(W * CELL).toFixed(1)}, ${(H * CELL).toFixed(1)} ) ); }
float luckAt( vec2 p ) { p = floor( p + 0.5 ); return fract( fract( p.x * 0.7548777 ) + fract( p.y * 0.5698403 ) ); }
float woken( float level, float luck ) { return smoothstep( 0.0, 0.08, level - luck * 0.92 ); }`;
