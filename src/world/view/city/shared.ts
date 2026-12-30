import { type Color, type DataArrayTexture, DataTexture, LinearFilter, type Object3D, type PerspectiveCamera, RGBAFormat, type Texture, Vector3 } from 'three';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { PlanarReflection } from '@/game/rendering/PlanarReflection';
import type { QualityProfile } from '@/game/rendering/quality';
import { GLOW, GLOW_MOST, SURF } from '../../city/format';
import { CHUNK, type Chunk } from '../../core/chunk';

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
  dispose(): void;
}

/** 1 for whoever has asked for calm pictures: no lightning, no torn signals, nothing that rushes. Sky looks the setting up. */
export const uStill = { value: 0 };

/** The fine structure of the ground, which Streets makes: its first layer has clouds of four sizes. */
export const uFine = { value: null as DataArrayTexture | null };

const TILES = 8, SIZE = GLOW * TILES;
/** For a shader: the light of lamps and neon that falls on a place on the ground, x and z in metres. Needs the uniform `uGlow`. */
export const GLOW_GLSL = /* glsl */`
uniform sampler2D uGlow;
vec2 glowUv( vec2 p ) { vec2 c = floor( p / ${CHUNK}.0 ); return ( mod( c, ${TILES}.0 ) * ${GLOW}.0 + 0.5 + ( p - c * ${CHUNK}.0 ) / 2.0 ) / ${SIZE}.0; }
vec3 glowAt( vec2 p ) {
  vec3 g = texture2D( uGlow, glowUv( p ) ).rgb;
  return g * g * ${GLOW_MOST}.0;
}
/** 1 on stone and asphalt, 0 on grass and water */
float pavedAt( vec2 p ) { return texture2D( uGlow, glowUv( p ) ).a; }`;

/** The light on the ground of all pieces that are loaded, in one picture that repeats itself every two kilometres. */
export class GlowMap implements Layer {
  private readonly data = new Uint8Array(SIZE * SIZE * 4);
  readonly texture = new DataTexture(this.data, SIZE, SIZE, RGBAFormat);
  constructor() { this.texture.magFilter = this.texture.minFilter = LinearFilter; this.texture.needsUpdate = true; }

  add(c: Chunk) {
    const g = c.city?.a.glow, surf = c.city?.a.surf;
    if (!g || !surf) return;
    const ox = (((c.cx % TILES) + TILES) % TILES) * GLOW, oz = (((c.cz % TILES) + TILES) % TILES) * GLOW, n = GLOW * GLOW, per = (SURF - 1) / (GLOW - 1), all = SURF * SURF;
    for (let j = 0, k = 0; j < GLOW; j++) for (let i = 0, o = ((oz + j) * SIZE + ox) * 4; i < GLOW; i++, k++, o += 4) { this.data[o] = g[k]; this.data[o + 1] = g[n + k]; this.data[o + 2] = g[2 * n + k]; const at = (j * SURF + i) * per; this.data[o + 3] = surf[all + at] > 128 || surf[2 * all + at] > 128 ? 0 : 255; }
    this.texture.needsUpdate = true;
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
