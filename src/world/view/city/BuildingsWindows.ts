import { Vector4 } from 'three';
import { type Extra, FRONT, LOOK, QUIET, type Uniforms } from './BuildingsShape';

/**
 * WINDOWS: their shape and rhythm, their frames, bars, curtains and blinds, and the light behind them.
 * One of four files (the others: BuildingsWalls, BuildingsArt, BuildingsLight) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `wn`, a new uniform
 * with `uWn`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 *
 * So that no two neighbours look alike, each HOUSE draws lots, with numbers that are the same on its block on the horizon: one of four ways to build its windows (WAYS), a mood of its
 * light (wnLit), what hangs behind its panes (wnDrape) and what is painted around them (wnSurround). Sizes, the share of lit windows and their colours hold from afar and on LOW.
 */

/** How the head of a window is cut: a round arch, a flat one, or the whole window is round. */
const ARCH = 1, FLAT = 2, ROUND = 3;
/** Two windows with a pier of the wall between them; dark panels that tie the windows of a bay together from the ground floor to the eaves, or those of a storey from one end of the wall to the other; BARS times one of BAR says how the glass is divided. */
const PAIR = 4, UP = 8, ACROSS = 16, BARS = 32;
/** Glazing bars: a T, one upright, a cross, one upright a third from the left, a grid of small panes, three leaves, an upright with two transoms. */
const BAR = { tee: 1, one: 2, cross: 3, third: 4, grid: 5, three: 6, ladder: 7 } as const;
/**
 * Four ways to build the windows of each look, in the order of LOOK from `old` to `modern`; the first is the one FORM describes. Width and height in metres (0: as in FORM;
 * a width below 0: so much less than the bay; a height below 0: the head is so far below the ceiling), height of the sill above the floor (below 0: as in FORM), and the style.
 */
const WAYS: readonly (readonly [number, number, number, number])[] = [
  // old: as it is; narrow doors to a balcony under round arches; twins under one flat arch; wide with three leaves
  [0, 0, -1, BARS * BAR.tee], [1, -0.5, 0.25, ARCH + BARS * BAR.cross], [2, 0, -1, FLAT + PAIR + BARS * BAR.ladder], [1.9, 1.95, 0.9, BARS * BAR.three],
  // stone: as it is; two tall slits between piers that run up the whole front; square holes with a cross; wide ones in dark bands
  [0, 0, -1, BARS * BAR.tee], [1.9, -0.55, 0.3, PAIR + UP], [1.7, 1.75, 0.95, BARS * BAR.cross], [-0.9, 1.9, 0.9, ACROSS + BARS * BAR.three],
  // brick: under flat arches; the wide windows of a workshop with small panes; slits between piers; twins under a round arch
  [0, 0, -1, FLAT + BARS * BAR.cross], [-0.5, 2.5, 0.55, FLAT + BARS * BAR.grid], [0.9, -0.3, 0.3, UP + BARS * BAR.ladder], [1.9, 2.3, 0.6, ARCH + PAIR + BARS * BAR.one],
  // slab: as it is; a ribbon from end to end; small square holes; wide ones in dark bands
  [0, 0, -1, BARS * BAR.one], [-0.14, 1.35, 1, BARS * BAR.three], [1.2, 1.3, 1, 0], [2.4, 1.5, 0.85, ACROSS + BARS * BAR.three],
  // glass: as it is; bands of glass and bands of metal; narrow panes between fins; nothing but glass
  [0, 0, -1, 0], [0, 1.7, 1, 0], [-0.42, -0.12, 0.12, 0], [-0.05, -0.08, 0.08, 0],
  // office: as it is; ribbons; strips of glass between piers; square holes
  [0, 0, -1, BARS * BAR.third], [-0.1, 1.6, 1.1, 0], [1.3, 2.3, 0.6, UP], [1.5, 1.5, 1.1, BARS * BAR.cross],
  // state: as it is; twins; tall round arches; tall slits between piers
  [0, 0, -1, BARS * BAR.tee], [1.9, 0, -1, PAIR + BARS * BAR.ladder], [1.9, -0.6, 0.7, ARCH + BARS * BAR.cross], [1.2, -0.5, 0.5, UP + BARS * BAR.ladder],
  // modern: as it is; ribbons; two slits from floor to ceiling between piers; square panes
  [0, 0, -1, BARS * BAR.third], [-0.1, 2.2, 1, 0], [2.4, -0.2, 0.2, PAIR + UP], [2.2, 2.2, 0.8, 0],
];

export const WN_FRAG = /* glsl */`
uniform vec4 uWnWay[ ${WAYS.length} ];
/** What wnShape, the first of these functions that the frame calls for a pixel of a wall, has found out for all the others: four numbers of the house from 0 to 1 that only this file uses, the style of the window (see WAYS), whether its bay is the one of the stairs, and (from wnHole) whether the window was walled up. */
vec4 wnR; int wnStyle; bool wnStair, wnDead;
/** Left by wnBar for the frame and the glass: which way the wood slopes, along and up, and how far a place on the glass is from the next frame. */
vec2 wnTilt; float wnDeep;
/** Colour of the light behind a window, for a number from 0 to 1. */
vec3 wnTint( float h ) {
  if ( has( ${QUIET} ) || vHouse.w == ${LOOK.state}.0 || vHouse.w == ${LOOK.modern}.0 ) h *= 0.92;
  return h < 0.48 ? vec3( 1.0, 0.45, 0.12 ) : h < 0.73 ? vec3( 1.0, 0.64, 0.31 ) : h < 0.925 ? vec3( 0.5, 0.74, 1.0 ) : h < 0.96 ? vec3( 0.72, 0.07, 0.5 ) : vec3( 0.05, 0.55, 0.85 );
}
/** Half the width and height of a window, the height of its middle above the floor of the storey (of the street for a shop or a door) and the depth of its reveal, before anything of it is drawn. Bays and storeys stay as they are: balconies hang by them. */
void wnShape( PkWall F, bool shop, bool door, inout vec2 size, inout vec2 mid, inout float depth ) {
  wnR = fract( vRnd.yzwx * 5.37 + vRnd.wxyz * 9.13 + vRnd * 3.71 ); wnStair = false;
  wnStyle = door ? ${BARS * BAR.one} : F.look == ${LOOK.old} || F.look == ${LOOK.state} ? ${BARS * BAR.tee} : 0;
  // the Reichstag, sheds and kiosks keep the windows they have
  if ( door || vWall.w > 1.0 || vHouse.w > ${LOOK.modern}.5 ) return;
  if ( shop ) {
    // a third of the houses have shop fronts of their own: under flat arches where the house is old, nearly all of glass where it is not
    if ( wnR.y < 0.36 ) { if ( F.look <= ${LOOK.brick} ) { wnStyle = ${FLAT}; size.x -= 0.22; } else { size += vec2( 0.2, 0.13 ); mid.y -= 0.13; } }
    return;
  }
  vec4 f = uWnWay[ F.look * 4 + int( wnR.x * 3.999 ) ]; wnStyle = int( f.w + 0.5 );
  float sill = f.z < 0.0 ? mid.y - size.y : f.z;
  if ( f.x != 0.0 ) size.x = min( f.x < 0.0 ? F.bay + f.x : f.x, F.bay - 0.12 ) * 0.5;
  if ( f.y != 0.0 ) size.y = ( f.y < 0.0 ? F.storey + f.y - sill : f.y ) * 0.5;
  mid.y = sill + size.y;
  if ( ( wnStyle & ${UP} ) != 0 ) depth *= 1.6;
  // the stairs: one bay that no balcony hangs on has windows of its own all the way up, a strip of glass or round ones at the landings
  float n = floor( vWall.x / F.bay + 0.5 ), every = F.look == ${LOOK.slab} ? 2.0 : 3.0;
  if ( F.look <= ${LOOK.slab} && n > 3.5 && wnR.y < 0.6 && F.at.y >= F.ground && F.cell.x == every * floor( n * ( 0.2 + 0.6 * fract( wnR.z * 7.0 ) ) / every ) + mod( floor( vHouse.x * every ) + 1.0, every ) ) {
    wnStair = true;
    if ( F.look == ${LOOK.slab} || wnR.z > 0.5 ) { size = vec2( 0.55, F.storey * 0.5 ); mid.y = size.y; wnStyle = ${BARS * BAR.grid}; }
    else { size = vec2( 0.45 ); mid.y = F.storey - 1.0; wnStyle = ${ROUND + BARS * BAR.cross}; }
  }
  // the windows of a ground floor stand on a plinth and end below the string course
  if ( F.at.y < F.ground ) { size.y = min( size.y, F.ground * 0.5 - 0.65 ); mid.y = min( mid.y, F.ground - 1.05 - size.y ); }
}
/** How much of a pixel at p from the middle of a window lies below its head, see ARCH, FLAT and ROUND. */
float wnHead( int head, vec2 p, vec2 size, float px ) {
  float r = size.x * ( head == ${FLAT} ? 1.817 : 1.03 );
  return clamp( ( r - length( vec2( p.x, head == ${ROUND} ? p.y : max( p.y - size.y + r, 0.0 ) ) ) ) / px + 0.5, 0.0, 1.0 );
}
/** How much of the pixel is the opening in the wall, and how much of that the glass behind the reveal. Both are 1 in a rectangle; an arch or a round window takes its corners away here, a pier its middle. */
void wnHole( PkWall F, PkWin W, inout float hole, inout float pane ) {
  // the pier between twins is wide enough to be seen from afar
  if ( ( wnStyle & ${PAIR} ) != 0 ) hole *= 1.0 - within( W.d.x, 0.14, F.w.x );
  #ifndef PLAIN
  // a few windows were walled up long ago, on some old houses, and more of them where no street is
  wnDead = F.look <= ${LOOK.brick} && wnR.z > 0.72 && ! W.shop && ! W.door && ! wnStair && vWall.w <= 1.0 && fract( W.own * 61.7 ) < ( has( ${FRONT} ) ? 0.035 : 0.14 );
  if ( wnDead ) { hole = 0.0; return; }
  if ( ( wnStyle & ${PAIR} ) != 0 ) pane *= 1.0 - within( W.e.x, 0.14, F.w.x ) * F.near;
  int head = wnStyle & 3;
  if ( head != 0 ) { hole *= mix( 1.0, wnHead( head, W.d, W.size, F.px ), F.near ); pane *= mix( 1.0, wnHead( head, W.e, W.size, F.px ), F.near ); }
  #endif
}
/** What the wall shows around a window: frames of plaster, ledges and sills with their shadows, paint, shutters, and the dark panels that tie windows together. */
vec3 wnSurround( PkWall F, PkWin W, vec3 base ) {
  int look = F.look; vec2 d = W.d, size = W.size, w = F.w; float near = F.near; bool shop = W.shop;
  if ( W.cell.y >= 0.0 && ( wnStyle & ${UP | ACROSS} ) != 0 ) {
    // dark panels between the windows turn a front of dots into one of stripes, and that holds from afar
    vec3 q = ( wnStyle & ${UP} ) != 0 ? vec3( d.x, size.x, w.x ) / F.bay : vec3( d.y, size.y, w.y ) / F.storey;
    base *= 1.0 - 0.46 * mix( row( q.x + 0.5, 2.0 * q.y, q.z ), within( q.x, q.y, q.z ), near );
  }
  #ifndef PLAIN
  // a walled up window: newer bricks under thin plaster
  if ( wnDead ) base *= 1.0 - within( d, size, w ) * ( 0.2 + 0.25 * F.grain.b * near );
  // a frame follows the head of its window
  int head = wnStyle & 3; float arch = head != 0 ? wnHead( head, d, size + 0.15, F.px ) : 1.0;
      if ( look == ${LOOK.old} && ! shop ) {
        // frames of plaster, a ledge above and a sill below
        float rim = within( d, size + 0.17, w ) * arch, lid = within( d - vec2( 0.0, size.y + 0.36 ), vec2( size.x + 0.3, 0.12 ), w ), sill = within( d + vec2( 0.0, size.y + 0.1 ), vec2( size.x + 0.26, 0.07 ), w );
        base *= 1.0 + ( 0.22 * rim + 0.4 * lid + 0.4 * sill - 0.45 * within( d - vec2( 0.0, size.y + 0.17 ), vec2( size.x + 0.3, 0.07 ), w ) - 0.3 * within( d + vec2( 0.0, size.y + 0.26 ), vec2( size.x + 0.26, 0.09 ), w ) ) * near;
      }
      if ( ( look == ${LOOK.stone} || look == ${LOOK.brick} || look == ${LOOK.state} ) && ! shop ) {
        float sill = within( d + vec2( 0.0, size.y + 0.08 ), vec2( size.x + 0.14, 0.07 ), w ), rim = within( d, size + 0.11, w ) * arch;
        base *= 1.0 + ( 0.42 * sill + 0.16 * rim - 0.4 * within( d + vec2( 0.0, size.y + 0.2 ), vec2( size.x + 0.14, 0.05 ), w ) ) * near;
      }
  if ( look <= ${LOOK.slab} && ! shop && ! W.door && ! wnStair ) {
    float paint = fract( wnR.z * 5.0 + wnR.y * 3.0 ), gap = F.bay * 0.5 - size.x, leaf = min( size.x, gap - 0.1 ) * 0.5;
    bool wood = paint >= 0.3 && paint < 0.54 && look <= ${LOOK.stone} && gap > 0.55 && ( wnStyle & ${UP | ACROSS} ) == 0;
    if ( paint < 0.3 || wood ) {
      // a band of pale paint around every window of the house, or shutters of wood folded back against the wall, in the one colour the house has chosen
      float hue = fract( paint * 41.0 ), on = wood ? within( vec2( abs( d.x ) - size.x - 0.04 - leaf, d.y ), vec2( leaf, size.y ), w ) : 0.85 * arch * within( d, size + 0.14, w );
      vec3 c = ! wood ? vec3( 0.47, 0.45, 0.42 ) : hue < 0.3 ? vec3( 0.07, 0.2, 0.12 ) : hue < 0.55 ? vec3( 0.28, 0.06, 0.05 ) : hue < 0.8 ? vec3( 0.12, 0.2, 0.3 ) : vec3( 0.4, 0.36, 0.27 );
      base = mix( base, c * ( 0.7 + 0.6 * F.grain.b ), on * near );
    }
  }
  #endif
  return base;
}
/** How much of the pixel on the glass is frame or bar. */
float wnBar( PkWall F, PkWin W ) {
  #ifdef PLAIN
  return 0.0;
  #else
  vec2 e = W.e, size = W.size, w = F.w; int k = wnStyle >> 5; float t = F.look <= ${LOOK.brick} ? 0.045 : 0.034;
  // where the uprights and the transoms are, from the middle of the pane; each of two twins has an upright of its own
  float x = ( wnStyle & ${PAIR} ) != 0 ? abs( e.x ) - size.x * 0.5 - 0.07 : e.x;
  float vx = k == 0 ? 99.0 : k == ${BAR.third} ? e.x + size.x * 0.34 : k == ${BAR.three} ? abs( e.x ) - size.x * 0.36 : k == ${BAR.grid} ? ( fract( e.x / 0.48 + 0.5 ) - 0.5 ) * 0.48 : x;
  float hy = k == ${BAR.tee} ? e.y - size.y * ( F.look == ${LOOK.old} ? 0.36 : 0.42 ) : k == ${BAR.cross} ? e.y : k == ${BAR.ladder} ? abs( e.y ) - size.y * 0.4 : k == ${BAR.grid} ? ( fract( e.y / 0.56 + 0.5 ) - 0.5 ) * 0.56 : 99.0;
  if ( W.shop ) { vx = wnR.z < 0.3 ? 99.0 : abs( e.x ) - size.x * 0.34; hy = e.y - size.y * 0.62; }
  vec2 rim = size - abs( e ); wnDeep = min( min( rim.x - 0.06, ( e.y > 0.0 ? 0.6 : 2.0 ) * ( rim.y - 0.06 ) ), min( abs( vx ) - t, hy < 0.0 ? 0.6 * ( - hy - t ) : 2.0 * ( hy - t ) ) );
  wnTilt = min( rim.x, rim.y ) < 0.06 ? ( rim.x < rim.y ? vec2( - sign( e.x ) * smoothstep( 0.022, 0.05, rim.x ), 0.0 ) : vec2( 0.0, - sign( e.y ) * smoothstep( 0.022, 0.05, rim.y ) ) ) : abs( vx ) < t ? vec2( smoothstep( 0.3, 0.9, abs( vx ) / t ) * sign( vx ), 0.0 ) : vec2( 0.0, smoothstep( 0.3, 0.9, abs( hy ) / t ) * sign( hy ) );
  return max( max( within( vx, t, w.x ), within( hy, t - 0.005, w.y ) ), 1.0 - within( e, size - 0.06, w ) ) * F.near;
  #endif
}
#ifndef PLAIN
/** The colour of frames and bars: every house has painted its own, old ones white, green, brown or grey, the others in dark metal or white plastic. */
vec3 wnFrame( PkWall F, PkWin W ) {
  float h = fract( wnR.y * 7.0 + wnR.w * 3.0 ); vec3 c = W.shop ? ( h < 0.55 ? vec3( 0.035, 0.036, 0.042 ) : h < 0.75 ? vec3( 0.07, 0.03, 0.022 ) : vec3( 0.13, 0.135, 0.145 ) )
    : F.look <= ${LOOK.slab} ? ( h < 0.5 ? vec3( 0.3, 0.29, 0.27 ) : h < 0.66 ? vec3( 0.03, 0.075, 0.05 ) : h < 0.84 ? vec3( 0.1, 0.05, 0.028 ) : vec3( 0.085, 0.09, 0.1 ) ) : ( h < 0.7 ? vec3( 0.045, 0.047, 0.055 ) : vec3( 0.17, 0.175, 0.185 ) );
  return c * ( 0.8 + 0.35 * F.grain.b ) * ( 1.0 + F.near * ( 0.55 * wnTilt.y + 0.3 * wnTilt.x ) );
}
#endif
/** Whether the light is on behind this window (0 to 1, a little more for a door) and its colour. group and hue are two numbers from 0 to 1 that the windows of one flat or of half a storey of an office share. */
void wnLit( PkWall F, PkWin W, float group, float hue, inout float on, inout vec3 colour ) {
  // doors, shops, the Reichstag, sheds and pavilions of glass keep their light
  if ( W.door || W.shop || vWall.w > 1.0 || vHouse.w > ${LOOK.modern}.5 || ( F.look == ${LOOK.glass} && vHouse.z < 16.0 ) ) return;
  bool quiet = has( ${QUIET} ), home = F.look <= ${LOOK.slab};
  const vec3 warm = vec3( 1.0, 0.68, 0.36 ), amber = vec3( 1.0, 0.45, 0.12 ), cold = vec3( 0.6, 0.8, 1.0 ), white = vec3( 1.0, 0.9, 0.74 );
  // nothing moves and no colour comes where the wall is to be silent, nor for somebody who stands at the memorial
  float m = wnR.w, own = W.own, show = quiet ? 0.0 : 1.0 - uCalm;
  if ( wnStair ) {
    // the light of the stairs burns all night, or it goes up with somebody who climbs them
    float floors = floor( ( F.top - F.ground ) / F.storey + 0.5 ), now = floor( mod( uTime * 0.4 + wnR.x * 40.0, floors + 6.0 ) ), kind = fract( wnR.w * 7.0 );
    on = 1.0; colour = ( quiet || kind < 0.4 ? warm * 0.8 : kind < 0.75 ? vec3( 0.45, 1.0, 0.78 ) : vec3( 0.6, 0.75, 1.0 ) ) * ( wnR.y < 0.3 || show < 0.5 ? 0.6 : max( 0.05, 1.0 - 0.75 * abs( W.cell.y - now ) ) );
    return;
  }
  // as the frame counts: a flat, or half a storey of an office, is at home or is not
  float share = F.look == ${LOOK.glass} ? ( group < 0.4 ? 0.85 : 0.05 ) : min( 1.0, vWall.w * ( group < 0.5 ? 0.22 : 1.78 ) ), one = 1.0 - smoothstep( 0.35, 0.8, max( F.w.x / F.bay, F.w.y / F.storey ) );
  // a silent wall is lit as it was, in the plain colours of lamps
  if ( quiet ) m = home ? 0.15 + 0.4 * m : 0.27 + 0.2 * m;
  if ( home ) {
    if ( m < 0.15 ) { share = 0.05; colour = amber; } // the house sleeps
    else if ( m < 0.42 ) colour = hue < 0.6 ? warm : hue < 0.87 ? amber : cold; // lamps as they come
    else if ( m < 0.56 ) colour = hue < 0.55 ? white : hue < 0.85 ? cold : vec3( 0.82, 0.9, 1.0 ); // new cold lamps in every flat
    else if ( m < 0.68 ) { share = 0.84; colour = mix( warm, white, hue ); } // everybody is at home
    else if ( m < 0.82 ) colour = hue < 0.14 ? vec3( 1.0, 0.22, 0.58 ) : hue < 0.27 ? vec3( 0.1, 0.82, 0.78 ) : hue < 0.39 ? vec3( 0.55, 0.3, 1.0 ) : hue < 0.46 ? vec3( 0.2, 0.42, 1.0 ) : hue < 0.52 ? vec3( 1.0, 0.3, 0.1 ) : hue < 0.82 ? warm : white; // every flat in a colour of its own
    else { share = min( 1.0, share * 2.0 ); colour = vec3( 0.4, 0.16, 0.036 ); } // many weak old bulbs
  } else {
    if ( m < 0.26 ) { share = fract( W.cell.y * 0.618 + wnR.z * 7.0 ) < 0.3 ? 0.94 : 0.03; colour = cold; } // whole floors work late under cold tubes, the others have gone
    else if ( m < 0.5 ) colour = hue < 0.7 ? warm : white;
    else if ( m < 0.66 ) { share = 0.04; colour = white; } // nearly everybody has gone
    else if ( m < 0.88 ) colour = hue < 0.5 ? cold : hue < 0.9 ? white : warm;
    else { share = 0.92; colour = mix( cold, white, hue ); } // a lantern: lit from top to bottom
    // one tower of glass in a few has left its lights on in the shape of a heart, on each of its wide fronts (with the 0.8 the tower at Potsdamer Platz is one of them)
    if ( show > 0.0 && F.look == ${LOOK.glass} && vHouse.z > 34.0 && vWall.x > 17.0 && fract( wnR.w * 9.0 + wnR.x * 3.0 + 0.8 ) < 0.2 ) {
      float high = F.eaves - F.ground, r = min( vWall.x * 0.42, high * 0.34 );
      vec2 p = vec2( ( W.cell.x + 0.5 ) * F.bay - vWall.x * 0.5, ( W.cell.y + 0.5 ) * F.storey - high * 0.52 ) / r; float a = dot( p, p ) - 1.0; bool heart = a * a * a < p.x * p.x * p.y * p.y * p.y;
      share = mix( share, heart ? 1.0 : 0.012, show ); colour = mix( colour, heart ? vec3( 1.0, 0.36, 0.3 ) : white, show );
    }
  }
  on = mix( share, step( own, share ), one );
  #ifndef PLAIN
  if ( show > 0.5 && one > 0.5 ) {
    float tv = fract( own * 13.7 );
    // a television that is still on, or the screens of an office that nobody has switched off
    if ( on < 0.5 && ( home ? tv < ( m < 0.15 ? 0.1 : 0.05 ) : m >= 0.5 && m < 0.66 && tv < 0.4 ) ) { on = 1.0; colour = home ? vec3( 0.35, 0.55, 1.0 ) * ( 0.3 + 0.16 * sin( floor( uTime * 3.0 + own * 9.0 ) * 12.9 + own * 70.0 ) ) : vec3( 0.06, 0.085, 0.2 ); }
    // one flat of a colourful house has a party: its light wanders through all colours
    if ( home && m >= 0.68 && m < 0.82 && group > 0.95 ) colour = 0.5 + 0.5 * cos( 6.2832 * ( uTime * 0.08 + group * 9.0 + vec3( 0.0, 0.33, 0.67 ) ) );
  }
  #endif
}
/** Curtains and blinds in front of the room: light is what a lit room shows, dark an unlit one, from the light of the street that falls in. */
void wnDrape( PkWall F, PkWin W, vec3 from, inout vec3 light, inout vec3 dark ) {
  int look = F.look; vec2 e = W.e, size = W.size; float near = F.near, more = W.more;
  if ( W.shop || W.door ) return;
  // wired glass: nobody looks into the stairs
  if ( wnStair ) { float c = 0.5 + 0.14 * near * F.grain.g; light = vec3( c ); dark = from * c; return; }
  // c is how much light the cloth lets through or throws back, over how much of the room it hides, night what it shows of the glow of the city where no lamp of the street reaches it
  float kind = fract( wnR.x * 13.7 + wnR.w * 5.3 ), c = 0.0, over = 0.85, night = 0.0; vec3 tint = vec3( 0.5 ); bool own = vWall.w <= 1.0 && vHouse.w < ${LOOK.modern}.5;
  if ( own && look <= ${LOOK.slab} && kind < 0.84 ) {
    if ( kind < 0.24 ) {
      // blinds of the same cloth in all of the house, each pulled down as far as somebody liked
      float low = fract( more * 9.1 ), h = fract( kind * 53.0 );
      if ( more < 0.62 ) { c = step( size.y * ( low < 0.4 ? -1.0 : 1.7 - 3.0 * low ), e.y ) * 1.25; over = 1.0; night = 0.5; tint = h < 0.3 ? vec3( 0.62, 0.58, 0.5 ) : h < 0.55 ? vec3( 0.75, 0.42, 0.14 ) : h < 0.75 ? vec3( 0.3, 0.5, 0.42 ) : vec3( 0.36, 0.44, 0.6 ); }
    } else if ( kind < 0.44 ) {
      // lace over the whole window
      if ( more < 0.7 ) { c = 1.0 + 0.2 * sin( e.x * 46.0 + more * 30.0 ) * near; over = 0.72; night = 0.25; }
    } else {
      // curtains at both sides: white ones, or in a house that likes colours each flat its own
      float h = fract( more * 7.0 );
      if ( more < 0.5 ) c = step( size.x * ( 0.35 + more ), abs( e.x ) ) * ( 0.8 + 0.2 * sin( e.x * 70.0 ) * near );
      if ( kind < 0.64 && ! has( ${QUIET} ) ) tint = h < 0.25 ? vec3( 0.6, 0.22, 0.17 ) : h < 0.45 ? vec3( 0.64, 0.5, 0.22 ) : h < 0.6 ? vec3( 0.36, 0.45, 0.31 ) : h < 0.75 ? vec3( 0.3, 0.38, 0.58 ) : tint;
    }
  } else if ( own && ( look == ${LOOK.office} || look == ${LOOK.glass} ) && kind >= 0.4 ) {
    // an office where all blinds hang at the same height, or one with upright slats of cloth
    if ( kind < 0.62 ) { if ( more < 0.9 ) c = step( size.y * ( fract( kind * 31.0 ) * 1.4 - 0.5 ), e.y ) * ( 0.75 + 0.25 * mix( 0.5, sin( e.y * 60.0 ), near ) ); }
    else if ( kind < 0.8 && more < 0.6 ) { c = 0.85 + 0.3 * sin( e.x * 52.0 ) * near; tint = vec3( 0.52, 0.48, 0.4 ); }
  } else if ( ! own || look > ${LOOK.slab} ) {
    // as it always was: blinds from above in offices, white curtains elsewhere
    if ( more < 0.5 ) c = look == ${LOOK.office} || look == ${LOOK.glass} ? step( size.y * ( more * 3.0 - 0.6 ), e.y ) * ( 0.75 + 0.25 * mix( 0.5, sin( e.y * 60.0 ), near ) ) : step( size.x * ( 0.35 + more ), abs( e.x ) ) * ( 0.8 + 0.2 * sin( e.x * 70.0 ) * near );
  }
  over *= step( 0.01, c ); light = mix( light, tint * c, over );
  #ifndef PLAIN
  from += night * vec3( 0.13, 0.09, 0.18 );
  #endif
  dark = mix( dark, tint * c * from, over );
}
/** A part that wnExtra.dress has put in front of a wall with a matter from OWN.windows on: at is along it and up from the foot of the house, w the size of the pixel. */
void wnPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {}`;

/** The uniforms of this file. A picture among them is disposed of with the houses. The function may take the Shared of the city as its argument. */
export const wnUniforms = (): Uniforms => ({ uWnWay: { value: WAYS.map((w) => new Vector4(...w)) } });
/** What this file adds to the shapes of the houses: more blind walls, boxes in front of walls. See Extra. */
export const wnExtra: Extra = {};
