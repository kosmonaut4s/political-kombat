import { DataTexture, LinearFilter, RGBAFormat, Vector4 } from 'three';
import { ALIVE, type Cat, CATS, COLS as W, DISTRICTS, explored, type Levels, type Lit, LIT_SOFT, litReach, middleOf, packWalk, readWalk, ROWS as H, TILE as CELL, TILES, type Walked, within } from '../../city/life';
import { AREA } from '../../city/format';

/** How fast a change runs through a district from its middle, in metres each second, over so many metres. */
const SPEED = 34, WIDE = 60;
/** Around a place that has just been repaired the light goes on slowly: metres each second in which it gets further, and seconds that each thing takes to wake. */
export const PACE = 5; const RISE = 6.5;
/** Where somebody only walks by, everything is quicker: seconds until things follow the pattern that runs over them, and those they take. */
export const AFTER = 0.7, SWIFT = 1.9;
/** What has changed since somebody has asked for it, in metres. */
export interface Box { x0: number; z0: number; x1: number; z1: number }
/** Metres from somebody who goes towards `hx`, `hz` (0, 0 for whoever stands): what lies ahead of them counts as further away, so the light comes with them and does not run off. */
export const span = (dx: number, dz: number, hx: number, hz: number): number => Math.hypot(dx, dz) + 0.8 * Math.max(0, dx * hx + dz * hz);
const nothing = (): Box => ({ x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity });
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
  /** how much of each square belongs to a district; where this player has been, how far that has come, and the squares that are on their way with the seconds until they begin */
  private readonly in = new Map<number, number>(); private readonly been = new Uint8Array(W * H); private readonly shine = new Float32Array(W * H); private coming: { k: number; t: number }[] = []; private asleep = false;
  private box = nothing();
  private readonly runs = DISTRICTS.map((d) => {
    const cells = TILES[d.id].flatMap((k) => { const [x, z] = middleOf(k); return [k, within(d, x, z), Math.hypot(x - d.heart.x, z - d.heart.z)]; }); TILES[d.id].forEach((k, i) => this.in.set(k, cells[i * 3 + 1]));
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
  /** Which places of a district are done in the round that is on, in their order; all of them when one has just come to its end. */
  ticks(id: string): boolean[] { const n = this.runs.find((k) => k.d.id === id)?.spots.map((s) => s.n) ?? [], least = Math.min(...n), even = n.every((k) => k === least); return n.map((k) => k > least || (even && k > 0)); }
  levels(id: string): Levels { return this.runs.find((k) => k.d.id === id)?.to ?? ALIVE; }
  /** Whether a change is still running. */
  moving(id: string): boolean { const r = this.runs.find((k) => k.d.id === id); return !!r && (r.t < Infinity || r.spots.some((s) => s.t < Infinity)); }
  /** What the places that were repaired give to one spot, whatever the rest of the district is like. */
  private patch(r: LifeField['runs'][number], x: number, z: number): number {
    let n = 0; for (const s of r.spots) { if (!s.n) continue; const d = Math.hypot(x - s.x, z - s.z), end = soft((litReach(s.n) - d) / LIT_SOFT); if (end) n = Math.max(n, s.t === Infinity ? end : Math.max(soft((litReach(s.was) - d) / LIT_SOFT), end * soft((s.t - d / PACE) / RISE))); } return n;
  }
  /** Somebody walks by: everything within `far` metres that belongs to a district begins to live as soon as the pattern gets there, at `pace` metres each second. Gives back how many squares were dark until now. */
  walk(x: number, z: number, far: number, pace: number, hx = 0, hz = 0): number {
    let n = 0; const i0 = Math.floor((x - far - AREA.x0) / CELL), i1 = Math.ceil((x + far - AREA.x0) / CELL), j0 = Math.floor((z - far - AREA.z0) / CELL), j1 = Math.ceil((z + far - AREA.z0) / CELL);
    for (let j = Math.max(0, j0); j < Math.min(H, j1); j++) for (let i = Math.max(0, i0); i < Math.min(W, i1); i++) {
      const k = j * W + i; if (this.been[k] || !this.in.has(k)) continue; const [cx, cz] = middleOf(k), d = span(cx - x, cz - z, hx, hz); if (d > far) continue;
      this.been[k] = 1; n++; this.coming.push({ k, t: AFTER + d / pace });
    }
    return n;
  }
  /** How far the power is there just now, 0 to 1, read from the picture: for whoever asks for hundreds of places at once. */
  power(x: number, z: number): number { return this.data[(Math.floor((z - AREA.z0) / CELL) * W + Math.floor((x - AREA.x0) / CELL)) * 4] / 255; }
  /** Whether this player has been at a place. */
  walked(x: number, z: number): boolean { return !!this.been[Math.floor((z - AREA.z0) / CELL) * W + Math.floor((x - AREA.x0) / CELL)]; }
  /** How much of a district they have been to, 0 to 1. */
  explored(id: string): number { return explored(TILES[id].map((k) => !!this.been[k])); }
  /** Where they have been, for their save. */
  get walks(): Walked { return Object.fromEntries(DISTRICTS.map(({ id }) => [id, packWalk(TILES[id].map((k) => !!this.been[k]))])); }
  /** What stands in a save, at once. `asleep`: the admin looks at another stage, and none of it is to be seen. */
  recall(walked: Walked, asleep: boolean): void {
    this.coming = []; this.asleep = asleep; for (const r of this.runs) { readWalk(r.d.id, walked[r.d.id]).forEach((on, i) => { const k = TILES[r.d.id][i]; this.been[k] = on ? 1 : 0; this.shine[k] = on ? 1 : 0; }); this.paint(r); }
  }
  /** The rest of a district comes by itself, from its middle outwards. */
  fill(id: string): void { const r = this.runs.find((e) => e.d.id === id); if (r) for (let i = 0; i < r.cells.length; i += 3) { const k = r.cells[i]; if (!this.been[k]) { this.been[k] = 1; this.coming.push({ k, t: r.cells[i + 2] / SPEED }); } } }
  /** How far the squares around a place have come, without a step between them, just as the graphics chip reads them. */
  private strolled(x: number, z: number): number {
    if (this.asleep) return 0; const u = (x - AREA.x0) / CELL - 0.5, v = (z - AREA.z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (i: number, j: number) => { const k = Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i)); return this.in.has(k) ? this.shine[k] : 1; };
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  }
  /** What has changed since the last time; null when nothing has. */
  taken(): Box | null { const { box } = this; if (box.x1 < box.x0) return null; this.box = nothing(); return box; }
  private wave(r: LifeField['runs'][number], c: Cat, away: number): number { return r.t === Infinity ? r.to[c] : r.from[c] + (r.to[c] - r.from[c]) * soft((r.t * SPEED - away) / WIDE + 0.15 * r.t); }
  /** `mended`: only what has been repaired counts there, and not that somebody has walked by. */
  at(x: number, z: number, c: Cat, mended = false): number { let n = 1; for (const r of this.runs) { const w = within(r.d, x, z); if (w) n = Math.min(n, 1 + (Math.max(mended ? 0 : this.strolled(x, z), this.patch(r, x, z), this.wave(r, c, Math.hypot(x - r.d.heart.x, z - r.d.heart.z))) - 1) * w); } return n; }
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
    if (this.coming.length) this.come(dt);
  }
  /** Only the squares that are on their way are painted. */
  private come(dt: number) {
    const data = this.own ?? this.data; let left = 0;
    for (const e of this.coming) {
      e.t -= dt; if (e.t < 0) { const v = this.shine[e.k] = soft(-e.t / SWIFT), r = this.runs.find((r) => within(r.d, ...middleOf(e.k)) > 0)!, [x, z] = middleOf(e.k); this.dot(data, r, e.k, this.in.get(e.k)!, Math.hypot(x - r.d.heart.x, z - r.d.heart.z)); if (v === 1) continue; }
      this.coming[left++] = e;
    }
    this.coming.length = left; this.texture.needsUpdate = true; this.version++;
  }
  private dot(data: Uint8Array, r: LifeField['runs'][number], k: number, w: number, away: number) {
    const [x, z] = middleOf(k), own = Math.max(this.patch(r, x, z), this.asleep ? 0 : this.shine[k]), { box: b } = this; for (let c = 0; c < 4; c++) data[k * 4 + c] = Math.round(255 * (1 + (Math.max(own, this.wave(r, CATS[c], away)) - 1) * w));
    b.x0 = Math.min(b.x0, x - CELL); b.x1 = Math.max(b.x1, x + CELL); b.z0 = Math.min(b.z0, z - CELL); b.z1 = Math.max(b.z1, z + CELL);
  }
  private paint(r: LifeField['runs'][number]) {
    const data = this.own ?? this.data;
    for (let i = 0; i < r.cells.length; i += 3) this.dot(data, r, r.cells[i], r.cells[i + 1], r.cells[i + 2]);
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
float woken( float level, float luck ) { return smoothstep( 0.0, 0.25, level - luck * 0.75 ); }
/** How much of its floodlight a large house has at a place, so many metres above the ground: it climbs up the walls. */
float flooded( vec2 p, float high ) { return smoothstep( 0.0, 0.5, lifeAt( p ).r * 1.5 - clamp( high, 0.0, 60.0 ) / 75.0 ); }`;
const FACES = [undefined, 'ampel', 'akte'] as const;
/** Each district has its own light. `faceAt`: 1 in one whose light is that of a signal, 2 where it is that of a form, 0 in the others. `faceHue`: red at 0, amber at 1, green from 2 on; or red of a stamp, white of paper, blue of ink. */
export const FACE_GLSL = /* glsl */`
float faceAt( vec2 p ) { return ${DISTRICTS.filter((d) => d.face).map((d) => `${FACES.indexOf(d.face)}.0 * step( distance( p, vec2( ${d.x.toFixed(1)}, ${d.z.toFixed(1)} ) ), ${d.r.toFixed(1)} )`).join(' + ') || '0.0'}; }
vec3 faceHue( float face, float k ) {
  bool form = face > 1.5; vec3 a = form ? vec3( 1.7, 0.1, 0.2 ) : vec3( 1.7, 0.1, 0.05 ), b = form ? vec3( 1.2, 1.15, 1.0 ) : vec3( 1.6, 0.78, 0.06 ), c = form ? vec3( 0.16, 0.5, 1.9 ) : vec3( 0.12, 1.5, 0.42 );
  return mix( mix( a, b, smoothstep( 0.25, 0.75, k ) ), c, smoothstep( 1.25, 1.75, k ) );
}`;
/** The light that runs over the ground and up the walls while a place wakes up. Needs the uniform `uWake`. */
export const WAKE_GLSL = /* glsl */`
uniform vec4 uWake; ${FACE_GLSL}
vec3 wakeHue( vec2 p ) { float face = faceAt( uWake.xy ); if ( face > 0.5 ) return faceHue( face, ( uWake.z - distance( p, uWake.xy ) / ${PACE.toFixed(1)} ) * 0.8 ); return mix( vec3( 0.1, 0.85, 1.3 ), vec3( 1.5, 0.75, 0.2 ), 0.5 + 0.5 * sin( atan( p.y - uWake.y, p.x - uWake.x ) * 3.0 + uWake.z * 0.7 ) ); }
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
