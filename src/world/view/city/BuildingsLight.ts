import { Color } from 'three';
import { ALL, BLIND, chance, ENDS, type Extra, FORM, LOOK, MATTER, OWN, QUIET, type Uniforms } from './BuildingsShape';
import { TONE_GLSL, uTone } from './shared';

/**
 * LIGHT of the architecture: what a house shines with apart from its windows.
 * One of four files (the others: BuildingsWalls, BuildingsWindows, BuildingsArt) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `lt`, a new uniform
 * with `uLt`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 *
 * Every house has ONE colour of light and ONE way of wearing it, both from its own numbers, and three in ten have none: so the house next door is lit differently.
 */

/** The colours of light, not gamma-coded. The first four are the plain light of every town, warm, pale and cold white and gold. Houses of stone and brick have one of the first eight, new ones any of them. */
const HUES: readonly (readonly [number, number, number])[] = [
  [1, 0.62, 0.3], [1, 0.86, 0.68], [0.6, 0.8, 1], [1, 0.72, 0.16], [0.02, 0.75, 0.85], [0.1, 0.4, 1], [0.08, 1, 0.5], [1, 0.2, 0.12],
  [0.4, 0.14, 1], [0.5, 1, 0.08], [1, 0.06, 0.45], [1, 0.36, 0.03],
];
/** Matters of the parts this file adds: the crown on a tower, a fin of light on a front, the canopy over an entrance. */
const CROWN = OWN.light, FIN = OWN.light + 1, PORCH = OWN.light + 2;

export const LT_FRAG = /* glsl */`
uniform vec3 uLtHue[ ${HUES.length} ]; ${TONE_GLSL}
/** Three numbers of the house from 0 to 1: how it is lit, in which colour, and one more. Each mixes all four of vRnd, so it follows nothing that another file reads from one of them. */
vec3 ltOwn() { vec2 o = fract( vec2( dot( vRnd, vec4( 37.0, 113.0, 71.0, 17.0 ) ), dot( vRnd, vec4( 91.0, 23.0, 57.0, 139.0 ) ) ) * 0.99609375 + 0.002 ); return vec3( o, fract( o.x * 7.0 + o.y * 3.0 ) ); }
/** How the house is lit: -1 not at all, 0 from below, 1 from the cornice down, 2 bands along the storeys, 3 lines up the piers, 4 its outline. */
float ltKind( float own ) { return floor( ( own - 0.3 ) * 7.142 ); }
/** The colour of the light of the house. a is what stays of it for somebody who stands at the memorial: plain white and warm light does, colours fade. */
vec4 ltHue( float own ) { int look = int( vHouse.w + 0.5 ), i = int( own * ( look <= ${LOOK.brick} || look >= ${LOOK.state} ? 7.99 : ${HUES.length - 0.01} ) ); return vec4( toned( uLtHue[ i ], 0.92 * step( fract( own * 61.0 ), 0.68 ) ), i < 4 ? 1.0 : 1.0 - uCalm ); } // two in three wear the colour of the day
/** Called last for every pixel of every wall: base is its finished colour, hole how much of it is a window. All light here lies on the wall as base times a colour, so the glass stays dark, or is a thin line. */
void ltWall( PkWall F, float hole, vec3 base, inout vec3 glow ) {
  int look = F.look; float y = F.at.y, u = F.at.x, eaves = F.eaves; vec2 w = F.w; bool grand = look == ${LOOK.state} || look == ${LOOK.modern};
  // state and culture stand in warm light from below; where it has to be quiet, a little of that and nothing else
  float up = grand ? exp( - y / 13.0 ) * ( 0.8 - 0.2 * cos( u / vGrid.x * 6.2832 ) * ( 1.0 - smoothstep( 2.0, 9.0, y ) ) ) : 0.0;
  if ( has( ${QUIET} ) ) { glow += base * vec3( 1.0, 0.66, 0.36 ) * up * 0.35; return; }
  if ( vHouse.w > 7.5 ) return; // sheds and canopies have no light of their own
  vec3 own = ltOwn(); vec4 hue = ltHue( own.y ); vec3 c = hue.rgb * hue.a; float kind = ltKind( own.x ), calm = 1.0 - uCalm;
  if ( look == ${LOOK.glass} && kind >= 0.0 && kind < 2.0 ) kind += 2.0; // a wall of glass takes no light: bands and lines instead
  if ( grand && own.z > 0.25 ) glow += base * c * up * ( look == ${LOOK.state} ? 1.9 : 1.5 ) * ( 0.45 + 0.55 * own.z );
  // towers of brick have lamps on ledges, one stage above the other, that shine up along the piers between the windows; lower houses of brick only if that is their kind of light
  bool ledges = look == ${LOOK.brick} && ( eaves > 24.0 || kind == 0.0 );
  if ( ledges ) { float stage = 6.0 * F.storey, h = y < F.ground ? y + 2.0 : mod( y - F.ground, stage ); glow += base * mix( vec3( 1.0, 0.5, 0.24 ), hue.rgb, 0.35 ) * exp( - h / ( stage * 0.42 ) ) * ( 1.0 + 0.55 * cos( u / vGrid.x * 6.2832 ) ) * ( eaves > 24.0 ? 2.1 : 1.26 ); }
  // a lamp below every balcony: its light lies on the wall above the window under it. The columns of balconies stand where BuildingsShape hangs them.
  if ( ( look == ${LOOK.slab} || look == ${LOOK.old} && vHouse.y > 0.35 || look == ${LOOK.brick} && vHouse.y > 0.6 ) && own.z < 0.62 && vWall.x > 7.005 && ! has( ${BLIND} ) ) {
    float every = look == ${LOOK.slab} ? 2.0 : 3.0, n = F.cell.x - floor( vHouse.x * every ), d = F.storey - 0.14 - F.in2.y, half2 = min( F.bay - 0.3, 2.9 ) * 0.5;
    if ( n > -0.5 && mod( n, every ) < 0.5 && d > 0.0 && ( F.cell.y + 1.5 ) * F.storey + F.ground < F.top ) glow += base * c * 3.2 * exp( - d * 1.7 ) * ( 1.0 - smoothstep( half2 - 0.4, half2 + 0.3, abs( F.in2.x ) ) );
  }
  // three houses in ten have no light at all, and low or narrow walls have none
  if ( kind < 0.0 || look == ${LOOK.state} && vWall.w <= 1.0 /* has a projection, see BuildingsCyber */ || ledges && kind == 0.0 || eaves < 7.0 || vWall.x < 3.0 || has( ${BLIND} ) ) return;
  // a swell of light runs slowly along the lines
  float line = 0.0, wash = 0.0, run = y;
  if ( kind == 0.0 ) {
    // lamps in the pavement at the foot of every pier: each throws a beam up the wall that widens
    float x = F.bay * 0.5 - abs( F.in2.x ), s = 0.4 + 0.2 * y;
    wash = ( 2.7 * exp( - x * x / ( s * s ) ) + 0.5 ) * exp( - y / 7.0 ) * ( grand ? 0.5 : 1.0 );
  } else if ( kind == 1.0 ) {
    // a line of light below the cornice, and what falls from it down the wall
    float d = eaves - 0.62 - y; line = within( d, 0.045, w.y ); wash = 2.5 * exp( - max( d, 0.0 ) / 2.8 ) * step( 0.0, d ); run = u;
  } else if ( kind == 2.0 ) {
    // a band of light along every storey, on a tower along every fourth
    float k = F.storey * ( eaves > 30.0 ? 4.0 : 1.0 ), t = ( fract( ( y - F.ground ) / k + 0.5 ) - 0.5 ) * k, in1 = step( F.ground - 0.4, y ) * step( y, eaves - 0.4 );
    line = joint( y - F.ground, k, 0.09, w.y ) * in1; wash = 1.1 * exp( - abs( t ) * 2.2 ) * in1; run = u;
  } else if ( kind == 3.0 ) {
    // lines of light up every second pier, on glass up every fourth
    float k = F.bay * ( F.bay < 2.0 ? 4.0 : 2.0 ), t = ( fract( u / k + 0.5 ) - 0.5 ) * k, in1 = step( F.ground, y ) * step( y, eaves - 0.9 );
    line = joint( u, k, 0.09, w.x ) * in1; wash = 1.1 * exp( - abs( t ) * 2.2 ) * in1;
  } else {
    // the outline of the front: up both corners and along below the eaves
    vec2 d = abs( vec2( y > eaves - 0.6 ? 99.0 : min( u - 0.22, vWall.x - 0.22 - u ), eaves - 0.62 - y ) );
    line = max( within( d.x, 0.05, w.x ), within( d.y, 0.05, w.y ) ); wash = 0.6 * exp( - min( d.x, d.y ) * 1.6 ); if ( d.y < d.x ) run = u;
  }
  // on a front with relief the light is hidden: there is hardly a line, only what falls on the stucco
  if ( uWlMade[ wlLook() * 4 + 1 ].x > 0.0 ) { line *= 0.1; wash *= 1.15; }
  glow += c * ( line * 1.8 * ( 1.0 + calm * exp( - 6.0 * fract( run / 44.0 - uTime * 0.13 + own.y ) ) ) + base * wash );
}
/** Called last for every part the houses have today (MATTER: cornices, metal, awnings, balconies, rings of light, plants), the underside of a balcony included: vOut.y < 0.0 there. Here: the lamps below balconies, and the light in the hollow below a cornice. */
void ltParts( int matter, vec2 at, vec2 w, vec3 base, inout vec3 glow ) {
  if ( matter != ${MATTER.trim} && matter != ${MATTER.teeth} && matter != ${MATTER.balcony} ) return;
  vec3 own = ltOwn(); vec4 hue = ltHue( own.y );
  // ledges of state and culture stand in the light that their wall has from below
  if ( matter != ${MATTER.balcony} && ( vHouse.w == ${LOOK.state}.0 || vHouse.w == ${LOOK.modern}.0 ) ) { float up = 0.8 * exp( - at.y / 13.0 ) * ( vOut.y < -0.5 ? 1.8 : vOut.y > 0.5 ? 0.2 : 1.0 ); glow += base * up * ( has( ${QUIET} ) ? vec3( 1.0, 0.66, 0.36 ) * 0.35 : own.z > 0.25 ? hue.rgb * hue.a * 1.7 * ( 0.45 + 0.55 * own.z ) : vec3( 0.0 ) ); }
  if ( vOut.y > -0.5 || has( ${QUIET} ) ) return; float kind = ltKind( own.x );
  if ( matter == ${MATTER.balcony} ? own.z < 0.62 : at.y > 7.0 && ( kind == 1.0 || kind == 4.0 ) ) glow += hue.rgb * hue.a * ( matter == ${MATTER.balcony} ? base * ( 0.5 + 5.0 * exp( - 9.0 * ( fract( at.x / 1.5 ) - 0.5 ) * ( fract( at.x / 1.5 ) - 0.5 ) ) ) : 0.12 + 1.6 * base ); // lamps in the floor of concrete
}
/** A part that ltExtra.dress has put in front of a wall with a matter from OWN.light on: at is along it and up from the foot of the house, w the size of the pixel. Here: the crown on the roof of a tower, fins of light, the canopy over an entrance. */
void ltPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {
  vec3 own = ltOwn(); vec4 hue = ltHue( own.y ); vec3 c = hue.rgb * hue.a; float light;
  base = vec3( 0.03, 0.03, 0.036 );
  if ( matter == ${FIN} ) light = 0.42 + 0.8 * ( 1.0 - uCalm ) * exp( - 6.0 * fract( at.y / 44.0 - uTime * 0.13 + own.y ) ); // a blade that shines, and the swell of the lines runs up it
  else if ( matter == ${PORCH} ) light = vOut.y < -0.5 ? 0.9 + 1.1 * joint( at.x - 0.475, 0.95, 0.5, w.x ) : vOut.y > 0.5 ? 0.0 : 1.8 * within( at.y - 3.25, 0.03, w.y ); // panels of light below it, a line along its edge
  else {
    // slats that are lit from below, with a line at their foot; or the points of a crown, outlined, with a glimmer in them
    float high = clamp( vHouse.z * 0.07, 2.5, 6.0 ), up = clamp( at.y - vHouse.z, 0.0, high ), tip = high * ( 0.3 + 0.65 * abs( fract( at.x / 2.6 ) * 2.0 - 1.0 ) ) - up;
    if ( own.z < 0.5 ) light = joint( at.x - 0.55, 1.1, 0.4, w.x ) * mix( 2.6, 0.2, up / high ) + 1.5 * within( up - 0.25, 0.08, w.y );
    else light = 2.0 * within( tip, 0.16, w.y + w.x * 2.0 ) + step( 0.0, tip ) * mix( 0.5, 0.06, up / high );
  }
  glow += c * light;
}`;

/** The uniforms of this file. A picture among them is disposed of with the houses. The function may take the Shared of the city as its argument. */
export const ltUniforms = (): Uniforms => ({ uLtHue: { value: HUES.map((c) => new Color(...c)) }, uTone });
/** What this file adds to the shapes of the houses: more blind walls, boxes in front of walls. See Extra. */
export const ltExtra: Extra = {
  dress(out, { p, h, wide, a, b, eaves, low, blind, front, fine, hides }) {
    const { look, foot, high, seed } = h;
    if (h.bits & QUIET || look > LOOK.modern) return;
    // a crown of light on the roof of seven towers in ten. It is seen from far away, so it is there on every level.
    if (high >= 30 && look !== LOOK.state && eaves >= high - 0.4 && b - a >= 2.5 && chance(seed, 311) <= 0.7) { const y = foot + eaves + 0.1; out.box(p, h, CROWN, ENDS, a, b, y, y + Math.min(6, Math.max(2.5, high * 0.07)), -0.2, 0.06); }
    if (!fine || blind || wide < 8 || eaves < 12) return;
    // the bays and the ground floor as BuildingsShape and the shader count them
    const f = FORM[look], t = ((seed >> 5) & 31) / 31, ground = f[4] * (0.94 + 0.12 * t), n = Math.max(1, Math.floor(wide / (f[0] * (0.88 + 0.3 * t)) + 0.4)), bay = wide / n;
    // fins of light up the front of one new house in four, where no sign hangs
    if (look >= LOOK.slab && look !== LOOK.state && chance(seed, 313) < 0.12) for (let c = bay < 2 ? 4 : 2; c < n; c += bay < 2 ? 4 : 2) { const x = c * bay, y = foot + Math.max(low, ground) + 0.3; if (x > a + 0.3 && x < b - 0.3 && !hides(true, x - 1, x + 1, y) && !hides(false, x - 0.3, x + 0.3, y)) out.box(p, h, FIN, ENDS, x - 0.035, x + 0.035, y, foot + eaves - 0.6, 0, 0.26); }
    // a canopy with light below it over the entrance of six houses of state and culture in ten; the door is in the middle bay
    if (look >= LOOK.state && front && low < 1.5 && chance(seed, 317) < 0.6) { const x = (Math.floor(n / 2) + 0.5) * bay; if (x - 1.9 >= a && x + 1.9 <= b && !hides(false, x - 2, x + 2, foot + 2.5, foot + 4.5) && !hides(true, x - 2.5, x + 2.5, foot + 2.5, foot + 4.5)) out.box(p, h, PORCH, ALL, x - 1.9, x + 1.9, foot + 3.2, foot + 3.42, 0, 1.7); }
  },
};
