import { BackSide, type Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { NEON } from '../../city/format';

/** The colours of the neon for a shader. */
export const NEON_GLSL = `const vec3 NEON[ ${NEON.length} ] = vec3[]( ${NEON.map((c) => `vec3( ${c.map((v) => v.toFixed(2)).join(', ')} )`).join(', ')} );`;

/** The sky without clouds, which is also what the silhouettes far away fade into. On the horizon and below it is the haze itself. */
export const SKY_GLSL = /* glsl */`
uniform vec3 uHaze;
vec3 skyAt( vec3 d ) {
  float h = max( d.y, 0.0 ); vec2 w = d.xz / max( length( d.xz ), 0.05 );
  // magenta over Potsdamer Platz, orange over the old centre, teal over the stations in the north
  vec3 glow = mix( vec3( 0.012, 0.055, 0.13 ), vec3( 0.135, 0.016, 0.145 ), smoothstep( -0.75, 0.6, dot( w, vec2( -0.35, 0.94 ) ) ) );
  glow = mix( glow, vec3( 0.16, 0.045, 0.065 ), 0.75 * smoothstep( 0.45, 1.0, dot( w, vec2( 0.97, -0.24 ) ) ) );
  vec3 c = mix( vec3( 0.026, 0.013, 0.085 ), vec3( 0.0035, 0.006, 0.026 ), smoothstep( 0.0, 0.8, h ) ) + glow * exp( - h * 5.5 );
  return mix( uHaze, c, smoothstep( 0.0, 0.085, h ) );
}
/** What the air makes of a thing behind the border: its own colour, and how much of the thing is left. Close to the ground that is the haze of the streets, further up it is thinner and takes on the colour of the sky behind. */
vec4 veil( vec3 to, float d, float y ) {
  float thick = exp( - d * d * 4.41e-6 );
  return vec4( mix( uHaze, skyAt( to ), smoothstep( 300.0, 2600.0, d ) * 0.7 * smoothstep( 0.0, 60.0, y ) ), mix( thick, max( thick, exp( - d * 0.00085 ) ), smoothstep( 12.0, 110.0, y ) ) );
}`;

/** Where the moon stands; its light comes from there as well. */
const MOON = new Vector3(-0.78, 0.36, 0.42).normalize();

function noise(): DataTexture {
  const n = 128, rng = new Rng(3), t = new DataTexture(Uint8Array.from({ length: n * n * 4 }, () => rng.int(256)), n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** The night above the haze: clouds that are lit by the city, a few stars and a moon that is larger than it should be. */
export function dome(d: Disposer, uTime: { value: number }, uHaze: { value: Color }): { mesh: Mesh; octaves: { value: number } } {
  const octaves = { value: 5 }, side = new Vector3(0, 1, 0).cross(MOON).normalize(), mesh = new Mesh(d.add(new SphereGeometry(1, 24, 12)), d.add(new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, uniforms: { uTime, uHaze, uOct: octaves, uNoise: { value: d.add(noise()) }, uMoon: { value: MOON }, uSide: { value: side } },
    // no matter how the mirror bends its near plane, the sky is never cut off
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4( mat3( modelViewMatrix ) * position, 1.0 ); gl_Position.z = 0.0; }',
    fragmentShader: /* glsl */`${SKY_GLSL}
varying vec3 vDir; uniform sampler2D uNoise; uniform float uTime; uniform int uOct; uniform vec3 uMoon, uSide;
vec4 tap( vec2 p ) { vec2 i = floor( p ), f = p - i; return texture2D( uNoise, ( i + f * f * ( 3.0 - 2.0 * f ) + 0.5 ) / 128.0 ); }
float hash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
void main() {
  vec3 d = normalize( vDir ), c = skyAt( d );
  float h = d.y;
  if ( h > 0.0 ) {
    float up = smoothstep( 0.02, 0.2, h );
    // clouds on a flat ceiling, slightly curved so that they do not run together on the horizon
    vec2 p = d.xz / ( h + 0.16 ) * 1.25 + vec2( uTime * 0.006, uTime * 0.0025 ), q = p;
    float n = 0.0, a = 0.5;
    for ( int i = 0; i < uOct; i ++ ) { n += a * tap( q ).r; q = mat2( 1.62, 1.18, -1.18, 1.62 ) * q + 7.3; a *= 0.5; }
    n *= 0.97 / ( 1.0 - 2.0 * a );
    vec4 far = tap( p * 0.55 + 31.0 );
    float cover = smoothstep( 0.4, 0.78, n * 0.8 + far.a * 0.26 ), belly = smoothstep( 0.3, 0.8, n );
    vec3 lit = mix( vec3( 0.115, 0.014, 0.155 ), vec3( 0.013, 0.08, 0.14 ), smoothstep( 0.4, 0.66, far.g ) );
    lit = mix( lit, vec3( 0.2, 0.06, 0.04 ), smoothstep( 0.6, 0.85, far.b ) );
    // stars and moon stand behind them
    vec3 g = d * 70.0, cell = floor( g ); float s = hash( cell );
    if ( s > 0.985 ) {
      vec3 at = normalize( cell + 0.3 + 0.4 * vec3( hash( cell + 7.0 ), hash( cell + 13.0 ), hash( cell + 29.0 ) ) ) - d;
      c += vec3( 0.75, 0.82, 1.0 ) * exp( - dot( at, at ) * 6e5 ) * ( 0.12 + pow( ( s - 0.985 ) * 66.0, 4.0 ) ) * ( 0.75 + 0.25 * sin( uTime * ( 1.0 + s ) + s * 900.0 ) ) * smoothstep( 0.1, 0.55, h );
    }
    vec2 m = vec2( dot( d, uSide ), dot( d, cross( uMoon, uSide ) ) ); float r = length( d - uMoon );
    // seas and craters: the pattern is bent by another one, so that no squares show
    vec2 bent = m * 34.0 + ( tap( m * 27.0 + 3.0 ).ga - 0.5 ) * 1.7;
    float sea = tap( bent + 11.4 ).r * 0.55 + tap( bent.yx * 2.7 + 50.3 ).g * 0.28 + tap( bent * 7.1 + 9.0 ).b * 0.17;
    vec3 face = vec3( 0.8, 0.8, 1.0 ) * ( 0.5 + 0.55 * smoothstep( 0.34, 0.62, sea ) ) * ( 1.0 - 0.4 * smoothstep( 0.025, 0.055, r ) );
    float disc = 1.0 - smoothstep( 0.0535, 0.0555, r );
    c = mix( c, face, disc * 0.96 ) + vec3( 0.3, 0.26, 0.62 ) * ( 0.32 * exp( - r * 13.0 ) + 0.08 * exp( - r * 3.0 ) ) * ( 1.0 - disc );
    c = mix( c, lit * ( 0.3 + 1.0 * belly ) * ( 0.45 + 0.85 * exp( - h * 2.2 ) ) + vec3( 0.25, 0.22, 0.42 ) * exp( - r * 7.0 ) * ( 1.1 - belly ), cover * up * ( 1.0 - 0.3 * disc ) );
    // faint columns of light over places that nobody has to name
    float w = atan( d.x, d.z ) * 3.501409, id = floor( w ), k = hash( vec3( mod( id, 22.0 ), 3.0, 8.0 ) );
    if ( k > 0.7 ) {
      float o = ( w - id - 0.5 - ( k - 0.85 ) * 2.4 ) / ( 0.018 + 0.05 * h );
      c += mix( vec3( 0.2, 0.03, 0.3 ), vec3( 0.02, 0.18, 0.3 ), step( 0.85, k ) ) * exp( - o * o ) * smoothstep( 0.0, 0.07, h ) * exp( - h * 5.0 ) * ( 0.75 + 0.25 * sin( uTime * 0.3 + k * 60.0 ) ) * 0.6;
    }
  }
  gl_FragColor = vec4( c, 1.0 );
}`,
  })));
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  return { mesh, octaves };
}
