import { Color } from 'three';
import { BLIND, type Extra, FRONT, LOOK, QUIET, type Uniforms } from './BuildingsShape';
import { FINE } from './StreetsTexture';

/**
 * WALLS: what the walls of the houses are made of, which colour they have and how the night lies on them.
 * One of four files (the others: BuildingsWindows, BuildingsArt, BuildingsLight) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `wl`, a new uniform
 * with `uWl`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 *
 * Every house takes one of the eight colours of its look with vRnd.x, divides its front with vRnd.y (pilasters, bands, fields, a base of another colour) and is as old as vRnd.z says.
 */

type Eight = readonly [string, string, string, string, string, string, string, string];
/** Eight colours of the wall for each look, as Berlin has them. The memorial, the roofs on posts and the parliament have the four they always had, twice. */
const TONES: Record<keyof typeof LOOK, Eight> = {
  // plaster: ochre, old rose, sage, grey-blue, cream, oxblood, grey that nobody has painted for long, sand
  old: ['#d8a94a', '#d58e84', '#8fb07e', '#7f9fc4', '#eadbb4', '#b4553f', '#a39c92', '#d2b98c'],
  // sandstone in yellow, grey and red, shell limestone, travertine, a dark green stone, buff, pale limestone
  stone: ['#d6b77c', '#a9a69c', '#bd7c5a', '#c0b6a0', '#e4d2ac', '#75857e', '#cba26a', '#e4dfd2'],
  // red, orange, dark red, yellow, clinker that is nearly violet, red, yellow, brown
  brick: ['#ab4631', '#c76a38', '#75372b', '#d0a652', '#4d3344', '#b8543c', '#d8b464', '#8e583e'],
  // concrete, washed gravel, brown tiles, white; and renovated: yellow, green, blue and salmon render
  slab: ['#9b9da0', '#baa986', '#8e684a', '#cdcfcc', '#dfc370', '#98c492', '#82a0c0', '#d99a7c'],
  // what holds the glass: graphite, steel blue, bronze, silver, bottle green, copper, teal, warm grey
  glass: ['#555b6b', '#4d74a4', '#96703f', '#9aa1ab', '#35584b', '#b3612f', '#2c6b78', '#787068'],
  // panels of a curtain wall: graphite, bronze, aluminium, travertine, night blue, petrol, oxide red, concrete
  office: ['#50535f', '#9a783f', '#aab1b6', '#d0c09a', '#33508a', '#36888a', '#8a3c30', '#8d8982'],
  // the state builds in stone and none of it is loud: sandstone in yellow, limestone, travertine, red sandstone, buff, a grey-green one, dark tuff, and a limestone that is nearly white
  state: ['#cdb07a', '#a9a79f', '#ddd0b2', '#b0826a', '#c2a172', '#9aa192', '#857f78', '#e2ded2'],
  // plates of pale stone, fibre cement and fair-faced concrete
  modern: ['#d9d9d4', '#a8acb1', '#8f908c', '#d8c9a6', '#b9bcbf', '#c9c6bd', '#9da3aa', '#e2dfd6'],
  // sheds and plant: concrete, grey render, zinc sheet, green sheet, bricks, rusty sheet, cream render, blue sheet
  plain: ['#5d6066', '#6d6a64', '#737a82', '#3f5a4c', '#7c4a3a', '#7a4f36', '#8d856f', '#48607a'],
  memorial: ['#4a4c50', '#505257', '#45474b', '#4d4f53', '#4a4c50', '#505257', '#45474b', '#4d4f53'], canopy: ['#3a3f4a', '#3a3f4a', '#343945', '#404552', '#3a3f4a', '#3a3f4a', '#343945', '#404552'],
  // the baroque city: render in yellow, old rose, pale green, white, ochre, pink, apricot and grey-blue
  baroque: ['#e2c36c', '#d99a90', '#b9c69a', '#ece4cf', '#d8a94a', '#dda3a0', '#e3b888', '#a9b8c6'],
  // pale stone, a little yellow or grey, and a red sandstone
  museum: ['#e0d3b4', '#cfc6b2', '#e6dcc2', '#bdb6a6', '#d8c496', '#c9c3b8', '#c08e70', '#ece6d6'],
  church: ['#d6cdb8', '#c4bda9', '#dfd6c0', '#b8b0a0', '#d6cdb8', '#c4bda9', '#dfd6c0', '#b8b0a0'],
  palace: ['#b5a58a', '#b5a58a', '#b5a58a', '#b5a58a', '#b5a58a', '#b5a58a', '#b5a58a', '#b5a58a'],
};

/** For the vertex shader: it runs once for each corner and not for each pixel, so what is decided here costs nothing on any level. */
export const WL_VERT = /* glsl */`
uniform vec3 uTones[ ${Object.keys(LOOK).length * 8} ];
/** The colour of a house. own are the three numbers of the house that the old code uses, rnd four more, all from 0 to 1. */
vec3 wlTone( int look, vec3 own, vec4 rnd ) {
  // the memorial, the roofs on posts and the parliament keep the colour they had. Every other house has one of the eight colours of its look, no two quite the same, and one that nobody has painted for long is darker.
  bool kept = look >= ${LOOK.memorial} && look <= ${LOOK.palace};
  return uTones[ look * 8 + ( kept ? int( own.x * 3.999 ) : int( rnd.x * 7.999 ) ) ] * ( kept ? vec3( look == ${LOOK.memorial} ? 1.0 : mix( 0.42, 0.62, own.z ) ) : ( 0.93 + 0.14 * rnd.wyz ) * mix( 0.46, 0.36, rnd.z ) );
}`;

export const WL_FRAG = /* glsl */`
/** How much of the pixel lies nearer than h to the line between two bays: a pilaster, a post, a joint. */
float wlPier( PkWall F, float h ) { return within( abs( F.in2.x ) - F.bay * 0.5, h, F.w.x ); }
/** The same for the line between two storeys. */
float wlFloor( PkWall F, float h ) { return within( min( F.in2.y, F.storey - F.in2.y ), h, F.w.y ); }
#ifndef PLAIN
uniform mediump sampler2DArray uFine;
/** The light on a joint of the width wide every so many metres, with the edges of the stones on both sides of it: the one below catches the light, the one above lies in its own shadow. Nothing from afar. */
float wlLip( float x, float every, float wide, float w ) { float s = ( fract( x / every + 0.5 ) - 0.5 ) * every, h = wide * 0.45; return ( 0.38 * within( s + wide * 0.5 + h, h, w ) - 0.3 * within( s - wide * 0.5 - h, h, w ) ) * ( 1.0 - smoothstep( 0.1, 0.4, w / wide * 0.25 ) ); }
#endif
/** What the wall is made of: gets the colour of the house and gives back that of the pixel, before the windows are cut into it. */
vec3 wlWall( PkWall F, vec3 base ) {
  int look = F.look; vec2 at = F.at; float y = at.y, u = at.x, px = F.px, near = F.near, seed = F.seed, ground = F.ground, storey = F.storey, bay = F.bay, top = F.top, eaves = F.eaves; vec2 w = F.w, in2 = F.in2; vec4 g = F.grain, far4 = F.coarse;
  // of the house: which of its eight colours, how its front is divided, how long ago it was painted, how light it is; and how much the surface shines
  float pick = floor( vRnd.x * 7.999 ), plan = vRnd.y, age = vRnd.z, lum = dot( vTone, vec3( 0.3, 0.5, 0.2 ) ), gloss = 0.0;
  // clouds in the colour as wide as the house, grain, and on a wall that was not painted for long clouds as wide as a room; the state keeps its houses clean
  float cloud = 0.74 + 0.36 * far4.r + 0.16 * g.g + ( look == ${LOOK.state} ? 0.0 : ( g.r - 0.5 ) * 0.3 * age );
  bool low = y < ground, front = has( ${FRONT} ) && ! has( ${BLIND} ), loud = ! has( ${QUIET} );
  #ifndef PLAIN
  // From close by: rough render, concrete and bricks have the grain of the asphalt, stone that of granite; limestone and travertine lie in layers with pores in them.
  float close = 1.0 - smoothstep( 0.005, 0.02, px ), rub = 0.0; vec4 fine4 = vec4( 0.5 ); vec2 slope = vec2( 0.0 ); bool rock = look == ${LOOK.stone} || look == ${LOOK.state} || look == ${LOOK.modern} && pick < 4.0;
  if ( close > 0.0 && look != ${LOOK.glass} && look != ${LOOK.office} ) {
    vec2 tile = rock ? vec2( pick == 3.0 || pick == 4.0 ? 1.7 : 0.55, 0.42 ) : vec2( look == ${LOOK.old} && plan < 0.4 ? 0.8 : 0.5 ); fine4 = textureGrad( uFine, vec3( at / tile, rock ? ${FINE.grit[0]}.0 : ${FINE.tar[0]}.0 ), pkDx / tile, pkDy / tile );
    slope = ( fine4.rg - 0.5 ) * close; rub = ( fine4.b - ( rock ? 0.5 : 0.42 ) ) * close;
    // what was laid by hand has no edge as straight as a ruler
    y += ( g.g - 0.5 ) * 0.007 * close; u += ( g.r - 0.5 ) * 0.007 * close;
  }
  #endif
  if ( look == ${LOOK.old} ) {
    // its second colour: dark on a pale wall, the white of stucco on a strong one
    vec3 trim = lum > 0.21 ? base * 0.6 : mix( vec3( 0.27, 0.255, 0.22 ), base * 1.6, 0.35 );
    if ( has( ${BLIND} ) ) {
      // the wall that the next house was to be built against: rough grey render, and common bricks where it has come off
      base = mix( vec3( 0.16, 0.155, 0.15 ), vec3( 0.17, 0.1, 0.08 ) * ( 1.0 - 0.4 * joint( y, 0.077, 0.014, w.y ) ), smoothstep( 0.46, 0.54, far4.a * 0.75 + g.r * 0.25 ) );
    } else if ( low ) {
      // the ground floor is cut in bands like blocks of stone, on every second house in the second colour; a dark plinth below it
      if ( fract( plan * 2.0 ) < 0.5 ) base = mix( base, trim, 0.8 );
      base *= ( 1.0 - 0.5 * joint( y, 0.46, 0.05, w.y ) ) * ( 1.0 - 0.3 * step( y, 0.55 ) );
      #ifndef PLAIN
      base *= 1.0 + wlLip( y, 0.46, 0.05, w.y );
      #endif
    } else if ( front ) {
      // pilasters between the bays, a band at every floor, a frieze of long panels below the eaves
      float t = plan > 0.45 ? wlPier( F, 0.27 ) * step( y, eaves - 0.6 ) : 0.0;
      if ( fract( plan * 4.0 ) > 0.45 ) t = max( t, within( in2.y - 0.15, 0.15, w.y ) * step( y, top + 0.4 ) );
      if ( fract( plan * 8.0 ) > 0.5 && y > top && top + 1.9 < eaves ) t = max( t, within( y - top - 0.85, 0.3, w.y ) * ( 1.0 - wlPier( F, 0.3 ) ) );
      base = mix( base, trim, t );
    }
  } else if ( look == ${LOOK.stone} || look == ${LOOK.state} ) {
    // courses of ashlar, on each house as high as its quarry cut them; every block has a tone of its own, and that is what is seen of them from across the street.
    // The parliament has the courses it always had; elsewhere the ground floor of many is of rough blocks with deep joints.
    bool palace = vWall.w > 1.0, boss = ! palace && low && fract( plan * 2.0 ) < 0.6;
    float high = palace ? 0.62 : boss ? 0.72 : 0.42 + 0.07 * floor( plan * 5.99 ), r = floor( y / high ), x = u + mod( r, 2.0 ) * high, own = 0.5;
    #ifndef PLAIN
    own = mix( 0.5, hash( vec3( floor( x / ( high * 2.0 ) ), r, seed ) ), near );
    #endif
    base *= palace ? 0.9 + 0.2 * own : 0.82 + 0.36 * own;
    base *= 1.0 - 0.45 * max( joint( y, high, boss ? 0.07 : 0.025, w.y ), joint( x, high * 2.0, boss ? 0.06 : 0.02, w.x ) );
    #ifndef PLAIN
    base *= 1.0 + wlLip( y, high, boss ? 0.07 : 0.025, w.y ) - 0.6 * wlLip( x, high * 2.0, boss ? 0.06 : 0.02, w.x ); if ( boss ) { slope *= 2.2; rub *= 1.3; }
    #endif
    if ( boss ) base *= 0.84;
    // flat pilasters as high as the house
    else if ( ! palace && ! low && front && plan > 0.5 ) base *= 1.0 + 0.2 * wlPier( F, 0.3 ) * step( y, eaves - 0.6 );
    // a few are built of two stones in bands, every third course of the darker one
    if ( look == ${LOOK.stone} && ! low && fract( plan * 4.0 ) < 0.3 && mod( r, 3.0 ) < 0.5 ) base *= 0.64;
  } else if ( look == ${LOOK.brick} ) {
    float r = floor( y / 0.077 ), x = u + mod( r, 2.0 ) * 0.125;
    #ifndef PLAIN
    base *= mix( 1.0, 0.68 + 0.64 * hash( vec3( floor( x / 0.25 ), r, seed ) ), 1.0 - smoothstep( 0.02, 0.07, px ) );
    #endif
    // fired unevenly: clouds of darker bricks, which are seen from afar
    base *= mix( vec3( 0.74, 0.68, 0.76 ), vec3( 1.2, 1.15, 1.06 ), g.r );
    // pale mortar between dark bricks, dark between the others
    base = mix( base, lum < 0.07 ? vec3( 0.24, 0.225, 0.2 ) : vec3( 0.13, 0.115, 0.105 ), 0.7 * max( joint( y, 0.077, 0.011, w.y ), joint( x, 0.25, 0.01, w.x ) ) );
    #ifndef PLAIN
    base *= 1.0 + 1.3 * wlLip( y, 0.077, 0.011, w.y ); // the mortar lies deeper than the bricks
    #endif
    if ( low ) base *= 0.8;
    else if ( front && plan < 0.4 ) base = mix( base, lum > 0.15 ? vec3( 0.16, 0.08, 0.065 ) : vec3( 0.27, 0.24, 0.19 ), within( in2.y - 0.12, 0.12, w.y ) * step( y, top + 0.3 ) ); // bands of stone at the floors, of red bricks on yellow ones
    else if ( front && plan > 0.7 ) { vec2 q = abs( fract( vec2( u + y, u - y ) / 1.4 ) - 0.5 ) * 0.99; base *= 1.0 - 0.5 * within( min( q.x, q.y ), 0.045, px * 1.4 ); } // a net of dark glazed headers
  } else if ( look == ${LOOK.slab} ) {
    // every slab came out of its mould a little different
    base *= 0.84 + 0.32 * hash( vec3( F.cell, seed ) );
    // insulation under new render hides the joints of the renovated ones
    if ( pick < 3.5 ) base *= ( 1.0 - 0.6 * max( wlFloor( F, 0.025 ), wlPier( F, 0.025 ) ) ) * ( 1.0 - 0.3 * g.b * ( 1.0 - smoothstep( 0.0, 1.0, in2.y / storey ) ) );
    #ifndef PLAIN
    // small glazed tiles
    if ( pick == 2.0 ) base *= 1.0 - 0.4 * near * max( joint( u, 0.15, 0.015, w.x ), joint( y, 0.15, 0.015, w.y ) );
    #endif
    if ( pick == 2.0 ) gloss = 0.7;
    // colour: a band below the windows of every floor, up every third or fourth bay, a chequer, or a zigzag of whole slabs across the front. Where the city is quiet, only the band.
    float how = vRnd.w, under = step( in2.y, 0.9 ), field = 0.0;
    if ( how >= 0.3 && y <= top ) {
      if ( how < 0.55 || ! loud ) field = under;
      else if ( how < 0.72 ) field = step( mod( F.cell.x + floor( plan * 3.99 ), 3.0 + floor( vHouse.x * 1.99 ) ), 0.5 );
      else if ( how < 0.86 ) field = under * mod( F.cell.x + F.cell.y, 2.0 );
      else field = step( mod( F.cell.x + abs( mod( F.cell.y, 6.0 ) - 3.0 ), 4.0 ), 0.5 ) * step( ground, y );
    }
    if ( field > 0.0 ) base *= mix( vec3( 1.0 ), how < 0.5 ? ( vHouse.x > 0.5 ? vec3( 0.5, 0.72, 0.8 ) : vec3( 0.95, 0.6, 0.42 ) ) : 0.66 + 0.4 * cos( 6.2832 * ( plan + vec3( 0.0, 0.33, 0.67 ) ) ), 0.7 * field );
  } else if ( look == ${LOOK.office} ) {
    // a curtain wall of metal, in one of three ways
    if ( plan < 0.4 ) base *= mix( 0.4, 1.0, low ? 0.0 : 1.0 - within( in2.y - vForm.z - vGrid.w, vGrid.w, w.y ) ); // ribbons: light panels below the windows, dark between them
    else if ( plan < 0.75 ) base = mix( base, lum > 0.12 ? base * 0.5 : vec3( 0.27, 0.28, 0.3 ), wlPier( F, bay * 0.5 - vGrid.z ) * step( ground, y ) ) * ( 1.0 - 0.5 * wlFloor( F, 0.015 ) ); // posts of another metal from the street to the roof
    else {
      // cassettes, no two alike; on a few houses of anodised metal, which has another colour from every angle
      float own = hash( vec3( F.cell, seed ) ); base *= 0.82 + 0.36 * own;
      if ( loud && ! low && pick > 4.5 ) base = mix( base, ( lum + 0.05 ) * ( 0.9 + 0.65 * cos( 6.2832 * ( ( 1.0 - abs( dot( F.V, vOut ) ) ) * 1.4 + own * 0.3 + plan * 4.0 + vec3( 0.0, 0.33, 0.67 ) ) ) ), 0.75 );
      base *= 1.0 - 0.5 * max( wlPier( F, 0.015 ), wlFloor( F, 0.015 ) );
    }
    gloss = 1.0;
  } else if ( look == ${LOOK.modern} ) {
    // plates of stone or fibre cement, hung with open joints; fair-faced concrete shows where the ties of its formwork were
    vec2 size = vec2( bay / ( pick < 4.0 ? 2.0 : 1.0 ), storey / ( plan > 0.5 ? 2.0 : 3.0 ) ), q = vec2( u, y - ground ) / size, e = ( 0.5 - abs( fract( q ) - 0.5 ) ) * size;
    base *= ( 0.9 + 0.2 * hash( vec3( floor( q ), seed ) ) ) * ( 1.0 - 0.5 * max( within( e.x, 0.01, w.x ), within( e.y, 0.01, w.y ) ) );
    #ifndef PLAIN
    if ( pick == 2.0 ) base *= 1.0 - 0.6 * near * ( 1.0 - smoothstep( 0.03, 0.05, length( ( abs( fract( q ) - 0.5 ) - 0.3 ) * size ) ) );
    #endif
  } else if ( look == ${LOOK.plain} ) {
    // corrugated sheet in long lengths, or blocks of concrete
    if ( pick > 1.5 && pick != 4.0 && pick != 6.0 ) { base *= ( 0.8 + 0.4 * joint( u, 0.2, 0.1, w.x ) ) * ( 1.0 - 0.4 * joint( y, 2.8, 0.05, w.y ) ); gloss = 0.5; }
    else base *= 1.0 - 0.4 * max( joint( y, 0.25, 0.02, w.y ), joint( u + mod( floor( y / 0.25 ), 2.0 ) * 0.25, 0.5, 0.02, w.x ) );
  } else gloss = 1.0;
  #ifndef PLAIN
  if ( close > 0.0 ) {
    base *= ( 1.0 + ( rock ? 0.75 : 0.45 ) * rub ) * ( 1.0 + clamp( ( rock ? 0.9 : 1.2 ) * ( slope.y + 0.5 * slope.x ), -0.5, 0.5 ) );
    // hairlines in render and concrete that is not new any more
    if ( ( look == ${LOOK.old} || look == ${LOOK.slab} ) && age > 0.3 ) base *= 1.0 - 0.55 * close * within( ( g.a - 0.5 ) * 1.3, 0.0016 + 0.0016 * g.g, px ) * smoothstep( 0.45, 0.6, far4.r * 0.6 + g.r * 0.4 );
  }
  #endif
  // the light of the street does not reach far up, and bricks keep their red there
  base *= cloud * mix( vec3( 1.06, 1.0, 0.94 ), look == ${LOOK.brick} ? vec3( 0.9, 0.8, 0.82 ) : vec3( 0.62, 0.62, 0.74 ), smoothstep( 2.0, 26.0, y ) );
  // what is glazed or of metal shows the sky where the look glances along it, but not where the city is quiet
  if ( gloss > 0.0 && loud ) { float graze = 1.0 - abs( dot( F.V, vOut ) ); base += gloss * vec3( 0.04, 0.05, 0.085 ) * graze * graze * graze; }
  return base;
}
/** Age, once the windows are in: hole is how much of the pixel is a window. Damp near the ground, what the rain washes down from the sills and the eaves, plaster that has come off. */
vec3 wlAge( PkWall F, float hole, vec3 base ) {
  int look = F.look; float y = F.at.y, age = vRnd.z; vec2 in2 = F.in2, w = F.w; vec4 g = F.grain, far4 = F.coarse;
  float damp = 1.0 - smoothstep( 0.1, 1.5 + far4.r, y ); base *= 1.0 - 0.5 * damp;
  // what the state has built and what is of glass or metal is kept clean, a house that was painted last year as well
  float soil = look <= ${LOOK.slab} || look == ${LOOK.plain} ? smoothstep( 0.15, 0.85, age ) * ( 1.0 - hole ) : 0.0;
  if ( soil > 0.0 ) {
    // the rain washes the dust of a sill down the wall, as far as the window underneath
    float d = mod( vForm.z - in2.y, F.storey ), from = y + d;
    if ( from > F.ground && from < F.top && vWall.x > 1.2 && ! has( ${BLIND} ) ) base *= 1.0 - soil * 0.6 * exp( - d ) * ( 0.3 + 1.4 * g.b ) * within( in2.x, vGrid.z + 0.15, w.x );
    // and that of the eaves, further down in some places than in others
    base *= 1.0 - soil * 0.5 * exp( - max( F.eaves - y, 0.0 ) / ( 0.3 + 2.6 * far4.b * g.b ) );
    // on the oldest houses the plaster has come off near the street and below the eaves, and their bricks show
    if ( look == ${LOOK.old} && age > 0.6 && ! has( ${BLIND} ) ) {
      float off = g.a * 0.5 + far4.a * 0.5 + 0.2 * exp( - y * 0.3 ) + 0.14 * exp( ( y - F.eaves ) * 0.6 ) - mix( 1.02, 0.86, age );
      if ( off > 0.0 ) base = mix( base, vec3( 0.135, 0.08, 0.065 ) * ( 0.7 + 0.6 * g.g ) * ( 1.0 - 0.5 * joint( y, 0.077, 0.012, w.y ) ), smoothstep( 0.0, 0.025, off ) * ( 1.0 - hole ) );
    }
  }
  return base;
}
/** The glow of the city itself on a wall or a ledge so many metres above the foot of its house; it is multiplied with their colour. No front is black, also where no lamp reaches.
 * The sky above the city is teal in the north, rose in the south and like embers in the east (SkyDome): a wall takes a little of the side it looks at, so the two sides of a corner differ. */
vec3 wlNight( float y ) {
  float south = dot( vOut.xz, vec2( -0.35, 0.94 ) ), east = max( 0.0, dot( vOut.xz, vec2( 0.97, -0.24 ) ) );
  return mix( vec3( 0.14, 0.13, 0.05 ), vec3( 0.07, 0.075, 0.065 ), min( y / 45.0, 1.0 ) ) + mix( vec3( 0.005, 0.023, 0.055 ), vec3( 0.057, 0.007, 0.061 ), 0.5 + 0.5 * south ) + vec3( 0.038, 0.0, -0.022 ) * east;
}
/** A part that wlExtra.dress has put in front of a wall with a matter from OWN.walls on: at is along it and up from the foot of the house, w the size of the pixel. */
void wlPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {}`;

/** The grading of the night (PostPipeline) makes a dark colour far stronger than it was mixed: what lies between its channels comes out more than twice as wide. So paint is mixed little more than half as strong as it is named above. */
const paint = (hex: string): Color => { const c = new Color(hex), y = (0.3 * c.r + 0.5 * c.g + 0.2 * c.b) ** 0.4; return c.setRGB(c.r ** 0.6 * y, c.g ** 0.6 * y, c.b ** 0.6 * y); };
/** The uniforms of this file. A picture among them is disposed of with the houses. The function may take the Shared of the city as its argument. */
export const wlUniforms = (): Uniforms => ({ uTones: { value: (Object.keys(LOOK) as (keyof typeof LOOK)[]).flatMap((k) => TONES[k].map((c) => (LOOK[k] < LOOK.memorial || LOOK[k] > LOOK.palace ? paint(c) : new Color(c)))) } });
/** What this file adds to the shapes of the houses: more blind walls, boxes in front of walls. See Extra. */
export const wlExtra: Extra = {};
