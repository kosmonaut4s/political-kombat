import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, RepeatWrapping, RGBAFormat, Vector4 } from 'three';
import { Rng } from '@/utils/random';
import { NEON } from '../../city/format';
import type { Surroundings } from './BuildingsMirror';
import { BLIND, FORM, FRONT, LOOK, MATTER, PART, QUIET } from './BuildingsShape';
import { TENT_GLSL } from './LandmarksTent';
import { GLOW_GLSL, type Shared } from './shared';

/** Four colours of the wall for each look. */
const TONES: Record<keyof typeof LOOK, [string, string, string, string]> = {
  old: ['#b3a184', '#a79a8c', '#9c8f7a', '#a5806a'], stone: ['#c2ad89', '#b7a88f', '#cbb896', '#a89c88'], brick: ['#9a5240', '#a55b44', '#80483c', '#b0755a'], slab: ['#8c8f94', '#9a958c', '#84888f', '#a39a8a'], glass: ['#6a7080', '#5b6275', '#787e8a', '#626a7e'],
  office: ['#6f727c', '#4b4e5a', '#8b8780', '#5c5a60'], state: ['#b5a58a', '#a99f8e', '#bcae95', '#a1978a'], modern: ['#a9acb0', '#b4b2ac', '#9da3aa', '#aeb0b4'], plain: ['#5a5d63', '#666460', '#52565e', '#6b6d72'], memorial: ['#4a4c50', '#505257', '#45474b', '#4d4f53'], canopy: ['#3a3f4a', '#3a3f4a', '#343945', '#404552'],
  palace: ['#b5a58a', '#b5a58a', '#b5a58a', '#b5a58a'],
};

const VERT_HEAD = /* glsl */`
attribute vec4 aWall, aHouse;
uniform vec4 uForm[ ${Object.keys(LOOK).length * 2} ]; uniform vec3 uTones[ ${Object.keys(LOOK).length * 4} ];
varying vec4 vAt; varying vec3 vRay;
flat varying vec4 vGrid, vWall, vHouse; flat varying vec3 vTone, vOut; flat varying vec3 vForm; flat varying int vBits;`;
const VERT = /* glsl */`
{
  int look = int( aHouse.w + 0.5 ), bits = int( aWall.w + 0.5 );
  vec4 f = uForm[ look * 2 ], g = uForm[ look * 2 + 1 ];
  int s = int( aHouse.z + 0.5 ); float a = float( s & 31 ) / 31.0, b = float( ( s >> 5 ) & 31 ) / 31.0, c = float( ( s >> 10 ) & 31 ) / 31.0;
  // the bays of each wall are stretched so that a whole number of them fits, the storeys are the same all around the house
  float wide = aWall.y * 0.01, bay = f.x * mix( 0.88, 1.18, b ), n = max( 1.0, floor( wide / bay + 0.4 ) ), k = wide / n;
  vGrid = vec4( k, f.y * mix( 0.95, 1.06, a ), min( f.z * mix( 0.88, 1.14, c ), k - ( look == ${LOOK.glass} ? 0.07 : 0.5 ) ) * 0.5, f.w * 0.5 );
  vWall = vec4( wide, aWall.z * 0.01, float( bits >> 4 ) * 0.1, g.w );
  vHouse = vec4( a, b, aHouse.y * 0.01, look == ${LOOK.palace} ? ${LOOK.state}.0 : aHouse.w ); vForm = vec3( g.x * mix( 0.94, 1.06, b ), g.yz ); vBits = bits & 15;
  vec3 tone = uTones[ look * 4 + int( a * 3.999 ) ]; vTone = tone * ( look == ${LOOK.memorial} ? 1.0 : mix( 0.42, 0.62, c ) );
  vOut = normalize( normal ); vAt = vec4( aWall.x * 0.01, position.y - aHouse.x * 0.01, ( modelMatrix * vec4( position, 1.0 ) ).xz ); vRay = ( modelMatrix * vec4( position, 1.0 ) ).xyz - cameraPosition;
}`;

const FRAG_HEAD = /* glsl */`
${GLOW_GLSL}${TENT_GLSL}
uniform sampler2D uGrain; uniform float uTime, uCalm; uniform vec3 uNeon[ ${NEON.length} ];
varying vec4 vAt; varying vec3 vRay;
flat varying vec4 vGrid, vWall, vHouse; flat varying vec3 vTone, vOut; flat varying vec3 vForm; flat varying int vBits;
vec3 pkGlow = vec3( 0.0 );
bool has( int b ) { return ( vBits & b ) != 0; }
float hash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
/** share of a pixel of the width w (all in metres) that lies nearer than h to the middle */
float within( float x, float h, float w ) { return clamp( ( h - abs( x ) ) / w + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * h / w ); }
float within( vec2 p, vec2 h, vec2 w ) { return within( p.x, h.x, w.x ) * within( p.y, h.y, w.y ); }
/** a joint every so many metres; its mean where it is too fine to be seen */
float joint( float x, float every, float wide, float w ) { float t = abs( fract( x / every - 0.5 ) - 0.5 ) * every; return mix( within( t, wide * 0.5, w ), wide / every, smoothstep( 0.3, 0.8, w / every ) ); }
/** the mean of a row of windows below a pixel: x and w count in bays, duty is the share of a window in one */
float row( float x, float duty, float w ) { float a = ( 1.0 - duty ) * 0.5; w = max( w, 1e-3 ); vec2 t = vec2( x + w * 0.5, x - w * 0.5 ), f = floor( t ) * duty + clamp( t - floor( t ) - a, 0.0, duty ); return ( f.x - f.y ) / w; }

/** Colour of the light behind a window. */
vec3 tint( float h ) {
  if ( has( ${QUIET} ) || vHouse.w == ${LOOK.state}.0 || vHouse.w == ${LOOK.modern}.0 ) h *= 0.92;
  return h < 0.48 ? vec3( 1.0, 0.45, 0.12 ) : h < 0.73 ? vec3( 1.0, 0.64, 0.31 ) : h < 0.925 ? vec3( 0.5, 0.74, 1.0 ) : h < 0.96 ? vec3( 0.72, 0.07, 0.5 ) : vec3( 0.05, 0.55, 0.85 );
}
#ifdef ROOMS
uniform samplerCube uNow, uWas; uniform vec3 uFrom[ 2 ], uLow[ 2 ], uHigh[ 2 ]; uniform float uTurn;
/** The picture was taken from one place in the street: the ray from p goes on to the walls that stand around it, and what is there is looked up. */
vec3 across( int i, vec3 p, vec3 r ) { vec3 o = clamp( p - uFrom[ i ], uLow[ i ] * 0.9, uHigh[ i ] * 0.9 ), t = max( ( uHigh[ i ] - o ) / r, ( uLow[ i ] - o ) / r ); return o + r * min( t.x, min( t.y, t.z ) ); }
/** Lights run downwards on wet glass. */
vec3 smear( samplerCube t, vec3 d, float lod ) { return textureLod( t, d, lod ).rgb * 0.68 + textureLod( t, d + vec3( 0.0, 0.07 * length( d.xz ), 0.0 ), lod + 1.6 ).rgb * 0.32; }
#endif
/** What glass or water at p shows in the direction r. Without a picture of the surroundings that is the sky above and the light of the street below, one running into the other. */
vec3 mirrored( vec3 p, vec3 r, float lod, vec3 street ) {
  #ifdef ROOMS
  r += 1e-5; vec3 c = smear( uNow, across( 0, p, r ), lod );
  if ( uTurn < 1.0 ) c = mix( smear( uWas, across( 1, p, r ), lod ), c, uTurn );
  return min( c, vec3( 7.0 ) );
  #else
  return mix( street * 0.5 + vec3( 0.03, 0.02, 0.05 ), mix( vec3( 0.2, 0.065, 0.28 ), vec3( 0.018, 0.02, 0.085 ), smoothstep( 0.0, 0.62, r.y ) ), smoothstep( -0.3, 0.3, r.y ) );
  #endif
}
/** Rain on a pane, p from its middle: drops that stand on it, and a few that run down and leave a track. The first two numbers bend what is seen in them, the third is how much of the pixel they cover. So many of the places for one are taken. */
vec3 rain( vec2 p, float id, float high, float many ) {
  vec3 s = vec3( 0.0 );
  for ( float k = 34.0; k < 80.0; k += 31.0 ) {
    vec2 q = p * k + id * 61.0, c = floor( q ); float h = hash( vec3( c, id * 31.0 + k ) ), r = 0.13 + 0.22 * fract( h * 57.0 ); vec2 d = ( q - c - 0.5 - ( vec2( fract( h * 131.0 ), fract( h * 293.0 ) ) - 0.5 ) * 0.4 ) / r;
    if ( h < many ) s += vec3( d * 0.55, 1.0 ) * ( 1.0 - smoothstep( 0.65, 1.0, length( d ) ) );
  }
  float x = p.x * 6.5 + id * 17.0, n = floor( x ), h = hash( vec3( n, id * 77.0, 5.0 ) );
  if ( h < 0.42 ) {
    float up = p.y + high * ( 2.6 * fract( h * 31.0 + uTime * ( 0.012 + 0.05 * h ) ) - 1.3 ), d = ( x - n - 0.5 - 0.12 * sin( p.y * 7.0 + h * 90.0 ) - 0.04 * sin( p.y * 23.0 ) ) / 0.034;
    s += vec3( d * 0.5, 0.0, 0.7 ) * ( 1.0 - smoothstep( 0.4, 1.0, abs( d ) ) ) * step( 0.0, up ) * exp( - max( up, 0.0 ) * 1.5 ) + vec3( d * 0.4, up * 45.0, 1.0 ) * ( 1.0 - smoothstep( 0.6, 1.0, length( vec2( d * 0.62, up * 90.0 ) ) ) );
  }
  return s;
}
/** How far it is from p on the window along r to the side wall, to the floor or the ceiling, and to the back wall of a room. */
vec3 walls( vec2 p, vec3 r, vec2 size, float deep ) { vec3 end = vec3( r.x > 0.0 ? size.x : 0.0, r.y > 0.0 ? size.y : 0.0, deep ); return ( end - vec3( p, 0.0 ) ) / ( abs( r ) + 1e-4 ) * vec3( sign( r.x ), sign( r.y ), 1.0 ); }
/** A room behind a window: where the ray that enters at p (from the lower left corner) meets a wall, the floor or the ceiling with its lamp. */
vec3 room( vec2 p, vec3 r, vec2 size, float deep, float id, bool shop ) {
  vec3 t3 = walls( p, r, size, deep ); float t = min( t3.x, min( t3.y, t3.z ) ); vec3 q = vec3( p, 0.0 ) + r * t;
  vec3 lamp = vec3( size.x * 0.5, size.y - 0.5, deep * 0.45 ) - q; float l = 1.0 / ( 0.55 + dot( lamp, lamp ) * 0.22 );
  float c, kind = fract( id * 23.7 ); vec3 goods = vec3( 1.0 );
  if ( t == t3.y ) c = r.y > 0.0 ? 0.62 + 2.6 * within( vec2( q.x - size.x * 0.5, q.z - deep * 0.45 ), shop ? vec2( size.x * 0.42, 0.12 ) : vec2( 0.28 ), vec2( 0.05 ) ) : 0.16;
  else {
    vec2 w = t == t3.z ? q.xy : vec2( q.z + 7.0, q.y ), unit = shop ? vec2( 0.34, 0.46 ) : vec2( 0.95, 0.8 ), cell = floor( w / unit ), in2 = fract( w / unit );
    float h = hash( vec3( cell, id * 91.0 ) );
    c = t == t3.z ? 0.62 : 0.46;
    // shelves full of goods, or the outlines of cupboards and pictures
    if ( shop && kind > 0.72 ) {
      // screens from the floor to the ceiling, each with bars of its own that change now and then
      vec2 s = fract( w / vec2( 1.1, 0.8 ) ), n = floor( w / vec2( 1.1, 0.8 ) ); float a = hash( vec3( n, id * 57.0 + floor( uTime * 0.4 + hash( vec3( n, 5.0 ) ) ) ) ), b = step( s.y, 0.2 + 0.75 * fract( a * 7.0 + floor( s.x * 6.0 ) * 0.37 ) );
      c = 0.25 + 1.5 * step( 0.05, min( s.x, 1.0 - s.x ) ) * step( 0.07, min( s.y, 1.0 - s.y ) ) * ( 0.25 + 0.75 * b ); goods = mix( vec3( 0.05, 0.75, 1.0 ), vec3( 1.0, 0.1, 0.6 ), step( 0.5, a ) );
    } else if ( shop && kind > 0.42 ) { c = mix( 0.35, 1.5, ( 1.0 - smoothstep( 0.2, 3.0, abs( w.y - 1.5 ) + 0.3 * abs( fract( w.x / 2.4 ) - 0.5 ) ) ) ); goods = 0.55 + 0.45 * cos( 6.2832 * ( vec3( 0.0, 0.38, 0.62 ) + id * 3.0 + w.y * 0.09 ) ); }
    else if ( shop ) { if ( w.y < 2.4 ) { c *= in2.y < 0.1 ? 0.2 : abs( in2.x - 0.5 ) > 0.36 + 0.14 * fract( h * 9.0 ) || in2.y > 0.5 + 0.5 * h ? 0.3 : 0.75 + h; goods = 0.75 + 0.27 * cos( 6.2832 * ( vec3( 0.0, 0.33, 0.67 ) + h * 5.0 ) ); } } else if ( w.y < 0.8 ) c *= h > 0.35 ? 0.28 : 1.0; else if ( w.y < 1.6 && h > 0.72 ) c *= 0.4;
  }
  if ( shop && kind > 0.42 && kind <= 0.72 ) {
    // three figures in the clothes of next season, a step behind the glass
    vec2 f = p + r.xy * 1.1; float n = floor( f.x / 1.25 ), x = ( fract( f.x / 1.25 ) - 0.5 ) * 1.25, y = f.y - 0.25, own = hash( vec3( n, id * 13.0, 2.0 ) );
    float body = max( ( 1.0 - smoothstep( 0.1, 0.115, length( vec2( x, ( y - 1.66 ) * 0.8 ) ) ) ), max( step( abs( x ), mix( 0.13, 0.23, smoothstep( 0.95, 1.45, y ) ) + ( own > 0.5 ? 0.16 * ( 1.0 - smoothstep( 0.5, 1.1, y ) ) : 0.0 ) ) * step( y, 1.48 ) * step( own > 0.5 ? 0.5 : 0.9, y ), step( abs( abs( x ) - 0.09 ), 0.065 ) * step( y, 1.0 ) ) ) * step( 0.0, y ) * step( f.x, size.x ) * step( 0.0, f.x );
    if ( body > 0.0 ) { goods = mix( goods * c * l, ( 0.25 + 0.75 * cos( 6.2832 * ( vec3( 0.0, 0.33, 0.67 ) + own * 7.0 ) ) * 0.5 + 0.2 ) * ( y > 1.52 ? 0.5 : 1.0 ) * smoothstep( -0.3, 1.8, y ) * ( 0.7 + 0.5 * x / 0.2 ), body ); c = l = 1.0; }
  }
  return goods * c * l;
}
/** A room without a lamp. The light of the street, from, comes in from below and lies on the ceiling, most of it next to the window. A plant or a lamp stands before that, and now and then a television runs. */
vec3 unlit( vec2 p, vec3 r, vec2 size, float deep, float id, vec3 from ) {
  vec3 t3 = walls( p, r, size, deep ); float t = min( t3.x, min( t3.y, t3.z ) ), kind = fract( id * 37.3 ); vec3 q = vec3( p, 0.0 ) + r * t; bool level = t == t3.y;
  float c = ( level ? ( r.y > 0.0 ? 1.0 : 0.1 ) : 0.2 + 0.4 * q.y / size.y ) * exp( - q.z * 0.42 );
  if ( ! level ) { vec2 w = t == t3.z ? q.xy : vec2( q.z + 7.0, q.y ); float h = hash( vec3( floor( w / vec2( 0.95, 0.8 ) ), id * 91.0 ) ); c *= w.y < 0.8 ? ( h > 0.35 ? 0.4 : 1.0 ) : w.y < 1.6 && h > 0.72 ? 0.5 : 1.0; }
  vec3 light = from * c;
  if ( kind > 0.9 && ! has( ${QUIET} ) ) {
    // nobody sees the screen from the street, only its blue on the walls
    vec3 d = q - vec3( size.x * 0.5, 0.9, deep * 0.6 );
    light += vec3( 0.07, 0.2, 0.55 ) * ( 0.8 + 0.2 * sin( uTime * 0.9 + id * 50.0 ) * sin( uTime * 0.53 + id * 90.0 ) ) * ( 0.5 + 0.5 * c ) / ( 1.6 + dot( d, d ) * 0.9 );
  } else if ( kind < 0.5 ) {
    // what stands half a metre behind the glass, black against the ceiling
    vec2 f = p + r.xy * 0.5 - vec2( size.x * ( 0.3 + 0.8 * kind ), 0.75 ); float a = atan( f.x, f.y - 0.1 ), leaves = 0.42 + 0.17 * sin( a * 9.0 + id * 40.0 ) * sin( a * 4.0 + 1.0 );
    float shape = kind < 0.25 ? max( 1.0 - smoothstep( leaves - 0.03, leaves, length( vec2( f.x, f.y - 0.42 ) ) ), step( abs( f.x ), 0.15 ) * step( abs( f.y ), 0.14 ) ) : max( step( abs( f.x ), 0.09 + 0.24 * ( 0.98 - f.y ) ) * step( 0.6, f.y ) * step( f.y, 0.94 ), step( abs( f.x ), 0.02 ) * step( 0.0, f.y ) * step( f.y, 0.6 ) );
    light *= 1.0 - 0.8 * shape;
  }
  return light;
}`;

const FRAG = /* glsl */`
{
  vec3 V = normalize( vRay ), T = normalize( vec3( vOut.z, 0.0, - vOut.x ) + vec3( 1e-5, 0.0, 0.0 ) ), base = vTone; vec2 at = vAt.xy, w = max( fwidth( at ), vec2( 1e-4 ) );
  int look = int( vHouse.w + 0.5 ); float y = at.y, dull = 1.0; vec3 street = glowAt( vAt.zw + vOut.xz * 1.2 );
  // a sign may colour the foot of its house, but not paint all of it
  street = mix( vec3( dot( street, vec3( 0.3, 0.4, 0.3 ) ) ), street, 0.6 ) / ( 1.0 + 0.5 * max( street.r, max( street.g, street.b ) ) ) / ( 1.0 + y * y * 0.035 );
  if ( look == ${LOOK.memorial} ) base *= 0.88 + 0.24 * texture2D( uGrain, ( vAt.zw + y ) * 0.21 ).r;
  else if ( has( ${PART} ) ) {
    // ---------------------------------------------------------------- what is fixed to walls and stands on roofs
    int matter = int( vWall.x * 100.0 + 0.5 ); float u = at.x; bool side = abs( vOut.y ) < 0.5;
    if ( matter == ${MATTER.trim} ) {
      base *= ( 0.85 + 0.4 * texture2D( uGrain, vec2( u, y ) * 0.11 ).r ) * mix( vec3( 1.2, 1.12, 1.05 ), vec3( 0.62, 0.58, 0.86 ), smoothstep( 2.0, 24.0, y ) );
      // lit like the wall it is on: a ledge without that would be a black line
      pkGlow += base * ( mix( vec3( 0.22, 0.11, 0.187 ), vec3( 0.077, 0.088, 0.22 ), smoothstep( 0.0, 45.0, y ) ) + ( look == ${LOOK.state} || look == ${LOOK.modern} ? vec3( 1.0, 0.66, 0.36 ) * exp( - y / 13.0 ) * ( has( ${QUIET} ) ? 0.28 : 1.6 ) : vec3( 0.0 ) ) );
    } else if ( matter == ${MATTER.metal} ) base = vec3( 0.085, 0.08, 0.08 ) * ( side ? 1.0 - 0.55 * joint( y, 0.09, 0.03, w.y ) : 1.0 );
    else if ( matter == ${MATTER.awning} ) { float stripe = joint( u + 0.2, 0.8, 0.4, w.x ); base = mix( vec3( 0.42, 0.4, 0.37 ), vHouse.y > 0.6 ? vec3( 0.32, 0.03, 0.05 ) : vHouse.y > 0.3 ? vec3( 0.03, 0.12, 0.2 ) : vec3( 0.16, 0.04, 0.2 ), stripe ); pkGlow += base * ( vOut.y < 0.0 ? 0.5 : 0.1 ) * vec3( 1.0, 0.75, 0.5 ); }
    else if ( matter == ${MATTER.balcony} ) {
      float up = fract( ( y - vForm.x + 0.14 ) / vGrid.y ) * vGrid.y;
      base = up < 0.17 || ! side ? base * 0.9 : vHouse.x > 0.5 ? mix( vec3( 0.014 ), vec3( 0.1, 0.095, 0.095 ), max( joint( u, 0.13, 0.03, w.x ), within( up - 1.07, 0.05, w.y ) ) ) : mix( base * 0.8, vec3( 0.09, 0.08, 0.075 ), 0.5 );
      if ( vOut.y < 0.0 ) base *= 0.5;
    }
    else if ( matter == ${MATTER.glow} ) { base = vec3( 0.02 ); pkGlow += uNeon[ int( fract( vHouse.x * 13.0 ) * 4.9 ) ] * ( has( ${QUIET} ) ? 0.0 : 1.7 ) * ( 1.0 - uCalm ); }
    else if ( matter == ${MATTER.plant} ) {
      // hedges and beds on the roofs: leaves, and lamps between them
      vec2 q = abs( vOut.y ) > 0.5 ? vAt.zw : vec2( u + vHouse.y * 9.0, y ), c = floor( q * 1.6 ); vec4 l = texture2D( uGrain, q * 0.37 );
      base = mix( vec3( 0.012, 0.045, 0.024 ), vec3( 0.07, 0.16, 0.06 ), smoothstep( 0.3, 0.8, l.r * 0.5 + l.g * 0.5 ) );
      float bulb = step( 0.8, hash( vec3( c, vHouse.x * 31.0 ) ) ) * ( 1.0 - smoothstep( 0.04, 0.16, length( fract( q * 1.6 ) - 0.5 ) + w.x * 0.2 ) );
      pkGlow += ( has( ${QUIET} ) ? 0.0 : 1.0 - uCalm ) * ( base * vec3( 0.25, 1.1, 0.8 ) * ( 0.18 + 0.9 * l.r ) + bulb * mix( vec3( 0.1, 1.5, 0.9 ), vec3( 1.5, 0.5, 0.1 ), step( 0.5, vHouse.y ) ) );
    }
    if ( vOut.y < 0.0 ) street *= 1.6; else if ( vOut.y > 0.5 ) street *= 0.1;
  } else if ( abs( vOut.y ) > 0.42 ) {
    // ---------------------------------------------------------------- roofs
    vec2 p = vAt.zw, pw = max( fwidth( p ), vec2( 1e-4 ) ); vec4 g = texture2D( uGrain, p * 0.043 );
    if ( look == ${LOOK.canopy} ) {
      float bars = max( max( joint( p.x, 3.0, 0.2, pw.x ), joint( p.y, 3.0, 0.16, pw.y ) ), 0.5 * max( joint( p.x, 1.0, 0.06, pw.x ), joint( p.y, 1.0, 0.05, pw.y ) ) );
      base = mix( vec3( 0.02, 0.026, 0.04 ), base, bars );
      pkGlow = mix( vec3( 0.03, 0.2, 0.34 ), vec3( 0.26, 0.05, 0.36 ), 0.5 + 0.5 * sin( uTime * 0.13 + vHouse.x * 9.0 ) ) * ( vOut.y < 0.0 ? 0.9 : 0.42 ) * ( 1.0 - 0.9 * bars ) * ( 0.6 + 0.8 * g.r );
      if ( has( ${QUIET} ) ) pkGlow = vec3( 0.03 );
    } else if ( vOut.y < 0.0 ) {
      // the ceiling of a passage or below an overhang: panels with strips of light between them. It has no direction of its own on the ground, so it follows the old streets.
      vec2 q = mat2( 0.9954, 0.0958, -0.0958, 0.9954 ) * p, e = abs( fract( q / vec2( 1.2, 3.6 ) ) - 0.5 ) * vec2( 1.2, 3.6 ); float strip = joint( q.y + 1.8, 3.6, 0.1, pw.x + pw.y ), run = has( ${QUIET} ) ? 0.0 : 1.0;
      base = vec3( 0.075, 0.07, 0.08 ) * ( 0.7 + 0.6 * g.r ) * ( 1.0 - 0.6 * joint( q.x, 1.2, 0.03, pw.x + pw.y ) );
      vec3 lamp = mix( vec3( 1.0, 0.62, 0.32 ), uNeon[ int( fract( vHouse.x * 13.0 ) * 2.9 ) ], run * step( 0.35, vHouse.y ) );
      pkGlow += lamp * ( strip * 2.2 * ( 1.0 + 0.6 * run * sin( q.x * 0.7 - uTime * 2.4 ) ) + base * 3.6 * exp( - abs( fract( q.y / 3.6 ) - 0.5 ) * 4.0 + 0.4 ) ) * run;
    } else if ( vOut.y > 0.965 && look == ${LOOK.state} && y < 3.0 ) {
      // a terrace to walk on: slabs of stone, no tar with puddles
      base *= ( 0.45 + 0.5 * g.r ) * ( 1.0 - 0.5 * max( joint( p.x, 1.2, 0.03, pw.x ), joint( p.y, 1.2, 0.03, pw.y ) ) ); pkGlow += base * vec3( 0.2, 0.17, 0.2 );
    } else if ( vOut.y > 0.965 ) {
      base = vec3( 0.034, 0.036, 0.046 ) * ( 0.6 + 0.9 * g.r ); base *= 1.0 - 0.5 * joint( dot( p, vec2( 0.94, 0.34 ) ), 5.0, 0.1, pw.x + pw.y );
      float wet = smoothstep( 0.54, 0.62, g.a ); base *= 1.0 - 0.6 * wet; pkGlow += mirrored( vRay + cameraPosition, reflect( V, vOut ), 2.0, vec3( 0.0 ) ) * wet * ( 0.05 + 0.95 * pow( max( 0.0, 1.0 - abs( V.y ) ), 5.0 ) );
    } else {
      vec2 d = normalize( vOut.xz ); vec2 q = vec2( dot( p, vec2( d.y, - d.x ) ), y ), qw = max( fwidth( q ), vec2( 1e-4 ) );
      base = look <= ${LOOK.brick} ? mix( vec3( 0.075, 0.032, 0.026 ), vec3( 0.045, 0.047, 0.055 ), step( 0.45, vHouse.y ) ) : vec3( 0.05, 0.055, 0.065 );
      base *= ( 0.6 + 0.8 * g.r ) * ( 1.0 - 0.55 * joint( q.x, look <= ${LOOK.brick} ? 0.3 : 0.9, 0.05, qw.x ) ) * ( 1.0 - 0.5 * ( look <= ${LOOK.brick} ? joint( q.y, 0.28, 0.05, qw.y ) : 0.0 ) );
    }
    street = vec3( 0.0 );
  } else {
    // ---------------------------------------------------------------- walls
    // the edge of a roof on posts is a strip of metal and no storey with windows
    bool edge = look == ${LOOK.canopy} && vWall.y - vWall.z < 2.5;
    if ( look == ${LOOK.canopy} ) look = ${LOOK.glass};
    float ground = vForm.x, bay = vGrid.x, storey = vGrid.y, u = at.x, eaves = vWall.y, px = max( w.x, w.y );
    #ifdef PLAIN
    const float near = 0.0; // without frames, reveals and rooms
    #else
    float near = 1.0 - smoothstep( 0.1, 0.32, px );
    #endif
    vec4 g = texture2D( uGrain, vec2( u, y ) * 0.11 + vHouse.xy * 7.0 ), far4 = texture2D( uGrain, vec2( u, y ) * 0.017 + vHouse.yx * 3.0 );
    bool shops = has( ${FRONT} ) && vHouse.w < ${LOOK.state}.0 && vWall.z < 1.5 && ground < eaves && vWall.x > 4.0, low = shops && y < ground;
    float floors = look == ${LOOK.glass} ? 99.0 : floor( ( eaves - ground - 0.7 ) / storey ), level = floor( ( y - ground ) / storey ), top = ground + floors * storey, col = floor( u / bay );
    vec2 in2 = vec2( u - ( col + 0.5 ) * bay, y - ground - level * storey ); // from the middle of the bay, from the floor
    float vn = clamp( - dot( V, vOut ), 0.12, 1.0 ); vec2 slide = vec2( dot( V, T ), V.y ) / vn; vec3 inside = vec3( slide, 1.0 );
    // the storeys of glass go on around the corner, elsewhere each wall has windows of its own
    float seed = dot( vHouse.xy, vec2( 57.0, 131.0 ) ) + ( look == ${LOOK.glass} || vWall.x < 5.0 ? 0.0 : floor( vWall.x * 7.0 ) + floor( vOut.x * 19.0 ) );

    // material
    base *= 0.74 + 0.36 * far4.r + 0.16 * g.g;
    if ( look == ${LOOK.stone} || look == ${LOOK.state} ) {
      float r = floor( y / 0.62 ), x = u + mod( r, 2.0 ) * 0.62; base *= 0.9 + 0.2 * mix( 0.5, hash( vec3( floor( x / 1.24 ), r, seed ) ), near );
      base *= 1.0 - 0.45 * max( joint( y, 0.62, 0.025, w.y ), joint( x, 1.24, 0.02, w.x ) );
    } else if ( look == ${LOOK.brick} ) {
      float r = floor( y / 0.077 ), x = u + mod( r, 2.0 ) * 0.125, fine = 1.0 - smoothstep( 0.02, 0.07, px );
      base *= mix( 1.0, 0.68 + 0.64 * hash( vec3( floor( x / 0.25 ), r, seed ) ), fine ); base = mix( base, vec3( 0.17, 0.15, 0.14 ), 0.7 * max( joint( y, 0.077, 0.011, w.y ), joint( x, 0.25, 0.01, w.x ) ) );
    } else if ( look == ${LOOK.slab} ) {
      base *= 1.0 - 0.6 * max( joint( y - ground, storey, 0.05, w.y ), joint( u, bay, 0.05, w.x ) ); base *= 1.0 - 0.3 * g.b * ( 1.0 - smoothstep( 0.0, 1.0, in2.y / storey ) );
      if ( vHouse.y > 0.5 && in2.y < 0.9 && y < top ) base *= mix( vec3( 1.0 ), vHouse.x > 0.5 ? vec3( 0.5, 0.72, 0.8 ) : vec3( 0.95, 0.6, 0.42 ), 0.7 );
    } else if ( look == ${LOOK.old} && y < ground ) base *= 1.0 - 0.5 * joint( y, 0.46, 0.05, w.y );
    base *= mix( vec3( 1.06, 1.0, 0.94 ), look == ${LOOK.brick} ? vec3( 0.95, 0.8, 0.9 ) : vec3( 0.62, 0.56, 0.88 ), smoothstep( 2.0, 26.0, y ) );
    dull = 1.0 - 0.42 * ( 1.0 - smoothstep( 0.0, 1.6, eaves - y ) ) * step( y, eaves );

    // windows
    bool fits = ! edge && ( look == ${LOOK.glass} || vWall.x > 1.2 && ! has( ${BLIND} ) ), open = fits && level >= 0.0 && level < floors;
    bool door = false;
    if ( ! shops && y < ground && ground < eaves ) { level = -1.0; in2.y = y - 0.55; open = fits; door = fits && has( ${FRONT} ) && vWall.z < 1.5 && vWall.x > 7.0 && look != ${LOOK.plain} && col == floor( vWall.x / bay * 0.5 ); }
    vec2 half2 = vGrid.zw, mid = vec2( 0.0, vForm.z + half2.y ), size = half2; float depth = vForm.y * near; bool shop = false;
    if ( low ) {
      // shop fronts are wider than the bays above them
      float n = max( 1.0, floor( vWall.x / 5.2 + 0.5 ) ), k = vWall.x / n; col = floor( u / k ); in2 = vec2( u - ( col + 0.5 ) * k, y ); bay = k;
      size = vec2( k * 0.5 - 0.32, 1.32 ); mid = vec2( 0.0, 0.42 + size.y ); depth = 0.3 * near; open = true; level = -1.0; shop = true;
    }
    if ( door ) { in2.y = y; size = vec2( min( bay * 0.44, 1.3 ), 1.4 ); mid = vec2( 0.0, 1.45 ); depth = 0.45 * near; }
    vec3 id = vec3( col, level, seed ); float own = hash( id ), more = hash( id + 17.0 );
    if ( open ) {
      vec2 d = in2 - mid, e = d + slide * depth; // on the wall, and on the glass behind it
      float hole = shop ? within( d, size, w ) : mix( row( u / bay, 2.0 * size.x / bay, w.x / bay ) * row( ( in2.y - mid.y ) / storey + 0.5, 2.0 * size.y / storey, w.y / storey ), within( d, size, w ), near );
      float pane = mix( 1.0, within( e, size, w ), near );
      if ( look == ${LOOK.old} && ! shop ) {
        // frames of plaster, a ledge above and a sill below
        float rim = within( d, size + 0.17, w ), lid = within( d - vec2( 0.0, size.y + 0.36 ), vec2( size.x + 0.3, 0.12 ), w ), sill = within( d + vec2( 0.0, size.y + 0.1 ), vec2( size.x + 0.26, 0.07 ), w );
        base *= 1.0 + ( 0.22 * rim + 0.4 * lid + 0.4 * sill - 0.45 * within( d - vec2( 0.0, size.y + 0.17 ), vec2( size.x + 0.3, 0.07 ), w ) - 0.3 * within( d + vec2( 0.0, size.y + 0.26 ), vec2( size.x + 0.26, 0.09 ), w ) ) * near;
      }
      if ( ( look == ${LOOK.stone} || look == ${LOOK.brick} || look == ${LOOK.state} ) && ! shop ) {
        float sill = within( d + vec2( 0.0, size.y + 0.08 ), vec2( size.x + 0.14, 0.07 ), w ), rim = within( d, size + 0.11, w );
        base *= 1.0 + ( 0.42 * sill + 0.16 * rim - 0.4 * within( d + vec2( 0.0, size.y + 0.2 ), vec2( size.x + 0.14, 0.05 ), w ) ) * near;
      }
      if ( hole > 0.0 ) {
        // the reveal, darker above and lighter below
        vec3 side = base * ( e.y > size.y ? 0.25 : e.y < - size.y ? 1.15 : 0.55 );
        // frames
        float bar = look == ${LOOK.old} ? max( within( e.x, 0.045, w.x ), within( e.y - size.y * 0.36, 0.04, w.y ) ) : look == ${LOOK.slab} || look == ${LOOK.state} || look == ${LOOK.stone} ? max( within( e.x, 0.035, w.x ), look == ${LOOK.slab} ? 0.0 : within( e.y - size.y * 0.42, 0.03, w.y ) ) : look == ${LOOK.modern} || look == ${LOOK.office} ? within( e.x + size.x * 0.34, 0.035, w.x ) : 0.0;
        if ( shop ) bar = max( within( abs( e.x ) - size.x * 0.34, 0.035, w.x ), within( e.y - size.y * 0.62, 0.03, w.y ) );
        bar = max( bar, 1.0 - within( e, size - 0.06, w ) ) * near;
        // lit in groups: a flat, or half a storey of an office
        float wide = look == ${LOOK.glass} ? 6.0 : look == ${LOOK.office} || look == ${LOOK.modern} ? 4.0 : 2.0; vec3 group = vec3( floor( ( col + floor( more * 0.99 ) ) / wide ), level, seed + 5.0 ); float gh = hash( group );
        float share = min( 1.0, vWall.w * ( gh < 0.5 ? 0.22 : 1.78 ) ), one = ( 1.0 - smoothstep( 0.35, 0.8, max( w.x / bay, w.y / storey ) ) );
        float on = shop ? step( 0.22, own ) : mix( share, step( own, share ), one );
        if ( look == ${LOOK.glass} ) on = mix( vWall.w, gh < 0.4 ? step( own, 0.85 ) : step( own, 0.05 ), one );
        if ( look == ${LOOK.glass} && vHouse.z < 16.0 ) on = 0.8;
        if ( door ) on = 1.15; else if ( shop ) on = max( on, 0.06 );
        float th = hash( group + 3.0 ); vec3 colour = tint( shop ? fract( own * 7.0 ) : vWall.w > 1.0 ? 0.6 : th );
        // very few change: a television, a tube that is about to go
        if ( more > 0.95 && ! has( ${QUIET} ) ) on *= 0.62 + 0.38 * sin( uTime * ( 0.6 + own ) + own * 40.0 ) * sin( uTime * 0.37 + own * 9.0 );
        vec3 light = vec3( 0.62 ), from = street * 0.55 + vec3( 0.032, 0.028, 0.06 ), dark = from * 0.3; float off = shop ? 0.0 : 1.0 - min( on, 1.0 );
        #ifdef PLAIN
        light *= shop ? ( 0.5 + 0.35 * in2.y ) * ( 1.0 - 0.6 * joint( in2.y, 0.52, 0.09, w.y ) ) : 0.75 + 0.35 * smoothstep( 0.0, storey, in2.y );
        if ( shop ) bar = max( within( abs( d.x ) - size.x * 0.34, 0.05, w.x ), within( d.y - size.y * 0.62, 0.04, w.y ) );
        #endif
        #ifdef ROOMS
        if ( near > 0.0 ) {
          float n = shop ? 1.0 : wide, rw = bay * n; vec2 at = clamp( vec2( e.x + bay * 0.5 + ( shop ? 0.0 : mod( col, n ) * bay ), e.y + mid.y ), vec2( 0.02 ), vec2( rw, storey ) - 0.02 ), high = vec2( rw, shop ? 3.6 : storey - 0.25 );
          if ( on > 0.02 ) light = mix( light, room( at, inside, high, shop ? 5.5 : 3.8, own, shop ), near );
          if ( off > 0.0 ) dark = mix( dark, unlit( at, inside, high, 3.8, hash( vec3( floor( col / n ), level, seed ) ), from ), near );
        }
        #endif
        // curtains and blinds
        if ( ! shop && more < 0.5 ) { float c = look == ${LOOK.office} || look == ${LOOK.glass} ? step( size.y * ( more * 3.0 - 0.6 ), e.y ) * ( 0.75 + 0.25 * mix( 0.5, sin( e.y * 60.0 ), near ) ) : step( size.x * ( 0.35 + more ), abs( e.x ) ) * ( 0.8 + 0.2 * sin( e.x * 70.0 ) * near ); float over = step( 0.01, c ) * 0.85; light = mix( light, vec3( 0.5 ) * c, over ); dark = mix( dark, from * 0.5 * c, over ); }
        // weak from the front, strong at a flat angle, where both panes of a window add up; the front of a tower is coated and shows more
        float front = look == ${LOOK.glass} ? 0.15 : look == ${LOOK.modern} || look == ${LOOK.office} ? 0.1 : 0.07, fr = front + ( 1.0 - front ) * pow( max( 1.0 - vn, 0.0 ), 4.0 ), drop = 0.0, lip = 0.0;
        #ifdef ROOMS
        // no two casements hang the same way, so what they show breaks off from one to the next; the glass of old houses is wavy, and there is rain on all of it
        vec2 leaf = shop ? step( size * vec2( 0.34, 0.62 ), vec2( abs( e.x ), e.y ) ) * vec2( sign( e.x ), 1.0 ) : step( vec2( look == ${LOOK.modern} || look == ${LOOK.office} ? - size.x * 0.34 : 0.0, size.y * 0.39 ), e );
        float lie = hash( vec3( leaf * 3.0, own * 97.0 ) ), wet = 1.0 - smoothstep( 0.004, 0.012, px ); vec4 wave = texture2D( uGrain, e * 0.19 + own * 7.0 );
        vec2 lean = ( ( vec2( lie, fract( lie * 43.0 ) ) - 0.5 ) * 0.035 + ( wave.ra - 0.5 ) * ( look == ${LOOK.old} && ! shop ? 0.07 : 0.012 ) ) * near;
        if ( wet > 0.0 ) { vec3 d = rain( e, own, size.y, 0.45 * wave.b ); lean += d.xy * wet; drop = min( d.z, 1.0 ) * wet; }
        vec3 glass = mirrored( vRay + cameraPosition, reflect( V, normalize( vOut + T * lean.x + vec3( 0.0, lean.y, 0.0 ) ) ), mix( 4.5, 0.9, near ), street );
        fr = mix( fr, 0.4, drop * 0.7 ); lip = within( max( abs( e.x ) - size.x, abs( e.y ) - size.y ) + 0.067, 0.007, px ) * near * ( 0.6 - 0.45 * e.y / size.y );
        #else
        vec3 glass = mirrored( vec3( 0.0 ), reflect( V, vOut ), 0.0, street );
        #endif
        vec3 shine = colour * light * on * ( shop ? 1.75 : 1.35 );
        // the light of the street lies on the wet dust of the pane and on the edge of the frame around it
        pkGlow += hole * pane * ( 1.0 - bar ) * ( glass * fr + ( shine + dark * off ) * ( 1.0 - fr ) * ( 1.0 - 0.28 * drop ) + street * 0.02 * ( 0.4 + g.b ) + lip * ( from * 0.7 + shine * 0.25 ) );
        base = mix( base, mix( side, vec3( 0.012, 0.013, 0.018 ), pane * ( 1.0 - bar * 0.4 ) ), hole );
        // light that falls on the reveal
        pkGlow += hole * ( 1.0 - pane ) * side * colour * on * 1.5;
        if ( shop ) pkGlow += colour * on * ( 1.0 - hole ) * 0.05 * exp( - max( 0.0, abs( d.y ) - size.y ) * 2.0 );
      }
      if ( door ) {
        // a frame of light around the entrance, and what it throws on the wall
        float rim = length( max( abs( d ) - size, 0.0 ) ), inner = max( abs( d.x ) - size.x, abs( d.y ) - size.y ); vec3 hue = has( ${QUIET} ) ? vec3( 0.0 ) : vHouse.w == ${LOOK.state}.0 ? vec3( 1.0, 0.62, 0.3 ) * 0.55 : uNeon[ int( fract( vHouse.y * 29.0 ) * 4.9 ) ];
        pkGlow += hue * ( 2.2 * within( inner - 0.14, 0.035, px ) * step( 0.0, inner ) + step( 0.0, inner ) * exp( - rim * 2.6 ) * ( 0.05 + 2.2 * base ) );
      }
      if ( look == ${LOOK.glass} && ! shop ) base = mix( base, vTone * 0.5, 0.5 );
    }
    if ( low && y > 3.12 && y < 4.35 ) {
      base = mix( vTone, vec3( 0.05, 0.05, 0.065 ), 0.75 ) * ( 0.8 + 0.4 * g.r ) * ( 1.0 + 0.7 * within( y - 4.29, 0.05, w.y ) );
      if ( hash( vec3( seed, 4.0, 9.0 ) ) < 0.55 && ! has( ${QUIET} ) ) { float d = abs( y - 3.2 ); pkGlow += uNeon[ int( fract( vHouse.y * 17.0 ) * 3.9 ) ] * ( 1.9 * within( d, 0.03, w.y ) + 0.1 * exp( - d * 3.0 ) ); }
    }
    if ( look <= ${LOOK.stone} || look == ${LOOK.state} ) {
      // cornice and string course with their shadows
      float a = within( y - eaves + 0.28, 0.24, w.y ), b = within( y - ground + 0.05, 0.16, w.y ); base *= 1.0 + 0.45 * a + 0.3 * b - 0.5 * within( y - eaves + 0.68, 0.16, w.y ) - 0.4 * within( y - ground + 0.3, 0.09, w.y );
    }
    if ( vHouse.w == ${LOOK.canopy}.0 && y < eaves && ! open ) {
      // the walls of porches and kiosks and the edges of roofs: dark metal in wide panels, at the memorial slats of wood
      if ( has( ${QUIET} ) && ! edge ) base = vec3( 0.21, 0.16, 0.13 ) * ( 0.75 + 0.5 * g.b ) * ( 1.0 - 0.75 * joint( u, 0.14, 0.035, w.x ) );
      else base = vec3( 0.075, 0.08, 0.095 ) * ( 0.7 + 0.6 * g.b ) * ( 1.0 - 0.6 * joint( u, 1.2, 0.03, w.x ) );
    }
    // splashes and damp near the ground
    float damp = 1.0 - smoothstep( 0.1, 1.5 + far4.r, y ); base *= 1.0 - 0.5 * damp;
    // below the tent of the Sony Center its light falls on all that looks to the court
    vec3 sail = tentAt( vAt.zw, uTime ); pkGlow += sail * ( 0.05 + 1.6 * base ) * ( 0.3 + 0.02 * min( y, 45.0 ) );

    // the glow of the city itself: no front is black, also where no lamp reaches
    pkGlow += base * mix( vec3( 0.2, 0.1, 0.17 ), vec3( 0.07, 0.08, 0.2 ), smoothstep( 0.0, 45.0, y ) ) * 1.1;
    if ( look == ${LOOK.brick} ) {
      // lamps on ledges, one stage above the other, that shine up along the piers between the windows
      float stage = 6.0 * storey, h = y < ground ? y + 2.0 : mod( y - ground, stage ), pier = 0.5 - 0.5 * cos( u / vGrid.x * 6.2832 );
      pkGlow += base * vec3( 1.0, 0.5, 0.24 ) * exp( - h / ( stage * 0.42 ) ) * ( 0.45 + 1.1 * ( 1.0 - pier ) ) * ( has( ${QUIET} ) ? 0.0 : 2.1 ) * ( eaves > 24.0 ? 1.0 : 0.6 );
    }
    // strips of light on newer houses
    if ( has( ${FRONT} ) && ! has( ${QUIET} ) && vHouse.w < ${LOOK.state}.0 && vWall.x > 6.0 && eaves > 9.0 ) {
      // below the eaves, up both corners, all around, or a ring every few storeys. A swell of light runs along all of them.
      bool late = look >= ${LOOK.glass}; float kind = late ? vHouse.y : vHouse.y * 2.2, edge = min( u - 0.22, vWall.x - 0.22 - u ), roof = eaves - 0.62 - y, k = storey * ( vHouse.x > 0.5 ? 4.0 : 6.0 ), ring = ( fract( ( y - ground ) / k + 0.5 ) - 0.5 ) * k - 0.02;
      vec3 neon = uNeon[ int( fract( vHouse.x * 13.0 ) * ( late ? 4.9 : 3.6 ) ) ]; vec2 d = vec2( 99.0 );
      if ( kind < 0.3 ) d.y = roof; else if ( late && kind < 0.72 ) { d.x = edge; if ( kind > 0.45 ) d.y = roof; } else if ( late && kind < 0.94 ) d.y = ring;
      if ( d.x == edge && y > eaves - 0.6 ) d.x = 99.0;
      d = abs( d ); float swell = 1.0 + 1.3 * exp( - 7.0 * fract( ( d.x < d.y ? y : u ) / 48.0 - uTime * 0.16 + vHouse.x ) );
      pkGlow += neon * ( 1.0 - uCalm ) * ( 2.3 * swell * max( within( d.x, 0.05, w.x ), within( d.y, 0.05, w.y ) ) + 0.55 * exp( - min( d.x, d.y ) * 1.6 ) * vTone );
    }
    // state and culture stand in warm light from below
    if ( look == ${LOOK.state} || look == ${LOOK.modern} ) { float up = exp( - y / 13.0 ) * ( 0.8 - 0.2 * cos( u / vGrid.x * 6.2832 ) * ( 1.0 - smoothstep( 2.0, 9.0, y ) ) ); pkGlow += base * vec3( 1.0, 0.66, 0.36 ) * up * ( has( ${QUIET} ) ? 0.35 : look == ${LOOK.state} ? 2.1 : 1.6 ); }
  }
  pkGlow = clamp( pkGlow + base * street * 1.7, 0.0, 40.0 );
  diffuseColor.rgb = base * dull;
}`;

/** Dirt, grain, streaks and puddles that repeat, one in each channel, with a mean of about a half. */
function grain(): DataTexture {
  const n = 256, px = new Uint8Array(n * n * 4), rng = new Rng(77), sum = new Float32Array(n * n);
  const layer = (channel: number, octaves: readonly [number, number, number][]) => {
    sum.fill(0); let all = 0;
    for (const [cx, cy, power] of octaves) {
      const v = Float32Array.from({ length: cx * cy }, () => rng.next()); all += power;
      for (let j = 0; j < n; j++) {
        const y = (j / n) * cy, y0 = Math.floor(y), fy = y - y0, sy = fy * fy * (3 - 2 * fy), r0 = y0 * cx, r1 = ((y0 + 1) % cy) * cx;
        for (let i = 0; i < n; i++) { const x = (i / n) * cx, x0 = Math.floor(x), fx = x - x0, sx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % cx, a = v[r0 + x0], b = v[r1 + x0]; sum[j * n + i] += power * (a + (v[r0 + x1] - a) * sx + (b + (v[r1 + x1] - b) * sx - a - (v[r0 + x1] - a) * sx) * sy); }
      }
    }
    for (let i = 0; i < n * n; i++) px[i * 4 + channel] = 255 * Math.min(1, Math.max(0, (sum[i] / all - 0.5) * 1.5 + 0.5));
  };
  layer(0, [[4, 4, 1], [9, 9, 0.7], [21, 21, 0.45], [64, 64, 0.25]]); layer(1, [[128, 128, 1], [64, 64, 0.6]]); layer(2, [[96, 5, 1], [40, 3, 0.8]]); layer(3, [[5, 5, 1], [11, 11, 0.5], [30, 30, 0.2]]);
  const t = new DataTexture(px, n, n, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** The one material of all houses, near and far. */
export function houseMaterial(s: Shared, around: Surroundings['uniforms']): { material: MeshLambertMaterial; texture: DataTexture } {
  const looks = Object.keys(LOOK) as (keyof typeof LOOK)[], texture = grain(), material = new MeshLambertMaterial({ color: '#ffffff' });
  const uniforms = {
    ...around,
    uTime: s.uniforms.uTime, uCalm: s.uniforms.uCalm, uGlow: s.uniforms.uGlow, uGrain: { value: texture }, uNeon: { value: NEON.map((c) => new Color(...c)) },
    uForm: { value: FORM.flatMap((f) => [new Vector4(f[0], f[1], f[2], f[3]), new Vector4(f[4], f[5], f[6], f[7])]) }, uTones: { value: looks.flatMap((k) => TONES[k].map((c) => new Color(c))) },
  };
  material.customProgramCacheKey = () => 'pk-houses';
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}`).replace('#include <color_fragment>', FRAG).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pkGlow;');
  };
  return { material, texture };
}
