import { Color, Vector2, Vector4 } from 'three';
import { entryOf, PAINTS } from './BuildingsParts';
import { DOORS, RECIPES, STUFF, SURFACE } from './BuildingsRecipe';
import { ALL, balcony, BLIND, CABIN, chance, ENDS, ENTRY, type Extra, FRONT, gridOf, GUTTER, HANGS, hoodOf, LOOK, MATTER, QUIET, type Uniforms, windowOf } from './BuildingsShape';
import { noStuff } from './BuildingsStuff';

/**
 * WALLS: what the walls of the houses are made of, which colour they have, how they stand forward and back, and how the night lies on them.
 * One of four files (the others: BuildingsWindows, BuildingsArt, BuildingsLight) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `wl`, a new uniform
 * with `uWl`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 *
 * What a look is made of stands in BuildingsRecipe. Every house takes one of the eight walls of its look with vRnd.x, divides its front with vRnd.y (pilasters, bands, fields, a base of another colour) and is as old as vRnd.z says.
 */

const NAMES = Object.keys(LOOK) as (keyof typeof LOOK)[];

/** The glow of the city itself on a wall or a ledge that looks that way, so many metres above the foot of its house; it is multiplied with their colour. No front is black, also where no lamp reaches.
 * The sky above the city is teal in the north, rose in the south and like embers in the east (SkyDome): a wall takes a little of the side it looks at, so the two sides of a corner differ. */
export const NIGHT_GLSL = /* glsl */`
vec3 wlNightOn( vec3 to, float y ) {
  float south = dot( to.xz, vec2( -0.35, 0.94 ) ), east = max( 0.0, dot( to.xz, vec2( 0.97, -0.24 ) ) );
  return mix( vec3( 0.14, 0.13, 0.05 ), vec3( 0.07, 0.075, 0.065 ), min( y / 45.0, 1.0 ) ) + mix( vec3( 0.005, 0.023, 0.055 ), vec3( 0.057, 0.007, 0.061 ), 0.5 + 0.5 * south ) + vec3( 0.038, 0.0, -0.022 ) * east;
}
/** How much light is left where a wall meets the pavement: a dark joint, and above it the edge of what the rain has splashed up, which is not straight. */
float wlFoot( float y, float rough ) { return mix( 0.38, 1.0, smoothstep( -0.3, 0.55, y + 0.3 * ( rough - 0.5 ) ) ); }`;

/** For the vertex shader: it runs once for each corner and not for each pixel, so what is decided here costs nothing on any level. */
export const WL_VERT = /* glsl */`
uniform vec4 uTones[ ${Object.keys(LOOK).length * 8} ];
/** The colour of a house and the number of the surface that has it. own are the three numbers of the house that the old code uses, rnd four more, all from 0 to 1. */
vec4 wlTone( int look, vec3 own, vec4 rnd ) {
  // the memorial, the roofs on posts and the parliament keep the colour they had. Every other house has one of the eight walls of its look, no two quite the same, and one that nobody has painted for long is darker.
  bool kept = look >= ${LOOK.memorial} && look <= ${LOOK.palace};
  return uTones[ look * 8 + ( kept ? int( own.x * 3.999 ) : int( rnd.x * 7.999 ) ) ] * vec4( kept ? vec3( look == ${LOOK.memorial} ? 1.0 : mix( 0.42, 0.62, own.z ) ) : ( 0.93 + 0.14 * rnd.wyz ) * mix( 0.46, 0.36, rnd.z ), 1.0 );
}`;

export const WL_FRAG = /* glsl */`
uniform mediump sampler2DArray uWlStuff; uniform vec4 uWlKind[ ${Object.keys(STUFF).length} ], uWlMade[ ${Object.keys(LOOK).length * 4} ], uWlDoor[ ${NAMES.length * 3} ]; uniform vec3 uWlLeaf[ 7 ]; uniform vec2 uWlDeck[ ${NAMES.length} ];
/** The look of the house as BuildingsRecipe has it. F.look is a coarser one: there palaces, museums and churches are houses of the state. */
int wlLook() { return vBits >> 4; }
/** The door of the house: half its width, its height, how much of that is a lit fan (below 0: it is of glass), and how round its head is. */
vec4 wlDoor() { return uWlDoor[ wlLook() * 3 + int( vRnd.w * 2.999 ) ]; }
/** The shop at u along a front: where its middle is, how wide it is (0: here is the house door), which one it is, and where the house door has its middle. shopsOf in BuildingsShape says the same. */
vec4 wlShop( float u ) {
  float n = max( 1.0, floor( vWall.x / 5.2 + 0.5 ) ), k = vWall.x / n, i = clamp( floor( u / k ), 0.0, n - 1.0 ), from = i * k; if ( vWall.x <= 7.0 || i != floor( n * 0.5 ) ) return vec4( from + k * 0.5, k, i, -9.0 );
  bool all = k - ${ENTRY.toFixed(1)} < 1.9; float zone = all ? k : ${ENTRY.toFixed(1)}, x = from + ( all ? k * 0.5 : wlDoor().x + 0.12 );
  return u - from < zone ? vec4( x, 0.0, i, x ) : vec4( from + ( zone + k ) * 0.5, k - zone, i, x );
}
/** Half the width of the door of a shop that is so wide, as shopDoor in BuildingsParts has it. */
float wlShopDoor( float wide ) { return wide < 3.0 ? 0.0 : wide > 4.6 && fract( vRnd.y * 3.0 ) < 0.5 ? 1.2 : 0.775; }
/** How much of the pixel lies nearer than h to the line between two bays: a pilaster, a post, a joint. */
float wlPier( PkWall F, float h ) { return within( abs( F.in2.x ) - F.bay * 0.5, h, F.w.x ); }
/** The same for the line between two storeys. */
float wlFloor( PkWall F, float h ) { return within( min( F.in2.y, F.storey - F.in2.y ), h, F.w.y ); }
/** Left by wlStuff: which way the surface leans at the pixel, along and up, and how much it shines. */
vec2 wlLean = vec2( 0.0 ); float wlShine = 0.0;
/** A photographed surface in a colour. at is a place on it in metres, dx and dy how far the next pixel is. Mortar between bricks, bricks below render and old paint have a colour of their own. */
vec3 wlStuff( int layer, vec2 at, vec2 dx, vec2 dy, vec3 base ) {
  #ifdef PLAIN
  float far = smoothstep( 0.04, 0.07, max( length( dx ), length( dy ) ) ); if ( far >= 1.0 ) { wlLean = vec2( 0.0 ); wlShine = uWlKind[ layer ].z; return base; } // across the square only its colour is left
  #endif
  #ifndef ROOMS
  // MEDIUM and LOW smooth the edges less: there the grain of the wall is taken from the next smaller picture beyond the other pavement, or it would tremble with each step
  float soft = 1.0 + smoothstep( 0.003, 0.012, max( length( dx ), length( dy ) ) ); dx *= soft; dy *= soft;
  #endif
  vec4 k = uWlKind[ layer ], t = textureGrad( uWlStuff, vec3( at / k.xy + vHouse.xy * 7.0, layer ), dx / k.xy, dy / k.xy ); wlLean = vec2( 0.0 ); wlShine = k.z;
  if ( t.a < 0.1 ) return base; // the picture has not come yet
  float tone = dot( t.rgb, vec3( 0.299, 0.587, 0.114 ) ), other = clamp( t.a * 1.4286 - 0.4286, 0.0, 1.0 ); wlLean = vec2( ( t.b - tone ) * 1.88, ( t.r - tone ) * 2.38 ) * k.w;
  if ( other > 0.0 ) base = mix( base, layer == ${STUFF.bare} ? vec3( 0.125, 0.062, 0.045 ) : layer == ${STUFF.worn} ? base * vec3( 0.7, 0.74, 0.72 ) : dot( base, vec3( 0.3, 0.5, 0.2 ) ) < 0.05 ? vec3( 0.17, 0.155, 0.135 ) : vec3( 0.13, 0.115, 0.105 ), other );
  #ifdef PLAIN
  tone = mix( tone, 0.5, far );
  #endif
  return base * tone * 2.0;
}
/** How much more or less light falls on what leans so. The lamps stand in the street: near the pavement the light comes from above, higher up from below. */
float wlLight( vec2 lean, float y ) { return clamp( 1.0 + dot( lean, vec2( 0.45, clamp( ( 5.5 - y ) * 0.35, -1.0, 1.0 ) ) ), 0.3, 1.9 ); }
/** The light on a joint of the width wide every so many metres, as if the edges of the stones on both sides of it were cut: one catches the light, the other lies in shadow. Nothing from afar. */
float wlLip( float x, float every, float wide, float w ) { float s = ( fract( x / every + 0.5 ) - 0.5 ) * every, h = wide * 0.45; return ( 0.38 * within( s + wide * 0.5 + h, h, w ) - 0.3 * within( s - wide * 0.5 - h, h, w ) ) * ( 1.0 - smoothstep( 0.1, 0.4, w / wide * 0.25 ) ); }

/** What stands forward on a front. wlSd: how far inside the nearest of its edges a place is, in metres, below 0 how far outside; wlEdge: the way that edge looks.
 * Whoever looks along a wall sees pixels that are far wider than high: from afar both ways are measured in pixels instead, and wlPer says how much longer a metre then is, along and up. */
float wlSd; vec2 wlEdge, wlPer = vec2( 1.0 );
void wlNext( float d, vec2 edge ) { if ( d > wlSd ) { wlSd = d; wlEdge = edge; } }
void wlBox( vec2 p, vec2 size ) { vec2 q = ( size - abs( p ) ) * wlPer; wlNext( min( q.x, q.y ), q.x < q.y ? vec2( p.x < 0.0 ? -1.0 : 1.0, 0.0 ) : vec2( 0.0, p.y < 0.0 ? -1.0 : 1.0 ) ); }
/** Gathers it for a place on the front, x is how far that is from the middle of its bay. rel and crown are from the recipe, hood is 1 for a ledge over the window, 2 for a gable, 3 for an arch. */
void wlForward( PkWall F, vec2 at, float x, vec4 rel, vec4 crown, float hood, bool piers, bool bands ) {
  float y = at.y; wlSd = -9.0; wlEdge = vec2( 0.0 );
  // the whole ground floor, and what carries the cornice
  wlBox( vec2( 0.0, y ), vec2( 999.0, F.ground ) ); wlBox( vec2( 0.0, y - F.eaves ), vec2( 999.0, 0.66 ) );
  if ( piers ) wlBox( vec2( x < 0.0 ? x + F.bay * 0.5 : x - F.bay * 0.5, 0.0 ), vec2( rel.y, 999.0 ) );
  if ( bands ) wlBox( vec2( 0.0, mod( y - F.ground + F.storey * 0.5, F.storey ) - F.storey * 0.5 ), vec2( 999.0, rel.z ) );
  // the storey below the roof is too low for windows: a ledge where it begins, and a panel over every bay
  float rest = F.eaves - 0.66 - F.top; if ( rest > 0.9 && y > F.top - 0.2 ) { wlBox( vec2( 0.0, y - F.top - 0.06 ), vec2( 999.0, 0.12 ) ); vec2 p = vec2( x, y - F.top - 0.06 - rest * 0.5 ), s = vec2( F.bay * 0.5 - 0.5, min( rest * 0.5 - 0.3, 0.75 ) ); if ( s.y > 0.12 ) { wlBox( p, s ); } }
  // stones that bind the corners, a long one and a short one in turn
  if ( crown.z > 0.0 ) { float r = floor( y / 0.44 ); wlBox( vec2( at.x < vWall.x * 0.5 ? at.x : at.x - vWall.x, y - ( r + 0.5 ) * 0.44 ), vec2( crown.z * ( mod( r, 2.0 ) < 0.5 ? 1.0 : 0.68 ), 0.2 ) ); }
  if ( F.win.w > 0.0 ) {
    // the frame of a window, its sill, and what it has above it
    vec2 p = vec2( x, y - F.win.z ), s = F.win.xy + rel.w; wlBox( p, s ); wlBox( p + vec2( 0.0, s.y - 0.06 ), vec2( s.x + 0.1, 0.085 ) );
    if ( hood > 0.5 ) {
      float wide = s.x + 0.17, high = crown.x; p.y -= s.y + 0.1; wlBox( p, vec2( wide, 0.09 ) );
      if ( hood > 2.5 ) { float r = ( wide * wide + high * high ) / ( 2.0 * high ); vec2 q = p - vec2( 0.0, high - r ); if ( p.y > 0.0 ) wlNext( r - length( q ), normalize( q ) ); }
      else if ( hood > 1.5 && p.y > 0.0 ) wlNext( ( high - p.y - abs( p.x ) * high / wide ) * 0.9, normalize( vec2( p.x < 0.0 ? -high : high, wide ) ) );
    }
  }
}
/** The second colour of a house: dark on pale render, the white of stucco on a strong one; stone that was cut finer than the rest; on brick another brick. */
vec3 wlTrim( vec3 base ) {
  int which = wlLook(); float lum = dot( vTone, vec3( 0.3, 0.5, 0.2 ) );
  return which == ${LOOK.old} || which == ${LOOK.baroque} ? ( lum > 0.21 ? base * 0.6 : mix( vec3( 0.27, 0.255, 0.22 ), base * 1.6, 0.35 ) ) : which == ${LOOK.brick} ? ( lum > 0.15 ? vec3( 0.16, 0.08, 0.065 ) : base * 1.18 ) : base * 1.1;
}
/** Rain on the wall, from 0 to 1, and which way its surface leans below that; wlWall leaves both for wlWet. */
float wlDamp = 0.0, wlGloss = 0.0; vec2 wlBump = vec2( 0.0 );
/** What the wall is made of: gets the colour of the house and gives back that of the pixel, before the windows are cut into it. */
vec3 wlWall( PkWall F, vec3 base ) {
  int look = F.look, which = wlLook(), layer = int( vForm.w + 0.5 ); vec4 made = uWlMade[ which * 4 ], rel = uWlMade[ which * 4 + 1 ], crown = uWlMade[ which * 4 + 2 ];
  vec2 at = F.at; float y = at.y, px = F.px, near = F.near, seed = F.seed, ground = F.ground, storey = F.storey, bay = F.bay, top = F.top, eaves = F.eaves; vec2 w = F.w, in2 = F.in2; vec4 g = F.grain, far4 = F.coarse;
  // of the house: which of its eight walls, how its front is divided, how long ago it was painted, how light it is; and how much the surface shines
  float pick = floor( vRnd.x * 7.999 ), plan = vRnd.y, age = vRnd.z, lum = dot( vTone, vec3( 0.3, 0.5, 0.2 ) ), gloss = 0.0;
  // clouds in the colour as wide as the house, and on a wall that was not painted for long clouds as wide as a room; the state keeps its houses clean
  float cloud = 0.82 + 0.36 * far4.r + ( look == ${LOOK.state} ? 0.0 : ( g.r - 0.5 ) * 0.3 * age );
  bool low = y < ground, blind = has( ${BLIND} ), front = has( ${FRONT} ) && ! blind, loud = ! has( ${QUIET} ), plaster = which == ${LOOK.old} || which == ${LOOK.baroque};
  vec3 trim = wlTrim( base );

  // how the front stands forward and back. A ray that misses what stands forward goes on to the wall behind it, and on the way it may meet a side of that.
  float lit = 1.0, polish = 0.0; vec2 lean = vec2( 0.0 ); bool ahead = false, side = false;
  if ( rel.x > 0.0 && ! blind && vWall.x > 1.5 ) {
    float hood = 0.0, seen = 1.0 - smoothstep( 0.1, 0.45, px ), up = clamp( ( 5.5 - y ) * 0.35, -1.0, 1.0 ); bool metal = look == ${LOOK.glass} || look == ${LOOK.office}, piers = metal || front && plan > 0.45, bands = metal || front && fract( plan * 4.0 ) > 0.45;
    if ( crown.x > 0.0 && F.win.w > 0.0 && F.cell.y >= 0.0 ) {
      // the first floor is the noblest: gables, arches or both in turn; a ledge above it, and further up only on some houses
      float room = ground + ( F.cell.y + 1.0 ) * storey - ( bands ? rel.z : 0.0 ) - F.win.z - F.win.y - rel.w - 0.2, kind = fract( plan * 8.0 );
      hood = F.cell.y < 0.5 && crown.y > 1.5 && room > crown.x ? ( kind < 0.3 ? 2.0 : kind < 0.6 ? 3.0 : 2.0 + mod( F.cell.x, 2.0 ) ) : ( F.cell.y < 1.5 || kind > 0.5 ) && room > 0.0 ? 1.0 : 0.0;
    }
    wlPer = mix( vec2( 1.0 ), px / w, smoothstep( 0.02, 0.06, px ) ); wlForward( F, at, in2.x, rel, crown, hood, piers, bands ); ahead = wlSd > 0.0;
    #ifndef PLAIN
    if ( ! ahead && near > 0.0 ) {
      // no side that is thinner than a pixel and a half
      vec2 go = clamp( F.slide, -6.0, 6.0 ) * rel.x * near; go *= smoothstep( vec2( 1.0 ), vec2( 2.0 ), abs( go ) / w ); at += go; in2 += go; y = at.y; wlForward( F, at, in2.x, rel, crown, hood, piers, bands );
      if ( wlSd > 0.0 ) { ahead = side = true; lit = mix( 1.0, 0.58 + 0.4 * wlEdge.y * up + 0.14 * wlEdge.x, near ); wlSd = 0.5; }
    }
    if ( ahead ) { float fine = 1.0 - smoothstep( 0.008, 0.024, px ), d = wlSd / dot( wlEdge * wlEdge, wlPer ); lean = wlEdge * fine * ( 1.0 - smoothstep( 0.0, 0.03, d ) - 0.8 * smoothstep( 0.05, 0.06, d ) * ( 1.0 - smoothstep( 0.075, 0.085, d ) ) ); }
    #endif
    // what stands forward keeps the light from the wall beside it, and on the side away from the lamps a good deal further. That shadow is a hand wide: taken is its mean over the whole pixel
    float over = clamp( wlSd / px + 0.5, 0.0, 1.0 );
    if ( ! side ) { float k = wlEdge.y * up < 0.0 ? 4.5 : 11.0, per = dot( wlEdge * wlEdge, wlPer ), wide = px / per, d = wlSd / per; lit = 1.0 - 0.62 * seen * ( exp( k * min( d + 0.5 * wide, 0.0 ) ) - exp( k * min( d - 0.5 * wide, 0.0 ) ) ) / ( k * wide ); }
    if ( ! low || which == ${LOOK.brick} ) base = mix( base, trim, over * mix( 0.35, 1.0, seen ) );
    // a pixel has one photograph, but shines as much as both materials in it together: along a street that is most of what is seen of metal
    int front1 = int( ( low ? made.x : made.y ) + 0.5 ); polish = mix( uWlKind[ layer ].z, uWlKind[ front1 ].z, over ); if ( ahead ) layer = front1; polish -= uWlKind[ layer ].z;
  }
  if ( plaster ) {
    if ( blind ) { layer = ${STUFF.bare}; base = vec3( 0.17, 0.163, 0.155 ); } // the wall that the next house was to be built against: rough grey render, and common bricks where it has come off
    else if ( low ) {
      // the ground floor is cut in bands like blocks of stone, on every second house in the second colour; a dark plinth of granite below it
      if ( fract( plan * 2.0 ) < 0.5 ) base = mix( base, trim, 0.8 );
      if ( y < 0.55 ) { layer = ${STUFF.sand}; base = vec3( 0.105, 0.1, 0.1 ) * ( 1.0 + 0.5 * within( y - 0.52, 0.03, w.y ) ); if ( ! F.shops ) base *= 1.0 - within( vec2( in2.x, y - 0.29 ), vec2( 0.42, 0.14 ), w ) * ( 0.95 - 0.55 * joint( in2.x, 0.12, 0.025, w.x ) ); } // and in it the barred windows of the cellar
      else base *= ( 1.0 - 0.55 * joint( y, 0.46, 0.05, w.y ) ) * ( 1.0 + 1.3 * wlLip( y, 0.46, 0.05, w.y ) );
    }
  } else if ( crown.w > 0.0 ) {
    // courses of ashlar, on each house as high as its quarry cut them; every block has a tone of its own, and that is what is seen of them from across the street.
    // The parliament has the courses it always had; elsewhere the ground floor of many is of rough blocks with deep joints.
    bool palace = vWall.w > 1.0, boss = ! palace && low && fract( plan * 2.0 ) < 0.6;
    float high = palace ? crown.w : boss ? 0.72 : crown.w + 0.07 * floor( plan * 5.99 ), r = floor( y / high ), x = at.x + mod( r, 2.0 ) * high, own = 0.5;
    #ifndef PLAIN
    own = mix( 0.5, hash( vec3( floor( x / ( high * 2.0 ) ), r, seed ) ), near );
    #endif
    base *= palace ? 0.9 + 0.2 * own : 0.82 + 0.36 * own;
    // the photograph of shell limestone has courses of its own
    if ( layer != ${STUFF.ashlar} || boss ) {
      base *= 1.0 - 0.45 * max( joint( y, high, boss ? 0.07 : 0.025, w.y ), joint( x, high * 2.0, boss ? 0.06 : 0.02, w.x ) );
      #ifndef PLAIN
      base *= 1.0 + wlLip( y, high, boss ? 0.07 : 0.025, w.y ) - 0.6 * wlLip( x, high * 2.0, boss ? 0.06 : 0.02, w.x );
      #endif
    }
    if ( boss ) base *= 0.84;
    // a few are built of two stones in bands, every third course of the darker one
    if ( look == ${LOOK.stone} && ! low && fract( plan * 4.0 ) < 0.3 && mod( r, 3.0 ) < 0.5 ) base *= 0.76;
  } else if ( look == ${LOOK.brick} ) {
    // fired unevenly: clouds of darker bricks, which are seen from afar
    base *= mix( vec3( 0.74, 0.68, 0.76 ), vec3( 1.2, 1.15, 1.06 ), g.r );
    if ( low ) base *= 0.8;
    else if ( front && plan > 0.7 ) { vec2 q = abs( fract( vec2( at.x + y, at.x - y ) / 1.4 ) - 0.5 ) * 0.99; base *= 1.0 - 0.5 * within( min( q.x, q.y ), 0.045, px * 1.4 ); } // a net of dark glazed headers
  } else if ( look == ${LOOK.slab} ) {
    // every slab came out of its mould a little different
    base *= 0.84 + 0.32 * hash( vec3( F.cell, seed ) );
    // insulation under new render hides the joints of the renovated ones
    if ( pick < 3.5 ) base *= ( 1.0 - 0.6 * max( wlFloor( F, 0.025 ), wlPier( F, 0.025 ) ) ) * ( 1.0 - 0.3 * g.b * ( 1.0 - smoothstep( 0.0, 1.0, in2.y / storey ) ) );
    #ifndef PLAIN
    // the joints are as wide as two fingers, and the edges of the slabs beside them catch the light
    if ( pick < 3.5 ) base *= 1.0 + 1.2 * wlLip( y - ground, storey, 0.06, w.y ) - 0.8 * wlLip( at.x, bay, 0.06, w.x );
    // small glazed tiles
    if ( pick == 2.0 ) base *= 1.0 - 0.4 * near * max( joint( at.x, 0.15, 0.015, w.x ), joint( y, 0.15, 0.015, w.y ) );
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
      if ( loud && ! low && pick > 5.5 ) base = mix( base, ( lum + 0.03 ) * ( 0.9 + 0.5 * cos( 6.2832 * ( ( 1.0 - abs( dot( F.V, vOut ) ) ) * 1.4 + own * 0.3 + plan * 4.0 + vec3( 0.0, 0.2, 0.42 ) ) ) ), 0.5 );
      base *= 1.0 - 0.5 * max( wlPier( F, 0.015 ), wlFloor( F, 0.015 ) );
    }
  } else if ( look == ${LOOK.modern} ) {
    // plates of stone or fibre cement or concrete, hung with open joints
    vec2 size = vec2( bay / ( pick < 4.0 ? 2.0 : 1.0 ), storey / ( plan > 0.5 ? 2.0 : 3.0 ) ), q = vec2( at.x, y - ground ) / size, e = ( 0.5 - abs( fract( q ) - 0.5 ) ) * size;
    base *= ( 0.9 + 0.2 * hash( vec3( floor( q ), seed ) ) ) * ( 1.0 - 0.5 * max( within( e.x, 0.01, w.x ), within( e.y, 0.01, w.y ) ) );
  }
  base = wlStuff( layer, at, pkDx, pkDy, base ); gloss = max( gloss, wlShine + polish ); base *= lit * wlLight( lean + wlLean, y );
  #ifndef PLAIN
  // the rain comes at a slant: it reaches a wall in patches, runs down it in tracks and splashes up from the pavement. Below the eaves and below what stands forward the wall stays dry. Wet stone is darker, glazed tiles and metal are not
  wlBump = lean + wlLean; wlGloss = min( gloss, 1.0 ); float runs = texture2D( uGrain, vec2( at.x * 0.43 + seed * 0.37, y * 0.021 + vRnd.y ) ).b;
  wlDamp = blind ? 0.0 : clamp( smoothstep( 0.34, 0.64, 0.62 * runs + 0.38 * far4.b + 0.16 * exp( - y * 0.3 ) ) * 0.8 + 0.2 * smoothstep( 0.3, 0.7, g.r ), 0.0, 1.0 ) * smoothstep( 0.4, 3.2, eaves - y ) * smoothstep( 0.35, 0.95, lit );
  base *= 1.0 - 0.45 * wlDamp * ( 1.0 - wlGloss );
  #endif
  // the light of the street does not reach far up, and bricks keep their red there
  base *= cloud * mix( vec3( 1.06, 1.0, 0.94 ), look == ${LOOK.brick} ? vec3( 0.9, 0.8, 0.82 ) : vec3( 0.62, 0.62, 0.74 ), smoothstep( 2.0, 26.0, y ) );
  // what is glazed or of metal shows the sky where the look glances along it, but not where the city is quiet
  if ( gloss > 0.0 && loud ) { float graze = 1.0 - abs( dot( F.V, vOut ) ); base += gloss * vec3( 0.04, 0.05, 0.085 ) * graze * graze * graze; }
  return base;
}
${NIGHT_GLSL}
/** Age, once the windows are in: hole is how much of the pixel is a window. Damp near the ground, what the rain washes down from the sills and the eaves, plaster that has come off. */
vec3 wlAge( PkWall F, float hole, vec3 base ) {
  int look = F.look; float y = F.at.y, age = vRnd.z; vec2 in2 = F.in2, w = F.w; vec4 g = F.grain, far4 = F.coarse;
  float damp = 1.0 - smoothstep( 0.1, 1.5 + far4.r, y ); base *= ( 1.0 - 0.5 * damp ) * wlFoot( y, g.b );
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
      float off = g.a * 0.5 + far4.a * 0.5 + 0.2 * exp( - y * 0.3 ) + 0.14 * exp( ( y - F.eaves ) * 0.6 ) - mix( 1.06, 0.92, age );
      if ( off > 0.0 ) base = mix( base, wlStuff( ${STUFF.brick}, F.at, pkDx, pkDy, vec3( 0.135, 0.075, 0.06 ) ) * wlLight( wlLean, y ), smoothstep( 0.0, 0.025, off ) * ( 1.0 - hole ) );
    }
  }
  return base;
}
vec3 wlNight( float y ) { return wlNightOn( vOut, y ); }
#ifndef PLAIN
/** The film of water on the wall shows the lights of the street, most of them where the look glances along it. Each grain of the wall turns it a little, so the picture breaks and runs down. hole is how much of the pixel is a window. */
void wlWet( PkWall F, float hole, inout vec3 glow ) {
  float sheen = max( wlDamp, wlGloss ), film = mix( 0.3, 1.0, sheen ) * ( 1.0 - hole ) * ( has( ${QUIET} ) ? 0.35 : 1.0 ); vec3 n = normalize( vOut + ( F.T * wlBump.x + vec3( 0.0, wlBump.y, 0.0 ) ) * 0.26 * ( 1.0 - smoothstep( 0.003, 0.02, F.px ) ) ); // grains that are finer than a pixel would glitter with each step
  float flat1 = 1.0 - clamp( - dot( F.V, n ), 0.0, 1.0 ), fr = 0.36 + 0.64 * flat1 * flat1 * flat1; vec3 c = mirrored( vRay + cameraPosition, reflect( F.V, n ), mix( 3.6, 0.6, sheen ) + 1.2 * smoothstep( 0.0, 0.3, dot( wlBump, wlBump ) ), F.street );
  // the sides of kiosks and containers are of dull metal
  if ( vHouse.w == ${LOOK.canopy}.0 ) film *= 0.3;
  // lamps and signs stand out of it far more than the dark walls across the street, as they do on the wet ground
  glow += film * fr * min( c * ( 0.5 + 1.7 * smoothstep( 0.05, 0.7, max( c.r, max( c.g, c.b ) ) ) ), vec3( 1.1 ) );
}
#endif
/** A house door that is closed, d from its middle: leaves of wood with panels, and light in the fan above them. Where somebody stands close the model stands in front of it. */
void wlLeaf( vec2 d, vec2 size, vec2 w, vec4 door, float power, inout vec3 base, inout vec3 glow, float hole ) {
  float up = ( d.y + size.y ) / ( 2.0 * size.y ), fan = step( 1.0 - door.z, up ) * step( 0.01, door.z ), x = door.x > 1.0 ? abs( d.x ) - size.x * 0.5 : d.x, half1 = door.x > 1.0 ? size.x * 0.5 : size.x;
  float panel = within( abs( x ) - half1 * 0.72, 0.03, w.x ) + within( ( abs( fract( up * 2.0 / max( 0.01, 1.0 - door.z ) ) - 0.5 ) - 0.42 ) * size.y, 0.03, w.y ), gap = door.x > 1.0 ? within( d.x, 0.015, w.x ) : 0.0;
  vec3 leaf = uWlLeaf[ int( vRnd.z * 6.999 ) ] * ( 0.75 + 0.3 * up ) * ( 1.0 - 0.35 * min( panel, 1.0 ) ) * ( 1.0 - 0.7 * gap );
  vec3 pane = vec3( 1.0, 0.62, 0.3 ) * ( has( ${QUIET} ) ? 0.35 : 0.9 ) * power * ( 1.0 - joint( d.x, size.x * 0.4, 0.05, w.x ) );
  base = mix( base, mix( leaf, vec3( 0.02 ), fan ), hole ); glow = mix( glow, mix( leaf * wlNight( 1.5 ), pane, fan ), hole );
}
/** What a flat roof is covered with: gravel, sheets or boards of the recipe, strips of bitumen with their seams, or grass and moss with a strip of gravel at its edge. p is the place in the world, grime the coarse dirt. */
vec3 wlDeck( vec2 p, vec2 pw, vec4 grime ) {
  vec2 deck = uWlDeck[ wlLook() ], q = vec2( dot( p, vec2( 0.94, 0.34 ) ), dot( p, vec2( -0.34, 0.94 ) ) ); float pick = fract( vRnd.x * 5.0 + vRnd.z * 3.0 ), fine = 1.0 - smoothstep( 0.1, 0.5, max( pw.x, pw.y ) ); int layer = int( deck.x + 0.5 );
  if ( pick < deck.y ) {
    vec4 l = texture2D( uGrain, q * 0.21 ), m = texture2D( uGrain, q * 0.031 + 0.3 );
    return mix( vec3( 0.03, 0.062, 0.018 ), mix( vec3( 0.075, 0.115, 0.03 ), vec3( 0.13, 0.085, 0.045 ), smoothstep( 0.45, 0.75, m.a ) ), smoothstep( 0.25, 0.85, l.r * 0.6 + l.g * 0.4 ) ) * ( 0.7 + 0.6 * m.r );
  }
  if ( pick < 0.72 ) {
    vec3 c = wlStuff( layer, q, dFdx( q ), dFdy( q ), layer == ${STUFF.gravel} ? mix( vec3( 0.1, 0.095, 0.088 ), vec3( 0.13, 0.115, 0.095 ), vHouse.x ) : vec3( 0.07, 0.078, 0.088 ) ); c *= 1.0 + 0.6 * ( wlLean.y + 0.5 * wlLean.x );
    if ( layer == ${STUFF.sheet} ) c *= 1.0 - 0.5 * joint( q.x, 0.62, 0.05, pw.x + pw.y ) + 0.6 * wlLip( q.x, 0.62, 0.05, pw.x + pw.y );
    return c * ( 0.75 + 0.5 * grime.r );
  }
  // strips of bitumen a metre wide, each put down by somebody else
  float strip = floor( q.x ), own = hash( vec3( strip, floor( q.y / 7.5 + hash( vec3( strip, 3.0, 1.0 ) ) ), vHouse.x * 9.0 ) );
  return vec3( 0.052, 0.054, 0.062 ) * ( 0.7 + 0.4 * own ) * ( 0.7 + 0.6 * grime.r ) * ( 1.0 - 0.45 * joint( q.x, 1.0, 0.04, pw.x + pw.y ) ) * ( 1.0 + 0.5 * fine * ( texture2D( uGrain, q * 0.9 ).g - 0.5 ) );
}
/** A part that wlExtra.dress has put in front of a wall with a matter from OWN.walls on: at is along it and up from the foot of the house, w the size of the pixel. */
void wlPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {
  int which = wlLook(); float y = at.y;
  if ( matter == ${GUTTER} ) { float r = fract( y * 6.0 ); base = vec3( 0.13, 0.14, 0.155 ) * ( vOut.y > 0.5 ? 0.35 : 0.55 + 0.6 * r ) * ( 1.0 - 0.4 * joint( at.x, 2.9, 0.06, w.x ) ); glow += base * wlNight( y ); return; }
  if ( matter == ${CABIN} ) {
    // the house over the stairs: a door with its lamp on one side, louvres on the others
    float up = y - vWall.z; bool side = abs( vOut.y ) < 0.5, door = dot( vOut.xz, vec2( 0.6, 0.8 ) ) > 0.7071; vec2 d = vec2( at.x - 0.85, up - 1.05 ); int layer = int( uWlMade[ which * 4 ].x + 0.5 );
    base = ( which == ${LOOK.glass} || which == ${LOOK.office} ? wlStuff( ${STUFF.sheet}, at, pkDx, pkDy, vec3( 0.13, 0.14, 0.155 ) ) : wlStuff( layer, at, pkDx, pkDy, mix( vTone, vec3( dot( vTone, vec3( 0.33 ) ) ), 0.35 ) * 0.9 ) ) * wlLight( wlLean, 20.0 );
    vec3 lit = vec3( 0.0 );
    if ( side && door ) {
      float frame = within( d, vec2( 0.5, 1.05 ), w ), leaf = within( d, vec2( 0.43, 0.98 ), w ); base = mix( base, vec3( 0.16, 0.165, 0.17 ), frame ); base = mix( base, uWlLeaf[ int( vRnd.z * 6.999 ) ] * 0.9, leaf );
      float away = length( vec2( d.x, max( 0.0, up - 2.2 ) + max( 0.0, 2.2 - up ) * 0.5 ) ); lit = vec3( 1.0, 0.72, 0.42 ) * ( has( ${QUIET} ) ? 0.35 : 1.0 ); pkGlow += lit * ( 1.6 * within( vec2( d.x, up - 2.24 ), vec2( 0.14, 0.05 ), w ) ); lit *= 1.6 / ( 1.0 + 3.5 * away * away );
    } else if ( side ) { float hole = within( d + vec2( 0.0, 0.1 ), vec2( 0.5, 0.45 ), w ); base *= 1.0 - hole * ( 0.85 - 0.5 * joint( up, 0.11, 0.05, w.y ) ); }
    glow += base * ( wlNight( y ) * 1.1 + lit ); return;
  }
  // the parapet: the wall goes on, with a cover of sheet metal on top of it
  bool metal = which == ${LOOK.glass} || which == ${LOOK.office}; float up = vHouse.z - y;
  if ( abs( vOut.y ) > 0.5 || metal ) base = mix( vec3( 0.1, 0.108, 0.12 ), vTone * 0.7, metal ? 0.5 : 0.0 ) * ( 1.0 - 0.45 * joint( at.x, 2.0, 0.03, w.x ) );
  else { base = wlStuff( int( uWlMade[ which * 4 ].y + 0.5 ), at, pkDx, pkDy, which == ${LOOK.slab} || which == ${LOOK.modern} ? vTone : wlTrim( vTone ) ) * wlLight( wlLean, 20.0 ); base *= 1.0 - 0.35 * within( up + 0.5, 0.05, w.y ); }
  glow += base * wlNight( y );
  // on some houses a line of light runs below the cover, on the side that looks to the roof and on the one that looks to the street
  if ( ! has( ${QUIET} ) && abs( vOut.y ) < 0.5 && fract( vRnd.w * 7.0 + vRnd.y * 3.0 ) < uWlMade[ which * 4 + 3 ].y * 0.7 ) { float d = up + 0.42; vec3 hue = uNeon[ int( fract( vRnd.x * 11.0 ) * 4.9 ) ] * ( 1.0 - uCalm ); glow += hue * ( 1.5 * within( d, 0.022, w.y ) + 3.0 * base * exp( - abs( d ) * 6.0 ) ); }
}`;

/** The grading of the night (PostPipeline) makes a dark colour far stronger than it was mixed: what lies between its channels comes out more than twice as wide. So paint is mixed little more than half as strong as it is named above. */
export const paint = (hex: string): Color => { const c = new Color(hex), y = (0.3 * c.r + 0.5 * c.g + 0.2 * c.b) ** 0.4; return c.setRGB(c.r ** 0.6 * y, c.g ** 0.6 * y, c.b ** 0.6 * y); };
/** The uniforms of this file. A picture among them is disposed of with the houses. Smooth walls in their colours until the surfaces have come. */
export const wlUniforms = (): Uniforms => {
  const kinds = Object.values(RECIPES), looks = NAMES;
  return {
    uTones: { value: looks.flatMap((k) => RECIPES[k].walls.map(([hex, stuff]) => { const c = LOOK[k] < LOOK.memorial || LOOK[k] > LOOK.palace ? paint(hex) : new Color(hex); return new Vector4(c.r, c.g, c.b, STUFF[stuff]); })) },
    uWlKind: { value: Object.values(SURFACE).map((v) => new Vector4(...v)) }, uWlMade: { value: kinds.flatMap((r) => [new Vector4(...r.made.map((m) => STUFF[m])), new Vector4(...r.relief), new Vector4(...r.crown), new Vector4(...r.cyber)]) }, uWlStuff: { value: noStuff() },
    uWlDoor: { value: kinds.flatMap((r) => (r.doors ?? ['front', 'front', 'front'] as const).map((d) => { const { wide, high, fan, round, glass } = DOORS[d]; return new Vector4(wide / 2, high, glass ? -1 : fan, round); })) },
    uWlLeaf: { value: PAINTS.slice(0, 7).map(paint).map((c) => c.multiplyScalar(0.46)) }, uWlDeck: { value: kinds.map((r) => new Vector2(STUFF[r.deck[0]], r.deck[1])) },
  };
};
/** What this file adds to the shapes of the houses: bay windows, gables over the windows of the first floor and the pipes that bring down the rain. */
export const wlExtra: Extra = {
  dress(out, { p, h, wide, a, b, eaves, low, blind, front, fine, hides }) {
    const { look, foot, seed } = h, { ground, storey, n, bay, floors } = gridOf(h, wide, eaves), rich = RECIPES[NAMES[look]].crown[1], first = foot + ground;
    if (blind || low > 1.5 || wide < 6 || eaves < 8 || look > LOOK.slab && look < LOOK.baroque && look !== LOOK.state) return;
    // the rain comes down in a pipe at one end of the front
    if (fine && look !== LOOK.state && chance(seed, 403) < 0.8) { const x = chance(seed, 404) < 0.5 ? 0.2 : wide - 0.2; if (x > a && x < b && !hides(false, x - 0.1, x + 0.1) && !hides(true, x - 0.3, x + 0.3)) out.box(p, h, MATTER.pipe, ENDS, x - 0.055, x + 0.055, foot + 0.1, foot + eaves - 0.5, 0.03, 0.15); }
    if (!front) return;
    // a house without shops has its door in the middle bay: two posts and a lintel around it, where no roof hangs over it
    const entry = entryOf(h, wide, eaves, low);
    if (fine && look >= LOOK.state && entry && entry.door !== 'portal' && (look > LOOK.modern || chance(seed, 317) >= 0.6)) {
      const { x } = entry, half = entry.half + 0.02, post = look === LOOK.museum ? 0.5 : 0.34;
      if (x - half - post - 0.2 >= a && x + half + post + 0.2 <= b) {
        for (const at of [x - half - post, x + half]) out.box(p, h, MATTER.trim, ENDS, at, at + post, foot, foot + 3.07, 0, 0.3);
        out.box(p, h, MATTER.trim, ALL, x - half - post - 0.14, x + half + post + 0.14, foot + 3.07, foot + 3.47, 0, 0.44);
        if (chance(seed, 407) < 0.6) out.plate(p, h, MATTER.trim, [[x - half - post, foot + 3.47], [x + half + post, foot + 3.47], [x, foot + 4.1]], 0, 0.38);
      }
    }
    // bay windows, between the columns of balconies; the floor below the roof has a terrace on each of them
    const every = n > 7 ? 6 : 3, bays = new Set<number>();
    if (floors > 2 && chance(seed, 401) < (look === LOOK.old ? 0.6 : look === LOOK.brick ? 0.3 : 0)) for (let c = Math.floor(((seed & 31) / 31) * 3) + 1; c < n - 1; c += every) {
      const x0 = c * bay + 0.12, x1 = x0 + bay - 0.24, y0 = first + 0.3, y1 = first + (floors - 1) * storey - 0.14; if (x0 < a || x1 > b || hides(true, x0 - 1.4, x1 + 1.4, y0 - 0.6, y1 + 1.2) || hides(false, x0, x1, y0 - 0.6, y1)) continue;
      bays.add(c); out.bay(p, h, x0, x1, y0, y1, 0.95, eaves);
      out.box(p, h, MATTER.trim, HANGS, x0 + 0.1, x1 - 0.1, y0 - 0.28, y0, 0, 0.7); out.box(p, h, MATTER.trim, HANGS, x0 + 0.45, x1 - 0.45, y0 - 0.55, y0 - 0.28, 0, 0.36);
      balcony(out, p, h, x0 - 0.06, x1 + 0.06, y1 + 0.14, 1.05);
    }
    // what crowns the windows of the first floor, as the shader paints it there
    if (!fine || rich < 1) return;
    const win = windowOf(h, bay, storey), [hood, kind] = hoodOf(h, win, storey), { relief, crown } = RECIPES[NAMES[look]], half = win.half + relief[3] + 0.17, y = first + win.head + relief[3] + 0.01; if (!hood) return;
    for (let c = 0; c < n; c++) {
      const x = (c + 0.5) * bay; if (bays.has(c) || x - half < a || x + half > b || hides(true, x - half - 0.2, x + half + 0.2, y - 0.2, y + 0.8) || hides(false, x - half, x + half, y - 0.1, y + 0.6)) continue;
      out.box(p, h, MATTER.trim, ALL, x - half, x + half, y, y + 0.18, 0, 0.3);
      const k = kind < 0.3 ? 2 : kind < 0.6 ? 3 : 2 + (c % 2), high = crown[0]; if (hood < 2) continue;
      out.plate(p, h, MATTER.trim, k === 2 ? [[x - half, y + 0.18], [x + half, y + 0.18], [x, y + 0.18 + high]] : [[x - half, y + 0.18], [x + half, y + 0.18], ...[0.62, 0.22, -0.22, -0.62].map((t): [number, number] => [x + half * t, y + 0.18 + high * (1 - t * t)])], 0, 0.24);
    }
  },
};
