import { type Extra, LOOK, QUIET, type Uniforms } from './BuildingsShape';

/**
 * WINDOWS: their shape and rhythm, their frames, bars, curtains and blinds, and the light behind them.
 * One of four files (the others: BuildingsWalls, BuildingsArt, BuildingsLight) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `wn`, a new uniform
 * with `uWn`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 */
export const WN_FRAG = /* glsl */`
/** Colour of the light behind a window, for a number from 0 to 1. */
vec3 wnTint( float h ) {
  if ( has( ${QUIET} ) || vHouse.w == ${LOOK.state}.0 || vHouse.w == ${LOOK.modern}.0 ) h *= 0.92;
  return h < 0.48 ? vec3( 1.0, 0.45, 0.12 ) : h < 0.73 ? vec3( 1.0, 0.64, 0.31 ) : h < 0.925 ? vec3( 0.5, 0.74, 1.0 ) : h < 0.96 ? vec3( 0.72, 0.07, 0.5 ) : vec3( 0.05, 0.55, 0.85 );
}
/** Half the width and height of a window, the height of its middle above the floor of the storey (of the street for a shop or a door) and the depth of its reveal, before anything of it is drawn. Bays and storeys stay as they are: balconies hang by them. */
void wnShape( PkWall F, bool shop, bool door, inout vec2 size, inout vec2 mid, inout float depth ) {}
/** How much of the pixel is the opening in the wall, and how much of that the glass behind the reveal. Both are 1 in a rectangle today; an arch or a round window takes its corners away here. */
void wnHole( PkWall F, PkWin W, inout float hole, inout float pane ) {}
/** What the wall shows around a window: frames of plaster, ledges and sills with their shadows. */
vec3 wnSurround( PkWall F, PkWin W, vec3 base ) {
  int look = F.look; vec2 d = W.d, size = W.size, w = F.w; float near = F.near; bool shop = W.shop;
      if ( look == ${LOOK.old} && ! shop ) {
        // frames of plaster, a ledge above and a sill below
        float rim = within( d, size + 0.17, w ), lid = within( d - vec2( 0.0, size.y + 0.36 ), vec2( size.x + 0.3, 0.12 ), w ), sill = within( d + vec2( 0.0, size.y + 0.1 ), vec2( size.x + 0.26, 0.07 ), w );
        base *= 1.0 + ( 0.22 * rim + 0.4 * lid + 0.4 * sill - 0.45 * within( d - vec2( 0.0, size.y + 0.17 ), vec2( size.x + 0.3, 0.07 ), w ) - 0.3 * within( d + vec2( 0.0, size.y + 0.26 ), vec2( size.x + 0.26, 0.09 ), w ) ) * near;
      }
      if ( ( look == ${LOOK.stone} || look == ${LOOK.brick} || look == ${LOOK.state} ) && ! shop ) {
        float sill = within( d + vec2( 0.0, size.y + 0.08 ), vec2( size.x + 0.14, 0.07 ), w ), rim = within( d, size + 0.11, w );
        base *= 1.0 + ( 0.42 * sill + 0.16 * rim - 0.4 * within( d + vec2( 0.0, size.y + 0.2 ), vec2( size.x + 0.14, 0.05 ), w ) ) * near;
      }
  return base;
}
/** How much of the pixel on the glass is frame or bar. */
float wnBar( PkWall F, PkWin W ) {
  int look = F.look; vec2 e = W.e, size = W.size, w = F.w; float near = F.near; bool shop = W.shop;
        float bar = look == ${LOOK.old} ? max( within( e.x, 0.045, w.x ), within( e.y - size.y * 0.36, 0.04, w.y ) ) : look == ${LOOK.slab} || look == ${LOOK.state} || look == ${LOOK.stone} ? max( within( e.x, 0.035, w.x ), look == ${LOOK.slab} ? 0.0 : within( e.y - size.y * 0.42, 0.03, w.y ) ) : look == ${LOOK.modern} || look == ${LOOK.office} ? within( e.x + size.x * 0.34, 0.035, w.x ) : 0.0;
        if ( shop ) bar = max( within( abs( e.x ) - size.x * 0.34, 0.035, w.x ), within( e.y - size.y * 0.62, 0.03, w.y ) );
        bar = max( bar, 1.0 - within( e, size - 0.06, w ) ) * near;
  return bar;
}
/** Whether the light is on behind this window (0 to 1, a little more for a door) and its colour. group and hue are two numbers from 0 to 1 that the windows of one flat or of half a storey of an office share. */
void wnLit( PkWall F, PkWin W, float group, float hue, inout float on, inout vec3 colour ) {}
/** Curtains and blinds in front of the room: light is what a lit room shows, dark an unlit one, from the light of the street that falls in. */
void wnDrape( PkWall F, PkWin W, vec3 from, inout vec3 light, inout vec3 dark ) {
  int look = F.look; vec2 e = W.e, size = W.size; float near = F.near, more = W.more; bool shop = W.shop;
        if ( ! shop && more < 0.5 ) { float c = look == ${LOOK.office} || look == ${LOOK.glass} ? step( size.y * ( more * 3.0 - 0.6 ), e.y ) * ( 0.75 + 0.25 * mix( 0.5, sin( e.y * 60.0 ), near ) ) : step( size.x * ( 0.35 + more ), abs( e.x ) ) * ( 0.8 + 0.2 * sin( e.x * 70.0 ) * near ); float over = step( 0.01, c ) * 0.85; light = mix( light, vec3( 0.5 ) * c, over ); dark = mix( dark, from * 0.5 * c, over ); }
}
/** A part that wnExtra.dress has put in front of a wall with a matter from OWN.windows on: at is along it and up from the foot of the house, w the size of the pixel. */
void wnPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {}`;

/** The uniforms of this file. A picture among them is disposed of with the houses. The function may take the Shared of the city as its argument. */
export const wnUniforms = (): Uniforms => ({});
/** What this file adds to the shapes of the houses: more blind walls, boxes in front of walls. See Extra. */
export const wnExtra: Extra = {};
