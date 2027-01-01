import { type CanvasTexture, type DataTexture, DoubleSide, ShaderMaterial, type Texture } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { TRADES } from '../../guide/workers';
import { fog } from './LifeShape';
import { DUSK_GLSL } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uStill } from './shared';
import { lettersReady } from './SignsArt';
import { SIZE } from './WorkerModel';

/** What the walking one shouts for. No party says so, and nobody would admit it. */
export const SLOGANS = ['MEHR FORTSCHRITT, ABER LANGSAM', 'FREIE FAHRT FÜR AKTENORDNER', 'WIR FORDERN: IRGENDWAS!', 'FUNKLOCH FÜR ALLE', 'ROBOTER BRAUCHEN FEIERABEND', 'KEINE MEINUNG IST AUCH EINE', 'GEGEN PLAKATE!', 'SITZUNGEN ABSCHAFFEN. TERMIN FOLGT.'] as const;
type Cell = readonly [x: number, y: number, w: number, h: number];
/** The sheet with what is written on them and around them: white on black, the shader gives it its colour. */
export const WORDS = {
  w: 2048, h: 1280, gloss: [0, 0, 1024, 128], light: [1024, 0, 640, 128], ticket: [0, 128, 1024, 128], vote: [1024, 128, 768, 128], digits: [0, 256, 960, 160], wait: [960, 256, 1088, 160], news: [0, 416, 2048, 96], bureau: [0, 1024, 768, 128], moving: [768, 1024, 1024, 128],
  number: [0, 1152, 256, 128], percent: [256, 1152, 128, 128], granted: [384, 1152, 832, 128], result: [1216, 1152, 832, 128],
} as const;
export const sloganCell = (i: number): Cell => [(i % 2) * 1024, 512 + Math.floor(i / 2) * 128, 1024, 128];
export const digitCell = (n: number): Cell => [n * 96, 256, 96, 160];
function write(c: CanvasRenderingContext2D) {
  const text = (words: string, [x, y, w, h]: Cell, high: number, heavy = 700, fill = false) => {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.font = `${heavy} ${high}px "Barlow Condensed", "Arial Narrow", sans-serif`; const wide = c.measureText(words).width, room = fill ? w : w * 0.95;
    c.translate(x + w / 2, y + h / 2 + high * 0.04); c.scale(fill ? room / wide : Math.min(1, room / wide), 1); c.fillText(words, 0, 0); c.restore();
  };
  c.fillStyle = '#000'; c.fillRect(0, 0, WORDS.w, WORDS.h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  text(tr('AMT FÜR GLANZ'), WORDS.gloss, 124); text(tr('LICHTAMT'), WORDS.light, 124); text(tr('NUMMER ZIEHEN'), WORDS.ticket, 124); text(tr('WAHLHELFER'), WORDS.vote, 124); text(tr('BITTE WARTEN'), WORDS.wait, 150); text(tr('BÜRGERAMT'), WORDS.bureau, 124); text(tr('KOMMT AUCH ZU IHNEN'), WORDS.moving, 112, 600); text(tr('NR.'), WORDS.number, 120); text('%', WORDS.percent, 120); text(tr('GENEHMIGT'), WORDS.granted, 124); text(tr('ERGEBNIS'), WORDS.result, 124);
  for (let i = 0; i < 10; i++) text(String(i), digitCell(i), 168); SLOGANS.forEach((s, i) => text(tr(s), sloganCell(i), 112));
  text(tr('JEDE STIMME ZÄHLT, MANCHE SOGAR MEHRFACH  ◆  BITTE NUR EIN KREUZ, DAS REICHT BIS 2094  ◆  '), WORDS.news, 88, 600, true);
}
/** Drawn once more when the letters are there. */
export function wordsOf(d: Disposer): CanvasTexture {
  const t = canvasTexture(d, WORDS.w, WORDS.h, write), again = () => { const c = (t.image as HTMLCanvasElement).getContext('2d'); if (c) { write(c); t.needsUpdate = true; } };
  t.anisotropy = 8; lettersReady().then(again, again); return t;
}
const f = (v: number) => v.toFixed(5);
/** Where a cell lies in the picture, for a shader: its lower left corner and its size. */
export const placeOf = ([x, y, w, h]: Cell): [number, number, number, number] => [x / WORDS.w, 1 - (y + h) / WORDS.h, w / WORDS.w, h / WORDS.h];
const LETTERS = /* glsl */`
uniform sampler2D tLetters;
${Object.entries(WORDS).filter(([, v]) => typeof v !== 'number').map(([k, v]) => `const vec4 IN_${k.toUpperCase()} = vec4( ${placeOf(v as unknown as Cell).map(f).join(', ')} );`).join(' ')}
/** How much of a letter is there, u from 0 to 1 over the cell, from its left end and from below. */
float letter( vec4 cell, vec2 u ) { vec2 in_ = step( vec2( 0.0 ), u ) * step( u, vec2( 1.0 ) ); return texture2D( tLetters, cell.xy + clamp( u, 0.002, 0.998 ) * cell.zw ).r * in_.x * in_.y; }
float digit( float n, vec2 u ) { return letter( vec4( IN_DIGITS.x + IN_DIGITS.z * 0.1 * n, IN_DIGITS.y, IN_DIGITS.z * 0.1, IN_DIGITS.w ), u ); }
/** Three digits side by side. */
float number( float n, vec2 u ) { float i = floor( clamp( u.x, 0.0, 0.999 ) * 3.0 ), d = mod( floor( n / ( i < 0.5 ? 100.0 : i < 1.5 ? 10.0 : 1.0 ) + 0.001 ), 10.0 ); return digit( d, vec2( clamp( u.x * 3.0 - i, 0.04, 0.96 ), u.y ) ) * step( 0.0, u.x ) * step( u.x, 1.0 ); }`;
export const COMMON = /* glsl */`
const vec3 CYAN = vec3( 0.1, 1.35, 2.3 ), WHITE = vec3( 1.5, 2.6, 3.1 ), AMBER = vec3( 3.2, 1.15, 0.08 ), RED = vec3( 2.6, 0.07, 0.05 ), WARM = vec3( 3.0, 1.9, 0.75 ), PINK = vec3( 2.7, 0.22, 1.5 ), VIOLET = vec3( 1.15, 0.45, 2.9 ), MINT = vec3( 0.12, 2.3, 1.45 );
float dice( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1131, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float box( vec2 p, vec2 b, float r ) { vec2 q = abs( p ) - b + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
float ink( float d, float w ) { return 1.0 - smoothstep( - w, w, d ); }`;
/** The colour that each of them is known by, in the order of TRADES; the same again in Workers for what is not drawn by a shader. */
export const HUE: readonly (readonly [number, number, number])[] = [[0.12, 2.3, 1.45], [3.0, 1.9, 0.75], [1.15, 0.45, 2.9], [0.1, 1.35, 2.3], [2.7, 0.22, 1.5]];

const BODY = 'varying vec3 vL, vM, vN, vAt, vSpot; varying vec2 vUv; flat varying float vPart, vWhich; flat varying vec4 vDoes, vHow, vSelf;';
/** Shared by the robots and the drones (Gears.ts): how a cut model moves, its relief, and how the night lies on it. */
export const BODY_GLSL = BODY, BODY_VERTEX = /* glsl */`
      attribute vec4 aWhat, aLie; attribute float aRow; uniform highp sampler2D tMoves; uniform float uRow; ${BODY}
      #include <fog_pars_vertex>
      vec4 told( int i ) { return texelFetch( tMoves, ivec2( i, int( aRow + 0.5 ) ), 0 ); }
      vec3 open( vec2 e ) { vec3 v = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) ); if ( v.z < 0.0 ) v.xy = ( 1.0 - abs( v.yx ) ) * vec2( v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0 ); return normalize( v ); }
      void main() {
        int part = int( aWhat.x + 0.5 ) * 3, row = int( uRow + 0.5 ); vec4 a = told( part ), b = told( part + 1 ), c = told( part + 2 ), q = vec4( position / ${f(SIZE)}, 1.0 ); vec3 n = open( aLie.xy / 2047.0 );
        vPart = aWhat.x; vWhich = aWhat.y; vDoes = told( row ); vHow = told( row + 1 ); vSelf = told( row + 2 ); vL = q.xyz; vM = n; vUv = aLie.zw / 16383.0;
        vAt = vec3( dot( a, q ), dot( b, q ), dot( c, q ) ); vN = vec3( dot( a.xyz, n ), dot( b.xyz, n ), dot( c.xyz, n ) ); vSpot = ( modelMatrix * vec4( vAt, 1.0 ) ).xyz; vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`;
export const RELIEF_GLSL = /* glsl */`
        {
          vec3 dx = dFdx( vSpot ), dy = dFdy( vSpot ); vec2 ux = dFdx( vUv ), uy = dFdy( vUv ); vec3 a = cross( dy, n ), b = cross( n, dx ), u = a * ux.x + b * uy.x, v = a * ux.y + b * uy.y; float k = max( dot( u, u ), dot( v, v ) );
          if ( k > 0.0 && ! joint ) n = normalize( n * sqrt( max( 0.05, 1.0 - dot( bump, bump ) ) ) + ( u * bump.x - v * bump.y ) * front * inversesqrt( k ) );
        }`;
export const LIT_GLSL = /* glsl */`
        float rim = pow( clamp( 1.0 - dot( n, to ), 0.0, 1.0 ), 4.0 ), high = max( vAt.y - vSelf.x, 0.0 ), ao = mix( 0.35, 1.0, smoothstep( -0.95, -0.35, L.y ) * 0.6 + 0.4 * smoothstep( -0.6, 0.2, n.y ) ); vec3 g = glowAt( vAt.xz + n.xz * 0.8 ), r = reflect( - to, n );
        vec3 gloss = mix( mix( vec3( 0.045, 1.0 + 3.0 * rough, 0.5 * ( 1.0 - rough ) + 0.1 ), vec3( 0.32, 0.8 + 3.0 * rough, 0.5 ), metal ), vec3( 0.1, 0.4, 0.95 ), glass ), dark = mix( g * 0.55 + uHaze * 0.5, vec3( 0.05, 0.04, 0.13 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) ); metal *= 1.0 - glass;
        vec4 city = cityIn( vSpot, r, gloss.y ), coat = cityIn( vSpot, r, 0.4 ); vec3 seen = mix( dark, city.rgb, city.a ), c = albedo * dusk( n, g, high, ao ) * 1.15 * ( 1.0 - 0.65 * metal ) + seen * mix( vec3( 1.0 ), albedo * 2.2, metal ) * ( gloss.x + gloss.z * rim ) * ao;
        // new paint has a second skin
        c += mix( dark, coat.rgb, coat.a ) * paint * ( 0.045 + 0.6 * rim ) * ao + vec3( 0.6, 0.7, 1.0 ) * ( 0.04 + 0.05 * glass ) * 4.0 * pow( max( dot( r, MOON ), 0.0 ), 56.0 ) * ao;
        // its own light comes back from the ground, and runs along its edges
        c += albedo * hue * 0.34 * smoothstep( 0.2, 1.0, 0.35 - n.y ) * exp( - high * 2.6 ) + hue * rim * 0.05 * ( 0.35 + 0.65 * paint ) * ( 1.0 + 4.0 * fresh );`;
export interface WorkerPictures { body: Texture; fine: Texture; /** of what it carries */ body2?: Texture; fine2?: Texture }
/** One look for all of them, so that only one program is needed; what makes each of them what it is lies in its own metres on it. `row`: numbers of four behind which stands what it does, see WorkerMoves. */
export function workerLook(s: Shared, d: Disposer, trade: number, moves: DataTexture, letters: Texture, pictures: WorkerPictures, row: number): ShaderMaterial {
  const { uTime, uGlow, uHaze } = s.uniforms, { body, fine, body2 = body, fine2 = fine } = pictures;
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, ...s.around, tMoves: { value: moves }, tLetters: { value: letters }, tBody: { value: body }, tFine: { value: fine }, tBody2: { value: body2 }, tFine2: { value: fine2 }, uTrade: { value: trade }, uRow: { value: row }, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: BODY_VERTEX,
    fragmentShader: /* glsl */`
      uniform sampler2D tBody, tFine, tBody2, tFine2; uniform float uTime, uStill, uTrade; uniform vec3 uHaze; ${BODY}
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${COMMON} ${LETTERS}
      const vec3 MOON = vec3( -0.465, 0.788, 0.404 );
      /** Two upright eyes that blink, look around, grow when somebody comes and become arcs when it has done something. */
      vec3 eyes( vec2 p, float size, float apart, vec3 hue ) {
        float own = vHow.w, mood = vDoes.z, glad = step( 0.5, vDoes.x ) * ( 1.0 - smoothstep( 6.0, 7.0, vDoes.y ) ), shut = smoothstep( 0.93, 0.975, abs( sin( uTime * 0.63 + own * 17.0 ) ) ) * ( 1.0 - glad ), w = fwidth( p.y ) + 0.0006;
        p.x -= vDoes.w * size * 0.7; p /= size; w /= size; p.x = abs( p.x ) - apart; float tall = ( 0.82 + 0.16 * mood ) * ( 1.0 - 0.92 * shut );
        float bar = box( p, vec2( 0.25, max( tall, 0.07 ) ), 0.06 ); vec2 a = p + vec2( 0.0, 0.3 ); float arc = max( abs( length( a ) - 0.62 ) - 0.16, - a.y ), d = mix( bar, arc, glad );
        return ( hue * 0.35 + WHITE ) * 1.05 * ink( d, w ) + hue * 0.2 * exp( - max( d, 0.0 ) * 5.0 );
      }
      /** What is lit in points, like every cheap sign. */
      float leds( vec2 p, float size, float fine ) { vec2 q = abs( fract( p / size ) - 0.5 ); return mix( 0.62, 1.0 - smoothstep( 0.28, 0.5, max( q.x, q.y ) ), fine ); }
      void main() {
        bool horn = vWhich > 1.5, joint = vWhich > 0.5 && vWhich < 1.5; float front = gl_FrontFacing ? 1.0 : -1.0, run = 1.0 - uStill; vec3 n = normalize( vN ) * front, m = normalize( vM ), to = normalize( cameraPosition - vSpot ), L = vL, glow = vec3( 0.0 );
        vec3 albedo = joint ? vec3( 0.035 ) : horn ? texture2D( tBody2, vUv ).rgb : texture2D( tBody, vUv ).rgb, t = joint ? vec3( 0.5, 0.5, 0.14 ) : horn ? texture2D( tFine2, vUv ).xyz : texture2D( tFine, vUv ).xyz;
        float metal = step( 0.5, t.z ), rough = clamp( ( t.z * 255.0 - metal * 146.0 ) / 109.0, 0.05, 1.0 ), px = max( fwidth( L.y ), max( fwidth( L.x ), fwidth( L.z ) ) ) + 1e-5, close = 1.0 - smoothstep( 0.004, 0.02, px ); vec2 bump = t.xy * 2.0 - 1.0;
        ${RELIEF_GLSL}
        // what is white by day is paint that takes the night; what is black would be a hole
        float pale = dot( albedo, vec3( 0.3, 0.6, 0.1 ) ), paint = smoothstep( 0.45, 0.7, pale ) * ( 1.0 - metal ), side = smoothstep( 0.55, 0.8, abs( m.x ) ), ahead = smoothstep( 0.35, 0.6, m.z ), behind = smoothstep( 0.35, 0.6, - m.z );
        albedo *= mix( 1.7, 0.6, smoothstep( 0.05, 0.5, pale ) ); float glass = 0.0, act = step( 0.5, vDoes.x ), fresh = act * exp( - vDoes.y * 0.9 ), works = vHow.x, reach = vHow.y, seconds = uTime * run; vec3 hue = CYAN;
        float right = L.x > 0.0 ? 1.0 : -1.0;
        if ( uTrade < 0.5 ) {
          // the one that sweeps: a face behind its windscreen, lamps, its office on the side, and brushes that shine when it goes its round of honour
          hue = MINT; vec2 p = vec2( L.x, L.y - 0.215 ); float pane = box( p, vec2( 0.345, 0.2 ), 0.03 ), in_ = ink( pane, px ) * ahead * step( 0.45, L.z ); glass = in_; albedo = mix( albedo, vec3( 0.008, 0.01, 0.014 ), in_ );
          glow += ( eyes( p - vec2( 0.0, 0.035 ), 0.085, 1.35, hue ) * leds( p, 0.0078, close ) + hue * ( 0.012 + 0.8 * step( abs( p.x ), 0.24 ) * step( abs( p.y + 0.135 ), 0.006 + 0.022 * dice( vec3( floor( p.x / 0.025 ), floor( seconds * 7.0 ), 1.0 ) ) ) * step( 0.25, fract( p.x / 0.025 ) ) ) * leds( p, 0.0078, close ) + hue * 0.7 * ink( abs( pane + 0.004 ) - 0.003, px ) ) * in_;
          float door = side * step( 0.085, L.y ) * step( L.y, 0.43 ) * step( 0.1, L.z ) * step( L.z, 0.6 ) * step( pale, 0.35 ); glass = max( glass, door ); albedo = mix( albedo, vec3( 0.01, 0.013, 0.018 ), door ); glow += hue * door * ( 0.008 + 0.35 * ink( abs( fract( ( L.y + L.z * 0.35 ) * 2.2 - seconds * 0.12 ) - 0.5 ) - 0.004, 0.006 ) );
          float lamp = ahead * step( abs( L.y + 0.07 ), 0.026 ) * step( 0.5, L.z ), ax = abs( L.x ); glow += WHITE * 1.5 * lamp * step( 0.205, ax ) * step( ax, 0.3 ) + AMBER * 0.5 * lamp * step( 0.302, ax ) * step( ax, 0.352 );
          // both lamps on the roof turn
          if ( L.y > 0.53 && abs( L.z - 0.36 ) < 0.09 ) { float a = atan( L.x - right * 0.245, L.z - 0.36 ); albedo = vec3( 0.5, 0.16, 0.01 ); glow += AMBER * ( 0.3 + 1.9 * pow( max( cos( a - seconds * 5.0 * right ), 0.0 ), 4.0 ) + 0.5 * uStill ); }
          // the container: who pays for it, a line of light that runs to the back, and one at the back
          vec2 u = vec2( ( L.x > 0.0 ? 0.0 - L.z : L.z + 0.46 ) / 0.42, ( L.y + 0.065 ) / 0.0525 ); u.x -= L.x > 0.0 ? 0.08 : 0.0; float word = letter( IN_GLOSS, u ) * side * paint; albedo = mix( albedo, vec3( 0.015 ), word );
          float belt = side * ink( abs( L.y + 0.105 ) - 0.005, px ) * step( -0.5, L.z ) * step( L.z, 0.02 ) * paint; glow += hue * belt * ( 0.5 + 1.6 * pow( max( fract( L.z * 1.6 + seconds * 0.7 ), 0.0 ), 5.0 ) * run );
          float tail = behind * step( L.z, -0.8 ); glow += RED * tail * ( 1.3 * ink( abs( L.y - 0.3 ) - 0.008, px ) + 0.14 * exp( - abs( L.y - 0.3 ) * 40.0 ) ) * step( abs( L.x ), 0.33 ); word = letter( IN_GLOSS, vec2( ( 0.31 - L.x ) / 0.62, ( L.y - 0.13 ) / 0.0775 ) ) * tail; glow += hue * 0.8 * word * leds( L.xy, 0.007, close ); albedo *= 1.0 - word;
          // stripes at the back, as whoever works in the street has them; they throw back every light
          float warn = tail * step( abs( L.y + 0.24 ), 0.055 ) * step( abs( L.x ), 0.36 ) * paint, slant = smoothstep( -0.06, 0.06, sin( ( abs( L.x ) + L.y ) * 46.0 ) ); albedo = mix( albedo, mix( vec3( 0.02 ), vec3( 0.95, 0.3, 0.02 ), slant ), warn ); glow += AMBER * 0.12 * slant * warn;
          if ( vPart > 4.5 && L.y < -0.465 ) { float tip = 1.0 - smoothstep( -0.6, -0.48, L.y ); albedo = mix( albedo, vec3( 0.02, 0.1, 0.09 ), 0.5 ); glow += hue * tip * ( 0.35 + 1.7 * act * ( 1.0 - smoothstep( 7.0, 9.0, vDoes.y ) ) ) * ( 0.6 + 0.4 * sin( atan( L.x - right * 0.317, L.z - 0.797 ) * 22.0 ) ); }
        } else if ( uTrade < 1.5 ) {
          // the one that looks after the lamps: a crate full of bulbs, light in its arm, and a hand that is a brush of light
          hue = WARM; vec2 p = vec2( L.x, L.y + 0.78 ); float e = ahead * step( 0.38, L.z ) * step( L.y, -0.64 ), pane = ink( box( vec2( abs( p.x ) - 0.125, p.y ), vec2( 0.047 ), 0.014 ), px ) * e; glass = pane; albedo = mix( albedo, vec3( 0.008, 0.009, 0.012 ), pane );
          float shut = smoothstep( 0.93, 0.975, abs( sin( uTime * 0.63 + vHow.w * 17.0 ) ) ); vec2 q = vec2( abs( p.x ) - 0.125 - vDoes.w * 0.012 * sign( p.x ), p.y ); float d = length( q * vec2( 1.0, 1.0 + 8.0 * shut ) ) - 0.027 - 0.005 * vDoes.z; glow += ( WARM * 0.9 * ink( d, px ) + WARM * 0.25 * exp( - max( d, 0.0 ) * 70.0 ) ) * pane;
          if ( vPart < 0.5 && L.y > 0.7 ) { float blue = step( albedo.r, albedo.b * 0.8 ); glow += blue * vec3( 0.02, 0.16, 0.8 ) * ( 0.4 + 0.3 * smoothstep( 0.72, 0.88, L.y ) ); if ( L.y > 0.865 ) glow += ( 1.0 - blue ) * WARM * ( 0.45 + 0.3 * sin( seconds * 2.1 + floor( L.x * 12.0 ) * 2.0 + floor( L.z * 12.0 ) ) * run ); }
          if ( vPart > 5.5 && vPart < 7.5 ) { float along = vPart < 6.5 ? L.y : L.z, line = ink( abs( L.x ) - 0.0055, px ); glow += WARM * line * ( 0.35 + 1.5 * pow( max( fract( along * 1.5 - seconds * ( 0.5 + reach ) ), 0.0 ), 6.0 ) ) * ( 0.5 + reach ); }
          if ( vPart > 7.5 ) { float cup = step( L.y, 0.02 ) * step( pale, 0.3 ); glow += ( WARM + WHITE * 0.4 ) * cup * ( 0.12 + 1.5 * reach ); }
          if ( vPart < 0.5 && side > 0.0 && L.y < -0.6 ) { float word = letter( IN_LIGHT, vec2( ( L.x > 0.0 ? 0.2 - L.z : L.z + 0.14 ) / 0.34, ( L.y + 0.775 ) / 0.068 ) ) * side; albedo = mix( albedo, vec3( 0.02 ), word ); glow += WARM * word * 0.55; }
          glow += WARM * 0.7 * ink( abs( L.y + 0.605 ) - 0.006, px ) * step( abs( L.x ), 0.2 ) * step( -0.3, L.z ) * step( L.z, 0.12 );
          float screen = step( vPart, 0.5 ) * step( 0.18, L.x ) * step( abs( L.y + 0.18 ), 0.05 ) * step( L.z, -0.3 ) * smoothstep( 0.5, 0.8, m.x ); glow += CYAN * screen * ( 0.12 + 0.7 * step( ( L.y + 0.23 ) / 0.1, 0.25 + 0.6 * dice( vec3( floor( L.z / 0.012 ), floor( seconds * 2.0 ), 3.0 ) ) ) );
        } else if ( uTrade < 2.5 ) {
          // the one that helps to vote: what is said runs around it, and everybody sees where the cross goes
          hue = VIOLET; float a = atan( L.x, L.z ) / 6.28319, r = length( L.xz ); vec2 u = vec2( fract( a * 0.83 + 0.5 + seconds * 0.035 ), ( L.y - 0.082 ) / 0.1 ), lay = vec2( a * 1.76, L.y );
          if ( L.y > 0.062 && L.y < 0.203 && r > 0.2 ) { glass = 1.0; albedo = vec3( 0.008, 0.009, 0.014 ); glow += mix( PINK, AMBER, 0.35 ) * 0.95 * letter( IN_NEWS, u ) * leds( lay, 0.0092, close ) * step( abs( a ), 0.492 ) + VIOLET * 0.9 * ( ink( abs( L.y - 0.068 ) - 0.003, px ) + ink( abs( L.y - 0.197 ) - 0.003, px ) ); }
          if ( L.y > 0.695 && L.y < 0.775 ) { albedo = vec3( 0.02 ); glow += mix( VIOLET, CYAN, 0.5 + 0.5 * sin( a * 12.566 + seconds * 1.3 ) ) * ( 0.5 + 1.5 * pow( max( cos( a * 6.28319 - seconds * 2.6 ), 0.0 ), 8.0 ) * run + 2.0 * fresh ) * smoothstep( 0.695, 0.715, L.y ); }
          if ( L.y > 0.775 && r < 0.2 ) { glass = 1.0; albedo = vec3( 0.012, 0.012, 0.03 ); float arc = a * 6.28319 * 0.165; glow += eyes( vec2( arc, L.y - 0.85 ), 0.042, 1.15, hue ) * step( abs( a ), 0.24 ) + VIOLET * 0.12; }
          float around = a > 0.25 ? a - 0.5 : a < -0.25 ? a + 0.5 : a, arc = around * 6.28319 * 0.335; vec2 q = vec2( arc, L.y + 0.05 );
          if ( paint > 0.0 && r > 0.2 ) {
            // its office, and a box with a cross that is made anew again and again
            float word = letter( IN_VOTE, vec2( ( arc + 0.2 ) / 0.4, ( L.y + 0.25 ) / 0.067 ) ) * paint; albedo = mix( albedo, vec3( 0.02, 0.016, 0.05 ), word ); float frame = ink( abs( box( q, vec2( 0.068 ), 0.008 ) ) - 0.0045, px ), goes = fract( seconds * 0.22 + vHow.w ) * 4.0 + 4.0 * uStill, one = ink( abs( q.x - q.y ) - 0.009, px ) * step( abs( q.x ), 0.046 ) * step( ( q.x + 0.046 ) / 0.092, goes ), two = ink( abs( q.x + q.y ) - 0.009, px ) * step( abs( q.x ), 0.046 ) * step( ( q.x + 0.046 ) / 0.092, goes - 1.0 );
            glow += ( VIOLET * 0.8 * frame + PINK * 0.9 * max( one, two ) ) * paint; glow += VIOLET * 0.75 * ( ink( abs( L.y + 0.36 ) - 0.004, px ) + ink( abs( L.y - 0.62 ) - 0.003, px ) ) * paint;
            glow += PINK * 1.2 * ink( abs( fract( L.y * 0.9 - seconds * 0.16 ) - 0.5 ) - 0.006, 0.004 ) * paint * ( 0.25 + fresh * 2.0 ) * run;
          }
        } else if ( uTrade < 3.5 ) {
          // the office that comes to you: a face, a ring of light to stand on, and its shelves are three signs
          vec2 p = vec2( L.x, L.y - 0.725 ); float face = smoothstep( 0.15, 0.35, m.z ) * ink( box( p, vec2( 0.228, 0.138 ), 0.05 ), px ) * step( 0.1, L.z ); glass = face; albedo = mix( albedo, vec3( 0.007, 0.009, 0.014 ), face ); glow += eyes( p, 0.062, 1.3, hue ) * leds( p, 0.0085, close ) * face + hue * 0.8 * ink( abs( box( p, vec2( 0.224, 0.134 ), 0.05 ) ) - 0.003, px ) * face;
          float a = atan( L.x, L.z ) / 6.28319; if ( L.y > -0.748 && L.y < -0.692 && abs( m.y ) < 0.7 ) { albedo = vec3( 0.02 ); glow += hue * ( 0.55 + 1.5 * pow( max( fract( a * 2.0 - seconds * 0.35 ), 0.0 ), 7.0 ) * run + 1.6 * fresh ); }
          float back = ahead * step( abs( L.x ), 0.31 ) * step( -0.35, L.y ) * step( L.y, 0.49 ) * step( L.z, 0.34 ) * paint;
          if ( back > 0.0 ) {
            float bay = L.y > 0.232 ? 2.0 : L.y > -0.05 ? 1.0 : 0.0; vec2 q = vec2( L.x, L.y - ( bay > 1.5 ? 0.36 : bay > 0.5 ? 0.083 : -0.208 ) ), u = vec2( 0.5 + q.x / 0.56, 0.5 + q.y / 0.2 ); float panel = ink( box( q, vec2( 0.29, 0.108 ), 0.018 ), px ) * back, dots = leds( q, 0.0078, close );
            albedo = mix( albedo, vec3( 0.006, 0.01, 0.016 ), panel ); glass = max( glass, panel );
            float says = bay > 1.5 ? letter( IN_TICKET, vec2( u.x, ( q.y + 0.035 ) / 0.07 ) ) : bay > 0.5 ? number( vSelf.y, vec2( 0.5 + q.x / 0.3, 0.5 + q.y / 0.175 ) ) : letter( IN_WAIT, vec2( u.x, ( q.y + 0.0 ) / 0.082 ) ) + step( fract( u.x * 14.0 ), 0.55 ) * step( abs( q.y + 0.055 ), 0.016 ) * step( u.x, 0.25 + 0.7 * fract( seconds * 0.09 ) );
            glow += ( bay > 1.5 ? hue * 0.9 : bay > 0.5 ? AMBER * ( 0.9 + 1.2 * fresh ) : hue * 0.55 ) * says * dots * panel + hue * ( 0.018 * dots + 0.7 * ink( abs( box( q, vec2( 0.288, 0.106 ), 0.018 ) ) - 0.0025, px ) ) * panel;
          } else glow += hue * 1.1 * ahead * ( ink( abs( L.y - 0.222 ) - 0.006, px ) + ink( abs( L.y + 0.06 ) - 0.006, px ) ) * step( abs( L.x ), 0.31 ) * step( 0.36, L.z );
          float rear = behind * paint, word = letter( IN_BUREAU, vec2( ( 0.24 - L.x ) / 0.48, ( L.y - 0.3 ) / 0.08 ) ) + letter( IN_MOVING, vec2( ( 0.24 - L.x ) / 0.48, ( L.y - 0.215 ) / 0.06 ) ); rear *= step( L.z, -0.2 ); albedo *= 1.0 - word * rear; glow += hue * 0.75 * word * rear;
          glow += hue * 0.5 * rear * ( ink( abs( abs( L.x ) - 0.27 ) - 0.003, px ) ) * step( abs( L.y ), 0.45 );
        } else {
          // the one that walks: eyes, light in its joints, and a loudspeaker that glows when it shouts
          hue = PINK; float calls = max( works, act * ( 1.0 - smoothstep( 8.0, 9.0, vDoes.y ) ) );
          if ( horn ) { float mouth = step( 0.1, L.z ) * smoothstep( 0.3, 0.7, m.z * front ); albedo = mix( albedo, vec3( 0.3, 0.02, 0.14 ), 0.35 ); glow += PINK * mouth * calls * ( 0.5 + 0.5 * sin( length( L.xy - vec2( -0.215, 0.79 ) ) * 120.0 - seconds * 16.0 ) ) * 1.2; }
          else if ( joint ) glow += PINK * 0.28 * pow( max( 1.0 - dot( n, to ), 0.0 ), 2.0 );
          else {
            vec2 e = vec2( abs( L.x ) - 0.05, L.y - 0.8 ); float head = step( vPart, 1.5 ) * step( 0.5, vPart ), lid = smoothstep( 0.93, 0.975, abs( sin( uTime * 0.63 + vHow.w * 17.0 ) ) ), d = length( e * vec2( 1.0, 1.35 + 7.0 * lid ) ) - 0.019; if ( head > 0.0 && L.z > 0.06 && m.z > 0.1 ) { albedo = mix( albedo, vec3( 0.01 ), step( L.y, 0.835 ) * step( 0.7, L.y ) * step( pale, 0.35 ) ); glow += ( WHITE * ink( d, px ) + PINK * 0.5 * exp( - max( d, 0.0 ) * 90.0 ) ) * step( pale, 0.6 ); }
            if ( vPart < 0.5 && L.z > 0.0 ) { vec2 c = vec2( L.x, L.y - 0.53 ); float ring = abs( length( c ) - 0.034 ) - 0.004; glow += ( PINK * 1.3 * ink( ring, px ) + PINK * 0.28 * exp( - max( ring, 0.0 ) * 60.0 ) ) * ahead * ( 0.7 + 0.6 * sin( seconds * 2.0 ) * run + calls ); }
            glow += PINK * 0.006 * ( 1.0 - smoothstep( 0.05, 0.3, pale ) );
          }
        }
        ${LIT_GLSL}
        gl_FragColor = vec4( c + glow, 1.0 );
        #include <fog_fragment>
      }`,
  }));
}

/** What is only light: a quad for each, wherever Workers puts it. */
export const HOLO = { text: 0, panel: 1, ring: 2, ground: 3, paper: 4, bar: 5, beam: 6, wire: 7, sound: 8, spark: 9, rotor: 10, live: 11, ticker: 12 } as const;
export const HOLOS = ['aX', 'aY', 'aZ', 'aHue', 'aLook', 'aCell'] as const;
export function holoLook(s: Shared, d: Disposer, letters: Texture): ShaderMaterial {
  return d.add(new ShaderMaterial({
    // already multiplied: with no alpha it adds light
    uniforms: { uTime: s.uniforms.uTime, uStill, tLetters: { value: letters }, tLive: { value: null }, ...fog() }, fog: true, side: DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      attribute vec4 ${HOLOS.join(', ')}; varying vec2 vUv; flat varying vec4 vHue, vLook, vCell;
      #include <fog_pars_vertex>
      void main() { vec4 q = vec4( position.xy, 0.0, 1.0 ); vUv = position.xy + 0.5; vHue = aHue; vLook = aLook; vCell = aCell; vec4 mvPosition = modelViewMatrix * vec4( dot( aX, q ), dot( aY, q ), dot( aZ, q ), 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStill; uniform sampler2D tLive; varying vec2 vUv; flat varying vec4 vHue, vLook, vCell;
      #include <fog_pars_fragment>
      ${COMMON} ${LETTERS}
      void main() {
        // vLook: what it is, a number of its own, how far it is, and how wide it is for its height
        float kind = floor( vLook.x + 0.5 ), own = vLook.y, goes = vLook.z, wide = vLook.w, run = 1.0 - uStill, seconds = uTime * run, a = 0.0; vec2 u = vUv, p = ( vUv - 0.5 ) * vec2( wide, 1.0 ), w = fwidth( p ) + 1e-4; float px = max( w.x, w.y ); vec3 hue = vHue.rgb, c = vec3( 0.0 );
        // from behind it can be read as well
        if ( ! gl_FrontFacing ) u.x = 1.0 - u.x;
        float rows = mix( 1.0, 0.72 + 0.28 * sin( gl_FragCoord.y * 1.6 - seconds * 9.0 ), 0.6 ), torn = 1.0 - 0.45 * run * step( 0.965, dice( vec3( floor( u.y * 9.0 ), floor( uTime * 11.0 ), own ) ) );
        if ( kind == ${HOLO.text}.0 ) { float t = letter( vCell, u ), soft = letter( vCell, u + vec2( 0.006, 0.02 ) ) + letter( vCell, u - vec2( 0.006, 0.02 ) ); c = ( mix( hue, WHITE, 0.3 ) * 0.72 * t + hue * 0.07 * soft ) * rows * torn; }
        else if ( kind == ${HOLO.panel}.0 ) {
          float d = box( p, vec2( wide * 0.5, 0.5 ) - 0.02, 0.05 ), in_ = ink( d, px ); vec2 k = vec2( wide * 0.5, 0.5 ) - 0.02 - abs( p ); float corner = step( min( k.x, k.y ), 0.03 ) * step( max( k.x, k.y ), 0.17 ), line = ink( abs( d + 0.006 ) - 0.005, px ), sweep = exp( - abs( fract( seconds * 0.21 + own ) * 1.6 - 0.3 - u.y ) * 16.0 );
          c = hue * ( 0.05 * in_ * rows + 0.9 * line + 1.5 * corner * in_ + 0.13 * sweep * in_ ) * torn; a = in_ * 0.62;
        } else if ( kind == ${HOLO.ring}.0 ) { float r = length( p ) * 2.0, edge = abs( r - goes ); c = hue * ( ink( edge - 0.006, px * 2.0 ) + ( own > 0.5 ? 0.0 : 0.35 ) * exp( - max( goes - r, 0.0 ) * 9.0 ) * step( r, goes ) ) * ( 1.0 - smoothstep( 0.55, 1.0, goes ) * step( own, 0.5 ) ); }
        else if ( kind == ${HOLO.ground}.0 ) {
          // light on the stones below it, and a dial that turns around it
          float r = length( p ) * 2.0, t = atan( p.x, p.y ), ring = ink( abs( r - 0.62 ) - 0.008, px * 2.0 ), dash = ink( abs( r - 0.7 ) - 0.018, px * 2.0 ) * step( 0.5, fract( ( t + seconds * 0.35 ) * 3.8197 ) ); c = hue * ( 0.26 * exp( - r * r * 5.0 ) * ( 1.0 - smoothstep( 0.7, 1.0, r ) ) + ( 0.55 * ring + 0.5 * dash ) * goes );
        } else if ( kind == ${HOLO.paper}.0 ) { float d = box( p, vec2( wide * 0.5, 0.5 ) - 0.02, 0.02 ), in_ = ink( d, px ); vec2 q = p - vec2( 0.0, -0.18 ); float mark = max( ink( abs( q.x - q.y ) - 0.035, px ), ink( abs( q.x + q.y ) - 0.035, px ) ) * step( abs( q.x ), 0.15 ), text = step( fract( p.y * 9.0 ), 0.4 ) * step( abs( p.x ), wide * 0.36 ) * step( 0.08, p.y ) * step( p.y, 0.4 ); a = in_ * 0.9; c = ( mix( vec3( 0.75, 0.8, 1.0 ), hue, 0.25 ) * ( 1.0 - 0.7 * text ) * ( 1.0 - mark ) + PINK * mark ) * in_ * 0.8; }
        else if ( kind == ${HOLO.bar}.0 ) { float cell = step( 0.22, fract( u.y * 22.0 ) ), on = step( u.y, goes ); c = hue * cell * ( 0.08 + on * ( 0.75 + 0.8 * exp( - ( goes - u.y ) * 16.0 ) ) ) * ink( abs( p.x ) - wide * 0.42, px ) * rows; }
        else if ( kind == ${HOLO.beam}.0 ) { float s = 1.0 - smoothstep( 0.0, 0.5, abs( u.x - 0.5 ) / max( mix( 0.25, 1.0, u.y ), 0.01 ) ); c = hue * s * s * ( 1.0 - u.y * 0.55 ) * 0.42 * ( 0.8 + 0.2 * sin( u.y * 30.0 - seconds * 12.0 ) ); }
        else if ( kind == ${HOLO.wire}.0 ) { vec2 k = 0.5 - abs( vUv - 0.5 ); float d = min( k.x * wide, k.y ); c = hue * ( 1.1 * ink( d - 0.016, px ) + 0.06 * rows + 0.12 * exp( - d * 18.0 ) ) * torn; }
        else if ( kind == ${HOLO.sound}.0 ) { float r = length( p ) * 2.0, beat = fract( r * 2.2 - seconds * 2.4 ); c = hue * step( r, 1.0 ) * ( 1.0 - r ) * smoothstep( 0.75, 1.0, beat ) * 0.9; }
        else if ( kind == ${HOLO.rotor}.0 ) {
          // blades that turn too fast to be seen: a dark veil with two lighter streaks, and lamps at their tips that draw a ring
          float r = length( p ) * 2.0, t = atan( p.x, p.y ), blade = pow( abs( cos( t - goes ) ), 14.0 ), in_ = ( 1.0 - smoothstep( 0.93, 0.99, r ) ) * smoothstep( 0.05, 0.16, r ), tip = ink( abs( r - 0.955 ) - 0.008, px * 2.0 ); a = in_ * ( 0.16 + 0.34 * blade ) * own; c = hue * ( tip * ( 0.35 + 1.1 * pow( abs( cos( t - goes ) ), 5.0 ) ) + 0.05 * in_ * blade + 0.1 * exp( - abs( r - 0.955 ) * 26.0 ) * step( r, 1.0 ) ) + vec3( 0.02, 0.022, 0.028 ) * a;
        }
        else if ( kind == ${HOLO.live}.0 ) {
          // what the camera sees, or the colours that are sent as long as there is no picture; the third number of vLook is how good the reception is
          float d = box( p, vec2( wide * 0.5, 0.5 ) - 0.01, 0.03 ), in_ = ink( d, px ), snow = dice( vec3( floor( u * vec2( 160.0, 90.0 ) ), floor( uTime * 14.0 * run ) ) ), bad = 1.0 - goes, jump = run * ( 0.012 + 0.2 * bad ) * step( 0.975 - 0.3 * bad, dice( vec3( floor( u.y * 16.0 ), floor( uTime * 10.0 ), 3.0 ) ) ); vec2 v = vec2( u.x + jump, u.y ); vec3 pic;
          if ( own > 0.5 ) pic = min( vec3( texture2D( tLive, v + vec2( 0.0025, 0.0 ) ).r, texture2D( tLive, v ).g, texture2D( tLive, v - vec2( 0.0025, 0.0 ) ).b ), vec3( 3.5 ) ) * 1.5;
          else { float n = floor( fract( v.x ) * 7.0 ), beat = 0.12 + 0.2 * abs( sin( floor( v.x * 28.0 ) * 1.7 + seconds * 5.0 ) * sin( floor( v.x * 28.0 ) * 0.9 - seconds * 3.1 ) ); pic = vec3( step( 1.0, mod( n + 1.0, 4.0 ) ), step( n, 3.5 ), step( mod( n, 2.0 ), 0.5 ) ) * 0.34 * step( 0.36, v.y ) + hue * 0.9 * step( v.y, beat ) * step( 0.25, fract( v.x * 28.0 ) ) * step( 0.25, fract( v.y * 34.0 ) ); }
          pic = mix( pic, vec3( 0.5, 0.62, 0.75 ) * snow, bad ); vec2 k = vec2( wide * 0.5, 0.5 ) - 0.01 - abs( p ); float corner = step( min( k.x, k.y ), 0.018 ) * step( max( k.x, k.y ), 0.12 );
          c = in_ * ( pic * ( 0.86 + 0.14 * sin( u.y * 540.0 ) * ( 1.0 - smoothstep( 0.002, 0.006, px ) ) ) + hue * 0.05 * exp( - abs( fract( seconds * 0.17 ) * 1.4 - 0.2 - u.y ) * 14.0 ) ) + hue * ( 0.8 * ink( abs( d + 0.004 ) - 0.004, px ) + 1.4 * corner * in_ ); a = in_ * 0.9;
        } else if ( kind == ${HOLO.ticker}.0 ) {
          // it comes in from the right and leaves on the left, and then starts anew
          float win = wide / 16.0, x = mod( u.x * win - win + goes * 0.2, 1.0 + win ), in_ = ink( box( p, vec2( wide * 0.5, 0.5 ), 0.06 ), px ), t = letter( vCell, vec2( x, ( u.y - 0.5 ) / 0.74 + 0.5 ) ) * step( x, 1.0 ); c = in_ * ( hue * 0.2 * ( 0.7 + 0.3 * u.y ) + WHITE * 0.62 * t ) + hue * 1.1 * ink( abs( abs( p.y ) - 0.47 ) - 0.02, px ) * in_; a = in_ * 0.86;
        }
        else { float d = length( p ); c = hue * ( exp( - d * d * 90.0 ) * 2.0 + 0.5 * exp( - abs( p.x ) * 60.0 ) * exp( - abs( p.y ) * 9.0 ) + 0.5 * exp( - abs( p.y ) * 60.0 ) * exp( - abs( p.x ) * 9.0 ) ) * ( 1.0 - smoothstep( 0.3, 0.5, d ) ); }
        float clear = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); gl_FragColor = vec4( c * vHue.a * clear + fogColor * ( 1.0 - clear ) * a * vHue.a, a * vHue.a );
      }`,
  }));
}

/** Metres for which the ground behind the one that sweeps stays as bright as a mirror, and metres from its middle to where that begins. */
export const SHINE = { long: 52, from: 0.75, wide: 1.02 } as const;
/** The clean strip behind the one that sweeps. Every corner knows after how many metres of the round it lies there. */
export function shineLook(s: Shared, d: Disposer): ShaderMaterial {
  const { uTime, uGlow, uHaze } = s.uniforms, flat = !!s.reflection;
  return d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, ...s.around, uGone: { value: 0 }, uAll: { value: 1 }, uHonour: { value: 0 }, ...(s.reflection?.uniforms ?? {}), ...fog() }, defines: flat ? { MIRROR: 1 } : {}, fog: true, transparent: true, depthWrite: false, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: /* glsl */`
      attribute vec2 aLong; varying vec2 vLong; varying vec3 vAt, vSpot;
      #ifdef MIRROR
      varying vec4 vMir; uniform mat4 uReflMatrix;
      #endif
      #include <fog_pars_vertex>
      void main() {
        vLong = aLong; vAt = position; vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
        #ifdef MIRROR
        vMir = uReflMatrix * vec4( vSpot.x, 0.0, vSpot.z, 1.0 );
        #endif
        vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStill, uGone, uAll, uHonour; uniform vec3 uHaze; varying vec2 vLong; varying vec3 vAt, vSpot;
      #ifdef MIRROR
      varying vec4 vMir; uniform sampler2D tRefl; uniform float uReflLod;
      #endif
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${AROUND_GLSL} ${COMMON}
      void main() {
        float back = mod( uGone - vLong.x + ${f(SHINE.from)}, uAll ), run = 1.0 - uStill; if ( back > ${f(SHINE.long)} ) discard;
        float gone = back / ${f(SHINE.long)}, grain = dice( vec3( floor( vAt.xz * 9.0 ), 1.0 ) ), x = abs( vLong.y ), dry = 1.0 - smoothstep( 0.55, 1.0, gone + ( grain - 0.5 ) * 0.25 ), edge = 1.0 - smoothstep( 0.82, 1.0, x + ( grain - 0.5 ) * 0.1 ), there = dry * edge * smoothstep( 0.0, 0.03, gone );
        vec2 q = vAt.xz * 5.0; vec3 n = normalize( vec3( 0.012 * sin( q.x * 1.3 + q.y * 2.1 + uTime * 0.6 * run ), 1.0, 0.012 * sin( q.y * 1.7 - q.x * 1.9 ) ) ), to = normalize( cameraPosition - vSpot ), r = reflect( - to, n ), g = glowAt( vAt.xz );
        vec4 city = cityIn( vSpot, r, 0.6 ); vec3 seen = mix( mix( g * 0.5 + uHaze * 0.5, uHaze * 0.8, smoothstep( -0.1, 0.5, r.y ) ), city.rgb, city.a );
        #ifdef MIRROR
        vec2 at = vMir.xy / vMir.w + n.xz * 0.6; vec3 m = clamp( textureLod( tRefl, at, 0.7 ), 0.0, 40.0 ).rgb * 0.6 + clamp( textureLod( tRefl, at, 2.5 ), 0.0, 40.0 ).rgb * 0.4; float tells = smoothstep( -0.02, 0.05, at.y ) * ( 1.0 - smoothstep( 0.95, 1.02, at.y ) ) * ( 1.0 - smoothstep( 0.05, 0.25, abs( vSpot.y ) ) ); seen = mix( seen, m, tells );
        #endif
        float fresnel = 0.1 + 0.9 * pow( clamp( 1.0 - to.y, 0.0, 1.0 ), 4.0 ); vec3 c = min( seen, vec3( 3.0 ) ) * fresnel * there;
        // the joints of the stones light up where it has just been, and both edges stay as thin lines for a while
        float fresh = exp( - back * 0.55 ), line = ink( abs( x - 0.9 ) - 0.008, fwidth( x ) ), twinkle = step( 0.985, grain ) * pow( max( sin( uTime * 2.0 * run + grain * 900.0 ), 0.0 ), 8.0 ) * ( 1.0 - smoothstep( 6.0, 14.0, length( cameraPosition - vSpot ) ) );
        c += MINT * ( 0.22 * fresh * edge + line * ( 0.5 * exp( - back * 0.16 ) ) + 0.5 * twinkle * there ) * smoothstep( 0.0, 0.02, gone );
        float flow = pow( max( fract( vLong.x * 0.11 + uTime * 0.55 * run ), 0.0 ), 3.0 ); c += mix( MINT, WARM, 0.5 + 0.5 * sin( vLong.x * 0.7 + uTime * run ) ) * uHonour * ( 0.35 * flow * edge + 0.9 * line ) * dry;
        float clear = exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ), a = 0.55 * there; gl_FragColor = vec4( c * clear + fogColor * ( 1.0 - clear ) * a, a );
      }`,
  }));
}
/** In the order of the looks. */
export const tradeNo = (trade: (typeof TRADES)[number]) => TRADES.indexOf(trade);
