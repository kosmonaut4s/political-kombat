import type { Extra, Uniforms } from './BuildingsShape';

/**
 * ART: what is painted on walls and what shines on them as a picture: murals on blind walls, skins of light on towers.
 * One of four files (the others: BuildingsWalls, BuildingsWindows, BuildingsLight) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `art`, a new uniform
 * with `uArt`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 */
export const ART_FRAG = /* glsl */`
/** Called for every pixel of every wall, after material, windows and age and before any light: paint into base and the night lies on it as on the wall, add to glow and it shines. hole is how much of the pixel is a window. Nothing is there today. */
void artWall( PkWall F, float hole, inout vec3 base, inout vec3 glow ) {}
/** A part that artExtra.dress has put in front of a wall with a matter from OWN.art on: at is along it and up from the foot of the house, w the size of the pixel. */
void artPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {}`;

/** The uniforms of this file. A picture among them is disposed of with the houses. The function may take the Shared of the city as its argument. */
export const artUniforms = (): Uniforms => ({});
/** What this file adds to the shapes of the houses: more blind walls, boxes in front of walls. See Extra. */
export const artExtra: Extra = {};
