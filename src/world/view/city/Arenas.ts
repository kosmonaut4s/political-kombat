import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, type Material, Mesh, ShaderMaterial, type Texture, Vector3, Vector4 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { type ArenaPlace, ARENAS } from '../../city/arenas';
import type { Chunk } from '../../core/chunk';
import { Ground } from '../../core/Ground';
import { signal } from '../../fight/arenaRules';
import { arenaArt } from './ArenaArt';
import { HUES, shapesOf } from './ArenaShapes';
import { copies, fog, SOLID_FRAGMENT, SOLID_VERTEX } from './LifeShape';
import { type Frame, type Layer, type Shared, unseen, uStill } from './shared';

/** Metres up to which an arena is drawn. There are hundreds between two of them, so one at a time is enough. */
const FAR: Readonly<Record<QualityId, number>> = { LOW: 120, MEDIUM: 150, HIGH: 190, ULTRA: 220 };
/** Half the size of the floor, and how fine it follows the ground. */
const WIDE = 8.6, FRONT = 5.2, BACK = 3.4, FINE = [26, 13] as const;

/** `K` and `M` of ArenaShapes.ts. uSig: where, how strong, how high, and the frames of the fight. */
const PLACE = /* glsl */`
attribute vec3 aHub; uniform vec4 uSig; uniform float uStill, uBusy, uWind; varying float vFade;
#define IS( n ) ( abs( aWhat.y - n ) < 0.5 )
mat2 round2( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, s, - s, c ); }
void moved( inout vec3 p, inout vec3 n ) {
  vFade = 1.0;
  if ( IS( 1.0 ) ) { mat2 r = round2( - uWind * 0.35 - aHub.x ); p.xy = r * ( p.xy - aHub.xy ) + aHub.xy; n.xy = r * n.xy; }
  else if ( IS( 2.0 ) ) p.y += sin( uTime * 0.7 + aHub.x * 1.9 ) * 0.2;
  else if ( IS( 3.0 ) ) { p.x += uSig.x; p.y += max( uSig.z, 0.0 ); if ( uSig.z < 0.0 ) p = vec3( 0.0, - 9.0, 0.0 ); }
  else if ( IS( 4.0 ) ) p.xy = round2( - 6.2832 * fract( uSig.w / 2400.0 ) ) * ( p.xy - aHub.xy ) + aHub.xy;
  else if ( IS( 5.0 ) ) p.x += uSig.x * ( 1.0 - p.y / 7.5 );
  else if ( IS( 6.0 ) ) p.x += uSig.x;
  else if ( IS( 7.0 ) ) p.x -= uSig.x;
  else if ( IS( 8.0 ) || IS( 9.0 ) ) {
    vec3 at = aHub;
    if ( IS( 8.0 ) ) { at.y = mod( aHub.y + uTime * 0.55, 3.6 ); at.x += sin( uTime * 0.8 + aHub.y * 9.0 ) * 0.2; vFade = sin( at.y / 3.6 * 3.1416 ); }
    else { at.x = mod( aHub.x * 2.7 + uWind, 17.0 ) - 8.5; at.y += sin( at.x * 0.9 + aHub.y * 5.0 ) * 0.25; vFade = smoothstep( 0.0, 1.5, 8.5 - abs( at.x ) ) * ( 0.16 + 0.42 * uSig.y ); }
    p += at;
  }
  else if ( IS( 10.0 ) ) { p.xz = round2( uTime * 0.7 ) * p.xz; p.y += sin( uTime * 1.3 ) * 0.08; vFade = 1.0 - uBusy; if ( uBusy > 0.5 ) p = vec3( 0.0, - 9.0, 0.0 ); }
}`;
/** The same as SOLID_PLACE, for shapes that have moved. */
const PUT = /* glsl */`
vec3 p = position, n = normal; moved( p, n );
vP = p; vC = color; vUv = uv; vWhat = aWhat; vOwn = aBy; vN = turned( n ); vAt = turned( p ) + aAt.xyz; vSpot = ( modelMatrix * vec4( vAt, 1.0 ) ).xyz;
vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>`;

const SOLID = /* glsl */`${SOLID_FRAGMENT}
uniform sampler2D tArt; uniform vec4 uSig; uniform vec3 uHue, uSecond;
void main() {
  float k = floor( vWhat.x + 0.5 ); vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), c;
  // the arena lights what stands behind it, from the stage and from below
  vec3 warm = ( uHue * 0.75 + uSecond * 0.35 ) * exp( - max( vP.y, 0.0 ) * 0.32 ) * ( 0.35 + 0.65 * clamp( 0.5 - n.y * 0.3 + 0.5 * dot( n, normalize( vec3( cameraPosition.x - vSpot.x, 0.0, cameraPosition.z - vSpot.z ) + 1e-4 ) ), 0.0, 1.0 ) );
  if ( k == 1.0 ) c = vC * 1.75 + 0.06;
  else if ( k == 2.0 ) { vec3 t = texture2D( tArt, vUv ).rgb; float slip = 1.0 - ( 1.0 - uStill ) * 0.35 * step( 0.975, fract( sin( floor( uTime * 9.0 ) * 12.98 ) * 4375.85 ) ); c = ( t * 0.35 + t * t * 1.5 ) * slip + 0.01; }
  else if ( k == 3.0 ) {
    // seats and people behind the panes
    float u = vP.x * 1.1, room = floor( u ), dark = step( 0.82, fract( sin( room * 12.7 ) * 437.5 ) ), head = 1.0 - smoothstep( 0.1, 0.13, length( vec2( fract( u ) - 0.5, ( vUv.y - 0.52 ) * 0.9 ) ) ), body = step( abs( fract( u ) - 0.5 ), 0.2 ) * step( vUv.y, 0.4 ), frame = step( 0.45, abs( fract( u * 0.5 ) - 0.5 ) );
    c = mix( vC * ( 0.7 + 0.35 * vUv.y ), vec3( 0.06, 0.05, 0.07 ), max( head, body ) * step( 0.35, fract( sin( room * 91.3 ) * 47.5 ) ) ) * ( 1.0 - 0.8 * dark ); c = mix( c, vec3( 0.04 ), frame );
  }
  else if ( k == 4.0 ) { float s = step( 0.5, fract( ( vP.x + vP.y + vP.z ) * 2.2 ) ); c = mix( vec3( 0.03 ), vC * 1.1, s ) + lit( vec3( 0.05 ), n, 0.3 ); }
  else if ( k == 5.0 ) { float high = clamp( ( vP.y - 0.2 ) / 2.6, 0.0, 1.0 ), wave = 0.5 + 0.5 * sin( uTime * 1.4 ), on = step( high, 0.25 + 0.75 * fract( uTime * 0.12 ) ); c = vC.g > vC.r * 1.5 ? vC * ( 0.25 + 1.3 * on * ( 0.7 + 0.3 * sin( vP.y * 40.0 ) ) ) : vC * 1.15; c *= 0.94 + 0.06 * wave; }
  else { vec3 fine = vC * ( 0.86 + 0.14 * sin( vP.x * 2.1 + sin( vP.y * 3.7 ) * 1.6 ) * sin( vP.y * 1.9 + vP.z * 2.3 ) ) * ( 0.55 + 0.45 * smoothstep( - 0.1, 1.2, vP.y ) ); c = lit( fine, n, 0.28 ) * 0.85 + fine * warm * 0.6; }
  gl_FragColor = vec4( c, 1.0 );
  #include <fog_fragment>
}`;

const LIGHT = /* glsl */`
uniform float uTime, uStill, fogDensity; uniform sampler2D tArt; uniform vec4 uSig; varying float vFade;
varying vec3 vN, vC, vAt, vSpot, vP; varying vec2 vUv, vWhat; varying vec4 vOwn;
float dice( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
void main() {
  float k = floor( vWhat.x + 0.5 ), a = 0.0; vec2 q = vUv * 2.0 - 1.0; vec3 c = vC;
  if ( k == 1.0 ) { vec2 g = vUv * vec2( 9.0, 9.0 ); float rows = 0.5 + 0.5 * sin( vUv.y * 60.0 - uTime * 3.0 * ( 1.0 - uStill ) ), cell = max( step( 0.94, fract( g.x + 0.5 * floor( mod( g.y, 2.0 ) ) ) ), step( 0.92, fract( g.y ) ) ), edge = pow( max( abs( q.x ), abs( q.y ) ), 10.0 ); a = 0.13 + 0.1 * rows + 0.5 * cell + 1.1 * edge; }
  else if ( k == 2.0 ) a = 0.3 * pow( clamp( vUv.y, 0.0, 1.0 ), 0.7 ) * ( 0.8 + 0.2 * sin( vUv.x * 44.0 + uTime ) );
  else if ( k == 3.0 ) {
    // lightning between the two coils, more of it the nearer the shock is
    float t = floor( uTime * 14.0 * ( 1.0 - uStill * 0.8 ) ), y = 0.0, f = 1.0; for ( int i = 0; i < 4; i ++ ) { float u = vUv.x * 5.0 * f + t * 7.3 + vP.z * 3.0; y += mix( dice( floor( u ) ), dice( floor( u ) + 1.0 ), fract( u ) ) / f - 0.5 / f; f *= 2.0; }
    float d = abs( q.y - y * 0.8 * ( 1.0 - q.x * q.x ) ); a = ( 0.02 / ( d + 0.012 ) - 0.02 ) * step( 0.55 - 0.5 * min( uSig.y, 1.0 ), dice( t + floor( vP.x * 0.2 ) ) ) * ( 1.0 - smoothstep( 0.85, 1.0, abs( q.y ) ) ); c = mix( vC, vec3( 1.0 ), 0.35 );
  }
  else if ( k == 4.0 ) { float r = length( q ); a = max( 0.0, 1.0 - r ); a *= a * 1.3; }
  else if ( k == 5.0 ) a = ( 1.0 - q.x * q.x ) * 0.9 + 0.1;
  else if ( k == 6.0 ) { c = texture2D( tArt, vUv ).rgb; a = ( gl_FrontFacing ? 0.75 : 0.0 ) * ( 0.8 + 0.2 * sin( vUv.y * 150.0 - uTime * 4.0 ) ); }
  else a = 1.0;
  float far = length( vSpot - cameraPosition ); gl_FragColor = vec4( c * a * vFade * exp( - far * far * fogDensity * fogDensity ), 1.0 );
}`;

/** The floor of each arena in the metres of its stage: `at.x` along it, `at.y` towards the camera. Gives light and, in a, how much of the ground is covered. */
const FLOOR = /* glsl */`
uniform float uTime, uStill, uBusy, uKind, uWind, fogDensity; uniform vec4 uSig; uniform vec3 uHue, uSecond; varying vec2 vAt2; varying vec3 vSpot;
float dice2( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float px;
/** A line of the width w around 0, never thinner than a pixel, only fainter. */
float line( float d, float w ) { float e = max( w, px ); return ( 1.0 - smoothstep( e * 0.6, e * 1.4, abs( d ) ) ) * w / e; }
float grid( float v, float every, float w ) { return line( ( fract( v / every + 0.5 ) - 0.5 ) * every, w ); }
void main() {
  vec2 at = vAt2; px = fwidth( at.x ) + fwidth( at.y ); float t = uTime * ( 1.0 - uStill ), k = uSig.y, warn = clamp( k, 0.0, 1.0 ), on = step( 1.5, k ), a = 0.72; vec3 c = vec3( 0.012, 0.013, 0.02 );
  // rounded edge, and what every arena has: its frame and the middle
  vec2 half2 = vec2( ${WIDE.toFixed(1)}, ${((FRONT + BACK) / 2).toFixed(1)} ) - 0.35, e = abs( at - vec2( 0.0, ${((FRONT - BACK) / 2).toFixed(1)} ) ) - half2 + 0.8; float rim = length( max( e, 0.0 ) ) - 0.8; if ( rim > 0.12 ) discard;
  vec3 light = uHue * ( line( rim + 0.1, 0.045 ) * 2.2 + 0.35 * exp( rim * 2.2 ) ) + uSecond * line( rim + 0.42, 0.014 ) * 1.4;
  if ( uKind < 0.5 ) {
    float r = length( at - vec2( 0.0, 3.0 ) ); light += uHue * ( grid( r, 0.9, 0.02 ) * 0.75 + 0.05 * step( 0.5, fract( r / 1.8 ) ) );
    float red = 1.0 - smoothstep( 0.0, 1.1, uSig.x - abs( at.x ) ); light += uSecond * ( red * ( 0.12 + 0.22 * step( 0.5, fract( ( abs( at.x ) + at.y ) * 1.4 ) ) ) + 1.8 * line( abs( at.x ) - uSig.x, 0.04 ) );
  } else if ( uKind < 1.5 ) {
    vec2 m = fract( at / 1.2 ) , id = floor( at / 1.2 ); float odd = mod( id.x + id.y, 2.0 ), vein = abs( sin( at.x * 3.0 + sin( at.y * 4.0 + id.x * 5.0 ) * 1.6 + id.y * 3.0 ) ); c = mix( vec3( 0.05, 0.043, 0.032 ), vec3( 0.012, 0.012, 0.015 ), odd ) * ( 0.7 + 0.5 * vein ); a = 0.9;
    light += uHue * ( grid( at.x, 1.2, 0.012 ) + grid( at.y, 1.2, 0.012 ) ) * 0.5; float r = length( at ); light += uSecond * ( line( r - 1.5, 0.03 ) + line( fract( t * 0.35 ) * 3.0 - r, 0.03 ) * ( 1.0 - fract( t * 0.35 ) ) ) * 0.9;
    light += uSecond * step( max( abs( at.x ), abs( at.y ) ), 0.6 ) * step( min( abs( at.x ), abs( at.y ) ), 0.17 ) * 0.7;
  } else if ( uKind < 2.5 ) {
    float gone = step( uSig.x, abs( at.x ) ), dash = step( 0.4, fract( at.y * 1.6 ) ); c += vec3( 0.03, 0.02, 0.01 ) * ( 1.0 - gone );
    light += uSecond * ( 1.0 - gone ) * ( grid( at.x, 1.0, 0.012 ) + grid( at.y, 1.0, 0.012 ) ) * 0.45; light += uHue * gone * ( 0.1 + 0.75 * step( 0.6, fract( ( at.x * sign( at.x ) - at.y ) * 0.9 ) ) );
    light += uHue * line( abs( at.x ) - uSig.x, 0.06 ) * 2.6 * dash; float v = ( uSig.x - abs( at.x ) ); light += uHue * exp( - max( v, 0.0 ) * 2.5 ) * ( 1.0 - gone ) * 0.45;
    float ar = fract( abs( at.x ) * 0.9 + t * 0.35 ); light += uHue * ( 1.0 - gone ) * 0.55 * line( ar - 0.5 - abs( at.y - 1.0 ) * 0.4 , 0.05 ) * step( abs( at.y - 1.0 ), 0.5 );
  } else if ( uKind < 3.5 ) {
    c = vec3( 0.075, 0.07, 0.055 ); a = 0.9; light += vec3( 0.2, 0.3, 0.55 ) * grid( at.y, 0.42, 0.012 ) * 0.7 + vec3( 0.8, 0.12, 0.08 ) * line( at.x + 6.6, 0.02 ); vec2 w = vec2( floor( at.x * 5.0 ), floor( at.y / 0.42 ) ); light += vec3( 0.06, 0.06, 0.075 ) * step( 0.38, dice2( w ) ) * step( 0.3, dice2( floor( vec2( at.x * 0.8, w.y ) ) ) ) * line( mod( at.y, 0.42 ) - 0.19, 0.07 );
    float r = length( at - vec2( uSig.x, 0.0 ) ), blink = 0.55 + 0.45 * sin( uSig.w * 0.35 ) * ( 1.0 - uStill ); light += uHue * warn * blink * ( 0.7 * step( r, 0.95 ) * step( r, 0.95 * warn ) + 2.4 * line( r - 0.95, 0.05 ) + 1.2 * line( r - 0.95 - ( 1.0 - warn ) * 1.6, 0.025 ) + 1.2 * step( r, 1.5 ) * ( line( at.x - uSig.x, 0.02 ) + line( at.y, 0.02 ) ) );
  } else if ( uKind < 4.5 ) {
    float r = length( at * vec2( 0.62, 1.0 ) ), an = atan( at.y, at.x * 0.62 ); light += uHue * ( line( r - 1.4, 0.02 ) + line( r - 2.6, 0.02 ) ) + uSecond * ( line( r - 2.0, 0.015 ) + 0.9 * line( r - 2.75, 0.12 ) * step( 0.9, fract( an * 3.8197 ) ) );
    for ( float i = 0.0; i < 3.0; i ++ ) { float s = t * ( 0.5 - i * 0.12 ) + i * 2.1, q = 1.4 + i * 0.6; vec2 o = vec2( cos( s ) / 0.62, sin( s ) ) * q; light += mix( uHue, uSecond, i * 0.5 ) * 0.035 / ( dot( at - o, at - o ) + 0.02 ); }
    vec2 g = floor( at * 3.0 ), f = fract( at * 3.0 ) - 0.5; float s = dice2( g ); light += vec3( 0.8, 0.85, 1.0 ) * step( 0.86, s ) * ( 1.0 - smoothstep( 0.03, 0.03 + px * 3.0, length( f + ( s - 0.93 ) * 4.0 ) ) ) * ( 0.5 + 0.5 * sin( t * 2.0 + s * 90.0 ) );
  } else if ( uKind < 5.5 ) {
    vec2 m = fract( at ) - 0.5; float seam = grid( at.x, 1.0, 0.02 ) + grid( at.y, 1.0, 0.02 ), stud = 1.0 - smoothstep( 0.03, 0.05, length( abs( m ) - 0.38 ) ); c = vec3( 0.035, 0.038, 0.045 ) + 0.05 * stud; a = 0.88;
    float blink = step( 0.5, fract( uSig.w / mix( 26.0, 14.0, warn ) ) ) * ( 1.0 - uStill ) + uStill, run = pow( max( 0.0, sin( at.x * 1.4 + at.y * 2.0 - t * 5.0 ) ), 12.0 ); light += uHue * ( seam * 0.35 + step( 0.001, warn ) * ( 1.0 - on ) * blink * ( 0.16 + 1.5 * seam ) ) + uSecond * seam * run * 0.9;
    light += on * ( vec3( 0.35, 0.6, 1.0 ) * 0.8 + vec3( 1.2, 1.6, 2.2 ) * seam ); float b = step( - 0.9, rim ); light += b * uHue * 0.5 * step( 0.5, fract( ( at.x + at.y ) * 1.2 ) );
  } else if ( uKind < 6.5 ) {
    c = vec3( 0.045, 0.045, 0.05 ); a = 0.88; light += vec3( 0.12 ) * ( grid( at.x, 0.8, 0.012 ) + grid( at.y, 0.8, 0.012 ) ); light += vec3( 0.9, 0.9, 0.8 ) * line( at.y + 2.6, 0.06 ) + vec3( 0.13 ) * line( at.y + 2.1, 0.22 ) * step( 0.45, fract( at.x * 7.0 ) );
    float left = step( abs( at.x ), 7.0 * uSig.x ); light += line( at.y - 2.2, 0.13 ) * mix( vec3( 0.05 ), mix( vec3( 1.3, 0.1, 0.06 ), uHue * 1.4, smoothstep( 0.15, 0.35, uSig.x ) ), left ) + uHue * ( line( at.y - 2.02, 0.012 ) + line( at.y - 2.38, 0.012 ) ) * step( abs( at.x ), 7.0 );
    float go = fract( at.x * 0.5 - t * 0.5 ) - 0.5; light += uSecond * 0.4 * line( go * 2.0 + abs( at.y - 3.2 ) * 0.9, 0.05 ) * step( abs( at.y - 3.2 ), 0.4 );
  } else if ( uKind < 7.5 ) {
    float row = floor( at.y / 0.36 ), grain = sin( at.x * 2.0 + dice2( vec2( row, 1.0 ) ) * 30.0 + sin( at.x * 9.0 + row ) * 0.4 ); c = vec3( 0.12, 0.06, 0.026 ) * ( 0.7 + 0.2 * grain + 0.25 * dice2( vec2( row, floor( at.x / 2.4 + row * 0.37 ) ) ) ) * ( 1.0 - 0.7 * grid( at.y, 0.36, 0.014 ) ); a = 0.93;
    float r = length( ( at - vec2( uSig.x, 0.0 ) ) * vec2( 1.0, 1.15 ) ); light += vec3( 1.0, 0.85, 0.55 ) * ( ( 1.0 - smoothstep( 0.95, 1.25, r ) ) * 0.42 + 0.7 * line( r - 1.15, 0.03 ) ) + uHue * 0.5 * line( abs( at.x ) - 6.4, 0.03 );
    vec2 s = at - vec2( 0.0, 3.4 ); float an = atan( s.y, s.x ), star = cos( floor( 0.5 + an / 1.2566 ) * 1.2566 - an ) * length( s ); light += uSecond * 0.6 * line( star - 0.5, 0.03 );
  } else if ( uKind < 8.5 ) {
    float d = uSig.x, u = fract( ( at.x - uWind ) * 0.42 * 1.0 ) - 0.5, y = abs( mod( at.y + 3.4, 1.7 ) - 0.85 ), v = line( u / 0.42 + y * d * 0.8 , 0.09 ) * step( y, 0.6 ); light += mix( uHue * 0.25, uSecond * 1.5, warn ) * v * ( 0.4 + warn ); light += uHue * ( line( length( at ) - 2.2, 0.025 ) + line( length( at ) - 0.5, 0.02 ) ) * 0.8;
    c = vec3( 0.012, 0.03, 0.02 ); float side = smoothstep( 5.6, 8.0, at.x * d ); light += uSecond * side * warn * 0.35;
  } else {
    vec2 g = at / 0.7, id = floor( g ), f = fract( g ) - 0.5; float way = step( 0.5, dice2( id ) ), trace = way > 0.5 ? line( f.x * 0.7, 0.022 ) : line( f.y * 0.7, 0.022 ), node = 1.0 - smoothstep( 0.1, 0.14, length( f ) ), run = pow( max( 0.0, sin( length( at ) * 1.6 - t * 3.2 ) ), 6.0 ); light += uHue * ( trace * ( 0.35 + 1.4 * run ) + node * step( 0.75, dice2( id + 7.0 ) ) * ( 0.3 + run ) );
    for ( float s = - 1.0; s < 2.0; s += 2.0 ) { vec2 q = abs( at - vec2( s * 5.4, 2.6 ) ) - vec2( 1.1, 0.5 ); float b = max( q.x, q.y ), full = step( ( at.x - s * 5.4 ) / 2.2 + 0.5, fract( t * 0.2 ) ); light *= 1.0 - step( b, 0.0 ); light += uSecond * ( line( b, 0.04 ) + step( b, - 0.12 ) * full * 0.6 ); }
  }
  // the middle, where one goes in
  float r = length( at ); light += uSecond * ( 1.0 - uBusy ) * ( line( r - 1.0, 0.04 ) * 1.6 + line( r - 1.0 - fract( t * 0.5 ) * 0.7, 0.02 ) * ( 1.0 - fract( t * 0.5 ) ) );
  float far = length( vSpot - cameraPosition ), clear = exp( - far * far * fogDensity * fogDensity );
  gl_FragColor = vec4( ( c + light * 0.85 ) * clear, a * clear );
}`;

/** The fight arenas: the one that is near, with its stage, what stands around it and what its rule does. */
export class Arenas implements Layer {
  private readonly root = new Group();
  private readonly ground = new Ground();
  private d: Disposer | null = null;
  private at = -1;
  private floor: Mesh | null = null;
  private bout: { id: string; pf: number } | null = null;
  private readonly own = { uSig: { value: new Vector4() }, uBusy: { value: 0 }, uWind: { value: 0 } };

  /** One look for all of them. It stays: a graphics chip needs up to half a second for these shaders, and a piece of the city that came or went meanwhile had them made anew in the middle of a picture. */
  private readonly looks = new Disposer(); private readonly tints; private readonly solid; private readonly light; private readonly paint;
  private readonly first;

  constructor(private readonly s: Shared) {
    const { looks } = this, { uTime, uGlow, uHaze } = s.uniforms, uniforms = this.tints = { uTime, uGlow, uHaze, uStill, ...this.own, tArt: { value: null as Texture | null }, uHue: { value: new Vector3() }, uSecond: { value: new Vector3() }, uKind: { value: 0 }, ...fog() }, vertexShader = `${SOLID_VERTEX} ${PLACE} void main() { ${PUT}\n}`;
    this.solid = looks.add(new ShaderMaterial({ uniforms, fog: true, side: DoubleSide, vertexShader, fragmentShader: SOLID }));
    this.light = looks.add(new ShaderMaterial({ uniforms, fog: true, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader, fragmentShader: LIGHT }));
    this.paint = looks.add(new ShaderMaterial({ uniforms, fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fragmentShader: FLOOR,
      vertexShader: 'attribute vec2 aAt2; varying vec2 vAt2; varying vec3 vSpot; void main() { vAt2 = aAt2; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz; gl_Position = projectionMatrix * viewMatrix * vec4( vSpot, 1.0 ); }' }));
    this.first = unseen(this.solid, this.light, this.paint); looks.add(this.first.geometry);
    this.root.userData.layer = true; s.world.add(this.root, this.first);
  }
  add(c: Chunk) { this.ground.add(c); }
  remove(key: string) { this.ground.remove(key); }
  quality() { this.drop(); }
  hidden() { return this.floor ? [this.floor] : []; }
  /** See `View.arenas`. */
  fight(id: string | null, pf: number) { this.bout = id ? { id, pf } : null; }

  update({ x, z, time, dt }: Frame) {
    const far = FAR[this.s.q.id], best = ARENAS.findIndex((a) => Math.hypot(a.x - x, a.z - z) < far);
    if (best !== this.at) { this.drop(); if (best >= 0 && this.build(best)) this.at = best; }
    if (this.at < 0) return;
    const { id, rule } = ARENAS[this.at], fights = this.bout?.id === id, pf = fights ? this.bout!.pf : (time * 60) % 3600, { x: at, k, h } = signal(rule, pf);
    this.own.uSig.value.set(at, k, h, pf); this.own.uBusy.value = fights ? 1 : 0;
    this.own.uWind.value += dt * (rule === 'wind' ? at * (0.8 + 3.5 * k) : 1);
  }

  private drop() { this.d?.dispose(); this.d = null; this.at = -1; this.floor = null; this.root.clear(); }
  private build(i: number): boolean {
    const place = ARENAS[i], y = this.ground.height(place.x, place.z), under = this.carpet(place); if (y === null || !under) return false;
    const d = (this.d = new Disposer()), [a, b] = HUES[i], { solid, light } = shapesOf(i), { tArt, uHue, uSecond, uKind } = this.tints;
    tArt.value = arenaArt(d, i, HUES[i]); uHue.value.set(...a); uSecond.value.set(...b); uKind.value = i;
    const put = (shape: BufferGeometry, m: Material, order: number) => { const c = copies(d.add(shape), m, 1); d.add(c.mesh.geometry); c.data.set([place.x, y, place.z, place.yaw, i, 0, Math.cos(place.yaw), Math.sin(place.yaw)]); c.show(1); c.mesh.renderOrder = order; this.root.add(c.mesh); };
    put(solid, this.solid, 0); put(light, this.light, 13); this.floor = new Mesh(d.add(under), this.paint);
    this.floor.renderOrder = 2; this.root.add(this.floor);
    return true;
  }
  /** A sheet that lies on the ground as it is there. */
  private carpet({ x, z, yaw }: ArenaPlace): BufferGeometry | null {
    const [nx, nz] = FINE, c = Math.cos(yaw), s = Math.sin(yaw), at: number[] = [], own: number[] = [], index: number[] = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = -WIDE + (2 * WIDE * i) / nx, v = -BACK + ((BACK + FRONT) * j) / nz, px = x + c * u + s * v, pz = z - s * u + c * v, y = this.ground.height(px, pz); if (y === null) return null;
      at.push(px, y + 0.025, pz); own.push(u, v); if (i < nx && j < nz) { const k = j * (nx + 1) + i; index.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aAt2', new BufferAttribute(new Float32Array(own), 2)); g.setIndex(index); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
  dispose() { this.drop(); this.looks.dispose(); this.root.removeFromParent(); this.first.removeFromParent(); }
}
