import { tr } from '@/i18n';
import { AdditiveBlending, BufferGeometry, type CanvasTexture, CustomBlending, DataTexture, Float32BufferAttribute, FloatType, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, RedFormat, ShaderMaterial, Vector3, Vector4, ZeroFactor } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { CELL, LAMPS, PART } from './CarsShape';
import { KIND } from './CarsTraffic';
import { RIDE } from './RidesPlan';

import { WEAR_GLSL } from './PropsFurniture';
import { DUSK_GLSL, fog } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared } from './shared';
import { lettersReady } from './SignsArt';

const TILES = 8, SIDE = CELLS + 1, SIZE = SIDE * TILES;
const wrap = (c: number) => ((c % TILES) + TILES) % TILES;
/** Heights of the ground of all pieces that are loaded, in one picture that repeats itself every two kilometres: for shaders that lay something onto the road, and for the cars above it. */
export class Relief {
  private readonly data = new Float32Array(SIZE * SIZE);
  readonly texture = new DataTexture(this.data, SIZE, SIZE, RedFormat, FloatType);
  constructor() { this.texture.magFilter = this.texture.minFilter = NearestFilter; this.texture.needsUpdate = true; }
  add({ cx, cz, heights }: Chunk) { for (let j = 0; j < SIDE; j++) this.data.set(heights.subarray(j * SIDE, (j + 1) * SIDE), (wrap(cz) * SIDE + j) * SIZE + wrap(cx) * SIDE); this.texture.needsUpdate = true; }
  /** The same triangles as in the mesh of the streets. */
  readonly at = (x: number, z: number): number => {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), u = ((x - cx * CHUNK) / CHUNK) * CELLS, v = ((z - cz * CHUNK) / CHUNK) * CELLS, i = Math.min(CELLS - 1, Math.floor(u)), j = Math.min(CELLS - 1, Math.floor(v)), a = u - i, b = v - j, k = (wrap(cz) * SIDE + j) * SIZE + wrap(cx) * SIDE + i, h = this.data;
    return a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + SIZE] - h[k]) * b : h[k + SIZE + 1] + (h[k + SIZE] - h[k + SIZE + 1]) * (1 - a) + (h[k + 1] - h[k + SIZE + 1]) * (1 - b);
  };
  dispose() { this.texture.dispose(); }
}
export const RELIEF_GLSL = /* glsl */`
uniform highp sampler2D uRelief;
float reliefAt( vec2 p ) {
  vec2 c = floor( p / ${CHUNK}.0 ), q = ( p - c * ${CHUNK}.0 ) * ${(CELLS / CHUNK).toFixed(3)}, i = min( floor( q ), ${CELLS - 1}.0 ), f = q - i; ivec2 o = ivec2( mod( c, ${TILES}.0 ) * ${SIDE}.0 + i + 0.5 );
  float nw = texelFetch( uRelief, o, 0 ).r, ne = texelFetch( uRelief, o + ivec2( 1, 0 ), 0 ).r, sw = texelFetch( uRelief, o + ivec2( 0, 1 ), 0 ).r, se = texelFetch( uRelief, o + ivec2( 1, 1 ), 0 ).r;
  return f.x + f.y <= 1.0 ? nw + ( ne - nw ) * f.x + ( sw - nw ) * f.y : se + ( sw - se ) * ( 1.0 - f.x ) + ( ne - se ) * ( 1.0 - f.y );
}`;

/** What is written on the cars: number, place on the sheet, and how bright it is at night. */
const W = 1024, H = 640, SHEET: readonly (readonly [cell: number, x: number, y: number, w: number, h: number, power: number])[] = [
  [CELL.parcel, 0, 0, 720, 128, 1.15], [CELL.line, 0, 132, 900, 86, 2.1], [CELL.office, 0, 222, 560, 78, 0.95], [CELL.taxi, 724, 0, 300, 84, 1.7], [CELL.flag, 724, 304, 220, 134, 0.5], [CELL.detour, 0, 304, 620, 70, 1], [CELL.horn, 0, 378, 520, 84, 1], [CELL.seat, 0, 466, 720, 46, 1.35], [CELL.plate, 564, 222, 240, 60, 0.7],
  [CELL.tram, 724, 440, 300, 72, 1.8], [CELL.boat, 808, 222, 216, 60, 1.5], [CELL.duck, 724, 88, 300, 40, 1.1],
  [CELL.sweep, 0, 516, 620, 60, 1.3], [CELL.promise, 0, 578, 620, 60, 1.7], [CELL.wait, 624, 516, 400, 50, 1], [CELL.duty, 624, 570, 196, 68, 0.12], [CELL.taxed, 824, 570, 200, 68, 0.12], [CELL.rule, 524, 380, 196, 80, 0.12],
];
function letters(c: CanvasRenderingContext2D) {
  const put = (cell: number, text: string, colour: string, back?: string, pad = 0.12) => {
    text = tr(text);
    const [, x, y, w, h] = SHEET.find((s) => s[0] === cell)!;
    if (back) { c.fillStyle = back; c.fillRect(x, y, w, h); }
    c.font = `600 ${h}px "Barlow Condensed", "Arial Narrow", "Roboto Condensed", sans-serif`; c.fillStyle = colour; c.textAlign = 'center'; c.textBaseline = 'middle';
    const wide = c.measureText(text).width, s = Math.min(1.15, (w * (1 - pad)) / wide);
    c.save(); c.translate(x + w / 2, y + h * 0.54); c.scale(s, Math.min(1.12, s * 1.3)); c.fillText(text, 0, 0); c.restore();
  };
  c.clearRect(0, 0, W, H);
  put(CELL.parcel, 'PAKET VIELLEICHT', '#c8ff4d', undefined, 0.02); put(CELL.line, '100  ZOO – IRGENDWANN', '#ffae2b', '#120a04', 0.06); put(CELL.office, 'ORDNUNGSAMT', '#d9f1ff', '#0c2f6b', 0.1);
  put(CELL.taxi, 'TAXI', '#170f00', '#ffc21f', 0.3); put(CELL.detour, 'UMWEG INKLUSIVE', '#1a1408', undefined, 0.02); put(CELL.horn, 'HUPEN HILFT NICHT', '#ff5fa8', undefined, 0.02);
  put(CELL.seat, 'HINTEN IST NOCH PLATZ. VORNE AUCH NICHT.', '#ffffff', '#c2145c', 0.06); put(CELL.plate, 'B – ALD', '#10131a', '#e9edf2', 0.2);
  put(CELL.tram, 'RING – OHNE ENDE', '#ffae2b', '#120a04', 0.06); put(CELL.boat, 'WASSERTAXI', '#170f00', '#ffc21f', 0.08); put(CELL.duck, 'ENTENPOLIZEI', '#d9f1ff', '#0c2f6b', 0.2);
  put(CELL.sweep, 'KEHRT ALLES UNTER DEN TEPPICH', '#ffe9c9', '#2a0f02', 0.05); put(CELL.promise, 'WIR VERSPRECHEN ALLES', '#ffffff', '#b3123f', 0.06); put(CELL.wait, 'LIEFERZEIT: 12 JAHRE', '#fff3d0', '#1b1a16', 0.08);
  put(CELL.duty, 'DIENSTFAHRT', '#f4f1e6', '#7a1026', 0.14); put(CELL.taxed, 'STEUERFINANZIERT', '#15171c', '#e8c33a', 0.1); put(CELL.rule, 'BITTE NICHT REGIEREN', '#10131a', '#dfe7ea', 0.1);
  // the flag of nowhere: the coat of arms is still being discussed
  const [, x, y, w, h] = SHEET.find((s) => s[0] === CELL.flag)!, m = x + w / 2;
  c.fillStyle = '#1646d8'; c.fillRect(x, y, w, h); c.strokeStyle = c.fillStyle = '#f2f6ff'; c.lineWidth = 5; c.setLineDash([11, 7]);
  c.beginPath(); c.moveTo(m - 38, y + 18); c.lineTo(m + 38, y + 18); c.lineTo(m + 38, y + 66); c.quadraticCurveTo(m + 34, y + 100, m, y + 116); c.quadraticCurveTo(m - 34, y + 100, m - 38, y + 66); c.closePath(); c.stroke(); c.setLineDash([]);
  c.font = '600 68px "Barlow Condensed", "Arial Narrow", sans-serif'; c.fillText('?', m, y + 66);
}
/** The sheet with all the writing; drawn once more when the letters are there. */
export function writing(d: Disposer): CanvasTexture {
  const t = canvasTexture(d, W, H, letters), again = () => { const c = (t.image as HTMLCanvasElement).getContext('2d'); if (c) { letters(c); t.needsUpdate = true; } };
  t.anisotropy = 8; lettersReady().then(again, again);
  return t;
}

/** Where a car is and how it lies in the air. Its own axes: x to the left, y up, z to the front. */
const CAR_GLSL = /* glsl */`
attribute vec4 iAt, iTilt, iPaint, iNeon;
mat3 lying() {
  float cy = cos( iAt.w ), sy = sin( iAt.w ), cp = cos( iTilt.x ), sp = sin( iTilt.x ), cb = cos( iTilt.y ), sb = sin( iTilt.y );
  return mat3( cy, 0.0, - sy, 0.0, 1.0, 0.0, sy, 0.0, cy ) * mat3( 1.0, 0.0, 0.0, 0.0, cp, - sp, 0.0, sp, cp ) * mat3( cb, - sb, 0.0, sb, cb, 0.0, 0.0, 0.0, 1.0 );
}
float brakes() { return mod( iNeon.w, 2.0 ); }
float turning() { return floor( iNeon.w * 0.5 ) - 1.0; }
/** old lamps are yellow, new ones blue */
vec3 beamHue() { return mix( vec3( 1.0, 0.8, 0.52 ), vec3( 0.62, 0.86, 1.2 ), smoothstep( 0.2, 0.6, fract( iTilt.w * 13.7 ) ) ); }`;
/** one more than the highest number of a picture; the tram and the boats have the highest kinds, from here on */
const CELLS_OF = Object.keys(CELL).length, WET = (RIDE.front - 0.5).toFixed(1);
const PARTS = Object.entries(PART).map(([k, v]) => `const float ${k.toUpperCase()} = ${v}.0;`).join(' ');

/** Paint with metal in it below a clear coat, glass, tin and rubber. All of it mirrors the real city; where there is no picture of that, one is made up from the direction. */
export function paintLook({ around, uniforms: { uTime, uGlow, uCalm, uHaze } }: Shared, sheet: CanvasTexture): ShaderMaterial {
  const cells = Array.from({ length: CELLS_OF }, () => new Vector4()), power = new Array<number>(CELLS_OF).fill(0);
  for (const [i, x, y, w, h, p] of SHEET) { cells[i].set((x + 1) / W, 1 - (y + h - 1) / H, (w - 2) / W, (h - 2) / H); power[i] = p; }
  return new ShaderMaterial({
    uniforms: { ...fog(), ...around, uTime, uGlow, uCalm, uHaze, uSheet: { value: sheet }, uBody: { value: null }, uCell: { value: cells }, uPower: { value: power } }, fog: true, defines: { DETAIL: 1 },
    vertexShader: /* glsl */`
      ${PARTS} ${CAR_GLSL}
      attribute vec4 aInfo; uniform float uTime;
      varying vec3 vPos, vN, vAt, vTo; varying vec4 vInfo; flat varying vec4 vPaint, vNeon; flat varying vec2 vLife; flat varying float vTurn; flat varying vec3 vBeam;
      void main() {
        vec3 p = position; vBeam = beamHue(); vInfo = aInfo; vPos = position; vPaint = iPaint; vNeon = vec4( iNeon.rgb, brakes() ); vTurn = turning(); vLife = iTilt.zw;
        mat3 m = lying();
        // the flag can be read from both sides
        if ( abs( aInfo.x - FLAG ) < 0.5 ) { p.x += sin( aInfo.z * 5.5 - uTime * 10.0 + iTilt.w * 9.0 ) * 0.075 * aInfo.z; if ( normal.x < 0.0 ) vInfo.z = 1.0 - aInfo.z; }
        // a private car has no sign on top
        if ( abs( aInfo.x - TAXI ) < 0.5 && iPaint.w > 0.5 ) p = vec3( 0.0, 0.5, 0.0 );
        vec4 w = vec4( iAt.xyz + m * p, 1.0 ); vN = m * normal; vAt = w.xyz; w = modelMatrix * w; vTo = w.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      ${PARTS} ${GLOW_GLSL} ${DUSK_GLSL} ${WEAR_GLSL}
      #ifdef DETAIL
      ${AROUND_GLSL}
      #endif
      uniform sampler2D uSheet, uBody; uniform vec4 uCell[ ${CELLS_OF} ]; uniform float uPower[ ${CELLS_OF} ], uTime, uCalm, fogDensity; uniform vec3 uHaze;
      varying vec3 vPos, vN, vAt, vTo; varying vec4 vInfo; flat varying vec4 vPaint, vNeon; flat varying vec2 vLife; flat varying float vTurn; flat varying vec3 vBeam;
      float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float band( float v, float a, float b, float soft ) { return smoothstep( a - soft, a + soft, v ) * ( 1.0 - smoothstep( b - soft, b + soft, v ) ); }
      /** a thin line at 0, as wide as it is and never thinner than a pixel, but paler */
      float line( float v, float wide ) { float w = fwidth( v ) + 1e-5, s = max( wide, w ); return ( 1.0 - smoothstep( s * 0.6, s * 1.4, abs( v ) ) ) * min( 1.0, wide / w ); }
      vec3 around( vec3 r, float high ) {
        vec3 c = mix( uHaze * 1.7, vec3( 0.035, 0.045, 0.13 ), smoothstep( 0.0, 0.7, r.y ) );
        #ifdef DETAIL
        // fronts some sixteen metres away: windows, and a row of signs over the shops
        float h = r.y / max( 0.2, length( r.xz ) ) * 16.0 + high, a = atan( r.x, r.z ) * 6.0 + ( vAt.x + vAt.z ) * 0.16;
        vec2 g = vec2( a, h / 3.1 ), id = floor( g ), f = fract( g ), w = fwidth( g ) + 0.06; float fine = 1.0 - smoothstep( 0.25, 0.8, max( w.x, w.y ) );
        float n = hash( id ), lit = step( 0.55, n ) * band( f.x, 0.16, 0.8, w.x ) * band( f.y, 0.2, 0.78, w.y ) * band( h, 6.0, 21.0, 1.0 );
        c += mix( 0.12, lit, fine ) * mix( vec3( 1.0, 0.62, 0.3 ), vec3( 0.35, 0.75, 1.0 ), step( 0.84, n ) ) * 0.85 * ( 1.0 - smoothstep( 16.0, 30.0, h ) );
        float s = a * 0.42, k = hash( vec2( floor( s ), 7.0 ) ); vec3 hue = k < 0.35 ? vec3( 1.0, 0.05, 0.42 ) : k < 0.7 ? vec3( 0.03, 0.72, 1.0 ) : vec3( 1.0, 0.42, 0.06 );
        c += hue * band( fract( s ), 0.14, 0.7, 0.05 + fwidth( s ) ) * band( h, 4.2, 5.6, 0.35 ) * step( 0.25, hash( vec2( floor( s ), 3.0 ) ) ) * 2.2;
        #endif
        // below the horizon it is the wet road
        vec3 road = glowAt( vAt.xz + r.xz * min( 24.0, high / max( 0.05, - r.y ) ) ) * 0.7 + vNeon.rgb * 0.16;
        return mix( c, road, ( 1.0 - smoothstep( -0.12, 0.0, r.y ) ) );
      }
      vec3 city( vec3 r, float lod, float high ) {
        #ifdef DETAIL
        vec4 c = cityIn( vTo + cameraPosition, r, lod ); if ( c.a > 0.5 ) return c.rgb * 1.25 + vNeon.rgb * 0.22 * ( 1.0 - smoothstep( -0.7, 0.0, r.y ) );
        #endif
        return around( r, high );
      }
      /** the normal where a surface rises by h metres */
      vec3 bent( vec3 n, float h ) { vec3 a = dFdx( vTo ), b = dFdy( vTo ), x = cross( b, n ), y = cross( n, a ); float d = dot( a, x ); return normalize( abs( d ) * n - sign( d ) * ( dFdx( h ) * x + dFdy( h ) * y ) ); }
      void main() {
        // seen through a fine grid it comes and goes without being see-through
        float there = vLife.x * ( 1.0 - uCalm ); if ( there < 0.995 && there < fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) + 0.004 ) discard;
        float part = floor( vInfo.x + 0.5 ), far = length( vTo ), brake = vNeon.w, u = vInfo.z, v = vInfo.w, high = ( vPaint.w > ${WET} ? 0.2 : 3.7 ) + vPos.y;
        vec3 n = normalize( vN ), e = - vTo / far, neon = vNeon.rgb, glow = glowAt( vAt.xz ), r = reflect( - e, n );
        float ndv = max( 0.0, dot( n, e ) ), rim = pow( max( 0.0, 1.0 - ndv ), 5.0 ); vec3 dull = dusk( n, glow, high * 0.7, 1.0 ), c, light = vec3( 0.0 ); float skin = 0.0, pane0 = 0.0; vec4 worn = vec4( 0.0 );
        // what glows below throws some of its light up the sides
        dull += neon * 0.5 * exp( - max( 0.0, vPos.y - 0.1 ) * 5.0 ) * ( 0.6 - 0.4 * n.y );
        if ( part == PAINT ) {
          // darker below, where the road has left its mark
          vec3 paint = vPaint.rgb * mix( 0.32, 1.0, smoothstep( 0.24, 0.5, vPos.y ) ); float seam = 0.0;
          #ifdef DETAIL
          if ( abs( n.y ) < 0.75 && vPaint.w < 5.5 ) { float z = vPos.z; seam = max( line( z - 0.62, 0.012 ), max( line( z + 0.42, 0.012 ), line( z + 1.32, 0.012 ) ) ); seam = max( seam, band( z, -0.2, 0.0, 0.01 ) * line( vPos.y - 0.62, 0.02 ) ); }
          if ( vPaint.w > 5.5 ) seam = max( line( fract( vPos.z / 1.9 ) - 0.5, 0.006 ), line( vPos.y - 0.93, 0.02 ) );
          #endif
          float edge = 0.045 + 0.95 * rim; vec3 m = city( r, 1.1, high );
          skin = 1.0; float moon = pow( max( 0.0, dot( r, vec3( -0.465, 0.788, 0.404 ) ) ), 160.0 );
          c = dull * paint * ( 1.0 - 0.75 * seam ) + m * ( edge + 0.09 ) * ( 1.0 - 0.6 * seam ) + vec3( 0.5, 0.62, 1.0 ) * moon * 0.9;
        } else if ( part == SKIN ) {
          // half see-through on the sheet is paint, which every car has in a colour of its own
          vec4 t = texture2D( uBody, vInfo.zw ); float m = clamp( ( 1.0 - t.a ) * 2.0, 0.0, 1.0 ), most = max( t.r, max( t.g, t.b ) ), low = smoothstep( 0.1, 0.55, vPos.y );
          // white tin turns into dark metal: the light is to come from the neon
          vec3 base = t.rgb * mix( vec3( 0.2, 0.22, 0.28 ), vPaint.rgb, m ) * mix( 0.35, 1.0, low ); float pane = ( 1.0 - m ) * ( 1.0 - smoothstep( 0.03, 0.12, most ) ) * smoothstep( 0.5, 0.8, vPos.y ), shine = max( m, pane ); skin = 1.0; pane0 = pane;
          vec3 coat = n;
          #ifdef DETAIL
          // drops stand on the coat, joints lie in it, and no sheet of metal is quite even
          if ( far < 26.0 ) { worn = wear( vPos, 0.52 ); float close = 1.0 - smoothstep( 10.0, 26.0, far ); coat = bent( n, close * ( worn.z * 0.0035 - worn.w * 0.0025 * ( 1.0 - pane ) + ( wearNoise( flatOf( vPos ) * 9.0 ) - 0.5 ) * 0.0007 * m ) ); }
          #endif
          vec3 rc = reflect( - e, coat ); float edge0 = pow( max( 0.0, 1.0 - max( 0.0, dot( coat, e ) ) ), 5.0 ), moon = pow( max( 0.0, dot( rc, vec3( -0.465, 0.788, 0.404 ) ) ), 220.0 );
          vec3 clear = city( rc, 0.6, high ), soft = city( rc, 3.6, high ), tint = min( base * 3.4, vec3( 0.8 ) );
          // flakes of metal below the coat catch the light one by one
          float flake = 0.0; if ( far < 9.0 ) { vec2 q = flatOf( vPos ) * 420.0; flake = step( 0.93, hash( floor( q ) + floor( rc.xz * 5.0 ) ) ) * ( 1.0 - smoothstep( 0.3, 0.9, max( fwidth( q.x ), fwidth( q.y ) ) ) ); }
          vec3 painted = dull * min( base, vec3( 0.42 ) ) * 0.8 + soft * tint * ( 0.8 + 1.6 * flake ) + clear * ( 0.17 + 0.83 * edge0 );
          vec3 bright = dull * base * 0.6 + soft * t.rgb * 0.45 + clear * ( 0.12 + 0.7 * edge0 ), rubber = dull * base + soft * ( 0.03 + 0.25 * edge0 );
          vec3 window = vec3( 0.006, 0.008, 0.012 ) + clear * ( 0.26 + 0.74 * edge0 ) + mix( neon, vec3( 0.2, 0.7, 1.0 ), 0.6 ) * 0.05 * exp( - max( 0.0, vPos.y - 0.72 ) * 7.0 );
          c = mix( mix( mix( rubber, bright, smoothstep( 0.3, 0.6, most ) ), painted, m ), window, pane ) + vec3( 0.5, 0.62, 1.0 ) * moon * 1.6 * shine;
          // what is bright blue on a model are its lights
          light = t.rgb * 2.2 * ( 1.0 - m ) * smoothstep( 0.22, 0.45, t.b - t.r ) * smoothstep( 0.3, 0.6, t.b );
          // on the tram and the boats it is the windows, which are orange there
          if ( vPaint.w > ${WET} ) light = vec3( 1.0, 0.6, 0.27 ) * ( 0.35 + 0.9 * wearNoise( flatOf( vPos ) * vec2( 2.6, 4.0 ) + vLife.y * 9.0 ) ) * t.r * ( 1.0 - m ) * smoothstep( 0.55, 0.8, t.r - t.b );
          // the outline glows
          float edge = 1.0 - ndv; light += neon * edge * edge * edge * 0.2 * low;
          #ifdef DETAIL
          // Conductors over the metal: steps along the side, with a pulse that runs to the back. A comb of light wanders over it all now and then.
          float away = 1.0 - smoothstep( 14.0, 40.0, far ), z = vPos.z, along = z * 1.6 + vLife.y * 9.0, id = floor( along ), k = fract( along );
          float a = hash( vec2( id, 3.0 ) ), b = hash( vec2( id + 1.0, 3.0 ) ), h = mix( a, b, smoothstep( 0.7, 0.9, k ) ), up = abs( n.y ) < 0.6 ? vPos.y : abs( vPos.x ) + 0.35;
          float wire = max( line( fract( up * 1.7 - h * 0.5 ) - 0.5, 0.014 ), 0.0 ) * step( 0.3, hash( vec2( floor( up * 1.7 - h * 0.5 ), id + step( 0.8, k ) ) ) ), run = exp( - 7.0 * fract( z * 0.22 + uTime * 0.55 + vLife.y ) );
          vec2 g = vec2( z, up ) * 5.0; g.x += 0.5 * step( 0.5, fract( g.y * 0.5 ) ); vec2 f = abs( fract( g ) - 0.5 ); float comb = smoothstep( 0.4, 0.5, max( f.x, f.y ) ), wave = exp( - 9.0 * abs( fract( uTime * 0.17 + vLife.y ) * 16.0 - 8.0 - z ) );
          light += neon * ( 1.0 - pane ) * away * low * ( wire * ( 0.14 + 1.9 * run ) + comb * wave * 0.7 );
          #endif
        } else if ( part == LAMP ) {
          // ribs in the glass, and a hot spot where the lamp is
          vec2 q = abs( fract( vPos.xy * vec2( 22.0, 9.0 ) ) - 0.5 ) * 2.0; float fine = 1.0 - smoothstep( 6.0, 14.0, far ); c = city( r, 1.0, high ) * ( 0.1 + 0.9 * rim ); light = vBeam * mix( 3.0, 0.7 + 3.4 * ( 1.0 - q.x * q.x ) * ( 1.0 - 0.6 * q.y * q.y ), fine );
        }
        else if ( part == REAR ) {
          c = vec3( 0.0 ); light = vec3( 1.0, 0.016, 0.03 ) * ( 1.6 + 3.0 * brake );
          light = mix( light, vec3( 1.0, 0.36, 0.02 ) * 2.6 * smoothstep( 0.3, 0.7, 0.5 + 0.5 * sin( uTime * 8.2 ) ), step( 0.5, - vPos.x * vTurn * 3.0 ) );
        } else if ( part == GLASS ) {
          vec3 m = city( r, 1.6, high ); c = dull * 0.012 + m * ( 0.1 + 0.9 * rim );
          // light of the instruments along the lower edge
          light = mix( neon, vec3( 0.2, 0.7, 1.0 ), 0.5 ) * 0.1 * exp( - max( 0.0, vPos.y - ( vPaint.w == 6.0 ? 1.0 : 0.74 ) ) * 9.0 );
        } else if ( part == FRONT || part == TAIL ) {
          float a = abs( u ), soft = fwidth( u ) + 0.01, up = fwidth( v ) + 0.02; c = dull * 0.03 + city( r, 1.6, high ) * ( 0.04 + 0.5 * rim );
          if ( part == FRONT ) {
            c *= 0.55 + 0.45 * step( 0.5, fract( v * 7.0 ) );
            light = vBeam * ( 3.2 * band( a, 0.56, 0.93, soft ) * band( v, 0.42, 0.74, up ) + 1.5 * band( a, -1.0, 0.95, soft ) * band( v, 0.8, 0.92, up ) );
          } else {
            float ends = band( a, 0.62, 0.95, soft ) * band( v, 0.36, 0.82, up ), bar = band( a, -1.0, 0.95, soft ) * band( v, 0.62, 0.78, up );
            light = vec3( 1.0, 0.016, 0.03 ) * ( ends * ( 1.1 + 3.0 * brake ) + bar * ( 1.5 + 1.2 * brake ) );
          }
          // the side to which it is going to turn blinks slowly
          light = mix( light, vec3( 1.0, 0.36, 0.02 ) * 2.6 * smoothstep( 0.3, 0.7, 0.5 + 0.5 * sin( uTime * 8.2 ) ), step( 0.5, - u * vTurn * 1.7 ) * band( a, 0.62, 0.95, soft ) * band( v, 0.36, 0.82, up ) );
          vec2 q = vec2( ( vPos.x * ( part == TAIL ? -1.0 : 1.0 ) + 0.24 ) / 0.48, ( v - 0.1 ) / 0.26 );
          if ( q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ) { c = texture2D( uSheet, uCell[ ${CELL.plate} ].xy + q * uCell[ ${CELL.plate} ].zw ).rgb * ( dull * 0.6 + 0.12 ); light = vec3( 0.0 ); }
        } else if ( part == SILL ) {
          c = dull * 0.02 + city( r, 1.6, high ) * ( 0.03 + 0.5 * rim ); float w = fwidth( v ) + 0.04;
          light = neon * 2.7 * band( v, 0.36, 0.66, w ) * smoothstep( 0.0, 0.3, 1.0 - abs( vPos.z ) / ( vPaint.w == 6.0 ? 5.6 : vPaint.w == 4.0 ? 3.1 : 2.25 ) );
        } else if ( part == UNDER ) {
          vec2 q = vPos.xz, id = floor( q * vec2( 2.6, 1.55 ) + vec2( 0.5, 0.0 ) ); float x = abs( q.x );
          float seam = max( line( fract( q.x * 2.6 + 0.5 ) - 0.5, 0.03 ), line( fract( q.y * 1.55 ) - 0.5, 0.02 ) ), tube = exp( - abs( x - 0.36 ) * 11.0 );
          c = dull * vec3( 0.075, 0.08, 0.1 ) * ( 0.55 + 0.6 * hash( id ) ) * ( 1.0 - 0.7 * seam ) + city( r, 1.6, high ) * ( 0.05 + 0.4 * rim );
          c += neon * ( 0.4 * tube + 0.05 ) * ( 1.0 - 0.6 * seam );
          // a small lamp in some of the plates
          c += vec3( 1.0, 0.3, 0.05 ) * step( 0.86, hash( id + 3.0 ) ) * ( 1.0 - smoothstep( 0.05, 0.09, length( ( fract( q * vec2( 2.6, 1.55 ) + vec2( 0.5, 0.0 ) ) - 0.5 ) * vec2( 0.6, 1.0 ) ) ) );
        } else if ( part == JET ) {
          float d = length( vInfo.zw ), a = atan( vInfo.w, vInfo.z ); // a turbine: bent blades of metal that turn, light from behind between them, a ring of light around it and a hub
          float s = fwidth( d ) * 2.0 + 0.02, blade = 0.5 + 0.5 * sin( a * 9.0 + d * 5.0 - uTime * 5.0 ), gap = smoothstep( 0.62, 0.95, blade ) * band( d, 0.3, 0.8, s ), ring = band( d, 0.84, 0.95, s ), hub = 1.0 - smoothstep( 0.24, 0.24 + s, d );
          vec3 metal = dull * 0.16 + city( normalize( r + vec3( 0.0, ( blade - 0.5 ) * 0.9, 0.0 ) ), 2.6, high ) * ( 0.2 + 0.5 * rim ); c = metal * ( 0.35 + 0.65 * max( blade * step( d, 0.82 ), hub ) );
          light = neon * ( 2.6 * ring + 1.1 * gap + 0.9 * band( d, 0.1, 0.16, s ) + 0.1 );
        } else if ( part == WINDOW ) {
          // people who have been waiting for their stop for some years
          float z = vPos.z + ( abs( e.x ) > 0.15 ? e.z / e.x * sign( vPos.x ) * -0.35 : 0.0 ), upper = step( 2.12, vPos.y ) * step( vPaint.w, ${WET} ), cell = z / 1.28, k = floor( cell ), f = ( fract( cell ) - 0.5 ) * 1.28, n0 = hash( vec2( k, upper + floor( vLife.y * 40.0 ) ) ), n1 = hash( vec2( k + 40.0, upper + floor( vLife.y * 40.0 ) ) );
          float w = fwidth( vPos.z ) + 0.01, head = 1.0 - smoothstep( 0.115, 0.14, length( vec2( f - ( n0 - 0.5 ) * 0.4, ( v - ( upper > 0.5 ? 0.4 : 0.5 ) ) * 1.0 ) * vec2( 1.0, 1.15 ) ) ), body = band( f - ( n0 - 0.5 ) * 0.4, -0.22, 0.22, 0.03 ) * ( 1.0 - smoothstep( upper > 0.5 ? 0.22 : 0.33, upper > 0.5 ? 0.3 : 0.4, v ) );
          float who = max( head, body ) * step( 0.42, n1 ), seat = ( 1.0 - smoothstep( 0.2, 0.24, v ) ) * 0.7;
          vec3 inside = mix( vec3( 1.0, 0.66, 0.34 ), mix( vec3( 1.0, 0.35, 0.6 ), vec3( 0.4, 0.8, 1.0 ), step( 0.5, vLife.y ) ), upper * 0.75 ) * ( 0.35 + 0.75 * v * v + 1.3 * band( v, 0.84, 0.91, 0.03 ) );
          light = inside * ( 1.0 - 0.93 * max( who, seat ) ) * 0.85;
          float frame = max( line( fract( vPos.z / 1.28 ) - 0.5, 0.045 ), 1.0 - band( v, 0.05, 0.95, 0.02 + fwidth( v ) ) ); light *= 1.0 - frame;
          c = dull * 0.02 + city( r, 1.6, high ) * ( 0.05 + 0.8 * rim );
        } else if ( part == FLAG ) c = vec3( 0.0 );
        else if ( part == BEACON ) { float p = 0.5 + 0.5 * sin( uTime * 3.6 + step( 0.0, vPos.x ) * 3.1416 + vLife.y * 6.0 ); c = dull * 0.2; light = ( vPaint.w > ${WET} ? neon : vec3( 1.0, 0.4, 0.02 ) ) * ( 0.3 + 2.8 * p * p * p ) * ( 0.6 + 0.4 * ndv ); }
        else if ( part == TUBE ) { c = vec3( 0.0 ); light = neon * ( 2.4 + 0.7 * sin( vPos.z * 2.2 + uTime * 5.0 ) ); }
        else c = dull * ( part == TAXI ? vPaint.rgb : vec3( 0.035, 0.037, 0.05 ) ) + city( r, 1.6, high ) * ( 0.05 + 0.4 * rim );
        #ifdef DETAIL
        if ( skin > 0.5 && far < 26.0 ) {
          // mud, scratches, drops and joints; the glass only gets the drops
          float near = 1.0 - smoothstep( 10.0, 26.0, far ), tin = 1.0 - pane0; vec4 w = part == SKIN ? worn : wear( vPos, 0.52 );
          c *= 1.0 - near * tin * 0.55 * w.w; c = mix( c, dull * vec3( 0.13, 0.115, 0.1 ), w.x * near * tin ); c += ( glow * 0.5 + 0.18 ) * near * ( w.y * 0.16 * tin + w.z * 0.16 );
          // a sticker on the side or at the back, another one on every car, and some have none
          if ( vPaint.w < ${WET} && tin > 0.5 ) {
            vec3 ln = normalize( cross( dFdx( vPos ), dFdy( vPos ) ) ); float pick = hash( vec2( floor( vLife.y * 97.0 ), 5.0 ) ); vec2 q = vec2( -1.0 );
            bool side = ( vPaint.w > 0.5 && vPaint.w < 4.5 ) || abs( vPaint.w - 7.0 ) < 0.5; // the others have something written there
            if ( side && abs( ln.x ) > 0.6 ) q = vec2( - sign( vPos.x ) * ( vPos.z + 0.75 ) / 1.05, ( vPos.y - 0.86 ) / 0.27 ) + vec2( 0.5 ); else if ( abs( ln.z ) > 0.6 && vPos.z < 0.0 && vPaint.w < 7.5 ) q = vec2( - vPos.x / 0.8, ( vPos.y - 0.95 ) / 0.21 ) + 0.5;
            if ( pick < 0.78 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 ) { int k = pick < 0.26 ? ${CELL.duty} : pick < 0.52 ? ${CELL.taxed} : ${CELL.rule}; vec4 t = texture2D( uSheet, uCell[ k ].xy + q * uCell[ k ].zw ); float old = smoothstep( 0.3, 0.42, wearNoise( ( vPos.zy + vPos.x ) * 14.0 + pick * 90.0 ) + 0.24 ); c = mix( c, t.rgb * ( dull * 0.5 + 0.04 ), t.a * old ); light *= 1.0 - 0.9 * t.a * old; }
          }
        }
        #endif
        if ( vInfo.y > 0.5 && u > 0.0 && u < 1.0 && v > 0.0 && v < 1.0 ) {
          int k = int( vInfo.y + 0.5 ); vec4 t = texture2D( uSheet, uCell[ k ].xy + vec2( u, v ) * uCell[ k ].zw );
          // the dark letters on the door of a taxi are only paint
          float shine = k == ${CELL.detour} ? 0.0 : uPower[ k ]; vec3 ink = t.rgb / max( t.a, 0.01 );
          #ifdef DETAIL
          if ( k == ${CELL.line} ) shine *= 0.7 + 0.6 * band( fract( v * 15.0 ), 0.2, 0.8, 0.2 ) * ( 1.0 - smoothstep( 0.02, 0.06, fwidth( v ) ) );
          #endif
          c = mix( c, ink * dull * 0.6, t.a ); light = mix( light, ink * shine, t.a );
        }
        c += light;
        gl_FragColor = vec4( mix( uHaze, c, exp( - far * far * fogDensity * fogDensity ) ), 1.0 );
      }`,
  });
}

/** Everything of a car that is only light: lamps, streaks behind, glow below, and the beams in front, which come last so that they can be left out. One flat picture each; `position` says where in it, and which one. */
const PIECES = 8, BEAMS = 2;
export function sprites(): BufferGeometry {
  const g = new BufferGeometry(), pos: number[] = [], index: number[] = [];
  for (let k = 0; k < PIECES; k++) { pos.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); index.push(...[0, 1, 2, 0, 2, 3].map((i) => i + k * 4)); }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(index);
  return g;
}
export const spriteIndices = (beams: boolean): number => (beams ? PIECES : PIECES - BEAMS) * 6;

export function lightLook({ uniforms: { uTime, uCalm } }: Shared): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...fog(), uTime, uCalm, uFront: { value: LAMPS.map(([z, y, x]) => new Vector3(x, y, z)) }, uTail: { value: LAMPS.map(([, , , z, y, x]) => new Vector3(x, y, z)) } }, fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`
      ${CAR_GLSL} uniform float uTime, uCalm, fogDensity; uniform vec3 uFront[ ${LAMPS.length} ], uTail[ ${LAMPS.length} ];
      varying vec2 vUv; varying vec3 vC; flat varying int vKind;
      void main() {
        int part = int( position.z + 0.5 ), kind = int( iPaint.w + 0.5 ); mat3 m = lying(); vec3 ahead = m[ 2 ], up = m[ 1 ], at, side; float x = part % 2 == 0 ? 1.0 : -1.0, s = kind == ${KIND.bus} ? 1.35 : 1.0;
        vUv = position.xy; vC = vec3( 0.0 ); vKind = part < 2 ? 0 : part < 4 ? 1 : part < 6 ? 2 : 3;
        vec3 base = ( modelMatrix * vec4( iAt.xyz, 1.0 ) ).xyz; vec4 p;
        if ( part < 2 ) {
          vec3 l = uFront[ kind ]; at = base + m * vec3( l.x * x, l.y, l.z + 0.05 ); vec3 to = cameraPosition - at; float far = length( to ), look = dot( ahead, to ) / far, size = ( 0.55 + 0.9 * smoothstep( 0.55, 1.0, look ) ) * s, least = max( size, far * 0.006 );
          vC = beamHue() * 0.72 * mix( 0.3, 1.0, smoothstep( 3.0, 16.0, far ) ) * ( 0.05 + 0.85 * smoothstep( 0.0, 1.0, look ) ) * step( 0.0, look ) * mix( 1.0, size / least, 0.7 );
          p = viewMatrix * vec4( at, 1.0 ); p.xy += position.xy * least; p.z += 0.25;
        } else if ( part < 4 ) {
          // the lamp and what it leaves behind in the wet air
          vec3 l = uTail[ kind ]; at = base + m * vec3( l.x * x, l.y, l.z - 0.03 ); vec3 to = cameraPosition - at; float far = length( to ), look = dot( ahead, to ) / far, along = 0.5 - 0.5 * position.x, trail = 2.4 + iTilt.w, wide = max( 0.17 * s, far * 0.0035 );
          side = normalize( cross( ahead, to ) + vec3( 0.0, 1e-4, 0.0 ) );
          vC = vec3( 1.25, 0.03, 0.06 ) * ( 0.5 + 0.9 * brakes() ) * ( 1.0 - smoothstep( -0.5, 0.35, look ) ) * mix( 1.0, 0.17 * s / wide, 0.7 );
          p = viewMatrix * vec4( at + side * position.y * wide - ahead * ( along * trail - 0.2 ), 1.0 ); vUv.x = along; p.z += 0.12;
        } else if ( part == 4 ) {
          // glow between the car and the road
          at = base + up * -0.12; vec3 to = cameraPosition - at; vC = iNeon.rgb * 0.2 * s;
          p = viewMatrix * vec4( at, 1.0 ); p.xy += position.xy * vec2( kind == ${KIND.bus} ? 4.6 : 2.7, 1.5 ); p.z += 0.4;
        } else if ( part == 5 ) {
          // the sign of a taxi, the lamps of the patrol
          bool wet = kind == ${RIDE.police}, broom = kind == ${KIND.sweeper}, guard = wet || broom || kind == ${KIND.patrol}; float l = guard ? 0.5 + 0.5 * sin( uTime * 3.6 + iTilt.w * 6.0 ) : 0.0; at = base + m * ( guard ? vec3( ( broom ? 0.45 : 0.36 ) * sign( l - 0.5 ) * -1.0, wet ? 2.95 : broom ? 2.27 : 1.52, broom ? 1.2 : 0.0 ) : vec3( 0.0, 2.0, 1.85 ) );
          vC = guard ? ( wet ? iNeon.rgb : vec3( 1.0, 0.36, 0.02 ) ) * pow( abs( l * 2.0 - 1.0 ), 3.0 ) * 0.8 : vec3( 1.0, 0.6, 0.1 ) * 0.22;
          if ( kind != ${KIND.taxi} && ! guard ) vC = vec3( 0.0 );
          p = viewMatrix * vec4( at, 1.0 ); p.xy += position.xy * ( guard ? 1.6 : 0.95 ); p.z += 0.3;
        } else {
          vec3 l = uFront[ kind ]; at = base + m * vec3( l.x * x, l.y, l.z ); vec3 way = normalize( ahead - up * 0.17 + m[ 0 ] * x * 0.03 ), to = cameraPosition - at; float along = 0.5 + 0.5 * position.x, wide = 0.1 + 1.15 * along;
          side = normalize( cross( way, cameraPosition - at - way * 3.0 ) + vec3( 0.0, 1e-4, 0.0 ) ); float look = abs( dot( way, normalize( cameraPosition - at - way * 3.0 ) ) );
          vC = beamHue() * 0.24 * ( 1.0 - smoothstep( 0.72, 0.97, look ) ); vUv.x = along; p = viewMatrix * vec4( at + way * along * 8.5 + side * position.y * wide, 1.0 );
        }
        float d = length( p.xyz ); vC *= iTilt.z * ( 1.0 - uCalm ) * exp( - d * d * fogDensity * fogDensity * 0.7 ) * smoothstep( 0.6, 4.0, d );
        gl_Position = dot( vC, vec3( 1.0 ) ) < 0.002 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec3 vC; flat varying int vKind;
      void main() {
        float d = length( vUv ), a;
        if ( vKind == 0 ) a = pow( max( 0.0, 1.0 - d ), 3.0 ) + 0.35 * exp( - vUv.y * vUv.y * 260.0 ) * pow( max( 0.0, 1.0 - abs( vUv.x ) ), 2.0 );
        else if ( vKind == 1 ) a = exp( - vUv.y * vUv.y * 5.0 ) * ( 1.0 - vUv.y * vUv.y ) * pow( max( 0.0, 1.0 - vUv.x ), 2.5 ) * smoothstep( 0.0, 0.08, vUv.x );
        else if ( vKind == 2 ) a = pow( max( 0.0, 1.0 - d ), 2.0 );
        else { float w = 1.0 - vUv.y * vUv.y; a = w * w * ( 1.0 - vUv.x ) * ( 1.0 - vUv.x ) * smoothstep( 0.0, 0.04, vUv.x ) * ( 1.6 - vUv.x ); }
        gl_FragColor = vec4( vC * a, 1.0 );
      }`,
  });
}

/** A mat of light on the road below a car: x from side to side and z from back to front, both from -1 to 1. */
export function mat(): BufferGeometry {
  const g = new BufferGeometry(), pos: number[] = [], index: number[] = [], X = 4, Z = 12;
  for (let j = 0; j <= Z; j++) for (let i = 0; i <= X; i++) pos.push((i / X) * 2 - 1, 0, (j / Z) * 2 - 1);
  for (let j = 0; j < Z; j++) for (let i = 0; i < X; i++) { const k = j * (X + 1) + i; index.push(k, k + X + 1, k + 1, k + 1, k + X + 1, k + X + 2); }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setIndex(index);
  return g;
}
export function matLook({ uniforms: { uCalm } }: Shared, relief: Relief): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...fog(), uCalm, uRelief: { value: relief.texture }, uLong: { value: LAMPS.map((l) => l[0]) } }, fog: true, transparent: true, depthWrite: false, /* light is added, and the shadow takes away */ blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: /* glsl */`
      ${CAR_GLSL} ${RELIEF_GLSL} uniform float uLong[ ${LAMPS.length} ], uCalm, fogDensity; varying vec2 vP, vW; varying float vL; flat varying vec4 vNeon; flat varying vec3 vBeam; varying float vPower, vDark; flat varying float vHigh0;
      void main() {
        vBeam = beamHue(); vL = uLong[ int( iPaint.w + 0.5 ) ]; vP = vec2( position.x * 3.4, mix( - vL - 3.5, vL + 11.0, position.z * 0.5 + 0.5 ) );
        float c = cos( iAt.w ), s = sin( iAt.w ); vec2 w = iAt.xz + vec2( vP.x * c + vP.y * s, vP.y * c - vP.x * s ); vW = w; vNeon = vec4( iNeon.rgb, brakes() );
        float road = reliefAt( w ); vHigh0 = max( 0.0, iAt.y - reliefAt( iAt.xz ) ); vDark = iTilt.z * exp( - vHigh0 * 0.75 ) * 0.8; vec4 p = viewMatrix * modelMatrix * vec4( w.x, road + 0.035, w.y, 1.0 ); float d = length( p.xyz );
        vPower = iTilt.z * ( 1.0 - uCalm ) * exp( - d * d * fogDensity * fogDensity ); vDark *= exp( - d * d * fogDensity * fogDensity ); gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP, vW; varying float vL; flat varying vec4 vNeon; flat varying vec3 vBeam; varying float vPower, vDark; flat varying float vHigh0;
      float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
      void main() {
        vec2 q = max( abs( vP ) - vec2( 0.55, vL - 1.2 ), 0.0 ); float edge = 1.0 - smoothstep( 0.8, 1.0, abs( vP.x ) / 3.4 );
        vec3 c = vNeon.rgb * 0.62 * exp( - dot( q, q ) * 0.62 );
        float z = vP.y - vL - 0.6;
        if ( z > 0.0 ) { float w = 0.5 + z * 0.17, a = ( vP.x - 0.7 - z * 0.04 ) / w, b = ( vP.x + 0.7 + z * 0.04 ) / w; c += vBeam * 0.34 * ( exp( - a * a ) + exp( - b * b ) ) * smoothstep( 0.0, 3.0, z ) * ( 1.0 - smoothstep( 4.0, 10.2, z ) ); }
        float t = - vP.y - vL; c += vec3( 1.0, 0.02, 0.04 ) * ( 0.12 + 0.4 * vNeon.w ) * exp( - vP.x * vP.x * 0.8 - ( t - 0.8 ) * ( t - 0.8 ) * 0.5 );
        // wet places throw back more of it than dry ones
        float wet = noise( vW * 0.5 ) * 0.7 + noise( vW * vec2( 1.7, 1.9 ) ) * 0.3;
        // the car keeps the sky and the lamps away from the road: dark and sharp below one that stands, faint below one that flies
        vec2 s = max( abs( vP ) - vec2( 0.62, vL - 0.45 ), 0.0 ) / ( 0.34 + vHigh0 * 0.5 );
        gl_FragColor = vec4( c * edge * vPower * ( 0.7 + 0.6 * smoothstep( 0.25, 0.8, wet ) ), vDark * exp( - dot( s, s ) ) * edge );
      }`,
  });
}
