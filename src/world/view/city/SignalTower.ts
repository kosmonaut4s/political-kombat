import { type Group, InstancedMesh, type IUniform, Matrix4, Mesh, type MeshStandardMaterial, type Object3D, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { SIGNAL_TOWER } from '../../city/life';
import { type Kit, lampsOf, readKit, siteLook } from '../site/SiteKit';
import { life } from './LifeField';
import { whole } from './LifeShape';
import { type Frame, GLOW_GLSL, type Shared, uStill } from './shared';
import { signal } from './Shows';

/** What a corner of it does at night, as tools/signal/build.py writes it down. */
const GLOW = { amber: 1, clock: 2, strip: 3, red: 4, room: 5, green: 6 } as const;
const SIDES = 5, TURN = (Math.PI * 2) / SIDES; /** metres from its middle to a side, and the height of the clocks and of the signs */ const OUT = 1.2 * Math.cos(Math.PI / SIDES), CLOCK_Y = 4.18, SIGN_Y = 2.68;
/** One for each side. They are as old as the quarrel. */
export const SIGNS = ['ROT: GEHT NICHT', 'GELB: WIRD GEPRÜFT', 'GRÜN: SPÄTER', 'ZUSTÄNDIG: DIE ANDEREN', 'SEIT 1924 PROVISORISCH'] as const;

let file: Promise<Kit> | undefined;
const load = () => (file ??= readKit(assetUrl('assets/signal/signal.glb'), [assetUrl('assets/signal/signal.webp'), assetUrl('assets/signal/signal-n.webp')]).catch((e: unknown) => { file = undefined; throw e; }));

/** The signal tower on Potsdamer Platz. As long as nobody has made peace in it, its three colours talk at the same time, and its clocks stand at five to twelve. */
export class SignalTower {
  private readonly d = new Disposer(); private old: Object3D | null = null; private asked = false; private gone = false; private mesh: Mesh | null = null; private hands: InstancedMesh[] = []; private signs: Mesh | null = null; private look: MeshStandardMaterial | null = null;
  /** the three colours, and how awake it is */ private readonly on = { value: new Vector4(0, 0, 0, 1) }; private minute = -1; private readonly m = new Matrix4(); /** five small floodlights at its foot, one for each corner, that shine up at it */ private readonly lamps = lampsOf();

  constructor(private readonly s: Shared, private readonly root: Group) {}

  /** It is there, `y` metres high; `old` is shown until the model has been loaded, and if it cannot be. */
  stand(old: Object3D | null, y = 0): void {
    this.old = old; for (const o of this.all) { o.visible = !!old; if (old) { o.position.set(SIGNAL_TOWER.x, y, SIGNAL_TOWER.z); } } if (old) { old.visible = !this.mesh; this.y = y; } if (old && !this.asked) void this.fetch();
  }
  private y = 0;
  private get all(): Object3D[] { return this.mesh ? [this.mesh, this.signs!, ...this.hands] : []; }

  private async fetch() {
    this.asked = true; const { s, d, on } = this;
    try {
      const kit = await load(); if (this.gone) return; await s.gr.upload(kit.sheets.own); if (this.gone) return;
      const own: Record<string, IUniform> = { uOn: on, uStill }, look = this.look = siteLook(s, kit.sheets.own, this.lamps, { key: 'signal', uniforms: own, pars: 'uniform vec4 uOn; uniform float uStill; float chance( float n ) { return fract( sin( n * 91.3458 ) * 47453.5453 ); }', light: /* glsl */`
        // each side has its own opinion as long as they quarrel: the colours cut each other short
        float side = floor( atan( vOwn.x, vOwn.z ) / ${TURN.toFixed(5)} + 5.5 ), beat = floor( uTime * mix( 2.6, 0.5, uStill ) + side * 0.37 ), says = floor( chance( beat + side * 7.0 ) * 3.0 ), low = 0.34 * step( 0.25, chance( beat * 3.0 + side ) ) * ( 0.8 + 0.2 * sin( uTime * 31.0 + side ) * ( 1.0 - uStill ) );
        int which = k == ${GLOW.red} ? 0 : k == ${GLOW.amber} ? 1 : k == ${GLOW.green} ? 2 : -1;
        if ( which >= 0 ) {
          float lit = vOwn.y > 10.0 ? 0.35 + 0.65 * step( 0.5, fract( uTime * 0.5 ) ) : mix( which == int( says ) ? low : 0.0, which == 0 ? uOn.x : which == 1 ? uOn.y : uOn.z, uOn.w ); vec3 hue = which == 0 ? vec3( 3.6, 0.16, 0.06 ) : which == 1 ? vec3( 3.3, 1.35, 0.08 ) : vec3( 0.12, 2.9, 0.85 );
          // the glass is made of small lenses, and brightest where one looks straight into it
          float around = atan( vOwn.x, vOwn.z ) * 1.6, cut = 0.72 + 0.28 * sin( vOwn.y * 190.0 ) * sin( around * 190.0 ); light = hue * ( 0.03 + lit * cut * ( 0.45 + 0.85 * pow( max( 0.0, dot( n, to ) ), 2.0 ) ) );
        }
        else if ( k == ${GLOW.clock} ) light = vec3( 1.25, 1.12, 0.82 ) * mix( 0.05, 1.0, uOn.w );
        else if ( k == ${GLOW.room} ) light = vec3( 1.7, 0.95, 0.4 ) * mix( 0.05 + 0.05 * step( 0.5, chance( floor( uTime * 5.0 ) ) ), 0.85, uOn.w );
        else if ( k == ${GLOW.strip} ) { vec3 hue = vec3( 3.0, 0.2, 0.08 ) * uOn.x + vec3( 2.6, 1.1, 0.08 ) * uOn.y + vec3( 0.12, 2.4, 0.8 ) * uOn.z; light = hue * uOn.w * ( 0.35 + 0.75 * smoothstep( 0.55, 1.0, fract( vOwn.y * 0.42 - uTime * 0.45 * ( 1.0 - 0.8 * uStill ) ) ) ); }` });
      const mesh = new Mesh(kit.pieces.get('tower')!.shape, look); mesh.rotation.y = SIGNAL_TOWER.turn; mesh.castShadow = mesh.receiveShadow = true;
      this.hands = ['hour', 'minute'].map((n) => { const h = new InstancedMesh(kit.pieces.get(n)!.shape, look, SIDES); h.rotation.y = SIGNAL_TOWER.turn; h.frustumCulled = false; h.receiveShadow = true; return h; });
      // what is written on the signs: enamel, so that it is read by the light of the street
      const picture = canvasTexture(d, 512, 512, (c, w) => { c.fillStyle = '#d8d3c4'; c.fillRect(0, 0, w, w); c.fillStyle = '#16231c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 58px "Barlow Condensed", "Arial Narrow", sans-serif'; SIGNS.forEach((t, i) => c.fillText(tr(t), w / 2, (i + 0.5) * (w / SIDES) + 3, w - 50)); });
      const signs = this.signs = new Mesh(d.add(whole(SIGNS.map((_, i) => { const g = new PlaneGeometry(0.8, 0.17).translate(0, SIGN_Y, OUT + 0.0395).rotateY(i * TURN), { uv } = g.attributes; for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - (0.5 + (uv.getY(k) - 0.5) * 0.84)) / SIDES); return g; }))), d.add(new ShaderMaterial({ uniforms: { uSigns: { value: picture }, uGlow: s.uniforms.uGlow, uOn: on },
        vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 p = modelMatrix * vec4( position, 1.0 ); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform sampler2D uSigns; uniform vec4 uOn; ${GLOW_GLSL} void main() { gl_FragColor = vec4( texture2D( uSigns, vUv ).rgb * ( glowAt( vP.xz ) * 0.55 + vec3( 0.05, 0.055, 0.075 ) + vec3( 0.3, 0.27, 0.2 ) * uOn.w ), 1.0 ); }` })));
      signs.rotation.y = SIGNAL_TOWER.turn; this.mesh = mesh; this.root.add(mesh, signs, ...this.hands); if (this.old) this.stand(this.old, this.y); else for (const o of this.all) o.visible = false;
    } catch (e) { console.error('Ampelturm: Modell fehlt', e); }
  }

  update(f: Frame): void {
    if (!this.mesh?.visible) return; const awake = life.at(SIGNAL_TOWER.x, SIGNAL_TOWER.z, 'bahn', true), now = signal(f.time), v = this.on.value, k = Math.min(1, f.dt * 6);
    v.set(v.x + (Number(now === 0) - v.x) * k, v.y + (Number(now === 1) - v.y) * k, v.z + (Number(now === 2) - v.z) * k, awake);
    for (let i = 0; i < SIDES; i++) { const a = (i + 0.5) * TURN + SIGNAL_TOWER.turn, x = Math.sin(a), z = Math.cos(a), { uLampAt, uLampWay, uLampHue } = this.lamps; uLampAt.value[i].set(SIGNAL_TOWER.x + x * 2.7, this.y + this.s.world.position.y + 0.3, SIGNAL_TOWER.z + z * 2.7, 5.5 * awake); uLampWay.value[i].set(-x * 0.34, 0.94, -z * 0.34, 0.55); uLampHue.value[i].setRGB(1, 0.86, 0.62); }
    // five to twelve, until somebody has made peace in it: then it is as late as it is
    const at = new Date(), minute = awake > 0.5 ? at.getHours() * 60 + at.getMinutes() : 715; if (minute === this.minute) return; this.minute = minute;
    this.hands.forEach((h, n) => { for (let i = 0; i < SIDES; i++) h.setMatrixAt(i, this.m.makeRotationY(i * TURN).multiply(new Matrix4().makeTranslation(0, CLOCK_Y, OUT + 0.066)).multiply(new Matrix4().makeRotationZ(-(n ? minute % 60 : minute / 12) * (Math.PI / 30)))); h.instanceMatrix.needsUpdate = true; });
  }
  dispose(): void { this.gone = true; for (const o of this.all) o.removeFromParent(); for (const h of this.hands) h.dispose(); this.look?.dispose(); this.d.dispose(); }
}
