import { LIFE_GLSL, uLife } from './LifeField';
import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { SIGN } from '../../city/format';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { fromMemorial } from './AirMist';
import { copies } from './PropsNear';
import type { Shared } from './shared';
import { outward } from './SignsPlace';
import { NEON_GLSL } from './SkyDome';

/** One sheet that leans out from the sign to the pavement, seen from the front, and five upright ones across it, seen from the side. x: along the sign, or 2 and more for the upright ones; y: down; z: out. */
function shape(): BufferGeometry {
  const at = [-1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1], idx = [0, 1, 2, 0, 2, 3];
  for (let i = 0; i < 5; i++) { const n = at.length / 3, u = 2 + i; at.push(u, 0, 0, u, 0, 1, u, 1, 1, u, 1, 0); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(at, 3)); g.setIndex(idx); return g;
}

/** Light that falls out of the signs over the shops and can be seen in the damp air. */
export class AirShafts {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly pieces = new Map<string, number[]>();
  private readonly shape = shape();
  private stale = false;
  private on = true;

  constructor(d: Disposer, { uniforms: { uTime } }: Shared) {
    this.mesh = new Mesh(new InstancedBufferGeometry(), d.add(new ShaderMaterial({
      uniforms: { uTime, uLife }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: /* glsl */`attribute vec4 aAt, aBy; varying vec3 vC, vAt; varying float vSheet; ${NEON_GLSL} ${LIFE_GLSL}
        void main() {
          vec3 n = vec3( sin( aAt.w ), 0.0, cos( aAt.w ) ), t = vec3( n.z, 0.0, - n.x ); float out_ = 0.12 + 2.7 * position.y * position.z, u = position.x > 1.5 ? ( position.x - 4.0 ) * 0.42 : position.x * ( 1.0 + 0.12 * position.y );
          vSheet = step( position.x, 1.5 );
          vec3 p = aAt.xyz + t * u * aBy.x * 0.5 + n * out_ - vec3( 0.0, position.y * aBy.y, 0.0 ), face = vSheet > 0.5 ? normalize( n * aBy.y + vec3( 0.0, 2.7, 0.0 ) ) : t;
          vec4 w = modelMatrix * vec4( p, 1.0 ); vec3 to = cameraPosition - w.xyz; float d = length( to ), k = abs( dot( face, to / d ) );
          vC = NEON[ int( aBy.z + 0.5 ) ] * k * k * ( vSheet > 0.5 ? 0.42 : 0.26 ) * pow( max( 0.0, min( lifeAt( aAt.xz ).r, lifeAt( aAt.xz ).g ) ), 2.0 ) * smoothstep( 1.5, 6.0, d ) * ( 1.0 - smoothstep( 60.0, 95.0, d ) );
          vAt = vec3( vSheet > 0.5 ? position.x : position.z, position.y, aBy.w * 50.0 + p.x + p.z ); gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`varying vec3 vC, vAt; varying float vSheet; uniform float uTime;
        void main() {
          float side = vSheet > 0.5 ? 1.0 - vAt.x * vAt.x : ( 1.0 - vAt.x * vAt.x ) * smoothstep( 0.0, 0.1, vAt.x + 0.05 ), drift = 0.72 + 0.28 * sin( vAt.z * 1.7 + uTime * 0.5 + sin( vAt.z * 0.6 - uTime * 0.23 ) * 2.0 );
          gl_FragColor = vec4( vC * side * drift * ( 1.0 - vAt.y ) * exp( - vAt.y * 1.1 ), 1.0 );
        }`,
    })));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 13;
  }

  add(c: Chunk, key: string) {
    const s = c.city!.a.signs, far = outward(c), out: number[] = [], ox = c.cx * CHUNK, oz = c.cz * CHUNK;
    for (let i = 0; i < s.length; i += 9) {
      const turn = s[i + 3] / 1e4, off = far[i / 9], x = s[i] / 100 + Math.sin(turn) * off, z = s[i + 2] / 100 + Math.cos(turn) * off, low = s[i + 1] / 100 - s[i + 5] / 200;
      if (s[i + 6] !== SIGN.band || fromMemorial(ox + x, oz + z) < 64) continue;
      const cell = (v: number) => Math.max(0, Math.min(CELLS, Math.round((v / CHUNK) * CELLS))), drop = low - c.heights[cell(z) * (CELLS + 1) + cell(x)];
      if (drop > 1.5 && drop < 9) out.push(ox + x, low, oz + z, turn, s[i + 4] / 100, drop, s[i + 8], (i * 0.137) % 1);
    }
    this.pieces.set(key, out); this.stale = true;
  }
  remove(key: string) { if (this.pieces.delete(key)) this.stale = true; }
  quality(q: QualityProfile) { this.on = q.density > 0.5; this.mesh.visible = this.on && this.mesh.geometry.instanceCount > 0; }
  update() {
    if (!this.stale) return;
    this.stale = false;
    const data = new Float32Array([...this.pieces.values()].flat());
    this.mesh.geometry.dispose(); this.mesh.geometry = copies(this.shape.clone(), data).geometry; this.mesh.visible = this.on && data.length > 0;
  }
  dispose() { this.mesh.geometry.dispose(); this.pieces.clear(); }
}
