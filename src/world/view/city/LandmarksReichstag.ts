import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, MeshBasicMaterial, ShaderMaterial, UniformsLib, UniformsUtils } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { REICHSTAG, REICHSTAG_PLAN } from '../../city/places';
import { column, figures } from './LandmarksGate';
import { Shape } from './LandmarksShape';
import type { Shared } from './shared';

/** Roof of the house, foot and top of the glass, and its radius. */
const ROOF = 27.7, FOOT = 29.2, TOP = 51, R = 18.8;
/** Middles of the four towers in the official footprint, in the world. */
const TOWERS = [[-219.4, -18.2], [-223, 97.6], [-146, -16.6], [-149.6, 100.4]].map(([x, z]) => {
  const s = Math.sin(REICHSTAG.turn), c = Math.cos(REICHSTAG.turn), dx = x - REICHSTAG.x, dz = z - REICHSTAG.z;
  return [dx * c - dz * s, dx * s + dz * c] as const;
});
const POLE = 51;
const m = new Matrix4(), t = new Matrix4();

/** Radius of the glass at a height between 0 and 1: steep at the foot, round above, open at the top. */
const glassAt = (v: number): number => R * Math.sqrt(1 - Math.pow(v * 0.965, 2.3));

/** Porch, steps, towers and everything inside of the dome. Front to +z. */
export function reichstag(fine: boolean): BufferGeometry {
  const s = new Shape(), p = REICHSTAG_PLAN, rng = new Rng(1894);
  // ---------------------------------------------------------------- steps and porch
  // each step has its own little fall of light, or they would melt into one slope
  for (let k = 0; k < p.steps; k++) { const to = p.to + (p.steps - 1 - k) * p.tread, high = (p.floor - p.foot) / p.steps, w = p.w + (p.steps - 1 - k) * 0.02 /* never two walls in one plane */; s.as('relief', p.foot + high * k, 0.2, 3).box(-w, -1.5, p.from, w, p.foot + high * (k + 1), to); }
  s.as('line', 0, 1, 0.8); for (const x of [-p.w + 0.1, p.w - 0.1]) s.slab(0.05, (p.to - p.from) / 2, p.floor, p.floor + 0.04, x, (p.to + p.from) / 2);
  const from = s.mark(), [first] = p.posts;
  s.as('stone', p.floor, 9, 4).slab(p.pedestal, p.pedestal, 2, 5.4, first, p.row).slab(p.pedestal + 0.1, p.pedestal + 0.1, 5.2, 5.5, first, p.row).as('shaft', 5.2, 10, 4.4); column(s, 1.12, 5.5, 22.9, fine ? 20 : 10, fine ? 4 : 2, first, p.row); s.as('stone', p.floor, 9, 4).slab(1.36, 1.36, 22.9, 23.3, first, p.row);
  const to = s.mark(); for (const x of p.posts.slice(1)) s.again(from, to, x - first, 0, 0);
  s.as('stone', 20, 8, 3.2).slab(15.9, 2.9, 23.3, 24.5, 0.14, 46.1).slab(16.05, 3.05, 24.5, 25, 0.14, 46.1).slab(15.9, 2.9, 25, 26.9, 0.14, 46.1).slab(16.4, 3.4, 26.9, 27.68, 0.14, 46.1);
  // a wall of its own behind the columns, with doors below and high windows above them
  s.as('stone', p.floor, 7, 1.5).slab(15.7, 0.2, p.floor, 23.3, 0.14, 43.12);
  for (const [k, x] of [-10.9, -5.44, 0, 5.44, 10.9].entries()) { s.as('lamp', 1, 1, 0.95).slab(k === 2 ? 1.5 : 1.15, 0.12, p.floor, k === 2 ? 11.6 : 9.6, x, 43.25).slab(1.15, 0.12, 13.4, 19.6, x, 43.25); s.as('stone', p.floor, 9, 3.4).slab(1.75, 0.2, 12, 12.4, x, 43.4).slab(1.6, 0.2, 19.6, 20, x, 43.4); for (const e of [-1, 1]) s.slab(0.15, 0.1, p.floor, 12, x + e * (k === 2 ? 1.65 : 1.3), 43.38).slab(0.15, 0.1, 13.2, 19.6, x + e * 1.3, 43.38); }
  s.as('relief', 28, 5, 2).quad([-15.9, 27.68, 49.2], [16.2, 27.68, 49.2], [0.14, 34.7, 49.2], [0.14, 34.7, 49.2]);
  for (const k of [-1, 1]) for (const [half, high, z] of [[8.9, 0.2, 49.2], [9.1, 0.1, 49.4]]) { const edge = s.count; s.as('stone', 27, 9, 4.4).slab(half, 0.5, -high, high, 0, 0); s.move(edge, m.makeRotationZ(-k * Math.atan2(7, 16.05)).premultiply(t.makeTranslation(0.14 + k * 8.1, 31.05 + (z > 49.3 ? 0.3 : 0), z))); }
  if (fine) { s.as('relief', 28, 5, 4.6); for (let x = -12.6; x < 12.6; x += 1.5) figures(s, rng, x, x + 0.4, 28.25, Math.min(4.6, 0.41 * (15.2 - Math.abs(x)) - 0.25), 49.26, 1.5); }

  // ---------------------------------------------------------------- one more floor and a flag on every tower
  for (const [x, z] of TOWERS) {
    s.as('stone', ROOF, 5, 2.6).slab(7, 7, 27.5, 28.9, x, z).slab(6.1, 6.1, 28.9, 37.2, x, z).slab(6.9, 6.9, 37.2, 38, x, z).slab(5.2, 5.2, 38, 39.4, x, z).slab(5.6, 5.6, 39.4, 39.8, x, z);
    for (const [e, f] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { s.slab(1, 1, 28.9, 36.9, x + e * 5.7, z + f * 5.7).slab(1.2, 1.2, 36.6, 37.2, x + e * 5.7, z + f * 5.7); s.lathe([[0.7, 38], [0.75, 39.2], [0.35, 39.5], [0.42, 40.4], [0.05, 41.8]], 7, x + e * 6, z + f * 6); }
    s.as('lamp', 1, 1, 0.75); for (const q of [-2.6, 0, 2.6]) s.slab(0.72, 6.14, 30.2, 35.2, x + q, z).slab(6.14, 0.72, 30.2, 35.2, x, z + q);
    s.as('roof').lathe([[0.14, 39.8], [0.07, POLE]], 6, x, z);
  }

  // ---------------------------------------------------------------- foot of the dome, its two ramps and the cone of mirrors
  const seg = fine ? 48 : 24;
  s.as('stone', ROOF, 2, 1.6).lathe([[R + 1.7, 27.5], [R + 1.7, 28.5], [R + 1.7, 28.5], [R + 0.7, 28.5], [R + 0.7, 28.5], [R + 0.7, FOOT], [R + 0.7, FOOT], [R - 2.4, FOOT]], seg);
  s.as('line', 0, 1, 1.4).lathe([[R + 1.76, 28.2], [R + 1.76, 28.38]], seg); s.as('white', 0, 1, 1.5).lathe([[R + 0.2, FOOT], [R + 0.2, FOOT + 0.16]], seg);
  const turns = 1.6, parts = fine ? 80 : 36, high = TOP - FOOT;
  for (const start of [0, Math.PI]) {
    const at = (i: number) => { const v = 0.04 + (0.8 * i) / parts, w = start + turns * Math.PI * 2 * (i / parts); return { v, c: Math.cos(w), d: Math.sin(w), y: FOOT + high * v, r: glassAt(v) - 0.7 }; };
    const strip = (r0: number, y0: number, r1: number, y1: number) => s.sheet(parts, 1, false, (i, j, o) => { const q = at(i), r = q.r - (j ? r1 : r0); o.x = q.c * r; o.y = q.y + (j ? y1 : y0); o.z = q.d * r; o.s = i; o.t = j; });
    s.as('white', 0, 1, 0.16); strip(1.9, 0, 0, 0); s.as('white', 0, 1, 0.42); strip(0, 0, 1.9, 0);
    s.as('white', 0, 1, 1.1); strip(1.95, -0.12, 1.95, 0.24); strip(1.9, 0.24, 1.9, -0.12);
  }
  const facets = fine ? 30 : 15; s.as('white', 0, 1, 0.42).lathe([[1.4, FOOT], [2, FOOT + 3], [3.4, FOOT + 7], [5.6, FOOT + 11], [7.6, FOOT + 13.6], [7.6, FOOT + 13.6], [0.1, FOOT + 14]], facets * 2, 0, 0, (i, j) => (i % 2 && j < 5 ? 0.09 : 0));
  s.as('line', 0, 1, 1).lathe([[7.7, FOOT + 13.5], [7.7, FOOT + 13.75]], seg);
  // the ring at the open top
  const r = glassAt(1); s.as('white', 0, 1, 1).lathe([[r - 0.5, TOP - 0.3], [r + 0.25, TOP - 0.3], [r + 0.25, TOP - 0.3], [r + 0.25, TOP + 0.25], [r + 0.25, TOP + 0.25], [r - 0.5, TOP + 0.25], [r - 0.5, TOP + 0.25], [r - 0.5, TOP - 0.3]], seg / 2);
  return s.done();
}

export function domeGlass(fine: boolean): BufferGeometry {
  const s = new Shape(), n = fine ? 14 : 8;
  return s.lathe(Array.from({ length: n + 1 }, (_, j) => { const v = Math.sin((j / n) * Math.PI / 2); return [glassAt(v), FOOT + (TOP - FOOT) * v] as const; }), fine ? 48 : 24).done();
}
/** Ribs and rings as fine lines, more glass where it is seen from the side, and a soft light that climbs. Only adds light, so nothing has to be sorted. */
export function glassLook(d: Disposer, s: Shared): ShaderMaterial {
  return d.add(new ShaderMaterial({
    uniforms: { ...UniformsUtils.clone(UniformsLib.fog), uTime: s.uniforms.uTime }, fog: true, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: `varying vec2 vP; varying vec3 vN, vV; varying float vFar;
      void main(){ vP = vec2( uv.x * ${(24 / (Math.PI * 2 * R)).toFixed(6)}, ( position.y - ${FOOT.toFixed(1)} ) / ${(TOP - FOOT).toFixed(1)} ); vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = -p.xyz; vFar = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vN, vV; varying float vFar; uniform float uTime, fogDensity;
      float line( float x, float w ){ float f = fwidth( x ) + 1e-5, d = abs( fract( x + 0.5 ) - 0.5 ); return ( 1.0 - smoothstep( w, w + f * 1.4, d ) ) * min( 1.0, ( w * 2.0 + f ) / ( f * 2.0 ) ); }
      void main(){
        float rim = pow( max( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 0.0 ), 2.0 ), rib = line( vP.x, 0.035 ), ring = line( vP.y * 14.0, 0.05 ), climb = fract( vP.y * 0.8 - uTime * 0.07 );
        float wave = smoothstep( 0.8, 1.0, climb ) * step( climb, 0.995 );
        vec3 c = vec3( 0.1, 0.5, 0.62 ) * ( 0.05 + 0.5 * rim ) + vec3( 0.45, 0.9, 1.0 ) * ( rib * 0.46 + ring * 0.27 ) * ( 0.75 + 0.9 * wave ) + vec3( 0.7, 0.85, 0.8 ) * 0.16 * exp( - vP.y * 2.6 );
        gl_FragColor = vec4( c * exp( - fogDensity * fogDensity * vFar * vFar ), 1.0 ); }`,
  }));
}

/** Flags of black, red and gold without any emblem, all four in one piece. */
export function flags(): BufferGeometry {
  const W = 12, wide = 6.4, high = 3.8, pos: number[] = [], color: number[] = [], wave: number[] = [], idx: number[] = [], c = new Color();
  TOWERS.forEach(([x, z], k) => ['#14141a', '#c0121e', '#f0b010'].forEach((hue, band) => {
    const first = pos.length / 3; c.set(hue);
    for (let i = 0; i <= W; i++) for (const j of [0, 1]) { pos.push(x, POLE - 0.2 - ((band + j) * high) / 3, z - (i / W) * wide); color.push(c.r, c.g, c.b); wave.push(i / W, k * 1.9); }
    for (let i = 0; i < W; i++) { const a = first + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3)); g.setAttribute('aWave', new BufferAttribute(new Float32Array(wave), 2)); g.setIndex(idx);
  return g;
}
export function flagLook(d: Disposer, s: Shared): MeshBasicMaterial {
  const m = d.add(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = s.uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWave; uniform float uTime; varying float vFold;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; float ph = aWave.x * 7.0 - uTime * 4.2 + aWave.y + position.y * 0.25; transformed.x += sin( ph ) * 0.55 * smoothstep( 0.0, 0.5, aWave.x ); transformed.y -= aWave.x * aWave.x * 0.7; vFold = 0.72 + 0.4 * cos( ph ) * smoothstep( 0.0, 0.4, aWave.x );`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFold;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vFold;');
  };
  m.customProgramCacheKey = () => 'landmarks-flag';
  return m;
}
