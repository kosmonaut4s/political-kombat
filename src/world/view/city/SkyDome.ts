import { BackSide, type Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3, Vector4 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { NEON } from '../../city/format';
import { TONE_GLSL, uStill, uTone } from './shared';

/** The colours of the neon for a shader. */
export const NEON_GLSL = `const vec3 NEON[ ${NEON.length} ] = vec3[]( ${NEON.map((c) => `vec3( ${c.map((v) => v.toFixed(2)).join(', ')} )`).join(', ')} );`;

type C3 = readonly [number, number, number];
/** What the city throws up into the air: teal over the stations in the north, magenta over Potsdamer Platz, orange over the old centre. BASE is there in every direction. */
const BASE: C3 = [0.02, 0.0105, 0.084], TEAL: C3 = [0.012, 0.055, 0.13], ROSE: C3 = [0.135, 0.016, 0.145], EMBER: C3 = [0.16, 0.045, 0.065], SOUTH = [-0.35, 0.94] as const, EAST = [0.97, -0.24] as const, HAZY = 0.44;
const v3 = (c: C3) => `vec3( ${c.join(', ')} )`;

/** Colour of the haze in the direction x, z: the same as hazeAt() in the shaders. The fog of the scene takes it from where the camera looks. */
export function hazeOf(x: number, z: number, out: Color): Color {
  const l = Math.hypot(x, z) || 1, south = MathUtils.smoothstep((x * SOUTH[0] + z * SOUTH[1]) / l, -0.75, 0.6), east = 0.75 * MathUtils.smoothstep((x * EAST[0] + z * EAST[1]) / l, 0.45, 1), at = (i: number) => BASE[i] + HAZY * MathUtils.lerp(MathUtils.lerp(TEAL[i], ROSE[i], south), EMBER[i], east);
  return out.setRGB(at(0), at(1), at(2));
}

/** The sky without clouds, which is also what the silhouettes far away fade into. On the horizon and below it is the haze itself. */
/** How thick the haze is in the streets, how much of it is left high above them, and between which heights it gets thinner. */
export const HAZE = 0.0021, THIN = 0.3, CLEARS = [45, 240] as const;
export const SKY_GLSL = /* glsl */`
vec3 cityGlow( vec3 d ) {
  vec2 w = d.xz / max( length( d.xz ), 0.05 );
  return mix( mix( ${v3(TEAL)}, ${v3(ROSE)}, smoothstep( -0.75, 0.6, dot( w, vec2( ${SOUTH.join(', ')} ) ) ) ), ${v3(EMBER)}, 0.75 * smoothstep( 0.45, 1.0, dot( w, vec2( ${EAST.join(', ')} ) ) ) );
}
vec3 hazeAt( vec3 d ) { return ${v3(BASE)} + cityGlow( d ) * ${HAZY}; }
vec3 skyAt( vec3 d ) {
  float h = max( d.y, 0.0 );
  vec3 c = mix( vec3( 0.026, 0.013, 0.085 ), vec3( 0.0035, 0.006, 0.026 ), smoothstep( 0.0, 0.8, h ) ) + cityGlow( d ) * exp( - h * 5.5 );
  return mix( hazeAt( d ), c, smoothstep( 0.0, 0.085, h ) );
}
/** What the air makes of a thing behind the border: its own colour, and how much of the thing is left. Close to the ground that is the haze of the streets, further up it is thinner and takes on the colour of the sky behind. */
vec4 veil( vec3 to, float d, float y ) {
  float air = d * ${HAZE} * mix( 1.0, ${THIN}, smoothstep( ${CLEARS[0]}.0, ${CLEARS[1]}.0, cameraPosition.y ) ), thick = exp( - air * air );
  return vec4( mix( hazeAt( to ), skyAt( to ), smoothstep( 300.0, 2600.0, d ) * 0.7 * smoothstep( 0.0, 60.0, y ) ), mix( thick, max( thick, exp( - d * 0.00085 ) ), smoothstep( 12.0, 110.0, y ) ) );
}`;

/** Where the moon stands; its light comes from there as well. */
const MOON = new Vector3(-0.78, 0.36, 0.42).normalize();

/** Four layers of plain noise that repeat themselves every 128 steps. */
export function noise(): DataTexture {
  const n = 128, rng = new Rng(3), t = new DataTexture(Uint8Array.from({ length: n * n * 4 }, () => rng.int(256)), n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Seconds in which there is one flash far away, and how long after the start of them it comes at most. */
const STORM = 23, LATE = 15;

/**
 * The night above the haze: a ceiling of torn clouds that the city lights from below, a thin veil high above it, a few stars and a moon that is
 * larger than it should be. Now and then a thunderstorm far away lights up a part of the clouds from inside: slowly enough for everybody's eyes.
 */
export function dome(d: Disposer, { uTime, uCalm }: { uTime: { value: number }; uCalm: { value: number } }): { mesh: Mesh; octaves: { value: number }; update(time: number): void } {
  const octaves = { value: 5 }, bolt = new Vector4(), side = new Vector3(0, 1, 0).cross(MOON).normalize(), mesh = new Mesh(d.add(new SphereGeometry(1, 24, 12)), d.add(new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, uniforms: { uTime, uCalm, uTone, uBolt: { value: bolt }, uOct: octaves, uNoise: { value: d.add(noise()) }, uMoon: { value: MOON }, uSide: { value: side } },
    // no matter how the mirror bends its near plane, the sky is never cut off
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4( mat3( modelViewMatrix ) * position, 1.0 ); gl_Position.z = 0.0; }',
    fragmentShader: /* glsl */`${SKY_GLSL}
varying vec3 vDir; uniform sampler2D uNoise; uniform float uTime, uCalm; uniform int uOct; uniform vec3 uMoon, uSide; uniform vec4 uBolt; ${TONE_GLSL}
vec4 tap( vec2 p ) { vec2 i = floor( p ), f = p - i; return texture2D( uNoise, ( i + f * f * ( 3.0 - 2.0 * f ) + 0.5 ) / 128.0 ); }
float hash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
/** thickness of the clouds; every octave is turned and moves a little faster than the one before it */
float deck( vec2 q, int most ) {
  float n = 0.0, a = 0.5;
  for ( int i = 0; i < most; i ++ ) { n += a * tap( q ).r; q = mat2( 1.62, 1.18, -1.18, 1.62 ) * q + 7.3 + uTime * 0.004; a *= 0.5; }
  return n * 0.97 / ( 1.0 - 2.0 * a );
}
void main() {
  vec3 d = normalize( vDir ), c = skyAt( d );
  float h = d.y;
  if ( h > 0.0 ) {
    float up = smoothstep( 0.015, 0.16, h ), show = 1.0 - uCalm; vec2 w = d.xz / max( length( d.xz ), 0.05 );
    // stars and moon stand behind everything
    vec3 g = d * 70.0, cell = floor( g ); float s = hash( cell );
    if ( s > 0.985 ) {
      vec3 at = normalize( cell + 0.3 + 0.4 * vec3( hash( cell + 7.0 ), hash( cell + 13.0 ), hash( cell + 29.0 ) ) ) - d;
      c += vec3( 0.75, 0.82, 1.0 ) * exp( - dot( at, at ) * 6e5 ) * ( 0.12 + pow( max( 0.0, ( s - 0.985 ) * 66.0 ), 4.0 ) ) * ( 0.75 + 0.25 * sin( uTime * ( 1.0 + s ) + s * 900.0 ) ) * smoothstep( 0.1, 0.55, h );
    }
    vec2 m = vec2( dot( d, uSide ), dot( d, cross( uMoon, uSide ) ) ); float r = length( d - uMoon );
    // seas and craters: the pattern is bent by another one, so that no squares show
    vec2 bent = m * 34.0 + ( tap( m * 27.0 + 3.0 ).ga - 0.5 ) * 1.7;
    float sea = tap( bent + 11.4 ).r * 0.55 + tap( bent.yx * 2.7 + 50.3 ).g * 0.28 + tap( bent * 7.1 + 9.0 ).b * 0.17;
    vec3 face = vec3( 0.8, 0.8, 1.0 ) * ( 0.5 + 0.55 * smoothstep( 0.34, 0.62, sea ) ) * ( 1.0 - 0.4 * smoothstep( 0.025, 0.055, r ) );
    float disc = 1.0 - smoothstep( 0.0535, 0.0555, r );
    c = mix( c, face, disc * 0.96 ) + vec3( 0.3, 0.26, 0.62 ) * ( 0.32 * exp( - r * 13.0 ) + 0.08 * exp( - r * 3.0 ) ) * ( 1.0 - disc );
    // a flat ceiling, slightly curved so that the clouds do not run together on the horizon
    vec2 flat_ = d.xz / ( h + 0.16 ), wind = vec2( uTime * 0.007, uTime * 0.003 );
    // drawn out by the wind high above
    if ( uOct > 3 ) {
      vec2 v = mat2( 0.8, 0.6, -0.6, 0.8 ) * ( d.xz / ( h + 0.34 ) ) * vec2( 1.1, 4.2 ) + wind * 0.5;
      c += mix( vec3( 0.012, 0.05, 0.1 ), vec3( 0.075, 0.018, 0.115 ), tap( v * 0.21 + 60.0 ).g ) * smoothstep( 0.42, 0.85, tap( v ).b * 0.6 + tap( v * 2.7 + 3.1 ).a * 0.4 ) * up * ( 1.0 - 0.8 * disc );
    }
    vec2 p = flat_ * 1.05 + wind; vec4 far = tap( p * 0.42 + 31.0 );
    p += ( tap( p * 0.8 + 9.0 ).gb - 0.5 ) * 1.3;
    float n = deck( p, uOct ), away = deck( p + w * 0.16, min( uOct, 3 ) ), body = n * 0.76 + far.a * 0.34, cover = smoothstep( 0.42, 0.66, body ), thick = smoothstep( 0.5, 0.84, body );
    // which side of a lump faces the glow on the horizon
    float facing = clamp( 0.5 + ( n - away ) * 3.2, 0.0, 1.0 );
    vec3 lit = mix( vec3( 0.3, 0.022, 0.27 ), vec3( 0.016, 0.17, 0.29 ), smoothstep( 0.36, 0.64, far.g - 0.25 * dot( w, vec2( -0.35, 0.94 ) ) ) );
    lit = mix( lit, vec3( 0.46, 0.13, 0.05 ), smoothstep( 0.58, 0.8, far.b + 0.12 * dot( w, vec2( 0.97, -0.24 ) ) ) );
    lit = toned( lit, 0.82 );
    float glow = 0.22 + 0.95 * exp( - h * 2.1 );
    vec3 cloud = vec3( 0.012, 0.008, 0.034 ) + lit * glow * ( 0.12 + 1.15 * facing * facing ) * ( 1.0 - 0.5 * thick ) + vec3( 0.42, 0.38, 0.72 ) * exp( - r * 6.0 ) * ( 1.15 - thick ) * ( 0.5 + facing );
    // a storm behind them: what is thin lights up, what is thick stays as a shape before it
    float sheet = uBolt.w * show * exp( - 7.0 * ( 1.0 - dot( d, uBolt.xyz ) ) );
    cloud += vec3( 0.42, 0.36, 1.0 ) * sheet * ( 1.25 - thick ) * ( 0.35 + facing );
    c = mix( c + vec3( 0.12, 0.1, 0.34 ) * sheet, cloud, cover * up * ( 1.0 - 0.3 * disc ) );
    // faint columns of light over places that nobody has to name
    float o = atan( d.x, d.z ) * 3.501409, id = floor( o ), k = hash( vec3( mod( id, 22.0 ), 3.0, 8.0 ) );
    if ( k > 0.7 ) {
      o = ( o - id - 0.5 - ( k - 0.85 ) * 2.4 ) / ( 0.018 + 0.05 * h );
      c += mix( vec3( 0.2, 0.03, 0.3 ), vec3( 0.02, 0.18, 0.3 ), step( 0.85, k ) ) * exp( - o * o ) * smoothstep( 0.0, 0.07, h ) * exp( - h * 5.0 ) * ( 0.75 + 0.25 * sin( uTime * 0.3 + k * 60.0 ) ) * 0.6 * show;
    }
  }
  gl_FragColor = vec4( c, 1.0 );
}`,
  })));
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  /** One swell of light: quick to come, slow to go. */
  const swell = (t: number) => (t > 0 ? (1 - Math.exp(-t * 9)) * Math.exp(-t * 2.6) * 1.9 : 0);
  return {
    mesh, octaves,
    update(time) {
      const n = Math.floor(time / STORM), own = (n * 0.754877) % 1, t = time - n * STORM - own * LATE, turn = n * 2.4;
      bolt.set(Math.sin(turn) * 0.95, 0.3, Math.cos(turn) * 0.95, (1 - uStill.value) * (swell(t) + 0.6 * swell(t - 0.75)) * (0.55 + 0.45 * own));
    },
  };
}
