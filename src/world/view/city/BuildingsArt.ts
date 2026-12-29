import { tr } from '@/i18n';
import { CanvasTexture, NoColorSpace } from 'three';
import { ALL, BLIND, chance, type Extra, LOOK, OWN, QUIET, type Uniforms } from './BuildingsShape';
import type { Shared } from './shared';

/**
 * ART: what is painted on walls and what shines on them as a picture: murals on blind walls, skins of light on towers.
 * One of four files (the others: BuildingsWalls, BuildingsWindows, BuildingsLight) whose functions the one shader of all houses calls at fixed places; BuildingsShader.ts is the frame
 * and says what PkWall and PkWin hold and what else every function may read. Every name in the GLSL of this file begins with `art`, a new uniform
 * with `uArt`. No new varying and no new attribute: the frame gives every house numbers of its own. LOW has no time for more than a
 * few sums in each pixel: what is fine is multiplied with F.near (0 there) or stands between #ifndef PLAIN and #endif.
 *
 * Murals: eight pictures are drawn once on one canvas, four by two fields. A blind wall that is at least WIDE by HIGH metres carries one of them, whichever its house draws
 * by lot, with lamps on arms above it. A few walls are made blind for that, see SPOTS. Some pictures are alive, and that part the shader draws: the eyes of the cat follow
 * whoever walks past, the bear waves, a house of light draws itself in eight strokes.
 * Skins of light: on a few towers of glass every bay of every storey is one point of a coarse picture that moves.
 */

/** The fields of the picture: so many beside and above each other, each so many points. On a wall a field is two wide and three high. */
const COLS = 4, ROWS = 2, FW = 512, FH = 768;
/** A blind wall of at least this size carries a mural, metres. */
const WIDE = 7.9, HIGH = 19.1;
/** Lamps hang so far apart above a mural, metres. */
const LAMPS = 3.2;
/** Colours that the canvas and the shader both paint with. */
const CAT = '#16131d', EYE = '#ffd21f', FUR = '#5b3520', CREAM = '#f3e3c3', PAPER = '#f4efe6', RED = '#d8301c', GOLD = '#ffd23a';
/** A colour of the canvas as the shader gets it from the picture: its numbers from 0 to 1, squared. */
const lin = (hex: string) => `vec3( ${[1, 3, 5].map((i) => ((parseInt(hex.slice(i, i + 2), 16) / 255) ** 2).toFixed(4)).join(', ')} )`;

/**
 * Walls that are made blind for a mural: x and z of their middle. All of them are ends and sides of houses that are seen across a street, a square or a yard
 * from far, none has a sign, and none stands where it is to be quiet. Walls that the survey left blind carry a mural too if they are large enough.
 */
const SPOTS: readonly (readonly [number, number])[] = [
  [111.9, 854.7], [55.1, 859], [390.7, 594.4], [-288.7, 1259.5], [-8.5, 1247], [480.4, 222.3], [484.4, 920.4], [159.9, 854.2], [239.8, 840.1], [-119.6, 845.2], [182.1, 713.8], [138.5, 749.8], [193.9, 235.1],
];

export const ART_FRAG = /* glsl */`
uniform sampler2D uArtAtlas;
/** One field of the picture at q, 0 to 1 and up from its lower edge, as it was drawn. The level of detail is given by hand, so that a wall without a picture does not pay for one and no field runs into the next. */
vec3 artField( int id, vec2 q, float lod ) {
  vec2 edge = vec2( 0.5 + 1.5 * exp2( lod ) ) * vec2( ${COLS}.0, ${ROWS}.0 ) / vec2( textureSize( uArtAtlas, 0 ) );
  return textureLod( uArtAtlas, ( vec2( float( id % ${COLS} ), float( ${ROWS - 1} - id / ${COLS} ) ) + clamp( q, edge, 1.0 - edge ) ) / vec2( ${COLS}.0, ${ROWS}.0 ), lod ).rgb;
}
/** A mural on a blind wall and the light of the lamps above it. */
void artMural( PkWall F, inout vec3 base, inout vec3 glow ) {
  float u = F.at.x, y = F.at.y, wide = vWall.x, y0 = max( vWall.z, F.shops ? F.ground : 0.0 ) + 0.7, y1 = F.eaves - 0.45, size = min( wide - 0.7, ( y1 - y0 ) / 1.5 );
  float cover = within( vec2( u - 0.5 * wide, y - 0.5 * ( y0 + y1 ) ), vec2( 0.5 * wide - 0.35, 0.5 * ( y1 - y0 ) ), F.w ), pw = F.px / size, calm = 1.0 - uCalm, lit = 1.0;
  // which picture: the house draws it by lot, and its walls do not draw the same
  int id = int( fract( vRnd.y * 8.09 + vRnd.z * 8.22 + floor( wide * 4.0 + 0.5 ) * 0.74 + step( 0.0, vOut.x ) * 0.5 ) * 7.999 );
  // the figure stands in the upper part of a high wall, where no tree hides it; what is left of the wall has the colour of its ground
  vec2 q = vec2( ( u - 0.5 * wide ) / size + 0.5, ( y - mix( y0, y1 - 1.5 * size, 0.7 ) ) / ( 1.5 * size ) ), P = vec2( q.x, q.y * 1.5 );
  if ( id == 6 ) q = fract( vec2( u, y ) / vec2( 9.6, 14.4 ) );
  float lod = clamp( log2( F.px / ( id == 6 ? 9.6 : size ) * float( textureSize( uArtAtlas, 0 ).x ) / ${COLS}.0 ) - 0.5, 0.0, 6.0 );
  vec3 t = artField( id, q, lod ), ink = t * t, light = vec3( 0.0 );
  if ( id == 0 ) {
    // the eyes of the cat: where the one who looks stands, seen from each of them, there the pupil goes. Now and then she blinks.
    vec2 e = vec2( P.x - 0.5 - ( P.x < 0.5 ? -0.156 : 0.156 ), P.y - 0.748 ); vec3 D = F.T * ( e.x * size ) + vec3( 0.0, e.y * size, 0.0 ) - vRay;
    vec2 off = vec2( dot( D, F.T ), D.y ) / ( length( D ) + 1e-3 ) * vec2( 0.066, 0.03 ); float b = fract( uTime * 0.17 + vRnd.x * 7.0 ), lid = 0.086 * ( 1.0 - smoothstep( 0.0, 0.015, b ) * ( 1.0 - smoothstep( 0.03, 0.05, b ) ) );
    float iris = 1.0 - smoothstep( 1.0 - 6.0 * pw, 1.0 + 6.0 * pw, length( e / vec2( 0.1055, 0.086 ) ) ), open = iris * within( e.y, lid, pw ), pupil = 1.0 - smoothstep( 1.0 - 20.0 * pw, 1.0 + 20.0 * pw, length( ( e - off ) / vec2( 0.036, 0.07 ) ) );
    ink = mix( mix( ink, ${lin(CAT)}, iris - open ), vec3( 0.003 ), open * pupil ); light = ${lin(EYE)} * 1.2 * open * ( 1.0 - pupil );
  } else if ( id == 1 ) {
    // the arm of the bear: from the shoulder up, to and fro for a while, then it rests
    vec2 r = P - vec2( 0.727, 0.582 ); float a = 0.42 + 0.4 * sin( uTime * 3.4 ) * smoothstep( -0.2, 0.3, sin( uTime * 0.45 + vRnd.x * 6.0 ) ); vec2 d = vec2( sin( a ), cos( a ) );
    float arm = clamp( ( 0.062 - length( r - d * clamp( dot( r, d ), 0.0, 0.27 ) ) ) / pw + 0.5, 0.0, 1.0 ), pad = clamp( ( 0.034 - length( r - d * 0.27 ) ) / pw + 0.5, 0.0, 1.0 );
    ink = mix( mix( ink, ${lin(FUR)}, arm ), ${lin(CREAM)}, pad );
  } else if ( id == 2 ) {
    // a house of light that draws itself in one line: red is the tube, green over red when its turn comes, blue what is always on. The wall behind it is painted black and no lamp shines on it.
    float p = t.g / max( t.r, 0.04 ), ph = fract( uTime / 16.0 + vRnd.x ) * 1.25, on = t.r * ( 1.0 - smoothstep( ph - 0.01, ph, p ) ) * step( ph, 1.17 );
    ink = vec3( 0.011, 0.014, 0.03 ) + 0.035 * t.r; lit = 0.12;
    light = ( p > 0.82 ? vec3( 0.3, 0.95, 1.0 ) : vec3( 1.0, 0.66, 0.2 ) ) * on * ( 1.6 + 5.0 * exp( - abs( p - ph ) * 70.0 ) ) + vec3( 0.25, 0.5, 1.0 ) * t.b * 0.8;
    #ifndef PLAIN
    light += vec3( 1.0, 0.66, 0.2 ) * artField( 2, q, lod + 3.0 ).r * 0.45 * min( ph * 1.25, 1.0 ) * step( ph, 1.17 );
    #endif
  } else if ( id == 3 ) {
    // the fire below the sausage flickers
    vec2 f = ( P - vec2( 0.5, 0.26 ) ) * vec2( 7.0, 4.5 ); light = ( ink * 2.2 + vec3( 0.5, 0.16, 0.02 ) ) * exp( - dot( f, f ) ) * ( 0.75 + 0.25 * sin( uTime * 17.0 ) * sin( uTime * 11.3 ) );
  } else if ( id == 4 ) {
    // the stone in the crown of the pigeon
    vec2 f = P - vec2( 0.398, 1.145 ); light = vec3( 1.0, 0.85, 0.5 ) * 2.0 * exp( - dot( f, f ) * 1800.0 ) * smoothstep( 0.6, 1.0, sin( uTime * 1.3 ) );
  } else if ( id == 5 ) {
    // the red light on the tip of the tower
    vec2 f = P - vec2( 0.5, 1.385 ); light = vec3( 1.0, 0.06, 0.03 ) * 4.0 * exp( - dot( f, f ) * 2500.0 ) * step( 0.5, fract( uTime * 0.7 ) );
  } else if ( id == 7 ) light = ink * 2.4 * within( P - vec2( 0.5, 1.234 ), vec2( 0.25, 0.095 ), vec2( pw ) ) * ( 0.7 + 0.3 * step( 0.5, fract( uTime * 0.8 ) ) ); // the display above the ticket
  // paint lies on the wall and keeps its joints
  base = mix( base, ink * clamp( mix( 1.0, dot( base, vec3( 0.333 ) ) / max( dot( vTone, vec3( 0.333 ) ), 0.02 ), 0.5 ), 0.55, 1.2 ), cover );
  // the lamps above it: a cone of light below each, wider and weaker further down
  float k = wide / max( 2.0, floor( wide / ${LAMPS} + 0.5 ) ), du = ( fract( u / k ) - 0.5 ) * k, dy = max( F.eaves - 0.35 - y, 0.0 );
  float flood = ( 1.0 - smoothstep( 0.5, 1.0, abs( du ) / ( 0.3 + 0.8 * dy ) ) ) * ( 0.3 + 0.7 * exp( - dy * 0.06 ) );
  glow += ( base * vec3( 1.0, 0.94, 0.84 ) * flood * lit * 0.42 + light * cover ) * calm;
}
/** A skin of light on a tower of glass: one bay of one storey is one point of a coarse picture that moves. */
vec3 artSkin( PkWall F ) {
  vec2 c = F.cell, n = vec2( floor( vWall.x / F.bay + 0.5 ), floor( ( F.eaves - F.ground ) / F.storey ) ); float kind = fract( vRnd.x * 4.0 + vRnd.y * 5.5 + vRnd.z ) * 4.0, t = uTime, side = atan( vOut.z, vOut.x ), v; vec3 hue;
  if ( kind < 1.0 ) {
    // levels that rise and fall, as on a machine for music
    float h = hash( vec3( floor( c.x / 3.0 ), vRnd.y * 91.0, floor( vOut.x * 9.0 ) + floor( vOut.z * 9.0 ) * 31.0 ) ), top = n.y * ( 0.42 + 0.26 * sin( t * ( 0.9 + h ) + h * 40.0 ) + 0.2 * sin( t * 2.3 + h * 17.0 ) );
    v = step( c.y, top ) * step( mod( c.x, 3.0 ), 1.5 ); hue = mix( vec3( 0.05, 1.0, 0.55 ), vec3( 1.0, 0.3, 0.05 ), smoothstep( 0.3, 0.8, c.y / n.y ) );
  } else if ( kind < 2.0 ) {
    // bands that wind up around the house
    v = smoothstep( 0.1, 0.9, sin( c.y * 0.7 + c.x * 0.35 + side * 2.0 - t * 0.9 ) ); hue = mix( vec3( 0.1, 0.55, 1.0 ), vec3( 1.0, 0.75, 0.2 ), 0.5 + 0.5 * sin( c.y * 0.11 - t * 0.23 ) );
  } else if ( kind < 3.0 ) {
    // a heart that beats on every wide wall, and the narrow ones beat with it
    float beat = exp( - 6.0 * fract( t * 0.9 ) ); vec2 p = ( c + 0.5 - 0.5 * n ) * vec2( F.bay, F.storey ) / ( 0.36 * min( vWall.x, F.eaves - F.ground ) * ( 1.0 + 0.1 * beat ) ); p.y += 0.2; float a = dot( p, p ) - 1.0;
    v = max( 0.08 + 0.1 * beat, n.x < 7.5 ? 0.0 : step( a * a * a, p.x * p.x * p.y * p.y * p.y ) ); hue = vec3( 1.0, 0.12, 0.1 );
  } else {
    // light that rains down, in every bay at its own pace
    float h = hash( vec3( c.x, floor( side * 20.0 ), vRnd.y * 91.0 ) ), d = fract( c.y / 14.0 + t * ( 0.12 + 0.2 * h ) + h * 31.0 );
    v = step( 0.4, fract( h * 7.0 ) ) * max( 1.0 - d * 2.2, 0.0 ); hue = vec3( 0.55, 0.9, 1.0 );
  }
  return hue * v * step( 0.0, c.y );
}
/** Called for every pixel of every wall, after material, windows and age and before any light: paint into base and the night lies on it as on the wall, add to glow and it shines. hole is how much of the pixel is a window. */
void artWall( PkWall F, float hole, inout vec3 base, inout vec3 glow ) {
  if ( has( ${QUIET} ) ) return;
  if ( has( ${BLIND} ) ) { if ( vWall.x >= ${WIDE} && F.eaves - vWall.z >= ${HIGH} ) artMural( F, base, glow ); }
  else if ( F.look == ${LOOK.glass} && vHouse.z > 40.0 && vRnd.w > 0.75 )
    // strips of lamps between the storeys from close by, and nothing where a point would be smaller than a pixel
    glow += artSkin( F ) * ( 1.0 - uCalm ) * ( 0.45 + 0.55 * ( 1.0 - hole ) ) * mix( 1.0, 2.2 * joint( F.at.y, 0.3, 0.13, F.w.y ), F.near ) * ( 1.0 - smoothstep( 0.9, 2.6, F.px ) ) * 0.9;
}
/** A part that artExtra.dress has put in front of a wall with a matter from OWN.art on: at is along it and up from the foot of the house, w the size of the pixel. Today: the arms above a mural, and the lamps at their ends, which shine downwards. */
void artPart( int matter, vec2 at, vec2 w, inout vec3 base, inout vec3 glow ) {
  base = vec3( 0.03, 0.03, 0.035 );
  if ( matter == ${OWN.art + 1} && vOut.y < -0.5 ) glow += vec3( 1.0, 0.9, 0.72 ) * 2.6 * ( 1.0 - uCalm );
}`;

/** The pictures of the murals on one canvas, `k` times as large as FW by FH for each. What moves on a wall is left out here and drawn by the shader. */
function drawArt(k: number): CanvasTexture {
  const el = document.createElement('canvas'), g = el.getContext('2d', { alpha: false })!;
  el.width = COLS * FW * k; el.height = ROWS * FH * k; g.scale(k, k); g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const ink = (c: string | CanvasGradient) => { g.fillStyle = g.strokeStyle = c; };
  const fade = (a: string, b: string, y0 = 0, y1 = FH) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
  const ground = (a: string, b: string) => { ink(fade(a, b)); g.fillRect(0, 0, FW, FH); };
  const disc = (x: number, y: number, rx: number, ry = rx, turn = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, 7); g.fill(); };
  const shape = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
  const line = (wide: number, ...p: number[]) => { g.lineWidth = wide; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const box = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  /** Never wider than `most`. */
  const word = (t: string, x: number, y: number, size: number, most: number) => { g.font = `900 ${size}px "Arial Black", Roboto, "Helvetica Neue", sans-serif`; g.fillText(tr(t), x, y, most); };
  // Along its edges every picture but the sixth has nothing but its ground, which changes from top to bottom only: so it can be drawn out over a wall of any shape.
  const pictures: (() => void)[] = [
    () => { // a cat, whose eyes the shader paints
      ground('#14a79d', '#0b6c7a');
      ink(CAT); g.lineWidth = 36; g.beginPath(); g.moveTo(350, 706); g.bezierCurveTo(478, 716, 486, 600, 438, 556); g.stroke();
      disc(256, 606, 150, 128); disc(256, 400, 172, 142); shape(100, 340, 92, 186, 214, 270); shape(412, 340, 420, 186, 298, 270);
      ink('#e3607f'); shape(122, 304, 116, 222, 184, 270); shape(390, 304, 396, 222, 328, 270); shape(238, 438, 274, 438, 256, 460);
      ink(EYE); disc(176, 385, 54, 44); disc(336, 385, 54, 44);
      ink(PAPER); for (const s of [-1, 1]) { line(4, 256 + s * 104, 452, 256 + s * 196, 436); line(4, 256 + s * 104, 468, 256 + s * 192, 482); }
      disc(200, 716, 44, 20); disc(312, 716, 44, 20); word('NA, DU?', 256, 104, 104, 430);
    },
    () => { // the bear of the city says hello; his right arm is the shader's
      ground('#f7ba22', '#ee9712');
      ink(FUR); disc(160, 212, 46); disc(352, 212, 46); disc(256, 545, 152, 168); disc(168, 700, 58, 44); disc(344, 700, 58, 44); disc(116, 520, 42, 100, 0.25); disc(256, 300, 122, 112);
      ink(CREAM); disc(160, 212, 24); disc(352, 212, 24); disc(256, 560, 92, 108); disc(256, 338, 60, 46); disc(168, 706, 30, 22); disc(344, 706, 30, 22);
      ink('#1b1512'); disc(256, 318, 22, 15); disc(212, 276, 11); disc(300, 276, 11); g.lineWidth = 5; g.beginPath(); g.arc(256, 334, 30, 0.6, Math.PI - 0.6); g.stroke();
      ink('#f08a7a'); disc(184, 322, 16, 10); disc(328, 322, 16, 10);
      ink('#fffaf0'); box(22, 40, 252, 108, 44); shape(150, 140, 204, 140, 200, 188); ink('#1b1512'); word('TACH!', 148, 98, 74, 210);
    },
    () => { // no colours but numbers for the shader: the house that every child draws in one line. Red is the line, green how late its turn comes, blue the five corners.
      const corners = [[106, 640], [406, 640], [406, 380], [106, 380], [256, 200]], way = [0, 1, 2, 0, 3, 2, 4, 3, 1];
      ink('#000'); g.fillRect(0, 0, FW, FH);
      // the last stroke first: where two meet, the earlier one lies on top
      for (let i = way.length - 2; i >= 0; i--) { const [x0, y0] = corners[way[i]], [x1, y1] = corners[way[i + 1]], f = g.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, `rgb(255,${8 + i * 24},0)`); f.addColorStop(1, `rgb(255,${32 + i * 24},0)`); ink(f); line(13, x0, y0, x1, y1); }
      ink('rgb(255,216,0)'); word('WOHNUNGSBAU', 256, 98, 56, 440); ink('rgb(255,232,0)'); word('FERTIG IN 8 STRICHEN', 256, 716, 34, 440);
      g.globalCompositeOperation = 'lighter'; ink('#00f'); for (const [x, y] of corners) disc(x, y, 9);
    },
    () => { // the first sausage in space
      ground('#141f5c', '#3450b4');
      ink(PAPER); for (let i = 0; i < 30; i++) disc(24 + chance(i, 3) * 464, 170 + chance(i, 4) * 420, 1.5 + 3 * chance(i, 5));
      ink('#e6e1d8'); for (const [x, y, r] of [[150, 702, 44], [206, 716, 36], [256, 708, 42], [306, 716, 36], [362, 702, 44], [108, 722, 30], [404, 722, 30]]) disc(x, y, r);
      ink('#ff9418'); g.beginPath(); g.moveTo(204, 588); g.quadraticCurveTo(206, 660, 256, 712); g.quadraticCurveTo(306, 660, 308, 588); g.fill();
      ink('#ffe65a'); g.beginPath(); g.moveTo(230, 588); g.quadraticCurveTo(232, 640, 256, 676); g.quadraticCurveTo(280, 640, 282, 588); g.fill();
      ink(PAPER); shape(200, 486, 132, 612, 200, 592); shape(312, 486, 380, 612, 312, 592);
      ink('#b5532a'); box(196, 196, 120, 400, 60); ink('#d47c46'); box(214, 330, 20, 200, 10); ink('#6e2c14'); for (let y = 470; y < 580; y += 46) line(9, 252, y, 298, y - 22);
      ink(RED); disc(256, 250, 60, 56); box(198, 250, 24, 74, 12); box(245, 250, 22, 100, 11); box(291, 250, 23, 58, 11); ink(GOLD); for (let i = 0; i < 9; i++) disc(214 + chance(i, 8) * 84, 208 + chance(i, 9) * 60, 4);
      ink(PAPER); disc(256, 410, 34); ink('#6ec1ee'); disc(256, 410, 24);
      ink(GOLD); word('ERSTE WURST', 256, 62, 60, 456); word('IM ALL', 256, 126, 60, 260);
    },
    () => { // the head of the city, with crown and chain of office
      ground('#e5552f', '#b7311f');
      ink('#f3b52a'); disc(212, 262, 122);
      ink('#4d5b70'); shape(372, 468, 486, 548, 468, 596, 366, 560);
      ink('#8b9bb0'); disc(286, 500, 150, 106, -0.25);
      ink(fade('#2fa37c', '#7b4fa3', 300, 460)); shape(158, 296, 252, 290, 310, 430, 176, 476);
      ink('#8b9bb0'); disc(204, 262, 62);
      ink('#5d6c82'); disc(318, 508, 104, 62, -0.2); ink('#262b36'); line(12, 262, 548, 356, 508); line(12, 300, 566, 388, 530);
      ink('#3a3a44'); shape(150, 248, 92, 276, 152, 288); ink(PAPER); disc(154, 256, 12, 9);
      ink('#ff8a1c'); disc(192, 250, 15); ink(CAT); disc(192, 250, 7);
      ink(GOLD); shape(150, 200, 132, 128, 178, 166, 204, 112, 230, 166, 276, 128, 258, 200); g.lineWidth = 7; g.beginPath(); g.arc(216, 356, 64, 0.3, Math.PI - 0.3); g.stroke(); disc(216, 422, 15);
      ink(RED); disc(204, 182, 8);
      ink('#f08a7a'); for (const x of [250, 316]) { line(9, x, 596, x, 668); line(7, x, 668, x - 30, 682); line(7, x, 668, x + 12, 686); }
      ink(PAPER); word('STADTOBERHAUPT', 256, 722, 44, 452);
    },
    () => { // the television tower turns as a spit
      ground('#efd9a8', '#e6b06a');
      ink('#f27a4d'); disc(256, 310, 156);
      ink('#7f8794'); shape(228, 700, 284, 700, 266, 392, 246, 392); shape(249, 236, 263, 236, 261, 150, 251, 150); disc(256, 702, 58, 9);
      for (let i = 0; i < 4; i++) { ink(i % 2 ? PAPER : RED); g.fillRect(251, 62 + i * 22, 10, 22); }
      ink('#8a4a22'); shape(174, 240, 338, 240, 300, 392, 212, 392); disc(256, 240, 82, 20);
      ink('#6b3516'); for (let y = 268; y < 392; y += 30) line(6, 184 + (y - 240) * 0.25, y, 328 - (y - 240) * 0.25, y);
      ink('#c98548'); shape(174, 240, 198, 240, 228, 392, 212, 392);
      ink('#5a5f6b'); disc(256, 396, 60, 12);
      ink(FUR); word('MIT', 122, 640, 86, 180); word('ALLES', 386, 640, 86, 208);
    },
    () => { // fields of colour, which repeat over the whole wall
      const hues = [PAPER, '#e0452c', '#2456a6', '#f2b92d', '#1c1b22', '#2f8f6b'];
      for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
        const r = (n: number) => chance(i * 7 + j * 31 + 5, n), a = Math.floor(r(1) * 6), x = i * 128, y = j * 128, kind = Math.floor(r(3) * 4);
        g.save(); g.beginPath(); g.rect(x, y, 128, 128); g.clip(); ink(hues[a]); g.fillRect(x, y, 128, 128); ink(hues[(a + 1 + Math.floor(r(2) * 5)) % 6]);
        if (kind === 0) disc(x + (r(4) < 0.5 ? 0 : 128), y + (r(5) < 0.5 ? 0 : 128), 128); else if (kind === 1) disc(x + 64, y + 64, 44); else if (kind === 2) shape(x, y, x + 128, y, x, y + 128); else for (let s = 0; s < 128; s += 64) g.fillRect(x + s, y, 32, 128);
        g.restore();
      }
    },
    () => { // the number that everybody in this city has drawn; the shader lights the display above it
      ground('#20684f', '#154a3c');
      ink('#14110f'); box(126, 86, 260, 100, 12); ink('#ff3b1f'); word('AUFRUF: 7', 256, 138, 48, 228);
      g.translate(256, 452); g.rotate(-0.07);
      ink(PAPER); g.fillRect(-150, -208, 300, 426); for (let x = -150; x < 150; x += 30) shape(x, -208, x + 15, -226, x + 30, -208);
      ink('#1b1512'); word('IHRE NUMMER', 0, -158, 32, 250); word('4127608', 0, -52, 100, 262); word('VOR IHNEN:', 0, 56, 32, 250); word('ALLE', 0, 136, 92, 250);
      ink(GOLD); g.fillRect(-48, -240, 96, 36);
    },
  ];
  pictures.forEach((draw, i) => { g.save(); g.translate((i % COLS) * FW, Math.floor(i / COLS) * FH); g.beginPath(); g.rect(0, 0, FW, FH); g.clip(); draw(); g.restore(); });
  const t = new CanvasTexture(el); t.colorSpace = NoColorSpace;
  return t;
}

/** The uniforms of this file. A picture among them is disposed of with the houses. Phones get the murals at half the size. */
export const artUniforms = (s: Shared): Uniforms => ({ uArtAtlas: { value: drawArt(s.q.id === 'LOW' ? 0.5 : 1) } });
/** What this file adds to the shapes of the houses: the walls of SPOTS become blind, and every wall with a mural gets arms with lamps above it. */
export const artExtra: Extra = {
  blind: (w) => !(w.h.bits & QUIET) && w.wide > WIDE + 0.1 && w.eaves - w.low > HIGH + 0.2 && SPOTS.some(([x, z]) => Math.abs(w.x - x) < 1.5 && Math.abs(w.z - z) < 1.5),
  dress(out, w) {
    if (!w.fine || !w.blind || w.h.bits & QUIET || w.wide < WIDE + 0.05 || w.eaves - w.low < HIGH + 0.15) return;
    const n = Math.max(2, Math.floor(w.wide / LAMPS + 0.5)), k = w.wide / n, top = w.h.foot + w.eaves;
    for (let i = 0; i < n; i++) { const x = (i + 0.5) * k; if (x < w.a || x > w.b) continue; out.box(w.p, w.h, OWN.art, ALL, x - 0.04, x + 0.04, top - 0.3, top - 0.22, 0, 1.3); out.box(w.p, w.h, OWN.art + 1, ALL, x - 0.24, x + 0.24, top - 0.44, top - 0.3, 0.95, 1.45); }
  },
};
