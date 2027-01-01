import { type BufferGeometry, DoubleSide, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { Place } from '../../city/places';
import { Shape } from './LandmarksShape';
import { LIFE_GLSL, uLife } from './LifeField';
import type { Shared } from './shared';

/** The tent over the court of the Sony Center: where its mast hangs. The ring below is an ellipse as in the official data, and the mast is not in its middle. */
export const MAST: Place = { x: -386.3, z: 1002.3, turn: 0 };
const LONG = 56.2, SHORT = 44.3, OFF = 16.7, C = Math.cos(0.436), S = Math.sin(0.436), RING = 46.5, SAILS = 24, TIP = 0.07;
const MIDDLE = { x: MAST.x - OFF * C, z: MAST.z - OFF * S };

/** Metres from the mast to the ring. */
function reach(w: number): number {
  const p = (Math.cos(w) * C + Math.sin(w) * S) / LONG, q = (Math.sin(w) * C - Math.cos(w) * S) / SHORT, o = OFF / LONG, a = p * p + q * q, b = o * p;
  return (Math.sqrt(b * b + a * (1 - o * o)) - b) / a;
}

/** One closed fan of sails, folded like an umbrella and so steep at the ring that no roof below reaches through it (tests/unit/cityView.test.ts). `u` counts the sails, `v` goes from the ring to the tip. */
export function tent(fine: boolean): BufferGeometry {
  const each = fine ? 4 : 2, rows = fine ? 12 : 7;
  return new Shape().sheet(SAILS * each, rows, true, (i, j, o) => {
    const w = (i / each / SAILS) * Math.PI * 2, v = j / rows, t = 1 - v * (1 - TIP), fold = Math.abs(((i / each) % 1) * 2 - 1) - 0.5, r = reach(w) * t;
    o.x = Math.cos(w) * r; o.z = Math.sin(w) * r; o.y = RING + 15 * Math.sqrt(1 - t) + 9 * Math.pow(1 - t, 6) + fold * 3.2 * t; o.s = i / each; o.t = v;
  }).done();
}
/** The ring, and the mast that hangs in its cables. */
export function mast(fine: boolean): BufferGeometry {
  const s = new Shape(), n = fine ? 72 : 36, at = (i: number, out: number) => { const w = (i / n) * Math.PI * 2, r = reach(w) + out; return [Math.cos(w) * r, Math.sin(w) * r]; };
  const band = (rows: readonly (readonly [number, number])[]) => s.sheet(n, rows.length - 1, true, (i, j, o) => { const [x, z] = at(i, rows[j][0]); o.x = x; o.z = z; o.y = RING + rows[j][1]; o.s = i; o.t = 0; });
  s.as('roof'); band([[-0.6, -1.7], [0.7, -1.7], [0.7, -1.7], [0.7, 1.6], [0.7, 1.6], [-0.6, 1.6], [-0.6, 1.6], [-0.6, -1.7]]);
  s.as('line', 0, 1, 1.1); band([[-0.66, -0.9], [-0.66, -1.1]]);
  s.as('roof').lathe([[0.12, 34], [1, 43], [1.25, 50], [1, 60], [0.45, 70], [0.08, 77]], 10);
  s.as('white', 0, 1, 1).lathe([[1.3, 47], [1.3, 47.3]], 12).lathe([[4.4, 65], [4.4, 65.4]], 24);
  s.as('roof'); for (let k = 0; k < 12; k++) { const [x, z] = at((k / 12) * n, -0.6), l = Math.hypot(x, z); for (const [r, y] of [[0.2, 35], [1.1, 56]]) s.body([[(x / l) * r, y, (z / l) * r, 0.07, 0.07], [x, RING, z, 0.07, 0.07]], 4); }
  return s.done();
}

/** Its light on the court: two colours that wander slowly around. The same for sails, walls and ground. Needs LIFE_GLSL before it. */
export const TENT_GLSL = /* glsl */`
vec3 tentHue( vec2 c, float time ) { return mix( vec3( 0.02, 0.36, 0.72 ), vec3( 0.62, 0.05, 0.58 ), 0.5 + 0.5 * sin( atan( c.y, c.x + 1e-4 ) * 2.0 + time * 0.16 ) ); }
vec3 tentAt( vec2 p, float time ) { vec2 c = p - vec2( ${MIDDLE.x.toFixed(1)}, ${MIDDLE.z.toFixed(1)} ); float d = dot( c, c ); return d > 3600.0 ? vec3( 0.0 ) : tentHue( c, time ) * ( 1.0 - smoothstep( 1400.0, 3600.0, d ) ) * lifeAt( p ).g; }`;
/** Cloth that is lit from below, with glass between the sails. */
export const tentLook = (d: Disposer, s: Shared): ShaderMaterial => d.add(new ShaderMaterial({
  uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime, uLife }, fog: true, side: DoubleSide,
  vertexShader: `varying vec2 vAt, vP; varying float vFar; void main(){ vAt = uv; vP = position.xz; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vFar = -p.z; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec2 vAt, vP; varying float vFar; uniform float uTime, fogDensity; uniform vec3 fogColor; ${LIFE_GLSL}${TENT_GLSL}
    float line( float x, float w ){ float f = fwidth( x ) + 1e-5, d = abs( fract( x + 0.5 ) - 0.5 ); return ( 1.0 - smoothstep( w, w + f * 1.4, d ) ) * min( 1.0, ( w * 2.0 + f ) / ( f * 2.0 ) ); }
    void main(){
      float side = abs( fract( vAt.x ) - 0.5 ) * 2.0, r = length( vP ), glass = smoothstep( 0.6, 0.64, side ), seam = max( line( vAt.x, 0.02 ), max( line( vAt.x * 0.5 + 0.5, 0.02 ), 0.6 * line( r / 5.0, 0.02 ) ) );
      float on = lifeAt( vP + vec2( ${MAST.x.toFixed(1)}, ${MAST.z.toFixed(1)} ) ).g; vec3 hue = tentHue( vP, uTime ), cloth = hue * ( 0.5 + 0.9 * vAt.y * vAt.y + 0.35 * ( 1.0 - side ) ) * ( 1.0 - 0.72 * glass ) * on + 0.015;
      gl_FragColor = vec4( mix( cloth * ( gl_FrontFacing ? 0.42 : 1.0 ) * ( 1.0 - 0.75 * seam ), fogColor, 1.0 - exp( - fogDensity * fogDensity * vFar * vFar ) ), 1.0 ); }`,
}));
