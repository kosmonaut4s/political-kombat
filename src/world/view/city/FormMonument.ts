import { type Group, type IUniform, Mesh, type MeshStandardMaterial, type Object3D, Vector4 } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { assetUrl } from '@/services/assetUrl';
import { DISTRICTS, FORM } from '../../city/life';
import { type Kit, lampsOf, readKit, siteLook } from '../site/SiteKit';
import { life } from './LifeField';
import { whole } from './LifeShape';
import { type Frame, type Shared, uStill } from './shared';

/** What a corner of it does at night, and where on it is written, as tools/form/build.py writes it down. */
const GLOW = { sheet: 1, line: 2, lens: 3, back: 4, name: 5, ink: 6 } as const;
const PAPER = { w: 8, y0: 2.25, y1: 13.5 }, ROWS = { top: 10.62, step: 0.5 }, BOX = 3.3;
const DISTRICT = DISTRICTS.find((d) => d.heart === FORM)!, N = DISTRICT.spots.length;
/** What is written on it, besides its fields. */
export const WRITTEN = { title: 'FORMBLATT 27 B / LICHT', what: 'Antrag auf Erteilung von Licht, vierzehnfach', hint: 'Nur mit dem Stift an der Kette ausfüllen.', stamp: 'GENEHMIGT', name: 'DENKMAL DES UNBEKANNTEN FORMULARS', back: ['Diese Seite wurde', 'absichtlich leer gelassen.'] } as const;
const WIDE = 1024, HIGH = 1860, /** points for a metre of the sheet */ M = WIDE / PAPER.w, LOW = (PAPER.y1 - PAPER.y0) * M, FACE = '"Barlow Condensed", "Arial Narrow", sans-serif';

/** Red is what has been engraved, green the stamp. The sheet is above, then the plate with its name, then the one on its back. */
function write(c: CanvasRenderingContext2D): void {
  const y = (v: number) => (PAPER.y1 - v) * M, x = (v: number) => (v + PAPER.w / 2) * M, text = (t: string, px: number, py: number, size: number, most: number, weight = 700) => { c.font = `${weight} ${size}px ${FACE}`; c.fillText(tr(t), px, py, most); };
  c.fillStyle = '#000'; c.fillRect(0, 0, WIDE, HIGH); c.fillStyle = '#f00'; c.textBaseline = 'middle'; c.textAlign = 'left';
  text(WRITTEN.title, x(-3.66), y(12.3), 92, 7.3 * M, 900); text(WRITTEN.what, x(-3.64), y(11.52), 46, 7.3 * M, 600);
  DISTRICT.spots.forEach((s, i) => { const at = y(ROWS.top - i * ROWS.step); c.textAlign = 'right'; text(String(i + 1), x(-3.12), at, 44, 60); c.textAlign = 'left'; text(s.title, x(-2.95), at, 44, 5.7 * M, 600); c.fillRect(x(-2.95), at + 27, 5.75 * M, 2); });
  text(WRITTEN.hint, x(-3.64), y(3.28), 38, 5 * M, 600); c.fillRect(x(-3.64), y(2.72), 3.2 * M, 3);
  c.save(); c.fillStyle = c.strokeStyle = '#0f0'; c.globalCompositeOperation = 'lighter'; c.translate(x(-0.35), y(6.9)); c.rotate(-0.3); c.textAlign = 'center'; c.lineWidth = 14; c.strokeRect(-390, -98, 780, 196); c.lineWidth = 5; c.strokeRect(-368, -76, 736, 152); text(WRITTEN.stamp, 0, 8, 150, 690, 900); c.restore();
  c.textAlign = 'center'; text(WRITTEN.name, WIDE / 2, LOW + 52, 66, WIDE - 60, 800); WRITTEN.back.forEach((t, i) => text(t, 300, LOW + 190 + i * 84, 62, 540, 600));
}

let file: Promise<Kit> | undefined;
const load = () => (file ??= readKit(assetUrl('assets/form/form.glb'), [assetUrl('assets/form/form.webp'), assetUrl('assets/form/form-n.webp')]).catch((e: unknown) => { file = undefined; throw e; }));

/** The monument to the unknown form. Each place that is repaired in the district ticks one of its fourteen boxes, and when all of them are ticked it is stamped. */
export class FormMonument {
  private readonly d = new Disposer(); private old: Object3D | null = null; private asked = false; private gone = false; private mesh: Mesh | null = null; private look: MeshStandardMaterial | null = null; private y = 0;
  private readonly lamps = lampsOf(); /** how far each tick has been drawn, from 0 to 1, and how bright it still is from that */ private readonly ticks = { value: new Float32Array(N) }; /** how awake it is, how far the stamp has come down, and how bright that still is */ private readonly on = { value: new Vector4() };

  constructor(private readonly s: Shared, private readonly root: Group) {}

  /** It is there, `y` metres high; `old` is shown until the model has been loaded, and if it cannot be. */
  stand(old: Object3D | null, y = 0): void {
    this.old = old; if (old) { this.y = y; old.position.y = y; old.visible = !this.mesh; if (!this.asked) void this.fetch(); }
    if (this.mesh) { this.mesh.visible = !!old; this.mesh.position.y = this.y; this.set(); }
  }
  /** What is ticked already is not written once more for whoever comes back. */
  private set(): void { const t = life.ticks(DISTRICT.id); this.ticks.value.forEach((_, i) => { this.ticks.value[i] = t[i] ? 1 : 0; }); this.on.value.set(0, t.every(Boolean) ? 1 : 0, 0, 0); }

  private async fetch() {
    this.asked = true; const { s, d, on, ticks } = this;
    try {
      const kit = await load(); if (this.gone) return; await s.gr.upload(kit.sheets.own); if (this.gone) return;
      const text = canvasTexture(d, WIDE, HIGH, write), own: Record<string, IUniform> = { uOn: on, uTicks: ticks, uText: { value: text }, uStill }, v = (n: number) => n.toFixed(4); text.anisotropy = s.q.anisotropy;
      const look = this.look = siteLook(s, kit.sheets.own, this.lamps, { key: 'form', uniforms: own, pars: `uniform vec4 uOn; uniform float uTicks[ ${N} ], uStill; uniform sampler2D uText; float line( vec2 p, vec2 a, vec2 b, out float k ) { vec2 w = b - a; k = clamp( dot( p - a, w ) / dot( w, w ), 0.0, 1.0 ); return length( p - a - w * k ); }`, light: /* glsl */`
        if ( k == ${GLOW.sheet} || k == ${GLOW.name} || k == ${GLOW.back} ) {
          vec2 at = k == ${GLOW.sheet} ? vec2( vOwn.x + ${v(PAPER.w / 2)}, ${v(PAPER.y1)} - vOwn.y ) * ${v(M)} : k == ${GLOW.name} ? vec2( ( vOwn.x + 4.2 ) / 8.4 * ${v(WIDE)}, ${v(LOW)} + 104.0 * ( 1.72 - vOwn.y ) / 0.64 ) : vec2( ( 2.35 - vOwn.x ) * ${v(600 / 4.7)}, ${v(LOW + 117)} + ( 9.9 - vOwn.y ) * ${v(600 / 4.7)} );
          vec2 w = texture2D( uText, vec2( at.x / ${v(WIDE)}, 1.0 - at.y / ${v(HIGH)} ) ).rg;
          // brass that the lamps below it reach everywhere; what is engraved has been filled with black
          totalEmissiveRadiance = ( totalEmissiveRadiance + diffuseColor.rgb * vec3( 0.5, 0.45, 0.36 ) * uOn.x * ( k == ${GLOW.sheet} ? 1.0 : 0.6 ) ) * ( 1.0 - 0.93 * w.r ); diffuseColor.rgb *= 1.0 - 0.93 * w.r;
          if ( k == ${GLOW.sheet} ) {
            float row = floor( ( ${v(ROWS.top)} - vOwn.y ) / ${v(ROWS.step)} + 0.5 ); vec2 q = vec2( vOwn.x - ${v(BOX)}, vOwn.y - ${v(ROWS.top)} + row * ${v(ROWS.step)} );
            if ( row > -0.5 && row < ${N}.0 - 0.5 && abs( q.x ) < 0.45 ) {
              // the tick is drawn: first down, then up
              float t = uTicks[ int( row ) ], a, b, one = line( q, vec2( -0.13, 0.03 ), vec2( -0.03, -0.11 ), a ), two = line( q, vec2( -0.03, -0.11 ), vec2( 0.19, 0.21 ), b );
              float l = min( a <= t * 3.0 ? one : 9.0, b <= ( t - 0.33 ) * 1.5 && t > 0.33 ? two : 9.0 ), fresh = 1.0 + 3.0 * ( 1.0 - smoothstep( 0.9, 1.0, t ) );
              light = vec3( 0.18, 0.62, 2.6 ) * fresh * ( ( 1.0 - smoothstep( 0.022, 0.036, l ) ) + 0.16 * exp( - l * 16.0 ) ) * step( 0.001, t );
            }
            light += vec3( 2.3, 0.1, 0.24 ) * w.g * uOn.y * ( 0.75 + 3.0 * uOn.z );
          }
        }
        else if ( k == ${GLOW.line} ) { float way = vOwn.y > 1.0 ? vOwn.y * 0.16 : vOwn.x * 0.16, run = smoothstep( 0.55, 1.0, fract( way - uTime * 0.4 * ( 1.0 - 0.8 * uStill ) ) ); light = mix( vec3( 1.5, 0.06, 0.14 ) * ( 0.25 + 0.3 * step( 0.5, fract( uTime * 0.5 ) ) ), mix( vec3( 1.1, 1.05, 0.92 ), vec3( 0.2, 0.7, 2.4 ), run ) * ( 0.5 + 0.9 * run ), uOn.x ); }
        else if ( k == ${GLOW.lens} ) light = vec3( 2.9, 2.7, 2.2 ) * ( 0.02 + uOn.x );
        else if ( k == ${GLOW.ink} ) light = vec3( 0.2, 0.7, 2.8 ) * ( 0.5 + 0.5 * sin( uTime * 1.7 ) * ( 1.0 - uStill ) + 0.5 * uOn.x );` });
      const mesh = this.mesh = new Mesh(d.add(whole([...kit.pieces.values()].map((p) => p.shape))), look); mesh.position.set(FORM.x, this.y, FORM.z); mesh.rotation.y = FORM.turn; mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh); this.stand(this.old, this.y);
    } catch (e) { console.error('Denkmal: Modell fehlt', e); }
  }

  update({ dt }: Frame): void {
    if (!this.mesh?.visible) return; const { value: on } = this.on, all = life.ticks(DISTRICT.id), c = Math.cos(FORM.turn), s = Math.sin(FORM.turn), up = this.y + this.s.world.position.y;
    let drawn = true; this.ticks.value.forEach((t, i) => { const now = all[i] ? Math.min(1, t + dt * 0.9) : 0; this.ticks.value[i] = now; drawn &&= now === 1; });
    on.x += (life.at(FORM.x, FORM.z, 'platz', true) - on.x) * Math.min(1, dt * 2); const was = on.y; on.y = drawn ? Math.min(1, on.y + dt * 5) : 0; on.z = was < 1 && on.y === 1 ? 1 : on.z * Math.exp(-dt * 1.6);
    // what shines at it from the lawn on both sides, and up its back
    ([[-5.5, 0.5, 8, 15], [5.5, 0.5, 8, 15], [-4.5, 0.9, 2.05, 5], [-1.6, 0.9, 2.05, 5], [1.6, 0.9, 2.05, 5], [4.5, 0.9, 2.05, 5], [-3.4, 0.9, -2.05, 9], [3.4, 0.9, -2.05, 9]] as const).forEach(([x, y, z, strong], i) => {
      const { uLampAt, uLampWay, uLampHue } = this.lamps, far = Math.abs(z) > 5, lean = far ? -0.66 : z > 0 ? -0.2 : 0.2, high = Math.sqrt(1 - lean * lean);
      uLampAt.value[i].set(FORM.x + x * c + z * s, up + y, FORM.z - x * s + z * c, strong * on.x); uLampWay.value[i].set(lean * s, high, lean * c, far ? 0.5 : 0.62); uLampHue.value[i].setRGB(1, 0.88, 0.68);
    });
  }
  dispose(): void { this.gone = true; this.mesh?.removeFromParent(); this.look?.dispose(); this.d.dispose(); }
}
