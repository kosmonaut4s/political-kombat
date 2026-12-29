import { type Color, DataTexture, LinearFilter, type Object3D, type PerspectiveCamera, RGBAFormat, type Texture } from 'three';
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
  q: QualityProfile;
  /** mirror image at the height of the ground below the player, null where there is none */
  reflection: PlanarReflection | null;
}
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
