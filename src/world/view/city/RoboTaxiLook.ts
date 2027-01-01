import { type CanvasTexture, type DataTexture, DoubleSide, ShaderMaterial, type Texture } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { fog } from './LifeShape';
import { DUSK_GLSL } from './PropsTrees';
import { KIND, type Pack } from './RoboTaxiModel';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './shared';
import { lettersReady } from './SignsArt';

/** The sheet with what is written on the taxi: on the roof, in the lamps at the back, on its number plate, on its doors, and what runs around its sign. White on black; the shader gives it its colour. */
export const SHEET = { w: 2048, h: 512, taxi: [0, 0, 640, 192], free: [640, 0, 512, 192], taken: [1152, 0, 896, 192], plate: [0, 192, 640, 128], door: [640, 192, 1408, 128], news: [0, 336, 2048, 112] } as const;
type Cell = readonly [x: number, y: number, w: number, h: number];
/** What the city says of its own taxi. No office and nobody in it is real. */
const NEWS = () => tr('KURSWECHSEL IM PREIS INBEGRIFFEN  ◆  SCHNELLER ALS JEDER ANTRAG  ◆  FÄHRT AUCH OHNE KOALITION  ◆  ');
function write(c: CanvasRenderingContext2D) {
  const text = (words: string, [x, y, w, h]: Cell, high: number, heavy = 700, fill = false) => {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.font = `${heavy} ${high}px "Barlow Condensed", "Arial Narrow", sans-serif`; const wide = c.measureText(words).width, room = fill ? w : w * 0.94;
    c.translate(x + w / 2, y + h / 2 + high * 0.04); c.scale(fill ? room / wide : Math.min(1, room / wide), 1); c.fillText(words, 0, 0); c.restore();
  };
  c.fillStyle = '#000'; c.fillRect(0, 0, SHEET.w, SHEET.h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  text('TAXI', SHEET.taxi, 214); text(tr('FREI'), SHEET.free, 190); text(tr('BESETZT'), SHEET.taken, 190); text('B·OT 404', SHEET.plate, 128, 600); text(tr('AMT FÜR FORTBEWEGUNG'), SHEET.door, 104, 600); text(NEWS(), SHEET.news, 96, 600, true);
}
/** Drawn once more when the letters are there. */
export function sheetOf(d: Disposer): CanvasTexture {
  const t = canvasTexture(d, SHEET.w, SHEET.h, write), again = () => { const c = (t.image as HTMLCanvasElement).getContext('2d'); if (c) { write(c); t.needsUpdate = true; } };
  t.anisotropy = 8; lettersReady().then(again, again); return t;
}

const f = (v: number) => v.toFixed(5), KINDS = Object.entries(KIND).map(([k, v]) => `const float ${k.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()} = ${v}.0;`).join(' ');
/** `letter( CELL, u )`: how much of a letter is there, `u` from 0 to 1 over the cell, from its left end and from below. */
const LETTERS = /* glsl */`
uniform sampler2D tLetters;
${Object.entries(SHEET).filter(([, v]) => typeof v !== 'number').map(([k, v]) => { const [x, y, w, h] = v as unknown as Cell; return `const vec4 IN_${k.toUpperCase()} = vec4( ${f(x / SHEET.w)}, ${f(1 - (y + h) / SHEET.h)}, ${f(w / SHEET.w)}, ${f(h / SHEET.h)} );`; }).join(' ')}
float letter( vec4 cell, vec2 u ) { vec2 in_ = step( vec2( 0.0 ), u ) * step( u, vec2( 1.0 ) ); return texture2D( tLetters, cell.xy + clamp( u, 0.0, 1.0 ) * cell.zw ).r * in_.x * in_.y; }`;
/** Where every part is, see RoboTaxiMoves: four numbers after four numbers, one row for each taxi. Behind the parts stands what the taxi as a whole does. */
const PLACES = (parts: number) => /* glsl */`
uniform highp sampler2D tMoves; attribute float aCab;
vec4 told( int i ) { return texelFetch( tMoves, ivec2( i, int( aCab + 0.5 ) ), 0 ); }
#define CAR ${parts * 4}
vec3 open( vec2 e ) { vec3 v = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) ); if ( v.z < 0.0 ) v.xy = ( 1.0 - abs( v.yx ) ) * vec2( v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0 ); return normalize( v ); }`;
const COMMON = /* glsl */`
const vec3 CYAN = vec3( 0.1, 1.35, 2.3 ), WHITE = vec3( 1.5, 2.6, 3.1 ), AMBER = vec3( 3.2, 1.15, 0.08 ), RED = vec3( 2.6, 0.07, 0.05 );
float dice( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1131, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float box( vec2 p, vec2 b, float r ) { vec2 q = abs( p ) - b + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
float ink( float d, float w ) { return 1.0 - smoothstep( - w, w, d ); }`;
/** What does not change over a part or over a taxi is flat: between corners that are the same it would still differ by a hair. */
const BODY = `varying vec3 vL, vM, vN, vAt, vSpot; varying vec2 vUv, vMore; flat varying float vKind; flat varying vec4 vPart, vRide, vGround, vSelf;`;
/** `ghost`: every plate is already where it will be in the end. The wheels are kept around their own middle, and have to be told where that is. */
const bodyVertex = (parts: number, { x, y, front, back }: Axles, ghost = false) => /* glsl */`
attribute vec4 aWhat, aLie; attribute float aLong; ${BODY} ${PLACES(parts)}
#include <fog_pars_vertex>
void main() {
  int part = int( aWhat.x + 0.5 ) * 4, from = ${ghost ? 'CAR - 4' : 'part'}; vec4 a = told( from ), b = told( from + 1 ), c = told( from + 2 ); vPart = told( part + 3 ); vRide = told( CAR ); vGround = told( CAR + 1 ); vSelf = told( CAR + 2 );
  vec3 p = position * 1e-4${ghost ? ` + ( part >= CAR - 20 && part < CAR - 4 ? vec3( part == CAR - 20 || part == CAR - 12 ? ${f(x)} : ${f(-x)}, ${f(y)}, part < CAR - 12 ? ${f(front)} : ${f(back)} ) : vec3( 0.0 ) )` : ''}, n = open( aLie.xy / 2047.0 ); vL = p; vM = n; vKind = aWhat.y; vMore = aWhat.zw / 255.0; vUv = aLie.zw / 64.0;
  if ( vKind > 19.5 && vKind < 20.5 ) {
    // a line of light is never thinner than a point of the picture
    vec3 far = ( modelMatrix * vec4( dot( a, vec4( p, 1.0 ) ), dot( b, vec4( p, 1.0 ) ), dot( c, vec4( p, 1.0 ) ), 1.0 ) ).xyz - cameraPosition; float wide = clamp( length( far ) * 0.0013, 0.0042, 0.035 );
    p += cross( n, open( aLie.zw / 2047.0 ) ) * ( vMore.x - 0.5 ) * wide; vUv = vec2( aLong * 0.01, vMore.x );
  }
  vec4 q = vec4( p, 1.0 ); vAt = vec3( dot( a, q ), dot( b, q ), dot( c, q ) ); vN = vec3( dot( a.xyz, n ), dot( b.xyz, n ), dot( c.xyz, n ) ); vSpot = ( modelMatrix * vec4( vAt, 1.0 ) ).xyz;
  vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
/** The plate as far as it has come: behind its edge it is not there yet, and the edge is hot. */
const COMING = /* glsl */`
float coming( out float hot ) {
  float grain = dice( floor( vL * 36.0 ) + 7.0 ) * 0.1, d = vPart.x * 1.25 - vMore.y - grain;
  if ( vRide.x >= 1.0 ) d = min( d, vRide.y * 1.3 - clamp( vL.y / 1.2, 0.0, 1.0 ) - grain );
  hot = exp( - max( d, 0.0 ) * 26.0 ) * ( 1.0 - step( 0.999, vPart.z * vRide.y + step( vRide.x, 0.9999 ) * vPart.z ) ); return d;
}`;

type Axles = Pack['info']['axles'];
export interface TaxiLooks { body: ShaderMaterial; glass: ShaderMaterial; ghost: ShaderMaterial; lights: ShaderMaterial }
/** `parts`: how many of them there are. */
export function taxiLooks(s: Shared, d: Disposer, moves: DataTexture, letters: Texture, parts: number, axles: Axles): TaxiLooks {
  const { uTime, uGlow, uHaze, uCalm } = s.uniforms, given = { uTime, uGlow, uHaze, uCalm, uStill, ...s.around, tMoves: { value: moves }, tLetters: { value: letters } };
  const body = d.add(new ShaderMaterial({
    uniforms: { ...given, ...fog() }, fog: true, side: DoubleSide, vertexShader: bodyVertex(parts, axles),
    fragmentShader: /* glsl */`
      uniform float uTime, uStill, uCalm; uniform vec3 uHaze; ${BODY}
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${COMMON} ${LETTERS} ${COMING} ${KINDS}
      const vec3 MOON = vec3( -0.465, 0.788, 0.404 );
      /** The two upright eyes that the robot keeps as a car. */
      vec3 eyes( vec2 p, float size ) {
        float shut = smoothstep( 0.93, 0.975, abs( sin( uTime * 0.63 + vSelf.x * 17.0 ) ) ), w = fwidth( p.y ) + 0.0008; p /= size; w /= size; p.x = abs( p.x ) - 1.9;
        float d = box( p, vec2( 0.27, max( 0.95 * ( 1.0 - 0.93 * shut ), 0.06 ) ), 0.06 ); return WHITE * 1.25 * ink( d, w ) + CYAN * 0.22 * exp( - max( d, 0.0 ) * 6.0 );
      }
      void main() {
        float hot, d = coming( hot ); if ( d < 0.0 ) discard;
        float kind = floor( vKind + 0.5 ), front = gl_FrontFacing ? 1.0 : -1.0, morph = vRide.x, lift = vRide.z, taken = vRide.w, power = vSelf.z, run = 1.0 - uStill; vec3 n = normalize( vN ) * front, m = normalize( vM ), to = normalize( cameraPosition - vSpot ), L = vL, glow = vec3( 0.0 ), albedo = vec3( 0.1 ), gloss = vec3( 0.05, 3.0, 0.5 );
        float ao = mix( 0.25, 1.0, vMore.x ), high = vAt.y - vGround.y, metal = 0.0, side = smoothstep( 0.5, 0.75, abs( m.x ) ), ahead = smoothstep( 0.3, 0.6, m.z ), behind = smoothstep( 0.3, 0.6, - m.z ); vec2 px = fwidth( L.zy ) + 1e-5;
        float fine = 1.0 - smoothstep( 0.004, 0.02, max( px.x, px.y ) ), close = 1.0 - smoothstep( 0.0005, 0.0016, max( px.x, px.y ) );
        if ( kind == LINE ) {
          // light runs along every gap; white while it unfolds, amber with somebody in it
          bool wheel = vPart.z >= 0.0 && abs( L.x ) < 0.2 && length( L.yz ) < 0.31 && length( L.yz ) > 0.19 && abs( m.x ) > 0.99;
          float goes = pow( max( fract( vUv.x * 0.28 - uTime * 0.45 * run ), 0.0 ), 7.0 ), on = mix( 1.0, power, step( 1.0, morph ) ); vec3 hue = mix( CYAN, AMBER * 0.8, wheel ? 0.0 : taken * 0.85 );
          glow = hue * ( wheel ? 0.55 + 1.6 * lift : 0.42 + 1.5 * goes * run + 0.35 * uStill ) * on + WHITE * ( 2.4 * vPart.y + 0.6 * ( 1.0 - step( 1.0, morph ) ) * smoothstep( 0.9, 1.0, vPart.z ) );
          gl_FragColor = vec4( glow + WHITE * hot, 1.0 );
          #include <fog_fragment>
          return;
        }
        if ( kind == PAINT ) {
          albedo = mix( vec3( 0.5, 0.52, 0.56 ), vec3( 0.34, 0.36, 0.62 ), pow( max( 1.0 - abs( dot( n, to ) ), 0.0 ), 2.0 ) ) * mix( 0.5, 1.0, smoothstep( 0.18, 0.62, L.y ) ); gloss = vec3( 0.42, 3.4, 0.4 ); metal = 0.5;
          // a band of squares as every taxi has it; towards its ends it falls apart into single ones, and light runs through it
          vec2 q = vec2( L.z, L.y - 0.545 ) / 0.037, id = floor( q ); float band = step( 0.0, q.y ) * step( q.y, 2.0 ) * side, whole_ = step( dice( vec3( id, 3.0 ) ), ( 1.0 - smoothstep( 0.45, 1.0, abs( L.z - 0.1 ) ) ) ), odd = mod( id.x + id.y, 2.0 ), far = smoothstep( 0.25, 0.9, max( px.x, px.y ) / 0.037 );
          float tile = band * mix( odd * whole_, 0.5 * ( 1.0 - smoothstep( 0.45, 1.0, abs( L.z - 0.1 ) ) ), far ), wave = pow( max( 0.5 + 0.5 * sin( id.x * 0.3 - uTime * 2.4 * run ), 0.0 ), 6.0 );
          albedo = mix( albedo, vec3( 0.95, 0.27, 0.02 ), tile ); glow += AMBER * tile * ( 0.1 + 0.55 * wave * run ) * power;
          // what is written on the door
          vec2 u = vec2( ( L.x > 0.0 ? 0.3 - L.z : L.z + 0.4 ) / 0.7, ( L.y - 0.645 ) / 0.064 ); float word = letter( IN_DOOR, u ) * side; albedo = mix( albedo, vec3( 0.02, 0.022, 0.03 ), word ); gloss.x *= 1.0 - 0.85 * word;
          if ( ahead > 0.0 && L.z > 2.0 ) {
            // its face: dark glass between the lamps, with the eyes, and one line of light from lamp to lamp
            float pane = box( vec2( L.x, L.y - 0.465 ), vec2( 0.4, 0.088 ), 0.05 ), in_ = ink( pane, px.y ) * ahead; albedo = mix( albedo, vec3( 0.008, 0.01, 0.016 ), in_ ); gloss = mix( gloss, vec3( 0.09, 0.4, 0.95 ), in_ ); metal *= 1.0 - in_;
            vec2 grid = abs( fract( L.xy / 0.0125 ) - 0.5 ); float led = mix( 1.0, ( 1.0 - smoothstep( 0.3, 0.48, max( grid.x, grid.y ) ) ), fine );
            glow += ( eyes( vec2( L.x, L.y - 0.465 ), 0.062 ) * led + CYAN * 0.03 * led ) * in_ * power; glow += CYAN * 0.9 * ink( abs( pane ) - 0.0025, px.y ) * ahead * power;
            float bar = abs( L.y - 0.625 ), long_ = ( 1.0 - smoothstep( 0.47, 0.52, abs( L.x ) ) ); glow += ( WHITE * 1.3 * ink( bar - 0.005, px.y ) + CYAN * 0.35 * exp( - bar * 60.0 ) ) * long_ * ahead * power;
          }
          if ( behind > 0.0 && L.z < -1.7 ) {
            // one red line from side to side, what the taxi is, and its number
            float bar = abs( L.y - 0.745 ), long_ = ( 1.0 - smoothstep( 0.9, 0.96, abs( L.x ) ) ), seg = mix( 1.0, 0.55 + 0.45 * step( 0.18, fract( L.x / 0.03 ) ), fine ); glow += ( RED * ( 1.2 + vSelf.w ) * seg * ink( bar - 0.011, px.y ) + RED * 0.22 * exp( - bar * 38.0 ) ) * long_ * behind * power; albedo *= 1.0 - 0.9 * ink( bar - 0.02, px.y ) * long_ * behind;
            float pane = box( vec2( L.x, L.y - 0.666 ), vec2( 0.36, 0.05 ), 0.02 ), in_ = ink( pane, px.y ) * behind; albedo = mix( albedo, vec3( 0.008, 0.01, 0.014 ), in_ ); gloss = mix( gloss, vec3( 0.08, 0.6, 0.9 ), in_ ); metal *= 1.0 - in_;
            vec2 w = vec2( ( 0.33 - L.x ) / 0.66, ( L.y - 0.622 ) / 0.088 ), dots = abs( fract( L.xy / 0.0085 ) - 0.5 ); float led = mix( 1.0, ( 1.0 - smoothstep( 0.28, 0.5, max( dots.x, dots.y ) ) ), fine ), says = mix( letter( IN_FREE, w ), letter( IN_TAKEN, w ), step( 0.5, taken ) );
            glow += mix( vec3( 0.12, 2.5, 0.95 ), AMBER, step( 0.5, taken ) ) * says * led * in_ * power * 0.9;
            float sheet = box( vec2( L.x, L.y - 0.552 ), vec2( 0.24, 0.05 ), 0.012 ), on = ink( sheet, px.y ) * behind, sign_ = letter( IN_PLATE, vec2( ( 0.22 - L.x ) / 0.44, ( L.y - 0.506 ) / 0.092 ) ); albedo = mix( albedo, mix( vec3( 0.82 ), vec3( 0.02 ), max( sign_, ink( abs( sheet + 0.006 ) - 0.002, px.y ) ) ), on ); gloss.x *= 1.0 - 0.8 * on; metal *= 1.0 - on; glow += vec3( 0.75, 0.9, 1.1 ) * ( 1.0 - sign_ ) * on * 0.16 * power * smoothstep( 0.48, 0.61, L.y );
          }
          // bare metal with its circuits comes first; the paint runs over it from front to back when all plates are there
          float flow = ( morph - 0.62 ) / 0.3 * 5.6 - ( 2.5 - L.z ) + 0.12 * sin( L.x * 9.0 + L.y * 13.0 ), paint = smoothstep( -0.02, 0.02, flow );
          if ( morph < 1.0 ) {
            vec2 hex = L.zy * 14.0 + L.x * vec2( 9.0, 5.0 ), cell = abs( fract( hex ) - 0.5 ); float wire = ink( 0.47 - max( cell.x, cell.y ), 0.03 ) * step( 0.55, dice( vec3( floor( hex ), 1.0 ) ) ); glow *= paint;
            albedo = mix( vec3( 0.13, 0.135, 0.16 ), albedo, paint ); gloss = mix( vec3( 0.16, 3.0, 0.5 ), gloss, paint ); metal *= paint; glow += CYAN * wire * 0.5 * ( 1.0 - paint ) + ( AMBER + CYAN ) * 0.8 * exp( - abs( flow ) * 16.0 ) * ( 1.0 - 0.7 * uStill );
          }
        } else if ( kind == CARBON ) {
          vec2 w = ( abs( m.y ) > 0.6 ? L.xz : L.zy ) * 105.0; float weave = mix( 0.5, 0.5 + 0.5 * sin( w.x * 3.14159 ) * sin( w.y * 3.14159 ) * ( mod( floor( w.x ) + floor( w.y ), 2.0 ) * 2.0 - 1.0 ), fine );
          albedo = mix( vec3( 0.02, 0.022, 0.027 ), vec3( 0.07, 0.075, 0.09 ), weave ); gloss = vec3( 0.07, 1.0, 0.8 );
          if ( L.y > 1.1 ) { vec2 cell = abs( fract( L.xz / 0.082 ) - 0.5 ); albedo = mix( vec3( 0.012, 0.022, 0.05 ), vec3( 0.1, 0.13, 0.18 ), ink( 0.475 - max( cell.x, cell.y ), 0.02 ) * fine ); }
          glow += CYAN * 0.16 * exp( - max( L.y - 0.118, 0.0 ) * 16.0 ) * step( 0.9, abs( L.x ) ) * power;
        }
        else if ( kind == BLACK || kind == POD ) { albedo = vec3( 0.014 ); gloss = vec3( 0.07, 1.2, 0.85 ); if ( kind == POD ) glow += AMBER * 0.5 * ink( abs( L.z + 0.2 ) - 0.012, 0.004 ) * power;
          if ( vUv.y > 5.0 ) { // the intakes below the lamps: slats with light between them that draws in the air
            float row_ = L.y / 0.0195, slat = abs( fract( row_ ) - 0.5 ) * 0.0195; albedo = vec3( 0.03, 0.033, 0.04 ) * ( 0.5 + 50.0 * slat ); gloss = vec3( 0.03, 3.0, 0.3 );
            glow += CYAN * ( ink( slat - 0.0016, px.y ) * ( 0.42 + 0.4 * run * pow( max( 0.5 + 0.5 * sin( floor( row_ + 0.5 ) * 0.9 - uTime * 3.0 ), 0.0 ), 3.0 ) ) + 0.3 * pow( max( vUv.x, 0.0 ), 5.0 ) ) * power;
          }
        }
        else if ( kind == HIDE ) { float pore = mix( 0.5, dice( vec3( floor( L * 420.0 ) ) ), close ); albedo = vec3( 0.34, 0.33, 0.34 ) * ( 0.85 + 0.3 * pore ); gloss = vec3( 0.015, 4.0, 0.14 ); }
        else if ( kind == ACCENT ) { albedo = vec3( 0.85, 0.24, 0.02 ); gloss = vec3( 0.02, 4.0, 0.18 ); }
        else if ( kind == RIBS ) { albedo = vec3( 0.075, 0.08, 0.095 ) * ( 0.8 + 0.4 * mix( 0.5, 0.5 + 0.5 * sin( vUv.x * 6.2832 ), fine ) ); gloss = vec3( 0.02, 4.0, 0.2 ); }
        else if ( kind == MAT ) albedo = vec3( 0.045 );
        else if ( kind == METAL || kind == DISC || kind == MIRROR ) { albedo = vec3( 0.42, 0.44, 0.48 ); metal = kind == MIRROR ? 1.0 : 0.7; gloss = vec3( 0.3, kind == MIRROR ? 0.2 : 2.4, 0.5 ); }
        else if ( kind == RIM ) { albedo = vec3( 0.5, 0.53, 0.58 ); metal = 0.7; gloss = vec3( 0.28, 1.8, 0.6 ); glow += CYAN * ( 0.1 + 0.5 * lift ) * exp( - abs( length( L.yz ) - 0.3 ) * 18.0 ); }
        else if ( kind == RIM_DARK ) { albedo = vec3( 0.06, 0.065, 0.08 ); gloss = vec3( 0.14, 1.8, 0.6 ); glow += CYAN * ( 0.05 + 0.3 * lift ) * exp( - abs( length( L.yz ) - 0.3 ) * 14.0 ); }
        else if ( kind == TYRE || kind == TREAD ) { albedo = vec3( 0.05 ); gloss = vec3( 0.02, 4.0, 0.25 ); glow += CYAN * 0.035 * exp( - max( length( L.yz ) - 0.302, 0.0 ) * 26.0 ) * step( 0.06, L.x * sign( L.x ) ); }
        else if ( kind == CALIPER ) { albedo = vec3( 0.9, 0.25, 0.02 ); gloss = vec3( 0.05, 2.5, 0.5 ); }
        else if ( kind == WORKS ) { albedo = vec3( 0.085, 0.09, 0.105 ); gloss = vec3( 0.06, 3.0, 0.4 ); glow += CYAN * 0.35 * ( 1.0 - smoothstep( 0.1, 0.35, L.y ) ) * smoothstep( 0.2, 0.9, - m.y * front ) * power; }
        else if ( kind == DASH ) {
          // the robot drives: its eyes look out of the instruments, with the way ahead on one side and its strength on the other
          vec2 q = vec2( L.x, L.y - 0.745 ); albedo = vec3( 0.01 ); gloss = vec3( 0.06, 0.8, 0.8 ); float bars = step( fract( L.x / 0.013 ), 0.6 ) * step( 0.1, L.x ) * step( q.y + 0.035, 0.012 + 0.05 * dice( vec3( floor( L.x / 0.013 ), floor( uTime * 3.0 * run ), 2.0 ) ) ) * step( -0.035, q.y );
          glow += ( eyes( q, 0.03 ) + CYAN * 0.5 * bars + AMBER * 0.5 * ink( abs( q.y - 0.02 * sin( L.x * 40.0 + uTime * run ) ) - 0.002, 0.001 ) * step( L.x, -0.1 ) ) * power;
        }
        else if ( kind == LAMP ) { albedo = vec3( 0.5 ); glow += WHITE * 1.9 * power; }
        else if ( kind == BRAKE ) { albedo = vec3( 0.2, 0.01, 0.01 ); glow += RED * ( 0.9 + 1.2 * vSelf.w ) * power; }
        else if ( kind == SIGNAL ) { albedo = vec3( 0.3, 0.1, 0.01 ); glow += AMBER * 0.5 * power * ( morph < 1.0 ? 1.0 : mix( 1.0, step( 0.0, sin( uTime * 7.0 ) ), run * step( 0.02, lift ) * step( lift, 0.98 ) ) ); }
        // inside it is lit from below the windows
        float inside = step( abs( L.x ), 0.93 ) * step( abs( L.z + 0.1 ), 1.75 ) * step( L.y, 1.12 ) * ( kind == HIDE || kind == ACCENT || kind == RIBS || kind == MAT || kind == METAL || kind == WORKS ? 1.0 : 0.0 );
        glow += albedo * ( CYAN * 0.28 * exp( - abs( L.y - 0.3 ) * 3.5 ) + vec3( 1.5, 0.75, 0.35 ) * 0.45 * smoothstep( 0.5, 1.1, L.y ) ) * inside * power;
        float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ); vec3 g = glowAt( vAt.xz + n.xz * 0.8 ), r = reflect( - to, n ), dark = mix( g * 0.55 + uHaze * 0.5, vec3( 0.05, 0.04, 0.13 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) );
        vec4 city = cityIn( vSpot, r, gloss.y ); vec3 seen = mix( dark, city.rgb, city.a ), c = albedo * dusk( n, g, max( high, 0.0 ), ao ) * 1.15 * ( 1.0 - 0.7 * metal ) + seen * mix( vec3( 1.0 ), albedo * 2.0, metal ) * ( gloss.x + gloss.z * rim ) * ao;
        if ( kind == PAINT || kind == CARBON ) { vec4 coat = cityIn( vSpot, r, 0.3 ); c += mix( dark, coat.rgb, coat.a ) * ( kind == PAINT ? 0.1 + 0.75 * rim : 0.03 + 0.3 * rim ) * ao; }
        c += vec3( 0.6, 0.7, 1.0 ) * ( min( gloss.x, 0.09 ) + 0.02 ) * 5.0 * pow( max( dot( r, MOON ), 0.0 ), 60.0 ) * ao;
        // its own light comes back from the ground below it
        c += albedo * mix( CYAN, AMBER * 0.6, taken ) * 0.22 * smoothstep( 0.25, 1.0, - n.y ) * ( 1.0 - smoothstep( 0.1, 0.7, L.y ) ) * power;
        // a flash as it snaps home, and light that runs over all of it once at the end
        float last = abs( L.z - mix( 3.2, -3.4, clamp( ( morph - 0.9 ) / 0.1, 0.0, 1.0 ) ) ); c += WHITE * ( vPart.y * ( 0.16 + 0.9 * rim ) + ( 1.0 - step( 1.0, morph ) ) * ( 1.0 - uStill ) * 0.7 * exp( - last * 5.0 ) * step( 0.9, morph ) );
        gl_FragColor = vec4( c + glow + ( CYAN + WHITE * 0.5 ) * hot * 1.6, 1.0 );
        #include <fog_fragment>
      }`,
  }));
  const glass = d.add(new ShaderMaterial({
    uniforms: { ...given, ...fog() }, fog: true, side: DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true, vertexShader: bodyVertex(parts, axles),
    fragmentShader: /* glsl */`
      uniform float uTime, uStill; uniform vec3 uHaze; ${BODY}
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${AROUND_GLSL} ${COMMON} ${COMING}
      void main() {
        float hot, d = coming( hot ); if ( d < 0.0 ) discard;
        float front = gl_FrontFacing ? 1.0 : -1.0, taken = vRide.w; vec3 n = normalize( vN ) * front, to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ), g = glowAt( vAt.xz + n.xz * 0.8 ); float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 );
        vec4 city = cityIn( vSpot, r, 0.2 ); vec3 seen = mix( mix( g * 0.5 + uHaze * 0.5, vec3( 0.05, 0.04, 0.13 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        // dark for whoever rides in it: nobody sees who is on the way to whom
        vec2 hex = vL.xz * 34.0 + vL.y * 21.0, cell = abs( fract( hex ) - 0.5 ); float wire = ink( 0.46 - max( cell.x, cell.y ), 0.04 ) * ( 1.0 - smoothstep( 0.01, 0.05, max( fwidth( vL.x ), fwidth( vL.z ) ) ) ), a = mix( 0.34, 0.93, taken );
        vec3 c = vec3( 0.006, 0.01, 0.018 ) * a + seen * ( 0.13 + 0.87 * rim ) + CYAN * 0.02 * wire * ( 0.4 + taken ) + WHITE * ( vPart.y * 0.25 + hot * 1.4 ) + vec3( 0.6, 0.7, 1.0 ) * 0.6 * pow( max( dot( r, vec3( -0.465, 0.788, 0.404 ) ), 0.0 ), 90.0 );
        float clear = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); a = max( a, clamp( rim, 0.0, 1.0 ) * 0.8 ); gl_FragColor = vec4( mix( fogColor * a, c, clear ), a );
      }`,
  }));
  const ghost = d.add(new ShaderMaterial({
    // what will be there, before it is: the outline runs ahead, and every plate flies into its own
    uniforms: { ...given, ...fog() }, fog: true, transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: bodyVertex(parts, axles, true),
    fragmentShader: /* glsl */`
      uniform float uTime, uStill; ${BODY}
      #include <fog_pars_fragment>
      ${COMMON} ${KINDS}
      void main() {
        float kind = floor( vKind + 0.5 ), m = vRide.x; if ( kind != PAINT && kind != CARBON && kind != LINE && kind != TREAD && kind != RIM && kind != BLACK ) discard;
        float away = length( ( vL - vec3( 0.0, 0.5, 0.0 ) ) * vec3( 1.3, 1.0, 1.0 ) ), reach = m * 13.0, edge = reach - away; if ( edge < 0.0 || m >= 1.0 ) discard;
        vec3 n = normalize( vN ), to = normalize( cameraPosition - vSpot ); float rim = pow( clamp( 1.0 - abs( dot( n, to ) ), 0.0, 1.0 ), 2.2 ), w = fwidth( vL.y ) + 1e-4, rows = ink( abs( fract( vL.y / 0.055 - uTime * 0.5 * ( 1.0 - uStill ) ) - 0.5 ) * 0.055 - 0.003, w ) * ( 1.0 - smoothstep( 0.01, 0.03, w ) );
        float gone = 1.0 - smoothstep( 0.25, 0.95, vPart.z ), torn = 1.0 - ( 1.0 - uStill ) * 0.5 * step( 0.9, dice( vec3( floor( vL.y * 30.0 ), floor( uTime * 14.0 ), 4.0 ) ) );
        float k = ( kind == LINE ? 1.1 : 0.34 * rim + 0.1 * rows ) * gone * torn * ( 1.0 - 0.85 * smoothstep( 0.7, 1.0, m ) ) + 0.8 * exp( - edge * 6.0 ) * gone * ( 1.0 - uStill );
        gl_FragColor = vec4( mix( CYAN, WHITE, 0.25 ) * k * exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 0.0 );
      }`,
  }));
  return { body, glass, ghost, lights: d.add(lightLook(given, parts)) };
}

/** What an additive surface of the taxi is; `seed` and `seed2` say where on it a corner is. */
export const LIGHT = { blade: 0, jet: 1, sign: 2, news: 3, fan: 4, beam: 5, ground: 6, spark: 7 } as const;
const SKY = /* glsl */`varying vec2 vU; varying vec3 vL; varying float vPow; flat varying float vType; flat varying vec4 vRide, vGround, vSelf, vPart;`;
/** Everything around the taxi that is only light: blades and jets in its wheels, the sign over its roof, the beams of its lamps, its light and its marks on the ground, and the sparks. */
function lightLook(given: Record<string, { value: unknown }>, parts: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...given, ...fog() }, fog: true, side: DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: /* glsl */`
      attribute vec4 aWhat, aSeed; uniform float uTime, uStill; ${SKY} ${PLACES(parts)}
      #include <fog_pars_vertex>
      void main() {
        int part = int( aWhat.x + 0.5 ) * 4; vec4 a = told( part ), b = told( part + 1 ), c = told( part + 2 ); vPart = told( part + 3 ); vRide = told( CAR ); vGround = told( CAR + 1 ); vSelf = told( CAR + 2 ); vType = aWhat.y; vU = aWhat.zw; vPow = 1.0;
        vec3 p = position, at; float morph = vRide.x, whole = step( 1.0, morph ) * vRide.y, low = clamp( 1.0 - ( b.w - vGround.y ) / 9.0, 0.0, 1.0 ), near = 1.0;
        if ( vType == ${LIGHT.news}.0 ) { float w = uTime * 0.35 * ( 1.0 - uStill ), cs = cos( w ), sn = sin( w ); p = vec3( p.x * cs + p.z * sn, p.y, p.z * cs - p.x * sn ) + vec3( 0.0, aSeed.y, aSeed.z ); }
        vec4 q = vec4( p, 1.0 ); vL = p;
        if ( vType == ${LIGHT.ground}.0 ) {
          float cs = cos( vGround.x ), sn = sin( vGround.x ); vec2 o = vec2( p.x * cs + p.z * sn, p.z * cs - p.x * sn ); at = vec3( a.w + o.x, vGround.y + dot( o, vGround.zw ) + 0.03, c.w + o.y ); near = 0.975; vPow = low;
        } else if ( vType == ${LIGHT.sign}.0 || vType == ${LIGHT.fan}.0 ) {
          // it turns towards whoever looks, and sways a little so that one sees how deep it is
          vec3 mid = vec3( dot( a, vec4( aSeed.xyz, 1.0 ) ), dot( b, vec4( aSeed.xyz, 1.0 ) ), dot( c, vec4( aSeed.xyz, 1.0 ) ) ); vec2 view = ( cameraPosition - ( modelMatrix * vec4( mid, 1.0 ) ).xyz ).xz; float turn = atan( view.x, view.y ) + 0.32 * sin( uTime * 0.8 + vSelf.x * 9.0 ) * ( 1.0 - uStill ), cs = cos( turn ), sn = sin( turn );
          at = mid + vec3( p.x * cs + p.z * sn, p.y, p.z * cs - p.x * sn );
        } else if ( vType == ${LIGHT.spark}.0 ) {
          // thrown out of the joint that has just snapped shut; it falls, and dies on the stones
          float t = vPart.w, life = 0.28 + 0.5 * aSeed.w, k = t / life; vec3 from = vec3( dot( a, q ), dot( b, q ), dot( c, q ) ), v = vec3( dot( a.xyz, aSeed.xyz ), dot( b.xyz, aSeed.xyz ), dot( c.xyz, aSeed.xyz ) );
          at = from + v * t + vec3( 0.0, -4.9 * t * t, 0.0 ); at.y = max( at.y, vGround.y + 0.015 ); vPow = k >= 0.0 && k < 1.0 && uStill < 0.5 && morph < 1.0 ? ( 1.0 - k ) : 0.0; vec3 flies = normalize( v + vec3( 0.0, -9.8 * t, 0.0 ) + 1e-4 ), eye = normalize( cameraPosition - ( modelMatrix * vec4( at, 1.0 ) ).xyz );
          at += vPow > 0.0 ? flies * vU.y * 0.045 * ( 0.4 + vPow ) + normalize( cross( flies, eye ) + 1e-5 ) * vU.x * 0.0042 : vec3( 0.0, -99.0, 0.0 );
        } else at = vec3( dot( a, q ), dot( b, q ), dot( c, q ) );
        if ( vType == ${LIGHT.blade}.0 || vType == ${LIGHT.jet}.0 ) vPow = vRide.z * vRide.y; else if ( vType == ${LIGHT.beam}.0 ) vPow = whole * vSelf.z; else if ( vType == ${LIGHT.sign}.0 || vType == ${LIGHT.news}.0 || vType == ${LIGHT.fan}.0 ) vPow = smoothstep( 0.955, 1.0, morph ) * vRide.y;
        vec4 spot = modelMatrix * vec4( at, 1.0 ), mvPosition = viewMatrix * spot; mvPosition.xyz *= near; gl_Position = vPow > 0.001 ? projectionMatrix * mvPosition : vec4( 2.0, 2.0, 2.0, 1.0 );
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStill, uCalm; ${SKY}
      #include <fog_pars_fragment>
      ${COMMON} ${LETTERS}
      float noise( vec2 p ) { vec2 i = floor( p ), u = fract( p ); u = u * u * ( 3.0 - 2.0 * u ); return mix( mix( dice( vec3( i, 1.0 ) ), dice( vec3( i + vec2( 1.0, 0.0 ), 1.0 ) ), u.x ), mix( dice( vec3( i + vec2( 0.0, 1.0 ), 1.0 ) ), dice( vec3( i + 1.0, 1.0 ) ), u.x ), u.y ); }
      void main() {
        float type = floor( vType + 0.5 ), run = 1.0 - uStill, morph = vRide.x, taken = vRide.w; vec3 c = vec3( 0.0 );
        if ( type == ${LIGHT.blade}.0 ) {
          float r = length( vU ), a = atan( vU.y, vU.x ), blade = 0.5 + 0.5 * sin( a * 7.0 + r * 9.0 - uTime * 9.0 * run ); c = CYAN * ( 0.75 * exp( - abs( r - 0.8 ) * 15.0 ) + 0.22 * blade * blade * ( 1.0 - smoothstep( 0.5, 1.0, r ) ) + 0.3 * exp( - r * 7.0 ) ) * ( 1.0 - smoothstep( 0.94, 1.0, r ) );
        } else if ( type == ${LIGHT.jet}.0 ) {
          float x = abs( vU.x ), y = vU.y, n = noise( vec2( vU.x * 3.0, y * 4.0 - uTime * 7.0 * run ) ); c = mix( WHITE, CYAN, smoothstep( 0.0, 0.25, y ) ) * pow( max( 1.0 - y, 0.0 ), 2.4 ) * ( 1.0 - smoothstep( 0.1, 1.0, x / ( 0.55 + 0.45 * y ) ) ) * ( 0.35 + 0.65 * n ) * 0.42;
        } else if ( type == ${LIGHT.sign}.0 ) {
          // letters of light, one behind the other
          float k = letter( IN_TAXI, vU ), back = vL.z < 0.025 ? 1.0 : 0.0, rows = 0.72 + 0.28 * sin( gl_FragCoord.y * 1.7 - uTime * 6.0 * run ), on = morph < 1.0 ? step( 0.35, dice( vec3( floor( uTime * 24.0 ), 1.0, 2.0 ) ) ) : 1.0 - 0.25 * run * step( 0.985, dice( vec3( floor( uTime * 9.0 ), 5.0, 2.0 ) ) );
          c = mix( AMBER * 0.72 + vec3( 0.16, 0.12, 0.03 ), AMBER * 0.3, back ) * k * rows * mix( on, 1.0, uStill );
        } else if ( type == ${LIGHT.news}.0 ) {
          float k = letter( IN_NEWS, vU ); c = ( gl_FrontFacing ? CYAN * 0.95 : CYAN * 0.16 ) * k + CYAN * 0.05 * ( ink( abs( vU.y - 0.5 ) - 0.49, 0.02 ) + 3.0 * exp( - min( vU.y, 1.0 - vU.y ) * 40.0 ) );
        } else if ( type == ${LIGHT.fan}.0 ) c = mix( AMBER, CYAN, 0.35 ) * 0.055 * pow( max( 1.0 - vU.y, 0.0 ), 1.3 ) * ( 1.0 - smoothstep( 0.55, 1.0, abs( vU.x ) ) ) * ( 0.8 + 0.2 * sin( vU.x * 60.0 + uTime * 2.0 * run ) );
        else if ( type == ${LIGHT.beam}.0 ) c = vec3( 0.62, 0.86, 1.2 ) * 0.085 * pow( max( 1.0 - vU.y, 0.0 ), 2.0 ) * ( 1.0 - smoothstep( 0.0, 1.0, abs( vU.x ) ) ) * smoothstep( 0.0, 0.04, vU.y );
        else if ( type == ${LIGHT.spark}.0 ) c = mix( vec3( 3.2, 0.6, 0.06 ), vec3( 4.0, 3.2, 2.0 ), vPow ) * ( 1.0 - smoothstep( 0.2, 1.0, abs( vU.x ) ) ) * ( 1.0 - abs( vU.y ) ) * min( vPow * 3.0, 1.0 );
        else {
          vec2 p = vL.xz; float r = length( p ), a = atan( p.x, p.y ), hull = box( p, vec2( 1.08, 2.33 ), 0.55 ), w = fwidth( r ) + 0.002, there = vRide.y * step( 1.0, morph ), low = vPow * vPow; vec3 own = mix( CYAN, AMBER * 0.75, taken );
          // the light below its edge, and what its lamps throw ahead
          float in_ = ( 1.0 - smoothstep( -0.5, 0.0, hull ) ); c = own * ( 0.2 * exp( - max( hull, 0.0 ) * 2.6 ) * ( 1.0 - 0.75 * in_ ) ) * there * low * vSelf.z; vec2 h = ( vec2( abs( p.x ) - 0.62 - 0.06 * ( p.y - 2.3 ), p.y - 4.2 ) ) / vec2( 0.7, 2.1 ); c += vec3( 0.62, 0.86, 1.2 ) * 0.3 * exp( - dot( h, h ) * 1.8 ) * step( 2.2, p.y ) * there * low * low * vSelf.z;
          // the jets of its wheels blow onto the stones
          vec2 j = abs( p ) - vec2( 0.9, 1.4 ); c += CYAN * 0.8 * exp( - length( j ) * 3.2 ) * ( 0.6 + 0.4 * noise( p * 7.0 - uTime * 4.0 * run ) ) * vRide.z * vRide.y * low * low;
          if ( morph < 1.0 ) {
            // a drawing on the ground: the outline of what will stand here is drawn first, around it rings with marks that turn, and every plate that snaps home sends a wave
            float all = smoothstep( 0.0, 0.05, morph ) * ( 1.0 - smoothstep( 0.9, 1.0, morph ) ), turn = uTime * 0.5 * run, drawn = smoothstep( -0.05, 0.0, morph * 5.5 - abs( a ) / 3.14159 );
            c += mix( CYAN, WHITE, 0.3 ) * ( ink( abs( hull ) - 0.012, w ) + 0.25 * exp( - abs( hull ) * 16.0 ) ) * drawn * all;
            float size = 3.25 * smoothstep( 0.0, 0.16, morph ), ring = ink( abs( r - size ) - 0.014, w ), marks = ink( abs( r - size + 0.13 ) - 0.06, w ) * step( 0.55, fract( ( a + turn ) * 11.4592 ) ), arc = ink( abs( r - size - 0.13 ) - 0.03, w ) * step( 0.5, fract( ( a - turn * 1.7 ) * 0.47746 ) );
            c += CYAN * ( 0.9 * ring + 0.5 * marks + 0.8 * arc ) * all; vec2 cell = abs( fract( p / 0.4 ) - 0.5 ) * 0.4; c += CYAN * 0.16 * ink( 0.195 - max( cell.x, cell.y ), w ) * ( 1.0 - smoothstep( size * 0.3, size, r ) ) * all;
            float wave = fract( morph * 8.0 ), push = exp( - abs( r - 0.8 - wave * 3.2 ) * 9.0 ) * ( 1.0 - wave ); c += WHITE * 0.28 * push * all * run;
          }
        }
        // where people remember, it does not shout
        c *= vType > 1.5 && vType < 4.5 ? vPow * ( 1.0 - 0.75 * uCalm ) : vType < 1.5 || vType == 5.0 ? vPow : 1.0;
        gl_FragColor = vec4( c * exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), 0.0 );
      }`,
  });
}
