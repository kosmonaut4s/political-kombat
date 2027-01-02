import { type Color, type DataArrayTexture, DataTexture, LinearFilter, type Material, Mesh, type Object3D, type PerspectiveCamera, PlaneGeometry, RGBAFormat, type Texture, Vector3, Vector4 } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { PlanarReflection } from '@/game/rendering/PlanarReflection';
import type { QualityProfile } from '@/game/rendering/quality';
import { GLOW, GLOW_MOST, SURF } from '../../city/format';
import { CHUNK, type Chunk } from '../../core/chunk';
import type { LiveView } from './LiveView';
import type { RearView } from './RearView';
import { inDistrict } from '../../city/life';
import { type Box, life, luckAt, VEIL_GLSL, woken } from './LifeField';

/** What every layer may use. The uniforms are shared objects: a material that takes them over is always up to date. */
export interface Shared {
  gr: GameRenderer;
  /** the light on the ground, for whoever needs it outside of a shader */
  glow: GlowMap;
  /** put everything in here, in coordinates of the world. The whole group is moved up and down so that the ground below the player is at 0, so heights in a shader have to come from attributes and not from modelMatrix. */
  world: Object3D;
  uniforms: { uTime: { value: number }; uGlow: { value: Texture }; /** 1 at the memorial, 0 from some 90 m away: whatever puts on a show in the sky fades out for somebody who stands there */ uCalm: { value: number }; /** colour of the haze where the camera looks, the same as that of the fog */ uHaze: { value: Color } };
  /** picture of what stands around the camera, for everything that mirrors it; Surroundings paints it, on the levels with `detail` only */
  around: Around;
  q: QualityProfile;
  /** mirror image at the height of the ground below the player, null where there is none */
  reflection: PlanarReflection | null;
  /** what is seen in the mirror of the car the player drives, null on the lowest level */
  rear?: RearView | null;
  /** what the camera of the press sees, null where that would cost too much */
  live?: LiveView | null;
}
/** 0 is the picture that is there, 1 the one before it: where it was taken, and the walls around it as seen from there. */
export const around = () => ({ uNow: { value: null as Texture | null }, uWas: { value: null as Texture | null }, uFrom: { value: [new Vector3(), new Vector3()] }, uLow: { value: [new Vector3(), new Vector3()] }, uHigh: { value: [new Vector3(), new Vector3()] }, uTurn: { value: 1 } });
export type Around = ReturnType<typeof around>;
export const AROUND_GLSL = /* glsl */`
uniform samplerCube uNow, uWas; uniform vec3 uFrom[ 2 ], uLow[ 2 ], uHigh[ 2 ]; uniform float uTurn;
/** The picture was taken from one place in the street: the ray from p goes on to the walls that stand around it, and what is there is looked up. */
vec3 across( int i, vec3 p, vec3 r ) { vec3 o = clamp( p - uFrom[ i ], uLow[ i ] * 0.9, uHigh[ i ] * 0.9 ), t = max( ( uHigh[ i ] - o ) / r, ( uLow[ i ] - o ) / r ); return o + r * min( t.x, min( t.y, t.z ) ); }
/** What paint at p shows in the direction r, the softer the higher lod is. The last number is 0 where there is no picture. */
vec4 cityIn( vec3 p, vec3 r, float lod ) {
  if ( textureSize( uNow, 0 ).x < 8 ) return vec4( 0.0 );
  r += 1e-5; vec3 c = textureLod( uNow, across( 0, p, r ), lod ).rgb; if ( uTurn < 1.0 ) c = mix( textureLod( uWas, across( 1, p, r ), lod ).rgb, c, uTurn );
  return vec4( min( c, vec3( 7.0 ) ), 1.0 );
}`;
export interface Frame { time: number; dt: number; x: number; y: number; z: number; floor: number; lens: PerspectiveCamera; /** `time` is the same for everybody who is here */ together?: boolean }

/** One kind of thing in the picture of the city: the streets, the houses, the sky. Gives back what it has taken from the graphics chip. */
export interface Layer {
  add?(c: Chunk, key: string): void;
  remove?(key: string): void;
  /** called whenever the level changes; the pieces that are there stay */
  quality?(s: Shared): void;
  update?(f: Frame): void;
  /** objects that must not be drawn into the mirror image, above all the mirror itself */
  hidden?(): Object3D[];
  /** objects that must not be seen in the mirror of a car: the inside of it, with that mirror */
  behind?(): Object3D[];
  dispose(): void;
}

/**
 * Never drawn. With this in the world CityView has the shaders of these looks made while the city loads, and not in the middle of the picture in which they are first seen. It has a real shape:
 * without places or normals three.js would make other programs, which nobody uses.
 */
export const unseen = <T extends Material[]>(...looks: T) => { const m = new Mesh(new PlaneGeometry(), looks); m.visible = false; return m; };

/** 1 for whoever has asked for calm pictures: no lightning, no torn signals, nothing that rushes. Sky looks the setting up. */
export const uStill = { value: 0 };
/** The colour the districts have voted for, and how much of it the lights of the city have: see guide/quarters.ts. Projection sets it. */
export const uTone = { value: new Vector4(0, 0, 0, 0) };
/** A light as bright as before in that colour; k is how much of it goes along. */
export const TONE_GLSL = /* glsl */`uniform vec4 uTone; vec3 toned( vec3 c, float k ) { return mix( c, uTone.rgb * max( c.r, max( c.g, c.b ) ), uTone.a * k ); }`;
/** Where no blade of grass grows for now, because somebody has put something there: the middle, and the cosine and sine of its turn for the three doors, or metres around it for a hole. Their shape stands in PropsGrass. */
export const uMown = { value: new Vector4(0, 1e5, 1, 0) };

/** The fine structure of the ground, which Streets makes: its first layer has clouds of four sizes. */
export const uFine = { value: null as DataArrayTexture | null };

const TILES = 8, SIZE = GLOW * TILES;
/** For a shader: the light of lamps and neon that falls on a place on the ground, x and z in metres. Needs the uniform `uGlow`. */
export const GLOW_GLSL = /* glsl */`
uniform sampler2D uGlow; ${VEIL_GLSL}
vec2 glowUv( vec2 p ) { vec2 c = floor( p / ${CHUNK}.0 ); return ( mod( c, ${TILES}.0 ) * ${GLOW}.0 + 0.5 + ( p - c * ${CHUNK}.0 ) / 2.0 ) / ${SIZE}.0; }
vec3 glowAt( vec2 p ) {
  vec3 g = texture2D( uGlow, glowUv( p ) ).rgb;
  return g * g * ${GLOW_MOST}.0 * unveiled( p );
}
/** 1 on stone and asphalt, 0 on grass and water */
float pavedAt( vec2 p ) { return texture2D( uGlow, glowUv( p ) ).a; }`;

/** How far a lamp counts for the light on the ground, and how often at most the picture is painted anew while a district wakes up. */
const LAMP = 30, EVERY = 0.12;
/** The light of a piece in a district that can be dark: for every point its place in the picture, what it has when all lamps are on, and the three lamps next to it with their shares. */
interface Dim { x: number; z: number; at: Int32Array; full: Uint8Array; lamp: Int16Array; share: Float32Array; spot: Float32Array; lamps: { x: number; z: number; luck: number; on: number }[] }

/** The light on the ground of all pieces that are loaded, in one picture that repeats itself every two kilometres. */
export class GlowMap implements Layer {
  private readonly dim = new Map<string, Dim>();
  private readonly here = new Map<string, Chunk>();
  private readonly todo: { d: Dim; /** only this part of it has changed */ b: Box | null }[] = [];
  /** all of the picture has to be sent, and not only blocks of it */
  private all = true;
  private seen = -1;
  private next = 0;
  private readonly data = new Uint8Array(SIZE * SIZE * 4);
  readonly texture = new DataTexture(this.data, SIZE, SIZE, RGBAFormat);
  constructor() { this.texture.magFilter = this.texture.minFilter = LinearFilter; this.texture.onUpdate = () => { this.all = false; }; this.send(); }
  private send() { this.all = true; this.texture.clearUpdateRanges(); this.texture.needsUpdate = true; }

  add(c: Chunk, key: string) {
    const g = c.city?.a.glow, surf = c.city?.a.surf;
    if (!g || !surf) return;
    const ox = (((c.cx % TILES) + TILES) % TILES) * GLOW, oz = (((c.cz % TILES) + TILES) % TILES) * GLOW, n = GLOW * GLOW, per = (SURF - 1) / (GLOW - 1), all = SURF * SURF;
    for (let j = 0, k = 0; j < GLOW; j++) for (let i = 0, o = ((oz + j) * SIZE + ox) * 4; i < GLOW; i++, k++, o += 4) { this.data[o] = g[k]; this.data[o + 1] = g[n + k]; this.data[o + 2] = g[2 * n + k]; const at = (j * SURF + i) * per; this.data[o + 3] = surf[all + at] > 128 || surf[2 * all + at] > 128 ? 0 : 255; }
    const dim = this.dimOf(c, ox, oz); if (dim) { this.dim.set(key, dim); this.wake(dim); }
    this.here.set(key, c); this.send();
  }
  remove(key: string) {
    const c = this.here.get(key), slot = (v: number) => ((v % TILES) + TILES) % TILES; this.here.delete(key); this.dim.delete(key); this.todo.length = 0; this.seen = -1;
    // while the player looks at something two kilometres away, that has had the place of what lies around them
    if (c) for (const [k, o] of this.here) if (slot(o.cx) === slot(c.cx) && slot(o.cz) === slot(c.cz)) { this.add(o, k); break; }
  }
  update({ time }: Frame) {
    if (this.seen !== life.version && !this.todo.length && (time >= this.next || time < this.next - 1)) { const b = life.taken(), all = this.seen < 0; this.seen = life.version; this.next = time + EVERY; for (const d of this.dim.values()) if (all || (b && b.x0 - LAMP < d.x + CHUNK && b.x1 + LAMP > d.x && b.z0 - LAMP < d.z + CHUNK && b.z1 + LAMP > d.z)) this.todo.push({ d, b: all ? null : b }); }
    // one block with each picture, and only that goes to the graphics chip, row by row, unless there is more to send
    const next = this.todo.pop(); if (next) { const { d } = next; this.wake(d, next.b); const { texture: t } = this, slot = (v: number) => (((v / CHUNK) % TILES + TILES) % TILES) * GLOW; if (!this.all) for (let j = 0; j < GLOW; j++) t.addUpdateRange(((slot(d.z) + j) * SIZE + slot(d.x)) * 4, GLOW * 4); t.needsUpdate = true; }
  }
  private dimOf(c: Chunk, ox: number, oz: number): Dim | null {
    const x0 = c.cx * CHUNK, z0 = c.cz * CHUNK, at: number[] = [], spot: number[] = [], raw = c.city!.a.lamps, lamps: Dim['lamps'] = [];
    for (let j = 0; j < GLOW; j++) for (let i = 0; i < GLOW; i++) { const x = x0 + i * 2, z = z0 + j * 2; if (inDistrict(x, z)) { at.push(((oz + j) * SIZE + ox + i) * 4); spot.push(x, z); } }
    if (!at.length) return null;
    for (let i = 0; i < raw.length; i += 6) { const x = x0 + raw[i] / 100, z = z0 + raw[i + 2] / 100; lamps.push({ x, z, luck: luckAt(x, z), on: 1 }); }
    const full = new Uint8Array(at.length * 3), lamp = new Int16Array(at.length * 3).fill(-1), share = new Float32Array(at.length * 3);
    at.forEach((o, n) => {
      for (let k = 0; k < 3; k++) full[n * 3 + k] = this.data[o + k];
      // the three nearest, without a list for each of so many places
      const i = n * 3, x = spot[n * 2], z = spot[n * 2 + 1]; let a = LAMP ** 2, b = a, c = a;
      for (let l = 0; l < lamps.length; l++) {
        const u = lamps[l].x - x, v = lamps[l].z - z, d = u * u + v * v; if (d >= c) continue;
        if (d < a) { c = b; b = a; a = d; lamp[i + 2] = lamp[i + 1]; lamp[i + 1] = lamp[i]; lamp[i] = l; } else if (d < b) { c = b; b = d; lamp[i + 2] = lamp[i + 1]; lamp[i + 1] = l; } else { c = d; lamp[i + 2] = l; }
      }
      const w = [a, b, c].map((d, k) => (lamp[i + k] < 0 ? 0 : 1 / (d ** 1.5 + 20))), all = w[0] + w[1] + w[2]; for (let k = 0; k < 3; k++) if (all) share[i + k] = w[k] / all;
    });
    return { x: x0, z: z0, at: Int32Array.from(at), full, lamp, share, spot: Float32Array.from(spot), lamps };
  }
  /** Adds light at a place of the picture, `o`, as a square of what it holds; a district that is dark keeps it for later. */
  pour(o: number, add: readonly number[]): void {
    for (let k = 0; k < 3; k++) this.data[o + k] = Math.min(255, Math.sqrt(this.data[o + k] ** 2 + add[k]));
    for (const { at, full } of this.dim.values()) { const n = at.indexOf(o); if (n >= 0) { for (let k = 0; k < 3; k++) full[n * 3 + k] = Math.min(255, Math.sqrt(full[n * 3 + k] ** 2 + add[k])); break; } }
    this.seen = -1; this.send();
  }
  /** Only the lamps that are on throw light; where none is near, it comes with the power. The picture holds the root of the light. */
  private wake({ at, full, lamp, share, spot, lamps }: Dim, b: Box | null = null) {
    for (const l of lamps) if (!b || (l.x > b.x0 && l.x < b.x1 && l.z > b.z0 && l.z < b.z1)) l.on = woken(life.at(l.x, l.z, 'strom'), l.luck);
    for (let n = 0; n < at.length; n++) {
      if (b && (spot[n * 2] < b.x0 - LAMP || spot[n * 2] > b.x1 + LAMP || spot[n * 2 + 1] < b.z0 - LAMP || spot[n * 2 + 1] > b.z1 + LAMP)) continue;
      const i = n * 3, power = lamp[i] < 0 ? life.at(spot[n * 2], spot[n * 2 + 1], 'strom') ** 1.5 : lamps[lamp[i]].on * share[i] + (lamp[i + 1] < 0 ? 0 : lamps[lamp[i + 1]].on * share[i + 1]) + (lamp[i + 2] < 0 ? 0 : lamps[lamp[i + 2]].on * share[i + 2]), root = Math.sqrt(power);
      for (let k = 0; k < 3; k++) this.data[at[n] + k] = Math.round(full[i + k] * root);
    }
  }
  private place(x: number, z: number): number { const wrap = (v: number) => { const c = Math.floor(v / CHUNK); return (((c % TILES) + TILES) % TILES) * GLOW + Math.round((v - c * CHUNK) / 2); }; return (wrap(z) * SIZE + wrap(x)) * 4; }
  /** Whether somebody could walk here on stone, and not on grass or water. */
  paved(x: number, z: number): boolean { return this.data[this.place(x, z) + 3] > 0; }
  /** The same as in the shader, for lights that follow somebody. */
  at(x: number, z: number, out: [number, number, number]): [number, number, number] {
    const o = this.place(x, z);
    for (let i = 0; i < 3; i++) { const v = this.data[o + i] / 255; out[i] = v * v * GLOW_MOST; }
    return out;
  }
  dispose() { this.texture.dispose(); }
}
