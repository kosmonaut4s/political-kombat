import { type Extra, FRONT, LOOK, QUIET, type Uniforms } from './BuildingsShape';

/**
 * LIGHT of the architecture: what a house shines with apart from its windows.
 * One of four files (the others: BuildingsWalls, BuildingsWindows, BuildingsArt) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `lt`, a new uniform
 * with `uLt`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 */
export const LT_FRAG = /* glsl */`
/** Called last for every pixel of every wall: base is its finished colour, hole how much of it is a window. Today: lamps on the ledges of brick houses, strips of neon on newer ones, warm light from below on state and culture. */
void ltWall( PkWall F, float hole, vec3 base, inout vec3 glow ) {
  int look = F.look; float y = F.at.y, u = F.at.x, ground = F.ground, storey = F.storey, eaves = F.eaves; vec2 w = F.w;
    if ( look == ${LOOK.brick} ) {
      // lamps on ledges, one stage above the other, that shine up along the piers between the windows
      float stage = 6.0 * storey, h = y < ground ? y + 2.0 : mod( y - ground, stage ), pier = 0.5 - 0.5 * cos( u / vGrid.x * 6.2832 );
      glow += base * vec3( 1.0, 0.5, 0.24 ) * exp( - h / ( stage * 0.42 ) ) * ( 0.45 + 1.1 * ( 1.0 - pier ) ) * ( has( ${QUIET} ) ? 0.0 : 2.1 ) * ( eaves > 24.0 ? 1.0 : 0.6 );
    }
    // strips of light on newer houses
    if ( has( ${FRONT} ) && ! has( ${QUIET} ) && vHouse.w < ${LOOK.state}.0 && vWall.x > 6.0 && eaves > 9.0 ) {
      // below the eaves, up both corners, all around, or a ring every few storeys. A swell of light runs along all of them.
      bool late = look >= ${LOOK.glass}; float kind = late ? vHouse.y : vHouse.y * 2.2, edge = min( u - 0.22, vWall.x - 0.22 - u ), roof = eaves - 0.62 - y, k = storey * ( vHouse.x > 0.5 ? 4.0 : 6.0 ), ring = ( fract( ( y - ground ) / k + 0.5 ) - 0.5 ) * k - 0.02;
      vec3 neon = uNeon[ int( fract( vHouse.x * 13.0 ) * ( late ? 4.9 : 3.6 ) ) ]; vec2 d = vec2( 99.0 );
      if ( kind < 0.3 ) d.y = roof; else if ( late && kind < 0.72 ) { d.x = edge; if ( kind > 0.45 ) d.y = roof; } else if ( late && kind < 0.94 ) d.y = ring;
      if ( d.x == edge && y > eaves - 0.6 ) d.x = 99.0;
      d = abs( d ); float swell = 1.0 + 1.3 * exp( - 7.0 * fract( ( d.x < d.y ? y : u ) / 48.0 - uTime * 0.16 + vHouse.x ) );
      glow += neon * ( 1.0 - uCalm ) * ( 2.3 * swell * max( within( d.x, 0.05, w.x ), within( d.y, 0.05, w.y ) ) + 0.55 * exp( - min( d.x, d.y ) * 1.6 ) * vTone );
    }
    // state and culture stand in warm light from below
    if ( look == ${LOOK.state} || look == ${LOOK.modern} ) { float up = exp( - y / 13.0 ) * ( 0.8 - 0.2 * cos( u / vGrid.x * 6.2832 ) * ( 1.0 - smoothstep( 2.0, 9.0, y ) ) ); glow += base * vec3( 1.0, 0.66, 0.36 ) * up * ( has( ${QUIET} ) ? 0.35 : look == ${LOOK.state} ? 2.1 : 1.6 ); }
}
/** Called last for every part the houses have today (MATTER: cornices, metal, awnings, balconies, rings of light, plants), the underside of a balcony included: vOut.y < 0.0 there. */
void ltParts( int matter, vec2 at, vec2 w, vec3 base, inout vec3 glow ) {}
/** A part that ltExtra.dress has put in front of a wall with a matter from OWN.light on: at is along it and up from the foot of the house, w the size of the pixel. */
void ltPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {}`;

/** The uniforms of this file. A picture among them is disposed of with the houses. The function may take the Shared of the city as its argument. */
export const ltUniforms = (): Uniforms => ({});
/** What this file adds to the shapes of the houses: more blind walls, boxes in front of walls. See Extra. */
export const ltExtra: Extra = {};
