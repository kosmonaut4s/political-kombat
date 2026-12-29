import { Color } from 'three';
import { type Extra, LOOK, type Uniforms } from './BuildingsShape';

/**
 * WALLS: what the walls of the houses are made of, which colour they have and how the night lies on them.
 * One of four files (the others: BuildingsWindows, BuildingsArt, BuildingsLight) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `wl`, a new uniform
 * with `uWl`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 */

/** Four colours of the wall for each look. */
const TONES: Record<keyof typeof LOOK, [string, string, string, string]> = {
  old: ['#b3a184', '#a79a8c', '#9c8f7a', '#a5806a'], stone: ['#c2ad89', '#b7a88f', '#cbb896', '#a89c88'], brick: ['#9a5240', '#a55b44', '#80483c', '#b0755a'], slab: ['#8c8f94', '#9a958c', '#84888f', '#a39a8a'], glass: ['#6a7080', '#5b6275', '#787e8a', '#626a7e'],
  office: ['#6f727c', '#4b4e5a', '#8b8780', '#5c5a60'], state: ['#b5a58a', '#a99f8e', '#bcae95', '#a1978a'], modern: ['#a9acb0', '#b4b2ac', '#9da3aa', '#aeb0b4'], plain: ['#5a5d63', '#666460', '#52565e', '#6b6d72'], memorial: ['#4a4c50', '#505257', '#45474b', '#4d4f53'], canopy: ['#3a3f4a', '#3a3f4a', '#343945', '#404552'],
  palace: ['#b5a58a', '#b5a58a', '#b5a58a', '#b5a58a'],
};

/** For the vertex shader: it runs once for each corner and not for each pixel, so what is decided here costs nothing on any level. */
export const WL_VERT = /* glsl */`
uniform vec3 uTones[ ${Object.keys(LOOK).length * 4} ];
/** The colour of a house. own are the three numbers of the house that the old code uses, rnd four more, all from 0 to 1. */
vec3 wlTone( int look, vec3 own, vec4 rnd ) { vec3 tone = uTones[ look * 4 + int( own.x * 3.999 ) ]; return tone * ( look == ${LOOK.memorial} ? 1.0 : mix( 0.42, 0.62, own.z ) ); }`;

export const WL_FRAG = /* glsl */`
/** What the wall is made of: gets the colour of the house and gives back that of the pixel, before the windows are cut into it. */
vec3 wlWall( PkWall F, vec3 base ) {
  int look = F.look; float y = F.at.y, u = F.at.x, px = F.px, near = F.near, seed = F.seed, ground = F.ground, storey = F.storey, bay = F.bay, top = F.top; vec2 w = F.w, in2 = F.in2; vec4 g = F.grain, far4 = F.coarse;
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
  return base;
}
/** Age, once the windows are in: hole is how much of the pixel is a window. Today: splashes and damp near the ground. */
vec3 wlAge( PkWall F, float hole, vec3 base ) {
  float y = F.at.y; vec4 far4 = F.coarse;
    float damp = 1.0 - smoothstep( 0.1, 1.5 + far4.r, y ); base *= 1.0 - 0.5 * damp;
  return base;
}
/** The glow of the city itself on a wall or a ledge so many metres above the foot of its house; it is multiplied with their colour. No front is black, also where no lamp reaches. */
vec3 wlNight( float y ) { return mix( vec3( 0.2, 0.1, 0.17 ), vec3( 0.07, 0.08, 0.2 ), smoothstep( 0.0, 45.0, y ) ) * 1.1; }
/** A part that wlExtra.dress has put in front of a wall with a matter from OWN.walls on: at is along it and up from the foot of the house, w the size of the pixel. */
void wlPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {}`;

/** The uniforms of this file. A picture among them is disposed of with the houses. The function may take the Shared of the city as its argument. */
export const wlUniforms = (): Uniforms => ({ uTones: { value: (Object.keys(LOOK) as (keyof typeof LOOK)[]).flatMap((k) => TONES[k].map((c) => new Color(c))) } });
/** What this file adds to the shapes of the houses: more blind walls, boxes in front of walls. See Extra. */
export const wlExtra: Extra = {};
