import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import { uStill } from './city/shared';
import { MOOD_LIGHTS, moodShape } from './MoodShapes';

/** Height of the figure, metres of its middle above the ground, and how many beams and sparks belong to it. */
const TALL = 1.7, MIDDLE = 4.15, BEAMS = 8, SPARKS = 36;
const FLOOR = 0, BEAM = 1, SPARK = 2, HALO = 3;

/** All light in one piece: four corners for each part, what it is, and a number of its own. */
function lights(): BufferGeometry {
  const corner: number[] = [], what: number[] = [], put = (kind: number, own: number) => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { corner.push(x, y, 0); what.push(kind, own); } };
  put(FLOOR, 0); put(HALO, 0); for (let i = 0; i < BEAMS; i++) put(BEAM, i / BEAMS); for (let i = 0; i < SPARKS; i++) put(SPARK, i / SPARKS);
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(corner), 3)); g.setAttribute('aWhat', new BufferAttribute(new Float32Array(what), 2)); return g;
}

/** The reaction that leads somewhere, as a figure in the middle of a show of light. */
export class MoodShow {
  readonly group = new Group();
  private readonly figure; private readonly light; private readonly turn: number;
  private readonly uniforms;
  private constructor(shape: BufferGeometry, face: string, x: number, y: number, z: number) {
    const [one, two] = MOOD_LIGHTS[face], u = this.uniforms = { uTime: { value: 0 }, uAge: { value: 0 }, uOne: { value: new Color(...one) }, uTwo: { value: new Color(...two) } };
    this.figure = new Mesh(shape, new ShaderMaterial({ uniforms: u, side: DoubleSide, vertexColors: true,
      vertexShader: /* glsl */`varying vec3 vC, vN, vE; void main() { vec4 e = modelViewMatrix * vec4( position, 1.0 ); vC = color; vN = normalMatrix * normal; vE = - e.xyz; gl_Position = projectionMatrix * e; }`,
      fragmentShader: /* glsl */`uniform vec3 uOne, uTwo; uniform float uTime; varying vec3 vC, vN, vE;
        void main() {
          vec3 n = normalize( vN ), e = normalize( vE ), l = normalize( vec3( -0.45, 0.75, 0.6 ) ); if ( dot( n, e ) < 0.0 ) n = - n;
          float rim = pow( max( 0.0, 1.0 - max( dot( n, e ), 0.0 ) ), 2.5 ), shine = pow( max( dot( n, normalize( l + e ) ), 0.0 ), 48.0 );
          vec3 c = vC * ( 0.34 + 0.85 * max( dot( n, l ), 0.0 ) + 0.16 * n.y ) + mix( uOne, uTwo, 0.5 + 0.5 * sin( uTime * 1.1 + n.x * 2.0 ) ) * rim * 1.3 + shine * 0.55;
          gl_FragColor = vec4( c, 1.0 );
        }` }));
    this.light = new Mesh(lights(), new ShaderMaterial({ uniforms: u, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */`uniform float uTime, uAge; attribute vec2 aWhat; varying vec2 vUv; varying vec3 vWhat; varying float vNear;
        void main() {
          float kind = aWhat.x, own = aWhat.y, a, on = clamp( uAge * 1.4, 0.0, 1.0 ); vec2 q = position.xy; vec3 p, eye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; vUv = q; vWhat = vec3( kind, own, 1.0 );
          vec3 right = normalize( vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ) ), up = normalize( vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ) );
          if ( kind < 0.5 ) p = vec3( q.x, 0.05, q.y ) * vec3( 2.9, 1.0, 2.9 ) * on;
          else if ( kind < 1.5 ) {
            // out of a ring on the ground, past the figure, turning and swaying
            a = own * 6.2832 + uTime * 0.35; vec3 foot = vec3( cos( a ), 0.02, sin( a ) ) * vec3( 1.55, 1.0, 1.55 ), top = vec3( cos( a + 0.9 ), 0.0, sin( a + 0.9 ) ) * ( 1.5 + 1.1 * sin( uTime * 0.7 + own * 12.566 ) ) + vec3( 0.0, 9.0 * on, 0.0 );
            float k = q.y * 0.5 + 0.5; p = mix( foot, top, k ); p += normalize( cross( top - foot, eye - p ) ) * q.x * mix( 0.07, 0.42, k );
          } else if ( kind < 2.5 ) {
            float life = fract( own * 7.31 + uTime * ( 0.09 + 0.05 * fract( own * 13.7 ) ) ); a = own * 97.0 + uTime * 0.6; vWhat.z = sin( 3.1416 * life ) * on;
            p = vec3( cos( a ), 0.0, sin( a ) ) * ( 0.7 + 0.9 * fract( own * 5.3 ) ) + vec3( 0.0, 0.2 + life * 5.8, 0.0 ) + ( right * q.x + up * q.y ) * ( 0.035 + 0.05 * fract( own * 3.9 ) );
          } else p = vec3( 0.0, ${MIDDLE.toFixed(2)}, 0.0 ) + ( right * q.x + up * q.y ) * 2.1 * on;
          // nobody looks through one of them from close by
          vNear = smoothstep( 1.0, 4.0, distance( eye, p ) ); gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
        }`,
      fragmentShader: /* glsl */`uniform vec3 uOne, uTwo; uniform float uTime; varying vec2 vUv; varying vec3 vWhat; varying float vNear;
        void main() {
          float kind = vWhat.x, own = vWhat.y, r = length( vUv ), k = 0.0, mixed = 0.5 + 0.5 * sin( own * 40.0 );
          if ( kind < 0.5 ) { float w = fract( r * 2.4 - uTime * 0.35 ); k = ( smoothstep( 0.8, 0.97, w ) * ( 1.0 - smoothstep( 0.985, 1.0, w ) ) * 0.55 + ( 1.0 - smoothstep( 0.0, 0.05, abs( r - 0.54 ) ) ) * 0.8 + 0.16 ) * ( 1.0 - smoothstep( 0.55, 1.0, r ) ); mixed = r; }
          else if ( kind < 1.5 ) { float h = vUv.y * 0.5 + 0.5; k = ( 1.0 - vUv.x * vUv.x ) * pow( max( 0.0, 1.0 - h ), 1.6 ) * ( 0.38 + 0.12 * sin( uTime * 1.7 + own * 25.0 ) ); mixed = step( 0.5, fract( own * 4.0 + 0.01 ) ); }
          else if ( kind < 2.5 ) k = ( 1.0 - smoothstep( 0.0, 1.0, r ) ) * vWhat.z * 1.6;
          else k = pow( max( 0.0, 1.0 - r ), 2.2 ) * ( 0.34 + 0.06 * sin( uTime * 1.3 ) );
          gl_FragColor = vec4( mix( uOne, uTwo, mixed ) * k * vNear, 1.0 );
        }` }));
    this.light.frustumCulled = false; this.light.renderOrder = 2; this.turn = x + z; this.group.position.set(x, y, z); this.group.add(this.figure, this.light); this.update(0, x, z + 1);
  }
  /** Null for a reaction that this version does not know. */
  static of(face: string, x: number, y: number, z: number): MoodShow | null { const shape = moodShape(face); return shape && new MoodShow(shape, face, x, y, z); }

  /** It looks to whoever stands before it, sways and floats; for eyes that want it calm it hardly moves. */
  update(dt: number, x: number, z: number) {
    const { uniforms: { uTime, uAge }, figure, group: { position: at } } = this, move = uStill.value ? 0.15 : 1; uTime.value += dt * move; uAge.value += dt;
    const t = uTime.value, k = Math.min(1, uAge.value / 0.7) - 1, pop = 1 + 2.7 * k * k * k + 1.7 * k * k;
    figure.scale.setScalar(Math.max(0.001, pop) * TALL * (1 + 0.03 * Math.sin(t * 2.4))); figure.position.y = MIDDLE + Math.sin(t * 1.4 + this.turn) * 0.1;
    figure.rotation.set(0, Math.atan2(x - at.x, z - at.z) + Math.sin(t * 0.9 + this.turn) * 0.55, Math.sin(t * 1.3) * 0.06);
  }
  dispose() { this.group.removeFromParent(); for (const m of [this.figure, this.light]) { m.geometry.dispose(); m.material.dispose(); } }
}
