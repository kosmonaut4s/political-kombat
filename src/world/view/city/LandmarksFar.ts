import { type BufferGeometry, CustomBlending, Matrix4, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { COLUMN as STAR, FRENCH, GERMAN, HALL, type Place } from '../../city/places';
import { goddess, HIGH } from './LandmarksColumn';
import { type ColumnShow, FAR_GLSL } from './LandmarksColumnLook';
import { cathedral } from './LandmarksDom';
import { Shape } from './LandmarksShape';
import { uVeil, VEIL_GLSL } from './LifeField';
import { type Shared, TONE_GLSL, uTone } from './shared';

/** Where they stand in the world: the television tower, the Victory Column, the dome of the cathedral, and the towers of the two churches on Gendarmenmarkt. The houses below the domes are in the data. */
export const DOM = [1507, 23];
const TOWER = [2081, -156], COLUMN = [STAR.x, STAR.z];
/** The corners of the cathedral, in metres from the middle of its dome: two towers at the front towards the garden, two at the river. */
export const TOWERS = [[-36.5, -18], [-1.5, 38.5], [13.6, -39], [37, 14]] as const;
const m = new Matrix4(), t = new Matrix4();
type Row = readonly [number, number];
const ball = (r: number, y: number, n: number): Row[] => Array.from({ length: n + 1 }, (_, j) => { const w = (j / n - 0.5) * Math.PI; return [Math.cos(w) * r, y + Math.sin(w) * r]; });

/** All that is seen above the roofs from far away, in the coordinates of the world. A light is a corner without a size: the shader draws it as a spot that faces the eye. */
export function far(fine: boolean): BufferGeometry {
  const s = new Shape(), seg = fine ? 24 : 12;
  const light = (x: number, y: number, z: number, size: number, power: number, hue: 'gold' | 'white' | 'relief') => { const from = s.count; s.as(hue, 1, size, power).quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]); s.spot(from, x, y, z); };
  { // 368 m: shaft, ball with its bands of windows, and the antenna in red and white
    const [x, z] = TOWER;
    const round = fine ? 48 : 16, ring = (r: number, y: number, thick: number, lean = 0, turn = 0) => {
      // a thin hoop of light that leans over
      const c = Math.cos(lean), n = Math.sin(lean), from = s.count; s.as('line', 0, 1, 1.3).lathe([[r, -thick], [r + thick, 0], [r, thick], [r - thick, 0], [r, -thick]], fine ? 72 : 32);
      s.move(from, m.set(1, 0, 0, 0, 0, c, -n, 0, 0, n, c, 0, 0, 0, 0, 1).premultiply(t.makeRotationY(turn)).premultiply(t.makeTranslation(x, y, z)));
    };
    s.as('stone').lathe([[16, 0], [13.2, 4], [11.5, 9], [10, 18], [8.6, 30], [7.8, 52], [7.2, 80], [6.5, 112], [6, 140], [5.6, 170], [5.2, 199]], round, x, z);
    // the shaft opens into the ball, and the steps above it carry the aerials
    s.as('white').lathe([[5.3, 196], [6.6, 199], [6.6, 200.2], [8.4, 202.4]], round, x, z);
    s.as('roof').lathe(ball(16, 216, fine ? 32 : 10), round, x, z);
    s.as('lamp', 0, 1, 1.5).lathe([[16.25, 211.6], [16.5, 214.6]], round, x, z).lathe([[16.5, 216.4], [16.2, 219.2]], round, x, z);
    s.as('white'); for (const [r, y] of [[16.1, 211.2], [16.6, 215.1], [16.1, 219.6]]) s.lathe([[r - 0.6, y - 0.4], [r + 0.4, y - 0.3], [r + 0.4, y + 0.3], [r - 0.6, y + 0.4]], round, x, z);
    s.as('line', 0, 1, 1.6).lathe([[17.05, 214.9], [17.05, 215.3]], round, x, z).lathe([[13.1, 206.1], [13.7, 206.8]], round, x, z).lathe([[13.4, 225.3], [12.8, 226]], round, x, z);
    s.as('white').lathe([[7.4, 230], [7.4, 232.6], [6.2, 232.6], [6.2, 237.4], [7.2, 237.4], [7.2, 238.2], [5, 238.2], [5, 243.6], [6, 243.6], [6, 244.3], [4, 244.3], [3.9, 250], [4.6, 250], [4.6, 250.7], [2.7, 250.7]], round, x, z);
    s.as('line', 0, 1, 1.2).lathe([[7.45, 231.6], [7.45, 232]], round, x, z).lathe([[7.25, 237.6], [7.25, 237.95]], round, x, z).lathe([[6.05, 243.75], [6.05, 244.1]], round, x, z);
    const poles = fine ? 12 : 6; s.as('white'); for (let i = 0; i < poles; i++) { const w = (i / poles) * Math.PI * 2, a = Math.cos(w), b = Math.sin(w); s.lathe([[0.16, 232.6], [0.12, 236.8]], 4, x + a * 7, z + b * 7).lathe([[0.7, 239.6], [0.7, 242.2]], 6, x + a * 5.7, z + b * 5.7); }
    s.as('relief').lathe([[2.7, 250], [2.5, 290], [1.7, 292], [1.4, 330], [0.8, 332], [0.5, 368]], 12, x, z);
    s.as('white'); for (const [r, y] of [[3.6, 270], [3.6, 290.5], [2.7, 311], [2.5, 330.5], [1.7, 349]]) s.lathe([[0.4, y - 0.6], [r, y], [r, y + 0.5], [0.4, y + 0.5]], 12, x, z);
    ring(21.5, 216, 0.16, 0.42, 0.6); ring(24, 216, 0.12, -0.34, 2.1); ring(9.4, 262, 0.1, 0.12);
    light(x, 216, z, 95, 0.3, 'white'); light(x, 369, z, 15, 1.7, 'relief'); light(x, 332, z, 10, 1.2, 'relief'); light(x, 291, z, 10, 1.2, 'relief'); light(x, 250, z, 10, 1.2, 'relief');
  }
  { // 67 m: base, round hall, the four drums and Victoria in gold. When its piece of the city is there, the model in LandmarksColumn.ts takes its place
    const [x, z] = COLUMN, from = s.count, round = fine ? 40 : 12, { drum, each, r, less, crown, deck, feet, scale } = HIGH;
    s.as('stone').slab(11.3, 11.3, 0, 2.2).slab(12.6, 7.6, 0, 9.2).slab(7.6, 12.6, 0, 9.2).slab(10.6, 10.6, 2.2, 9.2).slab(13.1, 8, 8.9, 9.9).slab(8, 13.1, 8.9, 9.9).slab(11.4, 11.4, 8.9, 9.8).lathe([[8, 9.9], [7.9, 11.3], [4.7, 11.3]], round);
    s.as('lamp').lathe([[4.7, 11.3], [4.7, 17.9]], round).as('stone'); if (fine) for (let i = 0; i < 16; i++) s.lathe([[0.5, 11.3], [0.42, 17.9]], 4, Math.cos((i / 8) * Math.PI) * 7, Math.sin((i / 8) * Math.PI) * 7);
    s.lathe([[4.7, 17.9], [7.75, 17.9], [7.8, 19.2], [8.2, 19.5], [8.2, 20], [4.1, 20.3], [4.05, 21], [3.6, 21.9], [3.75, 22.5], [3.3, drum]], round);
    for (let k = 0; k < 4; k++) { const a = r - k * less, y = drum + (k + 1) * each; s.as('stone').lathe([[a, y - each], [a - 0.07, y - 0.56], [a + 0.14, y - 0.45], [a + 0.14, y - 0.05], [a - 0.13, y]], round).as('line').lathe([[a + 0.17, y - 0.36], [a + 0.17, y - 0.2]], round); }
    s.as('stone').lathe([[2.66, crown], [2.8, crown + 1.2], [3.5, crown + 2.4], [4.3, crown + 2.8], [4.3, deck], [2.4, deck], [2.1, deck + 0.5], [2.1, feet - 1], [2.3, feet - 0.9], [2.1, feet - 0.5], [0.4, feet]], round).as('gold').lathe([[4.22, deck], [4.22, deck + 1.1], [4.2, deck]], round);
    const body = s.count; goddess(s, false); s.move(body, m.makeRotationY(-Math.PI / 2).scale(new Vector3(scale, scale, scale)).premultiply(t.makeTranslation(0, feet, 0))); s.move(from, m.makeRotationY(STAR.turn).premultiply(t.makeTranslation(x, 0, z)));
    light(x, 26, z, 30, 0.12, 'gold'); light(x, 64, z, 26, 0.3, 'gold');
  }
  { // 98 m: the great dome with its lantern and cross, and the four towers around it. The church does not stand along the axes of the world, so the towers have their own places on its corners
    const [x, z] = DOM, curve = (r: number, high: number, w: number): Row => [r * Math.cos(w), high * Math.sin(w)], dome = (r: number, y: number, high: number, a: number, b: number, n: number) => {
      const foot = 40.5, tall = y - foot;
      s.as('stone').lathe([[r * 1.06, foot], [r * 1.06, foot + tall * 0.16], [r * 0.95, foot + tall * 0.18], [r * 0.95, y - 1.4], [r * 1.05, y - 1.3], [r * 1.12, y - 0.7], [r * 1.12, y], [r, y]], seg, a, b);
      for (let i = 0; i < n; i++) {
        const w = ((i + 0.5) / n) * Math.PI * 2; s.as('stone').lathe([[r * 0.055, foot + tall * 0.18], [r * 0.045, y - 1.9], [r * 0.065, y - 1.3]], 6, a + Math.cos(w) * r * 1.02, b + Math.sin(w) * r * 1.02);
        // a window between two columns, and a rib above each of them
        const at = (k: number, h: number, q: number) => [a + Math.cos(k) * q, h, b + Math.sin(k) * q] as const, v = (i / n) * Math.PI * 2, d = 0.62 / n, lo = foot + tall * 0.34, hi = y - 3;
        s.as('lamp', 0, 1, 0.32).quad(at(v + d, lo, r * 0.965), at(v - d, lo, r * 0.965), at(v - d, hi, r * 0.965), at(v + d, hi, r * 0.965));
        s.as('gold'); const steps = fine ? 8 : 4, e = 0.02 * (16 / n); for (let j = 0; j < steps; j++) { const [p, h] = curve(r * 1.015, high * 1.015, (j / steps) * 1.4), [q, g] = curve(r * 1.015, high * 1.015, ((j + 1) / steps) * 1.4); s.quad(at(w + e, y + h, p), at(w - e, y + h, p), at(w - e, y + g, q), at(w + e, y + g, q)); }
      }
      s.as('copper').lathe(Array.from({ length: fine ? 14 : 8 }, (_, j, l = fine ? 13 : 7) => { const [p, h] = curve(r, high, (j / l) * 1.42); return [p, y + h] as const; }), seg * 2, a, b);
      const top = y + high; s.as('stone').lathe([[r * 0.24, top - high * 0.03], [r * 0.24, top], [r * 0.15, top], [r * 0.15, top + high * 0.2], [r * 0.21, top + high * 0.21], [r * 0.21, top + high * 0.24]], 12, a, b);
      s.as('copper').lathe([[r * 0.18, top + high * 0.24], [r * 0.14, top + high * 0.32], [r * 0.04, top + high * 0.4]], 12, a, b).as('gold').lathe([[0.05, top + high * 0.39], [r * 0.045, top + high * 0.43], [0.05, top + high * 0.47]], 8, a, b);
      const c = r * 0.012 + 0.05, h = top + high * 0.46; s.slab(c, c, h, h + high * 0.22, a, b).slab(r * 0.05 + 0.1, c, h + high * 0.12, h + high * 0.12 + c * 2, a, b);
    };
    cathedral(s, fine, x, z); dome(16.5, 58, 21, x, z, 16); for (const [e, f] of TOWERS) dome(6, 51, 8, x + e, z + f, 8);
    light(x, 66, z, 62, 0.16, 'white');
  }
  { // the concert hall between them, and the churches at their sides
    const lay = (p: Place, f: () => void) => { const from = s.count; f(); s.move(from, m.makeTranslation(p.x, 0, p.z).multiply(t.makeRotationY(p.turn))); }, slab = (w: number, d: number, y0: number, y1: number, x: number, z = 0) => s.slab(w, d, y0, y1, x, z);
    lay(HALL, () => { s.as('stone'); slab(24.7, 14.6, 0, 29, -0.4, -0.3); slab(18.2, 38.2, 0, 19.8, -3.4, -0.3); slab(4.6, 22.4, 0, 19.8, 20, 0); slab(3.4, 13.4, 16.9, 19.8, 28.6, -0.3); const k = s.count; s.gable(15, 29, 32.6, -25, 24.4); s.move(k, m.makeTranslation(0, 0, -0.3).multiply(t.makeRotationY(Math.PI / 2))); s.gable(18, 19.8, 24, -38, 37.6, -3.35); });
    lay(FRENCH, () => { s.as('stone'); slab(10.8, 9.8, 0, 14.4, -32.7); s.as('roof'); slab(7.6, 9.8, 14.4, 20.4, -32.7); for (const e of [-9.8, 9.8]) { s.as('stone').lathe([[10.8, 0], [10.8, 14.4]], seg, -32.7, e); s.as('roof').lathe([[10.2, 14.4], [8, 19.4], [4.8, 21.8], [0.2, 22]], seg, -32.7, e); } });
    lay(GERMAN, () => { s.as('stone'); slab(8.6, 12.4, 0, 18, -26); s.lathe([[12, 0], [12, 24.4]], seg, -24.6, 0); s.as('copper').lathe([[11.8, 24.4], [8, 26.6], [0.3, 27.4]], seg, -24.6, 0); });
  }
  for (const { x, z, turn } of [FRENCH, GERMAN]) { // 70 m: two storeys on a cross, a ring of columns, a drum, the dome and a figure in gold. From near by all of it is hidden inside of the model in LandmarksTwins.ts
    const n = fine ? 12 : 8, from = s.count;
    s.as('stone').slab(12, 17, 0, 16.6).slab(14.3, 12, 0, 16.5, 2.5).slab(12.6, 12.6, 16.5, 19.2).slab(10.8, 10.8, 19.2, 24).lathe([[9.1, 24], [9.1, 29.7], [6.6, 29.7], [6.6, 41.8], [8.9, 41.9], [8.9, 43.7], [6.9, 43.8], [6.9, 52.5], [6, 52.6]], seg);
    for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * Math.PI * 2; s.lathe([[0.5, 29.8], [0.45, 41.8]], 5, Math.sin(w) * 8.35, Math.cos(w) * 8.35); }
    for (let i = 0; i < 12; i++) { const w = (i / 12) * Math.PI * 2, k = s.count; s.as('gold').slab(0.45, 0.02, 48.2, 49.2).slab(0.5, 0.02, 31.2, 35.4, 0, -0.3); s.move(k, m.makeRotationY(w).multiply(t.makeTranslation(0, 0, 6.92))); }
    s.as('copper').lathe(Array.from({ length: 8 }, (_, j) => { const w = (j / 7) * 1.5; return [1 + 4.8 * Math.cos(w), 53.6 + 8.2 * Math.sin(w)] as const; }), seg).lathe([[1, 61.6], [0.9, 63.8]], 8);
    s.as('gold').lathe([[0.4, 64.2], [0.25, 66], [0.35, 68], [0.1, 69.2]], 6);
    s.move(from, m.makeTranslation(x, 0, z).multiply(t.makeRotationY(turn)));
  }
  return s.done();
}

/** A look of its own without the fog of the streets: it gets paler towards the ground and lets the sky through. What is beyond the end of the picture is drawn nearer and smaller, which looks just the same. */
export function farLook(d: Disposer, s: Shared, eye: { value: Vector3 }, show: ColumnShow): ShaderMaterial {
  const TAU = '6.2831853', mid = ([x, z]: readonly number[]) => `vec3( ${x.toFixed(1)}, 0.0, ${z.toFixed(1)} )`;
  return d.add(new ShaderMaterial({
    uniforms: { uTime: s.uniforms.uTime, uVeil, uTone, uEye: eye, ...show.uniforms }, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aLook; uniform vec3 uEye; uniform float uNear; flat varying int vKind; varying vec3 vAt, vN, vLit, vRay; varying vec2 vP;
      #ifdef USE_REVERSED_DEPTH_BUFFER
        const float LAST = 0.000005;
      #else
        const float LAST = 0.99999;
      #endif
      void main(){ vKind = int( aLook.x + 0.5 ); vLit = aLook.yzw; vAt = position; vRay = position - uEye; vN = normal; vP = uv * 2.0 - 1.0;
        vec3 mid = position.x < 0.0 ? ${mid(COLUMN)} : position.x > 1800.0 ? ${mid(TOWER)} : ${mid(DOM)}; float near = min( 1.0, 2250.0 / length( mid.xz - uEye.xz ) );
        if ( vKind == 5 || vKind == 6 ) near *= 0.985; // so far away the depth is too coarse to keep bands of light in front of their wall
        vec4 p = modelViewMatrix * vec4( uEye + ( position - uEye ) * near, 1.0 ); if ( vLit.x > 0.5 ) p.xy += vP * vLit.y * near; gl_Position = projectionMatrix * p;
        if ( vLit.x > 0.5 ) gl_Position = gl_Position.w > 0.0 ? vec4( gl_Position.xy / gl_Position.w, LAST, 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 ); // behind the towers, and all of them at exactly the same depth, or one would cut a hole into the other
        else if ( position.x < 0.0 && uNear > 0.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); // the column itself stands there
        else if ( vKind == 7 && position.y > 64.1 && position.x > 0.0 && position.x < 1200.0 && length( vRay ) < 320.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); } // and so do the figures on the domes`,
    fragmentShader: `flat varying int vKind; varying vec3 vAt, vN, vLit, vRay; varying vec2 vP; uniform float uTime; ${VEIL_GLSL} ${TONE_GLSL}
      float dice( vec2 p ){ return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      // a line at every whole number, as wide as w, that gets paler instead of flickering far away
      float seam( float x, float w ){ float d = abs( fract( x + 0.5 ) - 0.5 ), f = fwidth( x ); return ( 1.0 - smoothstep( w, w + max( f, 0.0001 ), d ) ) * ( 1.0 - smoothstep( 0.25, 0.6, f ) ); }
      // what steel sees: the sky in teal, violet and embers, the lights of the city below
      vec3 around( vec3 r ){
        vec3 sky = mix( vec3( 0.34, 0.1, 0.42 ), vec3( 0.02, 0.05, 0.16 ), smoothstep( 0.0, 0.75, r.y ) ); sky = mix( sky, vec3( 0.03, 0.42, 0.52 ), 0.55 * smoothstep( 0.1, 0.9, - r.z ) ); sky += vec3( 0.75, 0.24, 0.08 ) * pow( max( 0.0, r.x ), 3.0 ) * ( 1.0 - smoothstep( 0.0, 0.5, abs( r.y ) ) );
        vec2 g = floor( vec2( atan( r.z, r.x ) * 14.0, r.y * 12.0 ) ); float lights = step( 0.8, dice( g ) ) * ( 0.3 + 0.7 * dice( g + 4.0 ) );
        return r.y > 0.0 ? sky : mix( sky * 0.7, vec3( 0.7, 0.34, 0.14 ) * lights + vec3( 0.1, 0.03, 0.12 ), smoothstep( 0.0, 0.25, - r.y ) ); }
      vec3 tower( vec3 n ){
        vec2 q = vAt.xz - vec2( ${TOWER.map((v) => v.toFixed(1)).join(', ')} ); float a = atan( q.y, q.x ) / ${TAU}, y = vAt.y; vec3 e = normalize( vRay ), sun = normalize( vec3( -0.7, 0.45, 0.5 ) );
        float side = 0.5 + 0.5 * dot( n, sun ), rim = pow( max( 0.0, 1.0 + dot( n, e ) ), 3.0 );
        if ( vKind == 0 ) { // concrete, poured ring by ring, with hatches, streaks of rain and light that climbs in four grooves
          float streak = dice( vec2( floor( a * 160.0 ), 3.0 ) ), pour = dice( vec2( floor( y / 5.0 ), 9.0 ) ); vec3 c = vec3( 0.12, 0.12, 0.17 ) * ( 0.2 + 0.95 * side ) * ( 0.86 + 0.12 * pour + 0.1 * streak );
          c *= 1.0 - 0.5 * seam( y / 5.0, 0.018 ) - 0.28 * seam( a * 16.0, 0.02 );
          c += toned( vec3( 0.55, 0.14, 0.5 ), 0.9 ) * exp( - y / 26.0 ) * ( 0.35 + side ) + vec3( 0.03, 0.17, 0.25 ) * exp( - max( 0.0, 198.0 - y ) / 22.0 ) + vec3( 0.08, 0.1, 0.24 ) * rim;
          vec2 w = vec2( fract( a * 8.0 + 0.25 ) - 0.5, fract( y / 10.0 ) - 0.5 ); float open = step( abs( w.x ), 0.055 ) * step( abs( w.y ), 0.075 ) * step( 12.0, y );
          c = mix( c, vec3( 1.0, 0.62, 0.28 ) * ( 0.25 + 1.1 * step( 0.35, dice( floor( vec2( a * 8.0 + 0.25, y / 10.0 ) ) ) ) ), open );
          float groove = abs( fract( a * 4.0 ) - 0.5 ) * ( 2.0 * 3.1416 / 4.0 ) * length( q ), run = pow( max( 0.0, fract( y / 66.0 - uTime * 0.3 ) ), 7.0 ), thin = max( 0.16, fwidth( groove ) );
          return c + toned( vec3( 0.03, 0.62, 1.0 ), 1.0 ) * ( ( 1.0 - smoothstep( thin, thin * 1.8, groove ) ) * ( 0.32 + 2.1 * run ) + 0.3 * run * exp( - groove * 0.9 ) ); }
        if ( vKind == 4 ) { // the ball: pyramids of steel, each with four faces that all look somewhere else
          float up = asin( clamp( ( y - 216.0 ) / 16.0, -1.0, 1.0 ) ), rows = 30.0, row = floor( up / 3.1416 * rows ), count = max( 6.0, floor( 60.0 * cos( ( row + 0.5 ) / rows * 3.1416 ) ) ); vec2 f = fract( vec2( a * count, up / 3.1416 * rows ) ) - 0.5;
          vec3 east = normalize( vec3( - q.y, 0.0001, q.x ) ), high = cross( n, east ); high *= sign( high.y + 0.0001 ); float far = smoothstep( 0.25, 0.8, fwidth( a * count ) + fwidth( up * 9.55 ) );
          vec2 tilt = abs( f.x ) > abs( f.y ) ? vec2( sign( f.x ), 0.0 ) : vec2( 0.0, sign( f.y ) ); vec3 k = normalize( n + ( east * tilt.x + high * tilt.y ) * 0.3 * ( 1.0 - far ) ), r = reflect( e, k );
          float own = dice( vec2( floor( a * count ), row ) ), edge = max( abs( f.x ), abs( f.y ) ); vec3 c = around( r ) * ( 0.75 + 0.35 * own ) + vec3( 0.1, 0.11, 0.15 ) * side + vec3( 0.9, 0.85, 1.0 ) * pow( max( 0.0, dot( r, sun ) ), 22.0 ) * 1.3;
          c *= 1.0 - 0.45 * smoothstep( 0.44, 0.5, edge ) * ( 1.0 - far ); c += vec3( 0.02, 0.5, 0.8 ) * 0.7 * step( 0.965, dice( vec2( floor( a * count ) + 7.0, row + floor( uTime * 0.6 + own * 9.0 ) ) ) ) * ( 1.0 - smoothstep( 0.1, 0.42, edge ) );
          return c * 0.8 + vec3( 0.1, 0.3, 0.45 ) * rim + vec3( 1.0, 0.55, 0.2 ) * 0.14 * exp( - abs( y - 215.0 ) / 3.0 ); }
        if ( vKind == 5 ) { // panes, and behind them people who eat and look: the upper floor turns once in half an hour
          float turn = y > 215.5 ? a - uTime / 1800.0 : a, n1 = turn * 72.0, cell = floor( n1 ); float glow = 0.55 + 0.6 * dice( vec2( cell, y > 215.5 ? 1.0 : 2.0 ) ), h = y > 215.5 ? ( y - 216.4 ) / 2.8 : ( y - 211.6 ) / 3.0;
          float guest = ( 1.0 - smoothstep( 0.1, 0.16, abs( fract( n1 * 1.5 ) - 0.5 ) ) ) * step( h, 0.42 + 0.14 * dice( vec2( floor( n1 * 1.5 ), 5.0 ) ) ) * step( 0.55, dice( vec2( floor( n1 * 1.5 ), 6.0 ) ) );
          return mix( vec3( 0.75, 0.36, 0.1 ), vec3( 0.8, 0.5, 0.24 ), h ) * glow * vLit.z * ( 1.0 - 0.8 * guest ) * ( 1.0 - 0.85 * seam( n1, 0.05 ) ) + around( reflect( e, n ) ) * 0.25; }
        if ( vKind == 6 ) { float chase = pow( max( 0.0, fract( a * 2.0 - uTime * 0.14 ) ), 5.0 ); return toned( mix( vec3( 0.02, 0.55, 1.0 ), vec3( 0.85, 0.12, 0.9 ), 0.5 + 0.5 * sin( a * ${TAU} + uTime * 0.4 ) ), 1.0 ) * vLit.z * ( 0.45 + 1.5 * chase ); }
        if ( vKind == 2 ) { vec3 c = mix( vec3( 0.62, 0.04, 0.05 ), vec3( 0.6, 0.58, 0.64 ), step( 0.5, fract( y / 19.0 ) ) ) * ( 0.22 + 0.7 * side ); c *= 1.0 - 0.4 * seam( y / 2.4, 0.04 ) - 0.25 * seam( a * 8.0, 0.05 ); return c + vec3( 0.5, 0.04, 0.05 ) * rim; }
        return vec3( 0.15, 0.155, 0.2 ) * ( 0.2 + 0.8 * side ) * ( 1.0 - 0.3 * seam( y / 1.2, 0.05 ) ) + around( reflect( e, n ) ) * 0.35 + vec3( 0.05, 0.3, 0.45 ) * rim; }
      // floodlights in front of the cathedral: one every five metres at its foot, on the cornice and behind the balustrade, each throws a cone up the wall
      vec3 flood( vec3 n, float along ){
        float foot = vAt.y > 42.0 ? 42.0 : vAt.y > 19.3 ? 19.3 : 0.0, up = max( 0.0, vAt.y - foot ), off = abs( fract( along / 5.0 ) - 0.5 ) * 5.0, wide = 0.55 + up * 0.13, cone = exp( - off * off / ( wide * wide ) );
        return vec3( 0.78, 0.44, 0.19 ) * ( 0.12 + 0.88 * cone ) * exp( - up / ( foot > 41.0 ? 14.0 : 8.5 ) ) * ( 0.55 + 0.45 * abs( dot( n, normalize( vec3( 0.8, 0.0, 0.6 ) ) ) ) ) * ( n.y > 0.5 ? 0.35 : 1.0 ); }
      ${FAR_GLSL}
      void main(){
        vec3 n = normalize( vN ); float r = length( vP ), beat = 0.5 + 0.5 * sin( uTime * 2.6 + vAt.y * 0.02 );
        if ( vLit.x > 0.5 ) { // a light: only adds
          vec3 hue = vKind == 7 ? vec3( 1.0, 0.55, 0.14 ) : vKind == 8 ? vec3( 0.3, 0.75, 1.0 ) : vec3( 1.0, 0.03, 0.04 ) * ( 0.25 + 1.6 * beat * beat * beat );
          gl_FragColor = vec4( hue * vLit.z * ( vKind > 6 ? unveiled( vAt.xz ) : 1.0 ) * ( pow( max( 0.0, 1.0 - r ), 2.4 ) + ( vKind == 8 ? 0.0 : exp( - r * r * 60.0 ) ) ), 0.0 ); if ( r > 1.0 ) discard; return; }
        bool gate = vAt.x < 0.0; float up = exp( - max( 0.0, vAt.y ) / ( gate ? 40.0 : 90.0 ) ), side = 0.55 + 0.45 * dot( n, normalize( vec3( gate ? 0.8 : -0.8, 0.1, 0.5 ) ) );
        vec3 c = vec3( 0.075, 0.07, 0.16 ) * side + vec3( 0.2, 0.05, 0.22 ) * up * side;
        if ( vKind == 0 && vAt.x < 1800.0 ) c = c * 0.6 + vec3( 0.3, 0.19, 0.1 ) * side * exp( - max( 0.0, vAt.y - ( vAt.x < 1200.0 ? 24.0 : 42.0 ) ) / 20.0 );
        if ( vKind == 0 && vAt.x > 1200.0 ) { // sandstone: blocks laid in courses, dark where the rain does not wash it and below the cornices
          // what is round has no way along the wall that could be measured like this, so it only gets the courses
          float round = step( 0.00002, length( fwidth( vN ) ) ), row = floor( vAt.y / 0.9 ), way = ( 1.0 - round ) * dot( vAt.xz, vec2( - n.z, n.x ) ) / 1.7 + row * 0.5, soot = dice( vec2( floor( way * 0.31 ), floor( vAt.y / 7.0 ) ) );
          float under = ( 1.0 - smoothstep( 0.0, 3.4, 18.5 - vAt.y ) ) * step( vAt.y, 18.5 ) + ( 1.0 - smoothstep( 0.0, 5.0, 36.2 - vAt.y ) ) * step( vAt.y, 36.2 ) * step( 19.6, vAt.y );
          c = vec3( 0.13, 0.105, 0.125 ) * ( 0.14 + 0.8 * side * side ) * ( 0.8 + 0.22 * dice( vec2( floor( way ), row ) ) + 0.12 * soot ) * ( 1.0 - 0.3 * max( seam( vAt.y / 0.9, 0.025 ), ( 1.0 - round ) * seam( way, 0.014 ) ) ) * ( 1.0 - 0.55 * under ) * 0.8 + flood( n, round > 0.5 ? 1.6 : way * 1.7 - row * 0.85 ) * ( 0.8 + 0.2 * dice( vec2( floor( way ), row ) ) ) * ( 1.0 - 0.3 * max( seam( vAt.y / 0.9, 0.025 ), ( 1.0 - round ) * seam( way, 0.014 ) ) ) + vec3( 0.03, 0.09, 0.15 ) * pow( max( 0.0, 1.0 + dot( n, normalize( vRay ) ) ), 3.0 ); }
        else if ( vKind == 3 ) { // old copper: sheets with seams, streaks where the rain runs down
          float sheet = floor( vAt.y / 1.6 ), streak = dice( floor( vec2( atan( n.z, n.x ) * 22.0, 1.0 ) ) ), spot = dice( vec2( floor( atan( n.z, n.x ) * 9.0 ), sheet ) );
          c = mix( vec3( 0.05, 0.2, 0.17 ), vec3( 0.12, 0.33, 0.27 ), 0.6 * streak + 0.4 * spot ) * ( 0.16 + 0.75 * side * side ) * ( 1.0 - 0.35 * seam( vAt.y / 1.6, 0.03 ) ) + around( reflect( normalize( vRay ), n ) ) * 0.09;
          // the roof lies in long sheets with standing seams; light comes from the foot of every dome
          if ( vAt.x > 1200.0 && vAt.y < 50.2 && n.y > 0.3 ) c *= 1.0 - 0.45 * seam( dot( vAt.xz, vec2( - n.z, n.x ) ) / max( 0.05, length( n.xz ) ) / 1.3, 0.04 );
          if ( vAt.x > 1200.0 ) c += vec3( 0.24, 0.34, 0.24 ) * ( vAt.y < 50.2 ? 0.45 : 0.9 * exp( - max( 0.0, vAt.y - ( vAt.y > 66.0 || length( vAt.xz - vec2( ${DOM.map((v) => v.toFixed(1)).join(', ')} ) ) < 18.0 ? 58.0 : 51.0 ) ) / 9.0 ) ) * ( 0.7 + 0.3 * streak );
          c += vec3( 0.04, 0.16, 0.24 ) * pow( max( 0.0, 1.0 + dot( n, normalize( vRay ) ) ), 3.0 ); }
        else if ( vKind == 8 && vAt.x > 1200.0 ) c = vec3( 0.17, 0.14, 0.15 ) * ( 0.2 + 0.8 * side );
        else if ( vKind == 5 && vAt.x > 1200.0 ) { // leaded glass: small panes in deep colours, brighter in the middle where the light hangs
          float way = dot( vAt.xz, vec2( - n.z, n.x ) ); vec2 pane = floor( vec2( way / 0.42, vAt.y / 0.55 ) ); float hue = dice( pane ), lit = 0.35 + 0.65 * dice( floor( vAt.xz * 0.4 ) );
          vec3 glass = hue > 0.86 ? vec3( 0.1, 0.32, 0.75 ) : hue > 0.76 ? vec3( 0.7, 0.1, 0.12 ) : hue > 0.68 ? vec3( 0.1, 0.5, 0.35 ) : vec3( 1.0, 0.5, 0.17 );
          c = glass * vLit.z * 1.9 * lit * ( 0.5 + 0.6 * dice( pane + 3.0 ) ) * ( 1.0 - 0.75 * max( seam( way / 0.42, 0.05 ), seam( vAt.y / 0.55, 0.05 ) ) ) * ( 1.0 - 0.8 * seam( vAt.y / 3.3, 0.03 ) ); }
        else if ( vKind == 5 ) c = vec3( 1.0, 0.56, 0.2 ) * vLit.z;
        else if ( vKind == 6 ) c = vec3( 0.02, 0.62, 1.0 ) * vLit.z;
        else if ( vKind == 7 ) c = vec3( 1.0, 0.56, 0.12 ) * ( vAt.x > 1200.0 && vAt.x < 1800.0 ? 0.12 + 0.6 * side * side : 0.5 + 1.1 * side );
        if ( vAt.x > 1800.0 ) c = tower( n ); if ( gate ) c = pillar( n, normalize( vRay ), vKind );
        float seen = 0.94 - 0.94 * exp( - max( 0.0, vAt.y ) / ( gate ? 14.0 : 45.0 ) ); if ( vAt.x > 0.0 ) seen = max( seen, 1.0 - smoothstep( 300.0, 1000.0, length( vRay ) ) ); gl_FragColor = vec4( c * seen * ( 0.12 + 0.88 * unveiled( vAt.xz ) ), seen ); }`,
  }));
}
