import { DataTexture, LinearFilter, RGBAFormat, Vector4 } from 'three';
import { ALIVE, type Cat, CATS, DISTRICTS, type Levels, type Lit, LIT_SOFT, litReach, within } from '../../city/life';
import { AREA } from '../../city/format';

/** Metres for each point of the picture, and how fast a change runs through a district from its middle, in metres each second, over so many metres. */
const CELL = 12.5, SPEED = 34, WIDE = 60;
/** Around a place that has just been repaired the light goes on slowly: metres each second in which it gets further, and seconds that each thing takes to wake. */
export const PACE = 5; const RISE = 6.5;
const W = Math.ceil((AREA.x1 - AREA.x0) / CELL), H = Math.ceil((AREA.z1 - AREA.z0) / CELL);
/** Metres over which it gets dark at the edge of what a film has turned off. */
export const VEIL = 90;
/** How much of its light a film has left at a place; whatever does not know uVeil keeps all of it. */
export const VEIL_GLSL = /* glsl */`uniform vec4 uVeil; float unveiled( vec2 p ) { return 1.0 - uVeil.w * smoothstep( uVeil.z, uVeil.z + ${VEIL}.0, distance( p, uVeil.xy ) ); }`;
const soft = (k: number) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };

/** How alive the city is, everywhere: 1 where all is well. A shader reads it with `lifeAt`: red is power, green houses, blue nature, alpha squares. */
export class LifeField {
  private readonly data = new Uint8Array(W * H * 4).fill(255);
  /** the city as it is, while a film has turned its lights off */
  private own: Uint8Array | null = null;
  readonly texture = new DataTexture(this.data, W, H, RGBAFormat);
  /** goes up whenever the picture has changed */
  version = 0;
  private stale = false;
  private readonly runs = DISTRICTS.map((d) => {
    const cells: number[] = []; for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const x = AREA.x0 + (i + 0.5) * CELL, z = AREA.z0 + (j + 0.5) * CELL, w = within(d, x, z); if (w) cells.push(k, w, Math.hypot(x - d.heart.x, z - d.heart.z)); }
    const spots = d.spots.map((s) => ({ id: s.id, x: s.x, z: s.z, n: 0, was: 0, t: Infinity }));
    return { d, cells, spots, from: ALIVE, to: ALIVE, t: Infinity };
  });
  constructor() { this.texture.magFilter = this.texture.minFilter = LinearFilter; this.texture.needsUpdate = true; }

  /** `now`: without the wave, for whoever has just come. `lit`: how often each place has been repaired. Gives back the places where the light goes on now. */
  set(id: string, levels: Levels, now = false, lit: Lit = {}): string[] {
    const r = this.runs.find((k) => k.d.id === id); if (!r) return [];
    const fresh: string[] = [];
    for (const s of r.spots) {
      const n = lit[s.id] ?? 0; if (n === s.n && !(now && s.t < Infinity)) continue;
      if (n > s.n && !now) { s.was = s.n; s.t = 0; fresh.push(s.id); uWake.value.set(s.x, s.z, 0, litReach(n)); } else s.t = Infinity;
      s.n = n; this.stale = true;
    }
    if (now) uWake.value.w = 0;
    if (CATS.every((c) => r.to[c] === levels[c]) && (!now || r.t === Infinity)) { if (this.stale) this.paint(r); return fresh; }
    // what is still on its way starts from where it is in the middle
    r.from = now ? levels : Object.fromEntries(CATS.map((c) => [c, this.wave(r, c, r.d.r * 0.5)])) as Record<Cat, number>; r.to = levels; r.t = now ? Infinity : 0; this.paint(r); return fresh;
  }
  levels(id: string): Levels { return this.runs.find((k) => k.d.id === id)?.to ?? ALIVE; }
  /** Whether a change is still running. */
  moving(id: string): boolean { const r = this.runs.find((k) => k.d.id === id); return !!r && (r.t < Infinity || r.spots.some((s) => s.t < Infinity)); }
  /** What the places that were repaired give to one spot, whatever the rest of the district is like. */
  private patch(r: LifeField['runs'][number], x: number, z: number): number {
    let n = 0; for (const s of r.spots) { if (!s.n) continue; const d = Math.hypot(x - s.x, z - s.z), end = soft((litReach(s.n) - d) / LIT_SOFT); if (end) n = Math.max(n, s.t === Infinity ? end : Math.max(soft((litReach(s.was) - d) / LIT_SOFT), end * soft((s.t - d / PACE) / RISE))); } return n;
  }
  private wave(r: LifeField['runs'][number], c: Cat, away: number): number { return r.t === Infinity ? r.to[c] : r.from[c] + (r.to[c] - r.from[c]) * soft((r.t * SPEED - away) / WIDE + 0.15 * r.t); }
  at(x: number, z: number, c: Cat): number { let n = 1; for (const r of this.runs) { const w = within(r.d, x, z); if (w) n = Math.min(n, 1 + (Math.max(this.patch(r, x, z), this.wave(r, c, Math.hypot(x - r.d.heart.x, z - r.d.heart.z))) - 1) * w); } return n; }
  /** A film turns the lights off: `much` of the power is gone from `r` metres around a place on. 0 gives everything back. Only the picture changes, nothing that counts. */
  veil(x: number, z: number, r: number, much: number): void {
    const v = uVeil.value; if (v.x === x && v.y === z && v.z === r && v.w === much) return; v.set(x, z, r, much);
    if (!much) { if (this.own) this.data.set(this.own); this.own = null; this.texture.needsUpdate = true; return; }
    const own = (this.own ??= this.data.slice()); for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) this.data[k] = own[k] * (1 - much * soft((Math.hypot(AREA.x0 + (i + 0.5) * CELL - x, AREA.z0 + (j + 0.5) * CELL - z) - r) / VEIL));
    this.texture.needsUpdate = true;
  }
  /** How much of the light a film has taken away at a place. */
  dark(x: number, z: number): number { const v = uVeil.value; return v.w && v.w * soft((Math.hypot(v.x - x, v.y - z) - v.z) / VEIL); }
  update(dt: number): void {
    const wake = uWake.value; if (wake.w && (wake.z += dt) > wake.w / PACE + 8) wake.w = 0;
    for (const r of this.runs) {
      let on = false; if (r.t < Infinity) { on = true; r.t += dt; if (r.t * SPEED > r.d.r + WIDE) r.t = Infinity; }
      for (const s of r.spots) if (s.t < Infinity) { on = true; s.t += dt; if (s.t > litReach(s.n) / PACE + RISE) s.t = Infinity; }
      if (on) this.paint(r);
    }
  }
  private paint(r: LifeField['runs'][number]) {
    const data = this.own ?? this.data;
    for (let i = 0; i < r.cells.length; i += 3) { const k = r.cells[i], own = this.patch(r, AREA.x0 + ((k % W) + 0.5) * CELL, AREA.z0 + (Math.floor(k / W) + 0.5) * CELL); for (let c = 0; c < 4; c++) data[k * 4 + c] = Math.round(255 * (1 + (Math.max(own, this.wave(r, CATS[c], r.cells[i + 2])) - 1) * r.cells[i + 1])); }
    this.stale = false; this.texture.needsUpdate = true; this.version++;
  }
}
/** Where somebody has just repaired something: x, z, the seconds since, and how far it reaches; 0 when nothing is on its way. */
export const uWake = { value: new Vector4() };
/** What a film has turned off, see `veil`; `.w` is 0 while nothing is. */
export const uVeil = { value: new Vector4(0, 0, 0, 0) }; // a new Vector4 has a w of 1, and the city would begin in the dark
export const life = new LifeField();
export const uLife = { value: life.texture };

/** A number from 0 to 1 for something at a place; a shader gets the same one. Whole metres only, so that both agree. */
export const luckAt = (x: number, z: number): number => { const v = Math.floor(x + 0.5) * 0.7548777 + Math.floor(z + 0.5) * 0.5698403; return v - Math.floor(v); };
/** Whether something with that number is awake at that level, dim at first. Everything is at 1 and nothing at 0. */
export const woken = (level: number, luck: number): number => soft((level - luck * 0.75) / 0.25);
/** Needs the uniform `uLife`. */
export const LIFE_GLSL = /* glsl */`
uniform sampler2D uLife;
vec4 lifeAt( vec2 p ) { return texture2D( uLife, ( p - vec2( ${AREA.x0.toFixed(1)}, ${AREA.z0.toFixed(1)} ) ) / vec2( ${(W * CELL).toFixed(1)}, ${(H * CELL).toFixed(1)} ) ); }
float luckAt( vec2 p ) { p = floor( p + 0.5 ); return fract( fract( p.x * 0.7548777 ) + fract( p.y * 0.5698403 ) ); }
float woken( float level, float luck ) { return smoothstep( 0.0, 0.25, level - luck * 0.75 ); }`;
/** The light that runs over the ground and up the walls while a place wakes up. Needs the uniform `uWake`. */
export const WAKE_GLSL = /* glsl */`
uniform vec4 uWake;
vec3 wakeHue( vec2 p ) { return mix( vec3( 0.1, 0.85, 1.3 ), vec3( 1.5, 0.75, 0.2 ), 0.5 + 0.5 * sin( atan( p.y - uWake.y, p.x - uWake.x ) * 3.0 + uWake.z * 0.7 ) ); }
vec3 wakeFloor( vec2 p ) {
  if ( uWake.w <= 0.0 ) return vec3( 0.0 );
  float d = distance( p, uWake.xy ), u = uWake.z - d / ${PACE.toFixed(1)}; if ( u < 0.0 || d > uWake.w ) return vec3( 0.0 );
  // a bright rim, and rays behind it that run after it
  float a = atan( p.y - uWake.y, p.x - uWake.x ), ray = pow( max( 0.0, 0.5 + 0.5 * cos( a * 14.0 + sin( d * 0.25 ) * 1.5 ) ), 24.0 ) * ( 0.35 + 0.65 * smoothstep( 0.75, 1.0, fract( u * 0.55 ) ) );
  return wakeHue( p ) * ( 1.5 * exp( - u * 9.0 ) + 0.55 * ray * exp( - u * 0.6 ) ) * ( 1.0 - smoothstep( 0.75, 1.0, d / uWake.w ) );
}
vec3 wakeWall( vec2 p, float y ) {
  if ( uWake.w <= 0.0 ) return vec3( 0.0 );
  float d = distance( p, uWake.xy ), u = uWake.z - d / ${PACE.toFixed(1)}, head = u * 5.0 - y; if ( head < 0.0 || d > uWake.w ) return vec3( 0.0 );
  return wakeHue( p ) * ( 1.3 * exp( - head * 3.0 ) + 0.16 * exp( - head * 0.35 ) ) * ( 1.0 - smoothstep( 5.0, 8.0, u ) ) * ( 1.0 - smoothstep( 0.75, 1.0, d / uWake.w ) );
}`;
