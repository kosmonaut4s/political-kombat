import { AdditiveBlending, Color, Float32BufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { type Shared, uStill } from './shared';
import { CLEAR_GLSL, DICE_GLSL } from './ShowBear';
import { noise } from './SkyDome';

/** The kinds of shells, by the numbers the shader knows them by. */
export const SHELL = { peony: 0, willow: 1, ring: 2, crown: 3, palm: 4 } as const;
export type ShellKind = keyof typeof SHELL;
/** How fast the air brakes the stars of a kind, how fast they sink in the end (metres a second), and the seconds of their trail and of their life. */
export const FLIGHT: Readonly<Record<ShellKind, readonly [number, number, number, number]>> = {
  peony: [1.9, 5, 0.5, 2.8], willow: [1.15, 13, 2.7, 6.4], ring: [1.9, 4.5, 0.36, 2.8], crown: [1.7, 5, 0.6, 3.3], palm: [0.95, 11, 1.35, 3.9],
};
/** How many shells can be in the air, and how many numbers describe one: place, seconds since the burst | where it starts from, seconds it rises | first colour, kind | second colour, size | flight | chance, axis of the ring. */
export const SHELLS = 14, SLOT = 24, PUFFS = 36;
/** Seconds in which smoke drifts away. */
export const DRIFT = 17;
export const STARS: Readonly<Record<QualityId, number>> = { LOW: 96, MEDIUM: 180, HIGH: 310, ULTRA: 400 };
const PIECES = 7;

/** Light of the two brightest bursts, for whoever wants to be lit by them: place and strength (0 to about 1), and colour. */
export const uBurst = { value: [new Vector4(), new Vector4()] }, uBurstColor = { value: [new Color(0), new Color(0)] };

const STARS_V = /* glsl */`
uniform vec4 uShell[ ${(SHELLS * SLOT) / 4} ]; uniform float uStars, uGlare, uTime, uStill;
varying vec2 vAt, vWhen; varying vec3 vC; flat varying vec2 vPart; ${DICE_GLSL} ${CLEAR_GLSL}
// what the way of this star follows from
vec3 gFrom, gTo, gOwn, gDrop; float gReach, gBrake, gSink, gSplit, gSmall, gRise, gAge; int gWay;
vec3 climb( float t ) { float k = 1.0 - clamp( t / gRise, 0.0, 1.0 ); return vec3( gFrom.x * k, gFrom.y * k * k, gFrom.z * k ) + vec3( sin( t * 9.0 ), 0.0, cos( t * 9.0 ) ) * 0.7 * k; }
/** Where it was some seconds ago, seen from the middle of the burst. */
vec3 past( float back ) {
  float t = max( gAge - back, 0.0 );
  if ( gWay == 0 ) return climb( t );
  if ( gWay == 1 ) return gDrop + gTo * 2.6 * ( 1.0 - exp( - 3.0 * t ) ) - vec3( 0.0, 3.4 * t * t, 0.0 );
  float e = 1.0 - exp( - gBrake * t ); vec3 p = gTo * gReach * e - vec3( 0.0, gSink * ( t - e / gBrake ), 0.0 ) + vec3( 0.5, 0.0, 0.3 ) * t * t * 0.5;
  return t > gSplit ? p + gOwn * gSmall * ( 1.0 - exp( - 4.5 * ( t - gSplit ) ) ) : p;
}
void main() {
  int all = int( uStars ), shell = gl_InstanceID / all, o = shell * ${SLOT / 4}; float id = float( gl_InstanceID - shell * all );
  vec4 place = uShell[ o ], from = uShell[ o + 1 ], one = uShell[ o + 2 ], two = uShell[ o + 3 ], air = uShell[ o + 4 ], own = uShell[ o + 5 ];
  gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vAt = position.xy; vWhen = vec2( 0.0 ); vC = vec3( 0.0 ); vPart = vec2( position.z, 0.0 );
  float since = place.w, kind = one.w, size = two.w, a = dice( id + own.x ), b = dice( id * 1.37 + own.x + 11.0 ), c = dice( id * 0.71 + own.x + 23.0 ), wide = 0.62, power = 1.0, trail, tail = 0.5; vec3 hue = one.rgb, ash;
  if ( since > air.w ) return;
  vec3 wild = normalize( vec3( a, b, c ) - 0.4999 ); gFrom = from.xyz; gRise = from.w; gSplit = 1e3;
  if ( since < 0.0 ) {
    // it rises on a thin tail that throws sparks; just before the burst it is dark
    float up = since + gRise; ash = hue = vec3( 1.0, 0.62, 0.26 );
    if ( id < 0.5 ) { gWay = 0; gAge = up; trail = kind > 3.5 ? 1.0 : 0.6; power = 1.5 * smoothstep( 0.12, 0.42, - since ); tail = 0.9; wide = 0.8; vPart.y = 0.6; }
    else {
      float born = a * ( gRise - 0.38 ), dies = 0.35 + 0.75 * b; gWay = 1; gAge = up - born; if ( gAge < 0.0 || gAge > dies || id > 130.0 ) return;
      gDrop = climb( born ); gTo = wild; trail = 0.1; power = 0.85 * ( 1.0 - gAge / dies ) * ( 0.5 + b ); wide = 0.3;
    }
  } else if ( id < 0.5 ) {
    // one of the stars stands for the light in the haze
    float spike = ( 1.0 - uStill ) * exp( - since * 11.0 ), glow = uStill > 0.5 ? 0.35 * ( 1.0 - exp( - since * 0.9 ) ) * exp( - since * 0.4 ) : exp( - since * 1.7 );
    vec4 p = projectionMatrix * modelViewMatrix * vec4( place.xyz - vec3( 0.0, air.y * since * 0.4, 0.0 ), 1.0 ); if ( position.z < 0.5 || p.w < 1.0 ) return;
    p.xy += position.xy * vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] ) * size * uGlare; gl_Position = p;
    vPart.x = 2.0; vC = ( mix( one.rgb, two.rgb, 0.3 ) * glow * 0.2 + vec3( 1.0, 0.9, 0.78 ) * spike * 0.5 ) * clearAt( p.w ); return;
  } else {
    float k = ( id - 0.5 ) / ( uStars - 1.0 ), turn = id * 2.39996, h = 1.0 - 2.0 * k, last = air.w * ( 0.74 + 0.26 * a ); gWay = 2; gAge = since; gBrake = air.x; gSink = air.y * ( 0.8 + 0.4 * b ); trail = air.z;
    // a ball without gaps; each star is a little faster or slower than the others
    gTo = vec3( cos( turn ) * sqrt( max( 0.0, 1.0 - h * h ) ), h, sin( turn ) * sqrt( max( 0.0, 1.0 - h * h ) ) ); gReach = size * ( 0.93 + 0.12 * b ); ash = hue;
    if ( kind < 0.5 ) { if ( c < 0.3 ) { gReach *= 0.5; hue = ash = two.rgb; } }
    else if ( kind < 1.5 ) { gTo = normalize( gTo + vec3( 0.0, 0.35, 0.0 ) ); gReach *= 0.72 + 0.4 * c; ash = vec3( 1.0, 0.4, 0.075 ); tail = 1.0; vPart.y = 0.8; power = position.z > 0.5 ? 0.42 : 0.62; }
    else if ( kind < 2.5 ) {
      if ( k > 0.66 ) { gTo = wild; gReach *= 0.42; hue = ash = two.rgb; }
      else { vec3 s = normalize( cross( own.yzw, vec3( 0.0, 1.0, 0.001 ) ) ), t = cross( own.yzw, s ); float w = k * 6.2832 / 0.66; gTo = s * cos( w ) + t * sin( w ); gReach = size * ( 1.05 + 0.03 * b ); }
    } else if ( kind < 3.5 ) {
      // six fly as one until they burst for the second time
      float g = floor( id / 6.0 ), n = floor( uStars / 6.0 ), y = 0.12 + 0.86 * ( g + 0.5 ) / n, w = g * 2.39996; gTo = vec3( cos( w ) * sqrt( max( 0.0, 1.0 - y * y ) ), y, sin( w ) * sqrt( max( 0.0, 1.0 - y * y ) ) );
      gReach = size * ( 0.95 + 0.1 * dice( g + own.x ) ); gSink = air.y; gSplit = 1.25 + 0.3 * dice( g * 1.7 + own.x ); gOwn = wild; gSmall = size * 0.27; last = air.w * ( 0.8 + 0.2 * a );
      if ( since < gSplit ) { if ( mod( id, 6.0 ) > 0.5 ) return; wide = 0.8; power = 1.3; }
      else { float k2 = since - gSplit; trail = min( k2, 0.16 ); hue = ash = mix( vec3( 1.0, 0.86, 0.6 ), two.rgb, smoothstep( 0.15, 0.7, k2 ) ); power = 1.5 * step( 0.42, dice( id + floor( uTime * 15.0 ) * 3.7 ) ) + 1.6 * exp( - k2 * 9.0 ); wide = 0.5; }
    } else {
      // a few thick leaves, each of a handful of stars that follow each other
      float leaf = mod( id, 13.0 ), w = leaf * 0.48332 + own.x, y = 0.3 + 0.62 * dice( leaf + own.x * 3.0 ); gTo = normalize( vec3( cos( w ) * sqrt( max( 0.0, 1.0 - y * y ) ), y, sin( w ) * sqrt( max( 0.0, 1.0 - y * y ) ) ) + wild * 0.045 );
      gReach = size * ( 1.35 - 0.6 * a * a ); gSink = air.y; ash = vec3( 1.0, 0.44, 0.1 ); hue = two.rgb; tail = 0.55; vPart.y = 0.55; wide = 0.75;
    }
    float age = since / last, late = smoothstep( 0.5, 0.85, age ); if ( age > 1.0 ) return;
    // all start from one point, where together they would be a white ball; hot at first, in the end each flickers and goes out
    hue = mix( hue, vec3( 1.3, 1.2, 1.05 ), exp( - since * 6.0 ) ); power *= ( 0.16 + 0.84 * smoothstep( 0.0, 0.22, since ) ) * ( 1.0 + 1.9 * exp( - since * 2.6 ) * ( 1.0 - uStill ) ) * ( 1.0 - smoothstep( 0.62, 1.0, age ) );
    power *= mix( 1.0, 1.9 * step( 0.5, dice( id * 1.9 + floor( uTime * 11.0 + a * 5.0 ) ) ), late * ( 1.0 - uStill ) * ( kind > 0.5 && kind < 1.5 ? 0.35 : 0.8 ) );
  }
  float back = position.z > 0.5 ? 0.0 : position.x * trail; vec4 p = projectionMatrix * modelViewMatrix * vec4( place.xyz + past( back ), 1.0 );
  if ( p.w < 1.0 ) return;
  float high = projectionMatrix[ 1 ][ 1 ], ratio = high / projectionMatrix[ 0 ][ 0 ], real = wide * clamp( size / 52.0, 0.42, 1.2 ) * high / p.w; vec2 off;
  if ( position.z > 0.5 ) { float r = max( real * 3.2, 0.0088 ); off = position.xy * r; vC = hue * power * 2.5 * min( 1.0, 0.35 + real * 3.2 / r ); }
  else {
    vec4 q = projectionMatrix * modelViewMatrix * vec4( place.xyz + past( back - 0.02 ), 1.0 ), s = projectionMatrix * modelViewMatrix * vec4( place.xyz + past( back + 0.02 ), 1.0 );
    vec2 way = ( q.xy / max( q.w, 0.1 ) - s.xy / max( s.w, 0.1 ) ) * vec2( ratio, 1.0 ); float l = length( way ), r = max( real, 0.0031 ) * ( 1.0 - 0.55 * position.x ); way = l > 1e-6 ? way / l : vec2( 1.0, 0.0 );
    off = vec2( - way.y, way.x ) * position.y * r; vWhen = vec2( gAge - back, id * 3.1 + own.x );
    float cool = 1.0 - position.x; vC = mix( ash, hue, cool * cool * cool ) * power * tail * 1.7 * cool * sqrt( cool ) * min( 1.0, 0.4 + real / r );
  }
  vC *= clearAt( p.w ); p.xy += off / vec2( ratio, 1.0 ) * p.w; gl_Position = p;
}`;
const STARS_F = /* glsl */`varying vec2 vAt, vWhen; varying vec3 vC; flat varying vec2 vPart; uniform float uTime, uStill; ${DICE_GLSL}
void main() {
  float l, r = dot( vAt, vAt );
  // glowing crumbs in a trail stay where they were left
  if ( vPart.x < 0.5 ) { float crumb = dice( floor( vWhen.x * 26.0 ) + vWhen.y ); l = exp( - vAt.y * vAt.y * 3.2 ) * mix( 1.0, 3.4 * crumb * crumb * mix( 0.6 + 0.4 * sin( uTime * 19.0 + crumb * 90.0 ), 0.8, uStill ), vPart.y ); }
  else if ( vPart.x < 1.5 ) l = max( 0.0, 0.34 * exp( - r * 5.0 ) + 2.1 * exp( - r * 34.0 ) - 0.003 );
  else l = max( 0.0, 1.0 - r ) * ( 0.42 * exp( - r * 3.2 ) + 1.5 * exp( - r * 26.0 ) );
  gl_FragColor = vec4( vC * l, 1.0 );
}`;

/** All stars of all shells, moved by the graphics chip from the few numbers that describe a shell. A star is a point of light and a ribbon through where it has been. */
export function stars(d: Disposer, { uniforms: { uTime } }: Shared) {
  const g = d.add(new InstancedBufferGeometry()), at: number[] = [-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], index = [0, 1, 2, 0, 2, 3];
  for (let i = 0; i <= PIECES; i++) { at.push(i / PIECES, -1, 0, i / PIECES, 1, 0); if (i) { const v = 2 + i * 2; index.push(v, v + 1, v + 3, v, v + 3, v + 2); } }
  g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setIndex(index); g.instanceCount = 0;
  const shells = { value: new Float32Array(SHELLS * SLOT) }, count = { value: STARS.HIGH }, glare = { value: 1 };
  const mesh = new Mesh(g, d.add(new ShaderMaterial({ uniforms: { uTime, uStill, uShell: shells, uStars: count, uGlare: glare }, vertexShader: STARS_V, fragmentShader: STARS_F, transparent: true, depthWrite: false, blending: AdditiveBlending })));
  mesh.frustumCulled = false; mesh.renderOrder = 17;
  return { mesh, shells: shells.value, count, glare };
}

/** Soft smoke that the bursts leave behind and that lights up with every other one. */
export function smoke(d: Disposer, { uniforms: { uHaze } }: Shared) {
  const g = d.add(new InstancedBufferGeometry()), quad = new PlaneGeometry(2, 2), puffs = { value: new Float32Array(PUFFS * 4).fill(-999) }, now = { value: 0 };
  g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  const mesh = new Mesh(g, d.add(new ShaderMaterial({
    uniforms: { uHaze, uBurst, uBurstColor, uPuff: puffs, uNow: now, uNoise: { value: d.add(noise()) } }, transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: /* glsl */`uniform vec4 uPuff[ ${PUFFS} ], uBurst[ 2 ]; uniform vec3 uBurstColor[ 2 ], uHaze; uniform float uNow; varying vec2 vAt; varying vec3 vC; varying float vThick; flat varying float vOwn; ${CLEAR_GLSL}
void main() {
  vec4 s = uPuff[ gl_InstanceID ]; float age = uNow - s.w, k = age / ${DRIFT.toFixed(1)}; gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vAt = position.xy; vC = vec3( 0.0 ); vThick = 0.0; vOwn = float( gl_InstanceID );
  if ( k < 0.0 || k > 1.0 ) return;
  vec4 v = modelViewMatrix * vec4( s.xyz + vec3( 3.1, - 0.7, 1.9 ) * age, 1.0 ); v.xy += position.xy * ( 19.0 + 34.0 * ( 1.0 - exp( - age * 0.3 ) ) );
  vC = uHaze * 1.4; for ( int i = 0; i < 2; i ++ ) { vec3 to = ( modelViewMatrix * vec4( uBurst[ i ].xyz, 1.0 ) ).xyz - v.xyz; vC += uBurstColor[ i ] * uBurst[ i ].w * 1.7 / ( 1.0 + dot( to, to ) / 1700.0 ); }
  vThick = smoothstep( 0.0, 0.07, k ) * ( 1.0 - smoothstep( 0.3, 1.0, k ) ) * 0.72 * clearAt( - v.z ); gl_Position = projectionMatrix * v;
}`,
    fragmentShader: /* glsl */`uniform sampler2D uNoise; uniform float uNow; varying vec2 vAt; varying vec3 vC; varying float vThick; flat varying float vOwn;
float tap( vec2 p ) { vec2 i = floor( p ), f = p - i; return texture2D( uNoise, ( i + f * f * ( 3.0 - 2.0 * f ) + 0.5 ) / 128.0 ).r; }
void main() {
  vec2 p = vAt * 1.7 + vOwn * 7.31 + uNow * 0.03; float n = tap( p ) * 0.55 + tap( p * 2.3 + 3.7 ) * 0.29 + tap( p * 5.1 + 9.2 ) * 0.16, r = max( 0.0, 1.0 - dot( vAt, vAt ) ), a = vThick * r * r * smoothstep( 0.2, 0.75, n + r * 0.2 );
  gl_FragColor = vec4( vC * a * ( 0.55 + n ), a );
}`,
  })));
  mesh.frustumCulled = false; mesh.renderOrder = 14; g.instanceCount = 0;
  return { mesh, puffs: puffs.value, now };
}
