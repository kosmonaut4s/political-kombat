import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Object3D, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { fog } from './city/LifeShape';
import { DUSK_GLSL } from './city/PropsTrees';
import { GLOW_GLSL, type Shared, uStill } from './city/shared';

/** Metres of the box around the player in which it rains, and how many strips there are in it. */
const WIDE = 30, HIGH = 13, MANY = { LOW: 260, MEDIUM: 620, HIGH: 1100, ULTRA: 1500 } as const;

/** The law against red tape: files that have been through the shredder rain over the whole city. The strips are only there around the player, and the graphics chip moves them all by itself. */
export class Shreds {
  private readonly d = new Disposer(); private readonly mesh: Mesh; private readonly at = { value: new Vector3() }; private readonly much = { value: 0 };
  constructor(world: Object3D, { q, uniforms: { uTime, uGlow } }: Shared) {
    const n = MANY[q.id], sheet = new PlaneGeometry(0.035, 0.34, 1, 5), g = new InstancedBufferGeometry(), own = new Float32Array(n * 4); for (let i = 0; i < own.length; i++) own[i] = Math.random();
    g.index = sheet.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, sheet.getAttribute(k)); g.setAttribute('aOwn', new InstancedBufferAttribute(own, 4)); g.instanceCount = n;
    this.mesh = new Mesh(this.d.add(g), this.d.add(new ShaderMaterial({
      uniforms: { uTime, uGlow, uStill, uAt: this.at, uMuch: this.much, ...fog() }, fog: true, side: DoubleSide,
      vertexShader: /* glsl */`
        attribute vec4 aOwn; uniform float uTime, uStill, uMuch; uniform vec3 uAt; varying vec3 vN, vSpot; varying vec2 vUv; varying float vOwn;
        #include <fog_pars_vertex>
        mat2 turn( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, s, - s, c ); }
        void main() {
          float t = uTime * mix( 1.0, 0.35, uStill ), fast = 0.9 + 0.7 * aOwn.w, k = aOwn.w * 6.283; vec3 box = vec3( ${WIDE}.0, ${HIGH}.0, ${WIDE}.0 );
          vec3 at = aOwn.xyz * box + vec3( 0.87 * t * 0.7 + 0.6 * sin( t * 1.3 + k ), - t * fast, 0.49 * t * 0.7 + 0.6 * cos( t * 1.1 + k ) ), rel = mod( at - uAt, box ) - vec3( 0.5, 0.06, 0.5 ) * box;
          // it curls, tumbles, and gets small where the box ends
          float edge = max( abs( rel.x ), abs( rel.z ) ) / ${WIDE / 2}.0, size = step( aOwn.x * 0.37 + aOwn.z * 0.63, uMuch ) * ( 1.0 - smoothstep( 0.8, 1.0, edge ) ) * smoothstep( 0.5, 1.3, length( rel - vec3( 0.0, 1.5, 0.0 ) ) );
          vec3 p = position, n = normal; float curl = p.y * ( 5.0 + 5.0 * aOwn.y ); p = vec3( p.x, sin( curl ) / ( 5.0 + 5.0 * aOwn.y ), ( 1.0 - cos( curl ) ) * 0.12 ); n = vec3( 0.0, - sin( curl ), cos( curl ) );
          mat2 a = turn( t * ( 1.6 + 2.0 * aOwn.y ) + k ), b = turn( t * ( 1.1 + 1.5 * aOwn.x ) + k * 2.0 ); p.yz = a * p.yz; n.yz = a * n.yz; p.xz = b * p.xz; n.xz = b * n.xz;
          vUv = uv; vOwn = aOwn.y; vN = n; vSpot = ( modelMatrix * vec4( uAt + rel + p * size, 1.0 ) ).xyz; vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uStill; varying vec3 vN, vSpot; varying vec2 vUv; varying float vOwn;
        #include <fog_pars_fragment>
        ${GLOW_GLSL} ${DUSK_GLSL}
        void main() {
          vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), g = glowAt( vSpot.xz ), paint = vOwn > 0.86 ? vec3( 0.75, 0.16, 0.14 ) : vOwn > 0.72 ? vec3( 0.72, 0.5, 0.24 ) : vec3( 0.86, 0.84, 0.77 );
          // what is left of the lines, and now and then half a stamp
          float line = step( 0.62, fract( vUv.y * 17.0 ) ) * step( 0.2, fract( vOwn * 57.0 + floor( vUv.y * 17.0 ) * 0.37 ) ); paint *= 1.0 - 0.6 * line * ( 1.0 - smoothstep( 0.3, 1.0, fwidth( vUv.y * 17.0 ) ) );
          gl_FragColor = vec4( paint * dusk( n, g, 1.5, 1.0 ) * 1.9, 1.0 );
          #include <fog_fragment>
        }`,
    })));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.layer = true; world.add(this.mesh);
  }
  /** `much`: 0 for none, 1 for all of them. */
  update(dt: number, much: number, x: number, y: number, z: number): void { const { much: now } = this; now.value += Math.sign(much - now.value) * Math.min(Math.abs(much - now.value), dt * 0.5); this.mesh.visible = now.value > 0; this.at.value.set(x, y, z); }
  get over(): boolean { return !this.mesh.visible; }
  dispose(): void { this.mesh.removeFromParent(); this.d.dispose(); }
}
