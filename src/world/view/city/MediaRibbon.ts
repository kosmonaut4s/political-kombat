import { LIFE_GLSL, uLife } from './LifeField';
import { BufferAttribute, BufferGeometry, FrontSide, type IUniform, Mesh, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import { CHUNK, type Chunk, chunkOf, type Solid } from '../../core/chunk';
import { INK, RUNS } from './MediaArt';
import { NEWS_GLSL, PAPER } from './MediaNews';

/** Only towers wear one: metres of height and square metres of ground. Then how far it stands off the wall, how high it is and where its lower edge lies, as a part of the tower. */
const TALL = 60, LARGE = 500, OFF = 1.1, HIGH = 3.4, AT = [0.3, 0.78];
/** A nook in the outline that is not wider than this is spanned: inside of it the band would be further away, and from the street it looks as if it broke and went on lower down. */
const NOOK = 12;

const around = (r: readonly number[]) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
/** The towers whose middle lies in this piece; a body is stored in every piece it touches. */
const towers = (c: Chunk) => c.solids.filter(({ ring, base, top }) => { let x = 0, z = 0; for (let i = 0; i < ring.length; i += 2) { x += ring[i]; z += ring[i + 1]; } return top - base > TALL && Math.abs(around(ring)) > LARGE && chunkOf((x * 2) / ring.length) === 0 && chunkOf((z * 2) / ring.length) === 0; });

/** Bands of lamps that run around the outline of a tower, with an upper and a lower edge of metal. */
export function ribbons(c: Chunk): BufferGeometry | null {
  const pos: number[] = [], nor: number[] = [], at: number[] = [], set: number[] = [], idx: number[] = [], ox = c.cx * CHUNK, oz = c.cz * CHUNK;
  const wrap = ({ ring, base, top }: Solid, low: number, run: number, hue: number) => {
    const turn = around(ring) > 0 ? 1 : -1, all = Array.from({ length: ring.length / 2 }, (_, i): [number, number] => [ring[i * 2], ring[i * 2 + 1]]).filter(([x, z], i, l) => { const [a, b] = l.at(i - 1)!; return Math.hypot(x - a, z - b) > 0.3; });
    if (turn < 0) all.reverse();
    for (let i = 0; i < all.length; i++) { const [a, b] = all.at(i - 1)!, [x, z] = all[i], [e, f] = all[(i + 1) % all.length]; if ((x - a) * (f - z) < (z - b) * (e - x) && Math.hypot(e - a, f - b) < NOOK) { all.splice(i, 1); i = -1; } }
    const n = all.length;
    // outwards from every side; at a corner so far that both sides keep their distance
    const out = all.map(([x, z], i) => { const [a, b] = all.at(i - 1)!, [e, f] = all[(i + 1) % n], l = Math.hypot(x - a, z - b), m = Math.hypot(e - x, f - z), ux = (z - b) / l, uz = -(x - a) / l, vx = (f - z) / m, vz = -(e - x) / m, k = 1 / Math.max(0.45, 1 + ux * vx + uz * vz); return [(ux + vx) * k, (uz + vz) * k]; });
    const edge = (d: number) => all.map(([x, z], i) => [x + out[i][0] * d, z + out[i][1] * d]), front = edge(OFF), back = edge(0.1), length = front.reduce((s, [x, z], i) => { const [a, b] = front[(i + 1) % n]; return s + Math.hypot(a - x, b - z); }, 0);
    let s = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [ax, az] = front[j], [bx, bz] = front[i], l = Math.hypot(ax - bx, az - bz), nx = (bz - az) / -l, nz = (bx - ax) / l, y = base + (top - base) * low, u = length - s, v = u - l;
      const quad = (p: number[][], n3: number[], uv: number[][]) => { const f = pos.length / 3; p.forEach((q, k) => { pos.push(q[0] + ox, q[1], q[2] + oz); nor.push(...n3); at.push(...uv[k]); set.push(length, run, hue, HIGH); }); idx.push(f, f + 1, f + 2, f, f + 2, f + 3); };
      quad([[ax, y, az], [bx, y, bz], [bx, y + HIGH, bz], [ax, y + HIGH, az]], [nx, 0, nz], [[v, 0], [u, 0], [u, 1], [v, 1]]);
      quad([[back[j][0], y, back[j][1]], [back[i][0], y, back[i][1]], [bx, y, bz], [ax, y, az]], [0, -1, 0], [[v, -1], [u, -1], [u, 0], [v, 0]]);
      quad([[ax, y + HIGH, az], [bx, y + HIGH, bz], [back[i][0], y + HIGH, back[i][1]], [back[j][0], y + HIGH, back[j][1]]], [0, 1, 0], [[v, -2], [u, -2], [u, -3], [v, -3]]);
      s += l;
    }
  };
  towers(c).forEach((t, i) => AT.forEach((low, k) => wrap(t, low, (i + k + c.cx * 2 + 64) % RUNS, [3, 1, 0, 4][(i + k * 2 + c.cz * 3 + 64) % 4])));
  if (!idx.length) return null;
  const g = new BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['aAt', at, 2], ['aSet', set, 4]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}
export const ribbonMesh = (g: BufferGeometry, m: ShaderMaterial): Mesh => { const mesh = new Mesh(g, m); mesh.matrixAutoUpdate = false; return mesh; };

export const ribbonLook = (u: Record<string, IUniform>, first: number): ShaderMaterial => new ShaderMaterial({
  uniforms: { ...UniformsUtils.clone(UniformsLib.fog), ...u, uLife }, fog: true, side: FrontSide,
  vertexShader: /* glsl */`
#include <fog_pars_vertex>
attribute vec2 aAt; attribute vec4 aSet; varying vec2 vAt; flat varying vec4 vSet; varying vec3 vN, vE;
varying float vPower; ${LIFE_GLSL}
void main() { vPower = pow( max( 0.0, lifeAt( position.xz ).r ), 2.0 ); vAt = aAt; vSet = aSet; vN = normal; vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); vE = transpose( mat3( modelViewMatrix ) ) * - mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform float uTime, uCalm, uGain; uniform sampler2D uInk; uniform vec4 uCell[ CELLS ]; uniform vec3 uNeon[ 6 ]; ${NEWS_GLSL}
varying vec2 vAt; flat varying vec4 vSet; varying vec3 vN, vE; varying float vPower; const float ROWS = 26.0;
void main() {
  // while there are news they run around the towers as well, in red
  bool news = uFlash.z > 0.5; vec3 hue = news ? vec3( 1.0, 0.03, 0.05 ) : uNeon[ int( vSet.z ) ], c = vec3( 0.02, 0.02, 0.035 ) + hue * 0.02; float power = ( 1.0 - uCalm ) * vPower;
  if ( vAt.y > -0.5 && abs( vN.y ) < 0.5 ) {
    float pitch = vSet.w / ROWS; vec2 g = vec2( vAt.x, vAt.y * vSet.w ) / pitch, lamp = floor( g ), d = g - lamp - 0.5; float wide = max( fwidth( g.x ), fwidth( g.y ) );
    // the text goes around a whole number of times, so that it closes without a seam
    vec4 at = news ? uTape : uCell[ ${first} + int( vSet.y ) ]; vec2 paper = news ? vec2( ${PAPER.w}.0, ${PAPER.h}.0 ) : vec2( ${INK.w}.0, ${INK.h}.0 ); float high = ROWS - 7.0, times = max( 1.0, floor( vSet.x / ( high * pitch * at.z * paper.x / ( at.w * paper.y ) ) + 0.5 ) );
    vec2 near = lamp + 0.5, q = mix( near, g, smoothstep( 0.4, 0.8, wide ) ); float v = ( q.y - 3.5 ) / high, m = 0.0;
    vec2 uv = vec2( fract( ( q.x + floor( uTime * 16.0 ) ) * pitch / vSet.x ) * times, at.y + clamp( v, 0.0, 1.0 ) * at.w ); float lod = log2( max( at.w * paper.y / high * max( wide, 1.0 ), 1.0 ) );
    if ( v > 0.0 && v < 1.0 ) m = smoothstep( 0.25, 0.7, news ? textureLod( uPaper, uv, lod ).r : textureLod( uInk, uv, lod ).r );
    float dot_ = mix( ( 1.0 - smoothstep( 0.36 - wide * 0.5, 0.42 + wide * 0.5, length( d ) ) ) * 1.6 + 0.1, 1.0, smoothstep( 0.35, 0.8, wide ) ), rim = max( step( lamp.y, 0.5 ), step( ROWS - 1.5, lamp.y ) );
    c = vec3( 0.008 ) + ( hue * ( m * 1.05 + 0.035 + rim * ( 0.35 + 0.65 * step( 0.6, fract( ( lamp.x + floor( uTime * 16.0 ) ) / 40.0 ) ) ) ) + m * 0.12 ) * dot_ * uGain * power;
  } else if ( vAt.y > -1.5 ) c += hue * 0.5 * power * smoothstep( 0.8, 0.86, abs( vAt.y + 0.3 ) + 0.3 ) + hue * 0.1 * power;
  gl_FragColor = vec4( c, 1.0 );
  #include <fog_fragment>
}`.replace('CELLS', String((u.uCell.value as unknown[]).length)),
});
