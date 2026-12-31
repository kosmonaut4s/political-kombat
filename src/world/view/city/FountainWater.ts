import { AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, DataTexture, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, OneFactor, OneMinusSrcAlphaFactor, RepeatWrapping, RGBAFormat, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { BASIN, FLOWERS, rim, SHELLS } from '../../city/fountain';
import { BAND_GLSL, FILL, FLOWERS_FROM, SPRING_GLSL, STARTS } from './FountainLook';
import { fog } from './LifeShape';
import { DUSK_GLSL } from './PropsTrees';
import { AROUND_GLSL, GLOW_GLSL, type Shared, uFine, uStill } from './shared';

const G = 9.81, B = BASIN, f = (v: number) => v.toFixed(3), glsl = (v: readonly number[]) => `vec${v.length}( ${v.map(f).join(', ')} )`;
/** Water that falls free: where it leaves, how fast, for how many seconds, how thick, when it begins, and where it comes down. */
export interface Stream { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; wide: number; from: number; into: 'shell' | 'inner' | 'outer'; kind: 'spill' | 'jet' | 'flower' }
const ARMS = SHELLS.map(([form, r, a, y, size]) => { const t = (a * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return { x: r * c, z: r * s, y, size, edge: rim(form, size, 6).map((p) => ({ x: r * c + p.x * c - p.z * s, z: r * s + p.x * s + p.z * c, corner: p.corner })) }; });
const within = (edge: readonly { x: number; z: number }[], x: number, z: number) => { let k = false; edge.forEach((a, i) => { const b = edge[(i || edge.length) - 1]; if (a.z > z !== b.z > z && x < a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)) k = !k; }); return k; };
/** Follows a drop until it meets water, or null if it would come down beside it. */
function fall(x: number, y: number, z: number, vx: number, vy: number, vz: number, self: number): { t: number; into: Stream['into'] } | null {
  for (let t = 0.02, was = y; t < 2.5; t += 0.01) {
    const px = x + vx * t, pz = z + vz * t, py = y + vy * t - (G / 2) * t * t, r = Math.hypot(px, pz);
    if (py < was) for (let i = 0; i < ARMS.length; i++) if (i !== self && was >= ARMS[i].y && py < ARMS[i].y && within(ARMS[i].edge, px, pz)) return { t, into: 'shell' };
    if (r < B.inner - 0.3) { if (py < B.wInner) return { t, into: 'inner' }; } else if (r < B.inner + 0.16) { if (py < B.yRim + 0.05) return null; } else if (py < B.wPool) return r < B.pool - 0.1 ? { t, into: 'outer' } : null;
    was = py;
  }
  return null;
}
export function streams(): Stream[] {
  const out: Stream[] = [], rng = new Rng(1970);
  ARMS.forEach(({ x, z, y, edge }, i) => {
    // it runs over the whole rim, most of it at the points
    for (const p of edge) {
      const l = Math.hypot(p.x - x, p.z - z), u = (p.x - x) / l, w = (p.z - z) / l; if (!p.corner && rng.next() < 0.25) continue;
      const go = 0.22 + rng.next() * 0.16, at = [p.x + u * 0.02, y - 0.01, p.z + w * 0.02] as const, end = fall(...at, u * go, 0, w * go, i); if (end) out.push({ x: at[0], y: at[1], z: at[2], vx: u * go, vy: 0, vz: w * go, wide: p.corner ? 0.1 : 0.05 + rng.next() * 0.04, from: STARTS[i] + 0.7, kind: 'spill', ...end });
    }
    // and springs from inside in a crown: every other one over the rim to the next, the rest back into its own
    const n = 10; for (let k = 0; k < n; k++) {
      const a = ((k + rng.next() * 0.3) / n) * Math.PI * 2, u = Math.cos(a), w = Math.sin(a), up = 2.3 + rng.next() * 0.5, r = 0.3;
      for (let go = k % 2 ? 0.75 : 2.0; go > 0.3; go -= 0.15) { const end = fall(x + u * r, y, z + w * r, u * go, up, w * go, -1); if (end) { out.push({ x: x + u * r, y, z: z + w * r, vx: u * go, vy: up, vz: w * go, wide: 0.034, from: STARTS[i] + 0.2, kind: 'jet', ...end }); break; } }
    }
  });
  FLOWERS.forEach((deg, i) => { for (const [k, side] of [-0.6, 0, 0.6].entries()) { const a = (deg * Math.PI) / 180, u = Math.cos(a), w = Math.sin(a), go = k === 1 ? 2.9 : 2.3, up = k === 1 ? 1.7 : 1.3, r = B.inner + 0.12, at = [u * r - w * side * 0.05, 1.08, w * r + u * side * 0.05] as const, v = [u * go - w * side, up, w * go + u * side] as const, end = fall(...at, ...v, -1); if (end) out.push({ x: at[0], y: at[1], z: at[2], vx: v[0], vy: v[1], vz: v[2], wide: 0.036, from: FLOWERS_FROM + i * 0.35, kind: 'flower', ...end }); } });
  return out;
}
export const landing = (s: Stream): [number, number, number] => [s.x + s.vx * s.t, s.y + s.vy * s.t - (G / 2) * s.t * s.t, s.z + s.vz * s.t];

const N = 192, HALF = 12, REACH = 1.6;
/** Seen from above: the way to the nearest place where water comes down in red and green, how much foam there is in blue, and the light of the lamps below the shells in alpha. */
export function planPoints(all: readonly Stream[]): Uint8Array<ArrayBuffer> {
  const px = new Uint8Array(N * N * 4), spots = all.filter((s) => s.into !== 'shell').map((s) => { const [x, , z] = landing(s); return { x, z, k: s.kind === 'spill' ? s.wide * 11 : 0.5 }; }), side = (2 * HALF) / N;
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
    const x = (i + 0.5) * side - HALF, z = (j + 0.5) * side - HALF, ring = Math.hypot(x, z) < B.inner; let best = REACH, bx = REACH, bz = 0, foam = 0, gold = 0;
    for (const s of spots) { const dx = s.x - x, dz = s.z - z; if (Math.abs(dx) > REACH || Math.abs(dz) > REACH || Math.hypot(s.x, s.z) < B.inner !== ring) continue; const d = Math.hypot(dx, dz); foam += s.k * Math.exp(-d * d * 26); if (d < best) { best = d; bx = dx; bz = dz; } }
    if (ring) for (const a of ARMS) { const d = Math.hypot(a.x - x, a.z - z); gold += Math.exp(-((d - 0.62) ** 2) * 5) * 0.75; }
    px[o] = 127.5 + (bx / REACH) * 127; px[o + 1] = 127.5 + (bz / REACH) * 127; px[o + 2] = Math.min(1, foam) * 255; px[o + 3] = Math.min(1, gold) * 255;
  }
  return px;
}
export function plan(px: Uint8Array<ArrayBuffer> | null): DataTexture {
  const t = new DataTexture(px, N, N, RGBAFormat); t.magFilter = t.minFilter = LinearFilter; t.needsUpdate = true; return t;
}
/** What a hammer leaves in a sheet of metal: slopes in red and green. */
const M = 256;
export function dentPoints(): Uint8Array<ArrayBuffer> {
  const h = new Float32Array(M * M), px = new Uint8Array(M * M * 4), rng = new Rng(3), at = (x: number, y: number) => ((y + M) % M) * M + ((x + M) % M);
  for (let n = 0; n < 620; n++) { const x = rng.next() * M, y = rng.next() * M, r = 7 + rng.next() * 8, k = 0.5 + rng.next() * 0.5; for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) { const d = (i * i + j * j) / (r * r); if (d < 1) { const o = at(Math.round(x) + i, Math.round(y) + j); h[o] = Math.min(h[o], -k * (1 - d)); } } }
  for (let y = 0, o = 0; y < M; y++) for (let x = 0; x < M; x++, o += 4) { px[o] = 127.5 + Math.max(-1, Math.min(1, (h[at(x + 1, y)] - h[at(x - 1, y)]) * 3)) * 127; px[o + 1] = 127.5 + Math.max(-1, Math.min(1, (h[at(x, y + 1)] - h[at(x, y - 1)]) * 3)) * 127; px[o + 2] = px[o + 3] = 255; }
  return px;
}
export function dents(px: Uint8Array<ArrayBuffer> | null): DataTexture {
  const t = new DataTexture(px, M, M, RGBAFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Both basins and what is in the shells, flat: x and z, the height without and with water, and which it is: 0 outside, 1 inside, 2 and on the shells. */
function mirrors(): BufferGeometry {
  const at: number[] = [], high: number[] = [], fold: number[] = [], index: number[] = [], n = 96, corner = (x: number, z: number, low: number, up: number, which: number, k = 0, bend = 0) => { at.push(x, k, z); high.push(low, up, which); fold.push(bend); return at.length / 3 - 1; };
  const ring = (radii: readonly number[], low: number, up: number, which: number) => { const from = at.length / 3; for (const r of radii) for (let i = 0; i < n; i++) corner(r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI), low, up, which); for (let k = 0; k + 1 < radii.length; k++) for (let i = 0; i < n; i++) { const a = from + k * n + i, b = from + k * n + ((i + 1) % n); index.push(a, b, a + n, b, b + n, a + n); } };
  ring([B.inner - 0.03, 8, B.pool + 0.02], B.yPool, B.wPool, 0); ring([0.01, 2, 4, B.inner - 0.22], B.yInner, B.wInner, 1);
  // of a shell: how far out it is instead of the height, and where its sheets are bent; dry it is a funnel, and the water fills it
  ARMS.forEach(({ x, z, y, edge, size }, i) => { const mid = corner(x, z, y - 0.5 * size, y - 0.03, 2 + i), own = edge.map((p) => corner(x + (p.x - x) * 0.965, z + (p.z - z) * 0.965, y - 0.05, y - 0.03, 2 + i, 1, p.corner ? 1 : 0)); own.forEach((a, k) => index.push(mid, own[(k + 1) % own.length], a)); });
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setAttribute('aHigh', new Float32BufferAttribute(high, 3)); g.setAttribute('aFold', new Float32BufferAttribute(fold, 1)); g.setIndex(index); return g;
}

export interface Water { pools: { geometry: BufferGeometry; material: ShaderMaterial }; falls: { geometry: InstancedBufferGeometry; material: ShaderMaterial }; drops: { geometry: BufferGeometry; material: ShaderMaterial }; mist: { geometry: InstancedBufferGeometry; material: ShaderMaterial }; all: readonly Stream[] }

/** Everything that is wet. `own`: what the fountain has for all its shaders; `map`: its `plan`. */
export function water(d: Disposer, s: Shared, own: Record<string, { value: unknown }>, map: { value: DataTexture }): Water {
  const all = streams(), rng = new Rng(17), shared = { ...own, uTime: s.uniforms.uTime, uStill, uFine }, seen = { ...shared, ...s.around, uGlow: s.uniforms.uGlow, uHaze: s.uniforms.uHaze };
  const FOG_V = '#include <fog_vertex>', loop = `const vec4 ARM[ ${SHELLS.length} ] = vec4[]( ${ARMS.map((a) => glsl([a.x, a.y, a.z, a.size])).join(', ')} );`;
  const pools = d.add(new ShaderMaterial({
    uniforms: { ...fog(), ...seen, uMap: map }, fog: true, side: 2,
    vertexShader: /* glsl */`
      attribute vec3 aHigh; attribute float aFold; uniform vec3 uFoot; uniform float uClock; varying vec3 vP, vSpot; varying vec2 vShell; varying float vWhich, vFull, vDeep;
      #include <fog_pars_vertex>
      void main() {
        vShell = vec2( position.y, aFold ); vWhich = aHigh.z; vFull = vWhich < 0.5 ? smoothstep( ${f(FILL.outer[0])}, ${f(FILL.outer[1])}, uClock ) : vWhich < 1.5 ? smoothstep( ${f(FILL.inner[0])}, ${f(FILL.inner[1])}, uClock ) : smoothstep( 0.0, 1.0, ( uClock - 0.8 - ( vWhich - 2.0 ) * 0.42 ) / 0.8 );
        vP = vec3( position.x, mix( aHigh.x, aHigh.y, vFull ), position.z ); vDeep = vP.y - aHigh.x; vSpot = ( modelMatrix * vec4( vP + uFoot, 1.0 ) ).xyz; vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
        ${FOG_V}
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec3 uHaze, uFoot, uMe; varying vec3 vP, vSpot; varying vec2 vShell; varying float vWhich, vFull, vDeep;
      #include <fog_pars_fragment>
      ${GLOW_GLSL} ${DUSK_GLSL} ${AROUND_GLSL} ${SPRING_GLSL} ${BAND_GLSL} ${loop}
      float die( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      /** slope of the surface: long waves, rings around where water comes down and around whoever wades in it, rain */
      vec2 slope( vec2 p, vec4 m, float near ) {
        vec2 s = 0.035 * vec2( cos( p.x * 3.1 + p.y * 1.7 + uTime * 1.9 ) + cos( p.x * 5.3 - p.y * 2.9 - uTime * 2.7 ), cos( p.y * 3.7 - p.x * 1.3 - uTime * 2.1 ) + cos( p.y * 6.1 + p.x * 2.3 + uTime * 3.1 ) );
        vec2 to = ( m.rg * 2.0 - 1.004 ) * ${f(REACH)}; float d = length( to ); s += to / max( d, 0.02 ) * sin( d * 27.0 - uTime * 11.0 ) * 0.2 * exp( - d * 2.6 ) * near;
        vec2 e = p - uMe.xz; float l = length( e ); s += e / max( l, 0.02 ) * sin( l * 19.0 - uTime * 9.0 ) * 0.22 * exp( - l * 1.5 ) * uMe.y;
        #ifdef FINE
        vec2 cell = floor( p / 0.55 ), q = fract( p / 0.55 ) - 0.5; float h = die( cell ), t = fract( uTime * 0.9 + h ), k = length( q - ( vec2( h, fract( h * 17.0 ) ) - 0.5 ) * 0.4 ); s += normalize( q + 1e-4 ) * sin( ( k - t * 0.42 ) * 70.0 ) * 0.22 * exp( - abs( k - t * 0.42 ) * 22.0 ) * ( 1.0 - t ) * near;
        #endif
        return s;
      }
      /** little tiles in rings, in every green and blue; leaves and dust as long as no water runs */
      vec3 bottom( vec2 p, float r, float a, bool outside ) {
        float row = r / 0.09, turn = floor( row ), n = floor( 6.28319 * ( turn + 0.5 ) * 0.09 / 0.22 ), col = ( a / 6.28319 + 0.5 ) * n + 0.5 * mod( turn, 2.0 ), id = die( vec2( turn, mod( floor( col ), n ) ) ), w = fwidth( row ); vec2 e = abs( vec2( fract( row ), fract( col ) ) - 0.5 );
        vec3 c = mix( vec3( 0.04, 0.25, 0.26 ), vec3( 0.08, 0.37, 0.33 ), id ); c = mix( c, vec3( 0.03, 0.17, 0.25 ), step( 0.88, fract( id * 7.3 ) ) ); c = mix( c, vec3( 0.05, 0.29, 0.28 ), smoothstep( 0.3, 1.1, w ) ); c *= 1.0 - 0.55 * smoothstep( 0.42, 0.47, max( e.x, e.y ) ) * ( 1.0 - smoothstep( 0.15, 0.6, w ) );
        vec4 big = texture( uFine, vec3( p / 4.3, 0.0 ) ); float dirt = 1.0 - smoothstep( 6.0, 11.0, uClock ); c *= mix( 0.8 + 0.4 * big.r, 0.45 + 0.3 * big.r, dirt ); c = mix( c, vec3( 0.075, 0.06, 0.045 ), dirt * smoothstep( 0.35, 0.8, big.g * 0.7 + 0.3 * big.a ) * 0.85 );
        for ( float k = 0.0; k < 2.0; k++ ) { // each leaf lies in a square of its own
          vec2 g = p / ( 0.34 + 0.1 * k ) + k * 7.7, q = floor( g ); float h = die( q + k * 31.0 ), t = h * 40.0; vec2 l = fract( g ) - 0.5 - ( vec2( fract( h * 9.1 ), fract( h * 23.7 ) ) - 0.5 ) * 0.35; l = vec2( l.x * cos( t ) - l.y * sin( t ), l.x * sin( t ) + l.y * cos( t ) );
          float heap = smoothstep( 0.45, 0.75, big.g ) + ( outside ? 0.5 - 0.5 * smoothstep( 0.2, 1.1, min( r - ${f(B.inner)}, ${f(B.pool)} - r ) ) : 0.0 ), leaf = 0.17 * ( 1.0 - l.x * l.x / 0.073 ) - abs( l.y ); c = mix( c, mix( vec3( 0.16, 0.07, 0.02 ), vec3( 0.3, 0.17, 0.04 ), fract( h * 5.0 ) ) * ( 0.6 + 0.4 * smoothstep( 0.0, 0.03, abs( l.y ) ) ), step( h, 0.12 + heap * 0.6 ) * smoothstep( 0.0, 0.03, leaf ) * dirt );
        }
        return c;
      }
      void main() {
        vec3 v = normalize( cameraPosition - vSpot ), n = vec3( 0.0, 1.0, 0.0 ); vec2 p = vP.xz; float r = length( p ), a = atan( p.y, p.x ), away = distance( cameraPosition, vSpot ), near = 1.0 - smoothstep( 25.0, 90.0, away ), wet = smoothstep( 0.0, 0.12, vFull ); bool shell = vWhich > 1.5, outside = vWhich < 0.5; vec3 glow = glowAt( uFoot.xz + p );
        vec4 m = texture2D( uMap, p / ${f(2 * HALF)} + 0.5 ); int own = int( vWhich - 1.5 ); if ( shell ) { vec2 to = p - ARM[ own ].xz; m = vec4( 0.5, 0.5, ( 1.0 - smoothstep( 0.03, 0.16, abs( length( to ) - 0.32 ) ) ) * 0.55, 0.8 ); }
        vec2 s = slope( p, m, near ) * wet * ( 0.4 + 0.6 * near ); n = normalize( vec3( - s.x, 1.0, - s.y ) ); if ( v.y < 0.0 ) n = - n;
        // the ground, where the ray that is bent at the surface meets it
        vec3 bent = refract( - v, normalize( n + vec3( 0.0, 0.8, 0.0 ) ), 0.75 ); vec2 q = p + bent.xz / max( 0.25, abs( bent.y ) ) * vDeep; float qr = length( q ), qa = atan( q.y, q.x ), gold = lampAt( ${f(B.wInner)} ) * m.a, sea = seaAt( qa ), lines = dance( q * 1.7 + s );
        vec3 night = dusk( vec3( 0.0, 1.0, 0.0 ), glow, 0.0, outside ? 0.9 : 0.55 ), hue = tint( qa ), light, c;
        if ( shell ) { // a funnel of bent copper, deepest in the middle, where its lamp is; the ray goes on under water until it meets the sheet
          vec2 out_ = p - ARM[ own ].xz; float size = ARM[ own ].w, wide = length( out_ ) / max( 0.04, vShell.x ), deep = ( 0.5 * size * ( 1.0 - vShell.x ) + 0.05 ) * vFull; vec2 on = out_ + bent.xz / max( 0.3, abs( bent.y ) ) * deep * 0.8; float k = min( 1.0, length( on ) / wide ), bend = vShell.y / max( 0.05, vShell.x ); vec2 way = on / max( 0.02, length( on ) );
          vec4 old = texture( uFine, vec3( q / 2.6, 0.0 ) ); float lamp = lampAt( ARM[ own ].y ), side = 0.5 + 0.5 * dot( way, - v.xz ), ray = dance( on * 2.1 + s * 1.5 ), film = texture( uFine, vec3( atan( out_.y, out_.x ) * 3.0, vShell.x * 0.3 - uTime * 0.2, 0.0 ) ).r; vec3 sea = mix( vec3( 0.03, 0.55, 0.6 ), tint( atan( ARM[ own ].z, ARM[ own ].x ) ), 0.6 );
          vec3 metal = mix( vec3( 0.62, 0.27, 0.12 ), vec3( 0.13, 0.36, 0.3 ), smoothstep( 0.5, 0.85, old.r ) * 0.7 ) * ( 0.55 + 0.6 * side ) * ( 1.0 - 0.45 * smoothstep( 0.55, 1.0, bend ) + 0.35 * smoothstep( 0.35, 0.6, bend ) * ( 1.0 - smoothstep( 0.6, 0.85, bend ) ) );
          light = ( sea * ( 0.25 + 2.6 * exp( - k * k * 5.0 ) ) + vec3( 1.0, 0.62, 0.28 ) * 0.4 ) * lamp * ( 0.85 + 0.5 * ray ); float dim = exp( - deep * 2.4 );
          c = metal * ( night * mix( 0.4, 0.8, wet ) + light ) * ( 0.3 + 0.7 * dim ) + sea * lamp * ( 1.0 - dim ) * ( 0.22 + 0.9 * exp( - k * k * 7.0 ) ); c += ( sea + 0.35 ) * lamp * smoothstep( 0.5, 1.0, vShell.x ) * smoothstep( 0.45, 0.95, film ) * 0.3; }
        else {
          // forty lamps in the pool outside; inside those below the shells, and a few coloured ones along the wall
          float lamp = outside ? abs( fract( qa / 6.28319 * 40.0 + 0.5 ) - 0.5 ) * 6.28319 * 9.3 / 40.0 : 9.0, spot = outside ? length( vec2( lamp, qr - 9.3 ) ) : 9.0, wide = outside ? 0.32 + 0.55 * exp( - abs( qr - 8.6 ) * 0.7 ) + 0.5 * exp( - ( qr - ${f(B.inner)} ) * 1.6 ) : 0.3 + 0.6 * exp( - ( ${f(B.inner - 0.2)} - qr ) * 1.1 );
          light = hue * sea * ( wide * ( 0.75 + 1.5 * lines ) + 2.4 * exp( - spot * spot * 9.0 ) ) + vec3( 1.0, 0.62, 0.22 ) * gold * ( 0.8 + 1.5 * lines ); c = bottom( q, qr, qa, outside ) * ( night * mix( 1.0, 0.7, wet ) + light * 1.75 );
          c += ( hue * sea * ( 0.05 + 0.12 * wide ) + vec3( 0.4, 0.22, 0.07 ) * gold * 0.25 ) * wet * ( 1.0 + min( 3.0, vDeep / max( 0.2, abs( bent.y ) ) ) ); if ( outside ) c += hue * sea * 5.0 * ( 1.0 - smoothstep( 0.05, 0.075, length( vec2( lamp, r - 9.3 ) ) ) ) * wet;
        }
        if ( wet > 0.0 ) {
          vec3 k = reflect( - v, n ); k.y = abs( k.y ); float edge = 0.02 + 0.98 * pow( max( 0.0, 1.0 - max( 0.0, dot( n, v ) ) ), 5.0 ); vec3 seen = mix( vec3( 0.05, 0.04, 0.13 ) + uHaze * 0.7, vec3( 0.02, 0.025, 0.07 ), smoothstep( 0.0, 0.6, k.y ) );
          #ifdef FINE
          vec4 city = cityIn( vSpot, k, 1.5 ); seen = mix( seen, seen * 0.35 + city.rgb, city.a );
          float first = 1e3, kk = dot( k.xz, k.xz );
          if ( outside ) { // the picture on the band
            float b = dot( p, k.xz ), q0 = b * b - kk * ( r * r - ${f(B.inner ** 2)} ); if ( q0 > 0.0 && b < 0.0 ) { float t = ( - b - sqrt( q0 ) ) / max( 1e-4, kk ), y = vP.y + k.y * t; if ( y < ${f(B.yRim)} ) { vec2 w = p + k.xz * t; float at = atan( w.y, w.x ); seen = textureLod( uBand, bandUv( 1.0 - at / 6.28319, ( y - 0.48 ) / ${f(B.yRim - 0.05 - 0.48)} ), 1.5 + min( 3.0, away * 0.08 ) ).rgb * ( night * 0.8 + ( tint( at ) * 0.35 + 0.85 ) * seaAt( at ) * 0.75 ); first = t; } }
          }
          for ( int i = 0; i < ${SHELLS.length}; i++ ) { // the shells with their gold, and their columns
            vec4 e = ARM[ i ]; vec2 w = e.xz - p; float t = ( e.y - 0.25 * e.w - vP.y ) / max( 1e-3, k.y ), at = dot( w, k.xz ) / max( 1e-4, kk ), y = vP.y + k.y * at, side = length( w - k.xz * at );
            if ( t > 0.0 && t < first ) { float o = length( w - k.xz * t ) / ( 0.95 * e.w ); if ( o < 1.0 ) { seen = vec3( 1.0, 0.52, 0.2 ) * lampAt( e.y ) * ( 0.55 + 0.6 * ( 1.0 - o ) ) + vec3( 0.03, 0.02, 0.02 ); first = t; } }
            if ( at > 0.05 && at < first && side < 0.21 && y < e.y - 0.4 ) { seen = vec3( 1.0, 0.5, 0.18 ) * lampAt( y ) * ( 0.15 + 0.6 * smoothstep( 1.7, 2.6, y ) ) * sqrt( max( 0.0, 1.0 - side * side * 22.0 ) ) + vec3( 0.02, 0.015, 0.015 ); first = at; }
          }
          #endif
          c = mix( c, seen, edge * wet );
          // foam where it comes down, broken into bubbles, and along the walls
          vec4 b = texture( uFine, vec3( p * 3.1 + vec2( 0.09, -0.07 ) * uTime, 0.0 ) ), b2 = texture( uFine, vec3( p.yx * 7.3 - vec2( 0.13, 0.08 ) * uTime, 0.0 ) ); float white = m.b * ( 0.45 + 0.75 * b2.r ), wall = shell ? 0.0 : 0.5 - 0.5 * smoothstep( 0.0, 0.07, outside ? min( r - ${f(B.inner)}, ${f(B.pool)} - r ) : ${f(B.inner - 0.24)} - r );
          float foam = smoothstep( 0.45, 1.05, white + 0.4 * b.r * smoothstep( 0.02, 0.2, m.b ) + wall * b2.g ) * wet * smoothstep( 7.0, 10.0, uClock + ( outside ? 0.0 : 3.0 ) + ( shell ? 9.0 : 0.0 ) );
          c = mix( c, vec3( 0.75, 0.8, 0.82 ) * ( night * 0.9 + hue * sea * ( outside ? 0.9 : 0.45 ) + vec3( 1.0, 0.7, 0.36 ) * ( shell ? 0.5 * lampAt( vP.y ) : gold * 1.1 + 0.12 * lampAt( 2.0 ) ) ), foam * 0.8 );
        }
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  }));

  // --- what falls
  const strip = d.add(new InstancedBufferGeometry()), STEPS = 10, uv: number[] = [], index: number[] = []; for (let i = 0; i <= STEPS; i++) { uv.push(-1, i / STEPS, 1, i / STEPS); if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
  strip.setAttribute('position', new BufferAttribute(new Float32Array(uv.length * 1.5), 3)); strip.setAttribute('aStrip', new Float32BufferAttribute(uv, 2)); strip.setIndex(index);
  // every third first: weak devices only take the beginning of the list
  const order = [...all.filter((_, i) => i % 5 < 3), ...all.filter((_, i) => i % 5 > 2)], put = (name: string, of: (s: Stream) => readonly number[]) => strip.setAttribute(name, new InstancedBufferAttribute(new Float32Array(order.flatMap((e) => [...of(e)])), 4));
  put('aFrom', (e) => [e.x, e.y, e.z, e.t]); put('aGo', (e) => [e.vx, e.vy, e.vz, e.wide]); put('aOwn', (e) => [rng.next(), e.from, { spill: 0, jet: 1, flower: 2 }[e.kind], e.into === 'outer' ? 1 : 0]);
  /** Light on something that is white and thin: gold from below the shells, colour from the water, and what the city gives. */
  const LIT = /* glsl */`vec3 lightOn( vec3 p, vec3 city ) { float a = atan( p.z, p.x ), in_ = 1.0 - smoothstep( 5.0, 6.4, length( p.xz ) ), h = max( 0.0, p.y - 1.6 ); return vec3( 0.09, 0.105, 0.19 ) + city * 0.35 + vec3( 1.0, 0.66, 0.3 ) * in_ * lampAt( p.y ) * ( 0.2 + 0.5 * exp( - h * 0.6 ) ) + ( tint( a ) + 0.12 ) * seaAt( a ) * mix( 1.5 * exp( - max( 0.0, p.y - 0.5 ) * 0.8 ), 0.4 * exp( - h * 0.5 ), in_ ); }`;
  const veil = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: 2 } as const, city = { uGlow: s.uniforms.uGlow };
  const falls = d.add(new ShaderMaterial({
    ...veil, uniforms: { ...shared, ...city },
    vertexShader: /* glsl */`
      attribute vec2 aStrip; attribute vec4 aFrom, aGo, aOwn; uniform vec3 uFoot; varying vec3 vC; varying vec4 vOwn; varying vec2 vS; varying float vT, vThin; ${GLOW_GLSL} ${SPRING_GLSL} ${LIT}
      void main() {
        // the first water runs ahead, and when the valve is closed the last follows it
        float on = clamp( ( uClock - aOwn.y ) / aFrom.w, 0.0, 1.0 ), s = aStrip.y * on, t = s * aFrom.w; vec3 p = aFrom.xyz + aGo.xyz * t; p.y -= ${f(G / 2)} * t * t; vec3 way = aGo.xyz - vec3( 0.0, ${G.toFixed(2)} * t, 0.0 );
        p.xz += vec2( sin( uTime * 5.0 - t * 14.0 + aOwn.x * 40.0 ), cos( uTime * 4.3 - t * 12.0 + aOwn.x * 60.0 ) ) * 0.035 * t * t;
        vec3 at = ( modelMatrix * vec4( p + uFoot, 1.0 ) ).xyz, eye = cameraPosition - at; float far = length( eye ), w = aGo.w * ( 0.75 + 0.7 * t ), least = far * 0.0011; vThin = min( 1.0, w / least ); w = max( w, least );
        vec3 side = cross( normalize( way + vec3( 0.0, -1e-3, 0.0 ) ), eye / far ); at += side / max( 0.2, length( side ) ) * aStrip.x * w * 0.5; gl_Position = on > 0.0 ? projectionMatrix * viewMatrix * vec4( at, 1.0 ) : vec4( 0.0, 0.0, 2.0, 1.0 );
        vC = lightOn( p, glowAt( uFoot.xz + p.xz ) ) * exp( - far * far * 0.00002 ); vOwn = aOwn; vS = vec2( aStrip.x, s ); vT = t; vThin *= 1.0 - smoothstep( 110.0, 150.0, far );
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC; varying vec4 vOwn; varying vec2 vS; varying float vT, vThin; ${SPRING_GLSL}
      void main() {
        // the pattern is part of the water: it was made when that left the rim and falls with it
        float born = uTime - vT, u = vS.x; vec4 a = texture( uFine, vec3( u * 0.07 + vOwn.x * 9.0, born * 0.9 + vOwn.x * 5.0, 0.0 ) ), b = texture( uFine, vec3( u * 0.19 - vOwn.x * 7.0, born * 2.7, 0.0 ) );
        float torn = smoothstep( 0.15, 1.0, vS.y ), body = a.r * 0.6 + b.b * 0.4, k = smoothstep( mix( 0.18, 0.5, torn ), mix( 0.5, 0.85, torn ), body + ( vOwn.z > 0.5 ? 0.18 : 0.0 ) ) * ( 1.0 - u * u ), core = pow( max( 0.0, 1.0 - abs( u * 1.6 - ( a.g - 0.5 ) * 1.4 ) ), 4.0 );
        float al = ( 0.55 * k + 0.35 * core * ( 0.4 + 0.6 * b.r ) ) * vThin * smoothstep( 0.0, 0.03, vS.y + 0.02 ); if ( al < 0.004 ) discard;
        gl_FragColor = vec4( vC * al * ( 1.0 + 1.6 * core * b.r ), al * 0.45 );
      }`,
  }));

  // --- what jumps up again where it comes down
  const each = 4, drops = d.add(new BufferGeometry()), where: number[] = [], mine: number[] = []; for (let k = 0; k < each; k++) for (const e of order) { const [x, y, z] = landing(e); where.push(x, y + 0.02, z); mine.push(rng.next(), rng.next(), e.from + e.t, e.kind === 'spill' ? 1 : 0.7); }
  drops.setAttribute('position', new Float32BufferAttribute(where, 3)); drops.setAttribute('aOwn', new Float32BufferAttribute(mine, 4));
  const spray = d.add(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...shared, ...city },
    vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform vec3 uFoot; varying vec3 vC; ${GLOW_GLSL} ${SPRING_GLSL} ${LIT}
      void main() {
        float run = uTime * ( 1.7 + aOwn.x ) + aOwn.y * 9.0, k = floor( run ), luck = fract( sin( k * 12.9898 + aOwn.x * 78.233 ) * 43758.5453 ), t = fract( run ) * 0.42, a = luck * 6.28319 + aOwn.y * 30.0, go = 0.25 + 0.6 * fract( luck * 7.0 ), up = ( 0.9 + 1.1 * fract( luck * 13.0 ) ) * aOwn.w;
        vec3 p = position + vec3( cos( a ) * go * t, up * t - ${f(G / 2)} * t * t, sin( a ) * go * t ); vec4 mv = viewMatrix * modelMatrix * vec4( p + uFoot, 1.0 ); float far = - mv.z;
        gl_Position = uClock > aOwn.z && p.y >= position.y - 0.03 ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 ); gl_PointSize = clamp( ( 14.0 + 14.0 * luck ) / far, 1.0, 9.0 ); vC = lightOn( p, glowAt( uFoot.xz + p.xz ) ) * ( 0.55 + 0.5 * luck ) * ( 1.0 - smoothstep( 18.0, 60.0, far ) );
      }`,
    fragmentShader: 'varying vec3 vC; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vC * max( 0.0, exp( - r * r * 3.5 ) - 0.03 ), 1.0 ); }',
  }));

  // --- and what hangs in the air
  const cloud = d.add(new InstancedBufferGeometry()); cloud.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); cloud.setIndex([0, 1, 2, 0, 2, 3]);
  cloud.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2 * 3, r = 1.2 + ((i * 5) % 7) * 0.6; return [r * Math.cos(a), 1.5 + ((i * 3) % 5) * 0.45, r * Math.sin(a), rng.next()]; }).flat()), 4));
  const mist = d.add(new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...shared, ...city },
    vertexShader: /* glsl */`
      attribute vec4 aAt; uniform vec3 uFoot; varying vec3 vC; varying vec2 vQ; varying float vOwn; ${GLOW_GLSL} ${SPRING_GLSL} ${LIT}
      void main() {
        float t = fract( uTime * 0.06 + aAt.w ), size = 1.1 + 1.3 * t; vec3 p = aAt.xyz + vec3( 0.87, 0.35, 0.49 ) * t * 1.6; vec4 mv = viewMatrix * modelMatrix * vec4( p + uFoot, 1.0 ); float far = - mv.z; mv.xy += position.xy * size; gl_Position = projectionMatrix * mv; vQ = position.xy; vOwn = aAt.w;
        vC = lightOn( p, glowAt( uFoot.xz + p.xz ) ) * 0.085 * sin( t * 3.14159 ) * smoothstep( 8.0, 12.0, uClock ) * smoothstep( 1.5, 5.0, far ) * ( 1.0 - smoothstep( 60.0, 110.0, far ) );
      }`,
    fragmentShader: `varying vec3 vC; varying vec2 vQ; varying float vOwn; ${SPRING_GLSL} void main() { float r = dot( vQ, vQ ), n = texture( uFine, vec3( vQ * 0.11 + vOwn * 3.0 + vec2( 0.0, - uTime * 0.02 ), 0.0 ) ).r; gl_FragColor = vec4( vC * max( 0.0, 1.0 - r ) * smoothstep( 0.15, 0.9, n ), 1.0 ); }`,
  }));
  return { pools: { geometry: d.add(mirrors()), material: pools }, falls: { geometry: strip, material: falls }, drops: { geometry: drops, material: spray }, mist: { geometry: cloud, material: mist }, all: order };
}
