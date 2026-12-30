import { AdditiveBlending, type BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import type { Ground } from '../core/Ground';
import type { Stop } from '../guide/jobs';
import { uStill } from './city/shared';

const HIGH = 16, WIDE = 1.1;

/** Columns of light at places somebody is on the way to, each with a thing that floats in it. */
export class Columns {
  /** a layer of the city, so that it does not look for new figures in here */
  readonly group = new Group();
  private readonly shown = new Map<Stop, Group>();
  private readonly column = new CylinderGeometry(WIDE, WIDE, HIGH, 28, 1, true).translate(0, HIGH / 2, 0);
  private readonly look; private readonly light;
  private readonly time = { value: 0 };
  /** `faces`: the thing looks at the player instead of turning */
  constructor(colours: readonly [string, string], private readonly thing: BufferGeometry, private readonly ground: Ground, private readonly faces = false) {
    this.group.userData.layer = true;
    const [one, two] = colours.map((c) => ({ value: new Color(c) })), uniforms = { uTime: this.time, uOne: one, uTwo: two };
    this.look = new ShaderMaterial({ uniforms, vertexShader: 'varying vec3 vN, vP; void main() { vN = normalMatrix * normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform vec3 uOne, uTwo; uniform float uTime; varying vec3 vN, vP;
        void main() { float l = 0.45 + 0.55 * max( 0.0, dot( normalize( vN ), normalize( vec3( -0.4, 0.8, 0.5 ) ) ) ), band = smoothstep( 0.42, 0.5, abs( fract( vP.y * 2.6 - uTime * 0.4 ) - 0.5 ) ); gl_FragColor = vec4( mix( uOne, vec3( 1.0 ), 0.25 + 0.6 * band ) * l * 1.15, 1.0 ); }` });
    this.light = new ShaderMaterial({ uniforms, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform vec3 uOne, uTwo; uniform float uTime; varying vec2 vUv;
        void main() { float up = max( 0.0, 1.0 - vUv.y ), rise = fract( vUv.y * 5.0 - uTime * 0.7 ), foot = 1.0 - smoothstep( 0.0, 0.03, vUv.y ); gl_FragColor = vec4( mix( uOne, uTwo, vUv.y ) * ( up * up * ( 0.16 + 0.3 * smoothstep( 0.7, 1.0, rise ) ) + foot * 0.9 ), 1.0 ); }` });
  }
  /** `r`: only the edge of an area of so many metres, with nothing in its middle */
  add(s: Stop, r = 0) {
    const g = new Group(), light = new Mesh(this.column, this.light); light.renderOrder = 2; g.add(light);
    if (r) light.scale.set(r / WIDE, 1, r / WIDE); else { const thing = new Mesh(this.thing, this.look); thing.name = 'thing'; g.add(thing); }
    g.position.set(s.x, this.ground.height(s.x, s.z) ?? 1, s.z); this.shown.set(s, g); this.group.add(g);
  }
  /** Everything else goes. */
  keep(left: readonly Stop[]) { for (const [s, g] of this.shown) if (!left.includes(s)) { g.removeFromParent(); this.shown.delete(s); } }
  /** `rank`: where something comes in an order: 0 is the next one, 1 the one after it, which is smaller, and the rest waits. */
  update(dt: number, x: number, z: number, rank: (s: Stop) => number) {
    this.time.value += dt * (uStill.value ? 0.15 : 1);
    for (const [s, g] of this.shown) {
      const k = rank(s); g.visible = k < 2; g.scale.setScalar(k === 1 ? 0.6 : 1);
      const y = this.ground.height(s.x, s.z); if (y !== null) g.position.y = y;
      const thing = g.getObjectByName('thing'); if (!thing) continue;
      thing.position.y = 1.5 + Math.sin(this.time.value * 1.8 + s.x) * 0.12; thing.rotation.y = this.faces ? Math.atan2(x - s.x, z - s.z) : this.time.value * 1.1 + s.z;
    }
  }
  dispose() { this.group.removeFromParent(); this.thing.dispose(); this.column.dispose(); this.look.dispose(); this.light.dispose(); }
}
