import { AdditiveBlending, BufferAttribute, type BufferGeometry, CylinderGeometry, DoubleSide, Matrix4, Mesh, ShaderMaterial } from 'three';
import { whole } from './LifeShape';
import { type Shared, uStill } from './shared';

/** Where the lamps of the stage are, as in tools/plaza/build.py: six under the roof that shine down and back, four on the floor behind the band that shine up and out. */
const LAMPS: readonly (readonly [x: number, y: number, z: number, lean: number])[] = [...Array.from({ length: 6 }, (_, i) => [-3.5 + i * 1.4, 5.23, 2.3, Math.PI + 0.5] as const), ...[-3.3, -1.75, 1.75, 3.3].map((x) => [x, 1.3, -1.6, 0.45] as const)];

/** The beams of the lamps on the stage, one mesh; they swing a little, each in its own time. */
export class StageLight {
  private readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  constructor(s: Shared) {
    const cone = (i: number) => { const g = new CylinderGeometry(0.85, 0.1, 6.4, 20, 1, true).translate(0, 3.2, 0), a = new Float32Array(g.attributes.position.count * 4); for (let k = 0; k < a.length; k += 4) { a.set(LAMPS[i], k); g.attributes.uv.setX(k / 4, (i + (i < 6 ? 0 : 1)) % 2); } return g.setAttribute('aLamp', new BufferAttribute(a, 4)); };
    this.mesh = new Mesh(whole(LAMPS.map((_, i) => cone(i))), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { uTime: s.uniforms.uTime, uStill },
      vertexShader: /* glsl */`
      attribute vec4 aLamp; uniform float uTime, uStill; varying vec3 vN, vV, vC; varying float vFar;
      void main() {
        float t = uTime * ( 1.0 - uStill ), n = aLamp.x * 1.7 + aLamp.z, a = aLamp.w + 0.1 * sin( t * 0.9 + n ), b = 0.2 * sin( t * 0.6 + n * 1.3 ), c = cos( b ), s = sin( b ); vec3 p = position, q = normal;
        p = vec3( p.x * c + p.y * s, p.y * c - p.x * s, p.z ); q = vec3( q.x * c + q.y * s, q.y * c - q.x * s, q.z ); c = cos( a ); s = sin( a ); p = vec3( p.x, p.y * c - p.z * s, p.y * s + p.z * c ); q = vec3( q.x, q.y * c - q.z * s, q.y * s + q.z * c );
        vec4 mv = modelViewMatrix * vec4( aLamp.xyz + p, 1.0 ); vN = normalMatrix * q; vV = - mv.xyz; vFar = position.y / 6.4; vC = mix( vec3( 0.15, 0.95, 1.5 ), vec3( 1.5, 0.2, 0.85 ), uv.x ); gl_Position = projectionMatrix * mv;
      }`, fragmentShader: /* glsl */`
      varying vec3 vN, vV, vC; varying float vFar;
      void main() { float k = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 2.0 ) * pow( max( 0.0, 1.0 - vFar ), 1.5 ) * 0.3 * smoothstep( 0.5, 2.5, length( vV ) ); gl_FragColor = vec4( vC * k, 1.0 ); }` }));
    this.mesh.name = 'stageLight'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 12; s.world.add(this.mesh);
  }
  /** `at`: where the stage stands; nothing where there is none. */
  show(at: Matrix4 | undefined): void { this.mesh.visible = !!at; if (at) { this.mesh.matrix.copy(at); this.mesh.matrixWorldNeedsUpdate = true; } }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
