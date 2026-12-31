import { InstancedBufferGeometry, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, type Texture } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { MEMORIAL, SURF } from '../../city/format';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { copies, EACH } from './PropsNear';
import { uVeil } from './LifeField';
import { GLOW_GLSL, type Shared } from './shared';

/** Nothing of the air comes nearer to the memorial for the murdered Jews of Europe than this. */
const APART = 62;
export const fromMemorial = (x: number, z: number): number => Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1));
/** Metres between two patches, the largest of them, and how far away they are seen. */
const CELL = 12.5, WIDE = 13, FAR = 190;

export interface Wall { ring: readonly number[]; x0: number; z0: number; x1: number; z1: number; base: number; top: number }
/** Metres to the next wall, 0 inside of a house and never more than `most`. A patch that is cut by a wall would show a line there. */
export function room(walls: readonly Wall[], x: number, z: number, y: number, most: number): number {
  let best = most * most;
  for (const { ring: r, x0, z0, x1, z1, base, top } of walls) {
    if (x < x0 - most || x > x1 + most || z < z0 - most || z > z1 + most || top < y + 0.6 || base > y + 3) continue;
    let inside = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const ax = r[j], az = r[j + 1], ex = r[i] - ax, ez = r[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), dx = x - ax - ex * t, dz = z - az - ez * t;
      best = Math.min(best, dx * dx + dz * dz);
      if (az > z !== az + ez > z && x < ax + (ex * (z - az)) / ez) inside = !inside;
    }
    if (inside) return 0;
  }
  return Math.sqrt(best);
}

/** What stands in the way in a chunk, without trunks and posts, with the box around each. */
export const wallsOf = (c: Chunk): Wall[] => c.solids.filter((s) => !s.thin).map(({ ring, base, top }) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); } return { ring, x0, z0, x1, z1, base, top }; });

/** Where mist lies in a chunk: thick over the river and between the trees of the park, thin over the streets. For each patch x, y, z, half its width; density, height, a number of its own, and 1 for steam that rises from below the road. */
function patches(c: Chunk): Float32Array {
  const { a: { surf }, water } = c.city!, ox = c.cx * CHUNK, oz = c.cz * CHUNK, n = Math.round(CHUNK / CELL), step = CHUNK / n, rng = new Rng((c.cx + 64) * 613 + (c.cz + 64) * 71), walls = wallsOf(c), out: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.15 + rng.next() * 0.7) * step, z = (j + 0.15 + rng.next() * 0.7) * step, luck = rng.next(), own = rng.next();
    if (fromMemorial(ox + x, oz + z) < APART + WIDE) continue;
    const at = Math.round(z * 2) * SURF + Math.round(x * 2), road = (surf[at] - 128) / 8, green = surf[SURF * SURF + at] > 128, deep = (surf[2 * SURF * SURF + at] - 128) / 8, wet = deep > 0 && water !== null, park = green && ox + x < -110;
    if (luck > (wet ? 1 : park ? 0.8 : green ? 0.6 : 0.42)) continue;
    const y = wet ? water : c.heights[Math.round((z / CHUNK) * CELLS) * (CELLS + 1) + Math.round((x / CHUNK) * CELLS)];
    // where the road is narrow enough to be left alone by cars a hole lets off steam
    if (road > 0.6 && road < 3 && own < 0.3) { out.push(ox + x, y, oz + z, 1.5, 1, 4.5 + luck * 9, own * 3.3, 1); continue; }
    const wide = Math.min(room(walls, x, z, y, WIDE / 0.8) * 0.8, wet ? deep + 4 : WIDE);
    if (wide > 2.5) out.push(ox + x, y, oz + z, wide, wet ? 1 : park ? 0.85 : green ? 0.65 : 0.5, Math.min(wet ? 4.6 : park ? 4 : 2.8, wide * 0.42) * (0.8 + own * 0.5), own, 0);
  }
  return new Float32Array(out);
}

/** Low mist that takes the colour of the light below it, and steam. Upright pictures that turn to the camera, all of them in one call. */
export class AirMist {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly pieces = new Map<string, Float32Array>();
  private readonly shape = new PlaneGeometry(2, 1).translate(0, 0.5, 0).deleteAttribute('normal').deleteAttribute('uv');
  private stale = false;
  private share = 1;

  constructor(d: Disposer, { uniforms: { uTime, uGlow, uHaze } }: Shared, noise: Texture) {
    this.mesh = new Mesh(new InstancedBufferGeometry(), d.add(new ShaderMaterial({
      uniforms: { uTime, uGlow, uVeil, uHaze, uNoise: { value: noise } }, transparent: true, depthWrite: false, blending: NormalBlending, premultipliedAlpha: true,
      vertexShader: /* glsl */`attribute vec4 aAt, aBy; uniform float uTime; varying vec2 vUv, vSize; varying vec3 vP; varying float vA, vSteam, vOwn;
        void main() {
          float r = aAt.w, own = aBy.z; vec3 at = aAt.xyz; vSteam = aBy.w; vOwn = own;
          // the wind moves it to and fro, never so far that it meets the wall it was kept away from
          at.xz += ( 1.0 - vSteam ) * r * 0.22 * vec2( sin( uTime * 0.07 + own * 40.0 ), cos( uTime * 0.055 + own * 71.0 ) );
          vec2 to = cameraPosition.xz - at.xz; float d = length( to ); to /= max( d, 0.01 );
          vA = aBy.x * mix( smoothstep( r * 0.4 + 1.5, r * 0.7 + 8.0, d ), smoothstep( 2.0, 7.0, d ), vSteam ) * ( 1.0 - smoothstep( ${(FAR * 0.55).toFixed(1)}, ${FAR}.0, d ) );
          vUv = vec2( position.x, position.y ); vSize = vec2( r, aBy.y );
          vP = at + vec3( to.y, 0.0, - to.x ) * position.x * r; vP.y = position.y * aBy.y;
          gl_Position = vA < 0.004 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * modelMatrix * vec4( vP.x, at.y + vP.y, vP.z, 1.0 );
        }`,
      fragmentShader: /* glsl */`${GLOW_GLSL}
        varying vec2 vUv, vSize; varying vec3 vP; varying float vA, vSteam, vOwn; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uHaze;
        vec4 tap( vec2 p ) { vec2 i = floor( p ), f = p - i; return texture2D( uNoise, ( i + f * f * ( 3.0 - 2.0 * f ) + 0.5 ) / 128.0 ); }
        void main() {
          float h = vUv.y, x = vUv.x, a; vec2 q = vec2( x * vSize.x, h * vSize.y ) + vOwn * 97.0;
          vec3 light = min( glowAt( vP.xz ), vec3( 2.2 ) );
          if ( vSteam < 0.5 ) {
            q.x += uTime * 0.22; float n = tap( q * vec2( 0.3, 0.75 ) ).r * 0.62 + tap( q * vec2( 0.8, 1.6 ) - uTime * vec2( 0.09, 0.05 ) ).g * 0.38, s = 1.0 - x * x;
            // rises from nothing at the ground and frays out above
            a = smoothstep( 0.3, 0.85, n + 0.22 - h * 0.55 ) * s * s * smoothstep( 0.0, 0.3, h ) * ( 1.0 - smoothstep( 0.5, 1.0, h ) ) * 0.9;
            light = uHaze * 1.2 + vec3( 0.015, 0.045, 0.07 ) + light * ( 0.12 + 0.75 * exp( - vP.y * 0.5 ) );
          } else {
            q.y -= uTime * 1.15; float bend = ( tap( q * 0.45 ).b - 0.5 ) * h * 1.1, s = ( x + bend ) / ( 0.16 + 0.8 * h ), n = tap( q * vec2( 1.3, 0.9 ) ).r * 0.6 + tap( q * vec2( 3.1, 2.0 ) ).g * 0.4;
            s = max( 0.0, 1.0 - s * s ) * ( 1.0 - smoothstep( 0.7, 1.0, abs( x ) ) ); a = s * smoothstep( 0.22, 0.75, n ) * smoothstep( 0.0, 0.22, h ) * ( 1.0 - h ) * ( 1.0 - h ) * 1.15;
            light = uHaze * 2.4 + vec3( 0.05, 0.06, 0.1 ) + light * 1.5 / ( 1.0 + 1.1 * max( light.r, max( light.g, light.b ) ) );
          }
          a *= vA; gl_FragColor = vec4( light * a, a * 0.6 );
        }`,
    })));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
  }

  add(c: Chunk, key: string) { this.pieces.set(key, patches(c)); this.stale = true; }
  remove(key: string) { if (this.pieces.delete(key)) this.stale = true; }
  quality(q: QualityProfile) { const share = Math.min(1, q.density); if (share !== this.share) { this.share = share; this.stale = true; } }

  /** Puts the patches of all pieces into one list; done once however many pieces came or went. */
  update() {
    if (!this.stale) return;
    this.stale = false;
    const all = [...this.pieces.values()], data = new Float32Array(all.reduce((n, p) => n + p.length, 0));
    let k = 0;
    for (const p of all) for (let i = 0; i < p.length; i += EACH) if (((i / EACH) * 0.618) % 1 < this.share) { for (let j = 0; j < EACH; j++) data[k + j] = p[i + j]; k += EACH; }
    this.mesh.geometry.dispose(); this.mesh.geometry = copies(this.shape.clone(), data.subarray(0, k)).geometry; this.mesh.visible = k > 0;
  }
  dispose() { this.mesh.geometry.dispose(); this.pieces.clear(); }
}
