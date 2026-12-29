import { AdditiveBlending, BoxGeometry, type BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, ShaderMaterial, TorusGeometry } from 'three';
import type { Ground } from '../core/Ground';
import { Job, type JobKind, type Plan, type Stop } from '../guide/jobs';
import type { Extra } from '../WorldSession';
import { uStill } from './city/shared';

const COLOURS: Readonly<Record<JobKind, [string, string]>> = { parcel: ['#ffb02e', '#ff4fae'], race: ['#22e6ff', '#8a5bff'], sign: ['#7dff9b', '#22cdf5'], lost: ['#ffd76a', '#ffd76a'] };
const HIGH = 16;

/** The job somebody is on, with a column of light and a thing that floats in it at every stop. What is lost is not shown. */
export class Errand implements Extra {
  /** a layer of the city, so that it does not look for new figures in here */
  readonly group = new Group();
  readonly job: Job;
  onStop: (() => void) | null = null; onEnd: ((won: boolean) => void) | null = null;
  private readonly shown = new Map<Stop, Group>();
  private readonly thing: BufferGeometry; private readonly column = new CylinderGeometry(1.1, 1.1, HIGH, 28, 1, true).translate(0, HIGH / 2, 0);
  private readonly look; private readonly light;
  private readonly time = { value: 0 };
  /** `held`: something lies over the world, and until that is gone no time passes */
  constructor(plan: Plan, private readonly ground: Ground, private readonly held: () => boolean) {
    this.job = new Job(plan); this.group.userData.layer = true;
    const [one, two] = COLOURS[plan.kind].map((c) => ({ value: new Color(c) })), uniforms = { uTime: this.time, uOne: one, uTwo: two };
    this.thing = plan.kind === 'race' ? new TorusGeometry(1.15, 0.1, 10, 40) : plan.kind === 'sign' ? new BoxGeometry(0.62, 0.86, 0.05) : new BoxGeometry(0.72, 0.56, 0.72);
    this.look = new ShaderMaterial({ uniforms, vertexShader: 'varying vec3 vN, vP; void main() { vN = normalMatrix * normal; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform vec3 uOne, uTwo; uniform float uTime; varying vec3 vN, vP;
        void main() { float l = 0.45 + 0.55 * max( 0.0, dot( normalize( vN ), normalize( vec3( -0.4, 0.8, 0.5 ) ) ) ), band = smoothstep( 0.42, 0.5, abs( fract( vP.y * 2.6 - uTime * 0.4 ) - 0.5 ) ); gl_FragColor = vec4( mix( uOne, vec3( 1.0 ), 0.25 + 0.6 * band ) * l * 1.15, 1.0 ); }` });
    this.light = new ShaderMaterial({ uniforms, side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform vec3 uOne, uTwo; uniform float uTime; varying vec2 vUv;
        void main() { float up = max( 0.0, 1.0 - vUv.y ), rise = fract( vUv.y * 5.0 - uTime * 0.7 ), foot = 1.0 - smoothstep( 0.0, 0.03, vUv.y ); gl_FragColor = vec4( mix( uOne, uTwo, vUv.y ) * ( up * up * ( 0.16 + 0.3 * smoothstep( 0.7, 1.0, rise ) ) + foot * 0.9 ), 1.0 ); }` });
    if (plan.kind !== 'lost') for (const s of this.job.left) {
      const g = new Group(), thing = new Mesh(this.thing, this.look), light = new Mesh(this.column, this.light); light.renderOrder = 2; thing.name = 'thing';
      g.add(light, thing); g.position.set(s.x, ground.height(s.x, s.z) ?? 1, s.z); this.shown.set(s, g); this.group.add(g);
    }
  }
  update(dt: number, x: number, z: number) {
    this.time.value += dt * (uStill.value ? 0.15 : 1);
    const { job, shown } = this;
    if (job.state === 'on' && !this.held()) {
      if (job.update(dt, x, z)) { for (const [s, g] of shown) if (!job.left.includes(s)) { g.removeFromParent(); shown.delete(s); } this.onStop?.(); }
      if ((job.state as Job['state']) !== 'on') { this.onEnd?.(job.state as Job['state'] === 'won'); return; }
    }
    for (const [s, g] of shown) {
      // in a race the next gate and the one after it are enough
      const k = job.left.indexOf(s); g.visible = job.kind !== 'race' || k < 2; g.scale.setScalar(job.kind === 'race' && k === 1 ? 0.6 : 1);
      const y = this.ground.height(s.x, s.z); if (y !== null) g.position.y = y;
      const thing = g.getObjectByName('thing')!; thing.position.y = 1.5 + Math.sin(this.time.value * 1.8 + s.x) * 0.12; thing.rotation.y = job.kind === 'race' ? Math.atan2(x - s.x, z - s.z) : this.time.value * 1.1 + s.z;
    }
  }
  dispose() { this.group.removeFromParent(); this.thing.dispose(); this.column.dispose(); this.look.dispose(); this.light.dispose(); }
}
