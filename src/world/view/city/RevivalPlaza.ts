import { Color, InstancedMesh, Matrix4, Quaternion, Vector3, type Vector4 } from 'three';
import { assetUrl } from '@/services/assetUrl';
import { Rng } from '@/utils/random';
import { type Kit, type Lamps, LAMPS, lampsOf, readKit, siteLook } from '../site/SiteKit';
import { type Item, put } from './RevivalWorks';
import { type Shared, uStill } from './shared';
import { StageLight } from './StageLight';

/** What a district gets back, or what lies there until then. */
export type Gift = 'tub' | 'dry' | 'bloom' | 'bloom2' | 'shut' | 'cafe' | 'slate' | 'junk' | 'market' | 'seat' | 'deck' | 'sheet' | 'show';
export interface Given { x: number; z: number; turn: number; kind: Gift }
/** `hue`: of a plant; only plants have one. */
interface Part extends Item { hue?: Color }

/** Flowers in rows behind the bench: high ones at the back, each of another size and turned another way. In a bed is place for them from -2 to 2 and from -0.95 to 0.6 metres. */
function flowers(seed: number): Part[] {
  const rng = new Rng(seed), out: Part[] = [], row = (names: readonly string[], n: number, z: number, k: number, hue: readonly [number, number, number]) => {
    for (let i = 0; i < n; i++) { const b = rng.range(0.8, 1.15); out.push({ ...put(rng.pick(names), -1.9 + (3.8 * (i + rng.range(0.25, 0.75))) / n, z + rng.range(-0.1, 0.1), rng.next() * 6.28, k * rng.range(0.85, 1.2), 0.44), hue: new Color(hue[0] * b, hue[1] * b, hue[2] * b) }); }
  };
  const gazania = ['gazania0', 'gazania1', 'gazania2', 'gazania3'], ursinia = ['ursinia0', 'ursinia1', 'ursinia2'], high = ['periwinkle0', 'periwinkle1', 'periwinkle2'];
  row(high, 15, -0.8, 1.05, [1.2, 1.1, 1.3]); row(high, 15, -0.52, 0.85, [1.25, 1.05, 1.35]); row(gazania, 9, -0.28, 2.2, [1.1, 1.1, 1]); row(ursinia, 10, -0.02, 2, [1.15, 1, 0.95]); row(gazania, 10, 0.22, 2, [1.15, 0.9, 0.85]); row(ursinia, 9, 0.44, 1.7, [1.2, 1.1, 1]); return out;
}
/** What is left of them when nobody waters. */
function dry(): Part[] { const rng = new Rng(3); return Array.from({ length: 15 }, (_, i) => ({ ...put(i % 2 ? 'shrub0' : 'shrub1', -1.85 + i * 0.265, rng.range(-0.8, 0.45), rng.next() * 6.28, rng.range(0.9, 1.5), 0.42, rng.range(-0.5, 0.5)), hue: new Color(0.62, 0.44, 0.27).multiplyScalar(rng.range(0.6, 1)) })); }
/** A chair at the table in the middle, seen from above at the angle `a`. */
const chair = (a: number) => put('chair', Math.sin(a) * 0.66, Math.cos(a) * 0.66, a);
export const GIFTS: Readonly<Record<Gift, readonly Part[]>> = {
  tub: [put('tub', 0, 0)], dry: dry(), bloom: [put('tubLight', 0, 0), ...flowers(11)], bloom2: [put('tubLight', 0, 0), ...flowers(29)],
  // in the evening the chairs stand on the table
  shut: [put('parasolShut', 0, 0), put('table', 0.1, 0.06, 0.4), put('chair', -0.16, 0.06, 0.4, 1, 1.19, Math.PI), put('chair', 0.36, 0.12, 3.5, 1, 1.19, Math.PI)],
  cafe: [put('parasol', 0, 0), put('parasolLight', 0, 0), put('table', 0, 0, 0.3), chair(0.3), chair(2.5), chair(4.5)], slate: [put('slate', 0, 0)],
  junk: [put('sofa', -0.45, -0.35, 0.12), put('tv', 0.95, -0.4, -0.5), put('tv', -0.1, -0.28, 0.5, 0.85, 0.42), put('tyre', 1.1, 0.5, 0, 1, 0.08, -Math.PI / 2), put('tyre', 1.14, 0.47, 0.8, 1, 0.24, -Math.PI / 2), put('trash', -1.25, 0.42, 0.4), put('trash', -0.72, 0.55, 2.2, 1.1), put('trash', -0.95, -0.15, 1, 0.9, 0.42), put('carton', 0.15, 0.5, 0.2, 1.2), put('carton', 0.62, 0.62, 1.4, 1.1), put('carton', 0.32, 0.55, 0.8, 1, 0.4)],
  market: [put('stall', 0, 0), put('stallLight', 0, 0), put('crates', 0, 0), put('goods', 0, 0)], seat: [put('bench', 0, 0), put('benchLight', 0, 0)],
  deck: [put('deck', 0, 0)], sheet: [put('sheet', 0, 0), put('tyre', 3.1, 0.9, 0, 1, 1.06, -Math.PI / 2), put('carton', 3.6, -0.6, 0.4, 1.3, 0.98), put('carton', 3.3, -1.1, 1.2, 1.1, 0.98), put('trash', -3.7, 0.7, 0.5, 1, 0.98), put('trash', -3.9, -0.1, 2, 1.1, 0.98)], show: [put('rig', 0, 0), put('rigLight', 0, 0), put('band', 0, 0)],
};
const BED = [new Vector3(0, 1.5, 0.35), new Vector3(0, -1, 0), -2, 0.45, [1, 0.8, 0.85]] as const;
/** Where a lamp hangs in some of them, which way it shines and from which cosine on, how strong and in which colour. */
const LIT: Partial<Record<Gift, readonly [at: Vector3, way: Vector3, from: number, power: number, hue: readonly [number, number, number]]>> = {
  bloom: BED, bloom2: BED,
  show: [new Vector3(0, 5.3, 2.4), new Vector3(0, -0.72, -0.69), 0.15, 4.5, [1, 0.62, 0.85]],
  cafe: [new Vector3(0, 2.05, 0), new Vector3(0, -1, 0), 0.1, 1.5, [1, 0.72, 0.4]], market: [new Vector3(0, 2.15, 0.75), new Vector3(0, -0.96, -0.28), 0, 2, [1, 0.76, 0.46]], seat: [new Vector3(0, 1.35, 0.6), new Vector3(0, -1, 0), -2, 0.5, [0.35, 0.9, 1]],
};
/** What nobody can make out from further away than so many metres. */
const SMALL = /^(gazania|ursinia|periwinkle|goods|crates)/;
/** What its corners do at night, by their number in tools/plaza/build.py. */
const LIGHT = /* glsl */`if ( k == 1 ) light = vec3( 3.1, 1.6, 0.5 ) * ( 0.88 + 0.12 * sin( uTime * 1.3 + vOwn.x * 9.0 ) );
        else if ( k == 2 ) light = vec3( 0.1, 1.5, 2.1 );
        else if ( k == 3 ) light = vec3( 2.2, 0.2, 1.1 );
        else if ( k == 4 ) light = vec3( 2.7, 2.1, 1.3 );
        else if ( k == 7 ) light = diffuseColor.rgb * ( vec3( 0.2, 1.0, 1.4 ) * exp( - vOwn.y * 9.0 ) * 0.7 + vec3( 1.0, 0.86, 0.9 ) * 0.32 );`;

let file: Promise<Kit> | undefined;
const load = () => (file ??= readKit(assetUrl('assets/plaza/plaza.glb'), [assetUrl('assets/plaza/own.webp'), assetUrl('assets/plaza/own-n.webp')], [assetUrl('assets/plaza/raw.webp'), assetUrl('assets/plaza/raw-n.webp')]).catch((e: unknown) => { file = undefined; throw e; }));

/** Flower beds, cafés, a market and benches, and the junk that lies there before: real models. They are only fetched where somebody comes near. */
export class RevivalPlaza {
  private kit: Kit | null = null; private asked = false; private gone = false; private drawn = 0; private readonly seen = new Vector3(Infinity, 0, Infinity);
  private readonly lamps: Lamps = lampsOf(); private readonly was: Float32Array; private readonly made = new Map<string, InstancedMesh>(); private looks: ReturnType<typeof siteLook>[] = [];
  private readonly items: { item: Part; i: number }[]; private readonly beams: StageLight;

  constructor(private readonly s: Shared, private readonly given: readonly Given[]) { this.beams = new StageLight(s); this.was = new Float32Array(given.length).fill(-1); this.items = given.flatMap(({ kind }, i) => GIFTS[kind].map((item) => ({ item, i }))); }

  private async fetch() {
    this.asked = true;
    try {
      const kit = await load(); if (this.gone) return; for (const k of ['own', 'raw'] as const) { await this.s.gr.upload(kit.sheets[k]); if (this.gone) return; }
      // plants move a little in the wind, the more the higher
      const look = (k: 'own' | 'raw') => siteLook(this.s, kit.sheets[k], this.lamps, { key: `plaza-${k}`, pars: '', light: LIGHT, uniforms: { uStill }, move: k === 'raw' ? 'if ( aWhat.x > 6.5 ) { float a = uTime * 1.4 + instanceMatrix[ 3 ].x * 2.0 + instanceMatrix[ 3 ].z; transformed.xz += vec2( sin( a ), cos( a * 0.8 ) ) * position.y * 0.09 * ( 1.0 - 0.8 * uStill ); }' : '' });
      const looks = { own: look('own'), raw: look('raw') }; this.looks = Object.values(looks);
      for (const name of new Set(this.items.map((e) => e.item.name))) {
        const p = kit.pieces.get(name); if (!p) throw new Error(`Modell fehlt: ${name}`); const m = new InstancedMesh(p.shape, looks[p.sheet], this.items.filter((e) => e.item.name === name).length);
        m.name = name; m.castShadow = !SMALL.test(name) && !name.endsWith('Light'); m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; this.made.set(name, m); this.s.world.add(m);
      }
      this.kit = kit;
    } catch (e) { console.error('Platz: Modelle fehlen', e); }
  }

  /** `at`: where each of them stands and how far it has grown (w), 0 is away; `x`, `z`: who looks at it. */
  update(near: boolean, at: readonly Vector4[], x: number, z: number) {
    if (near && !this.asked) void this.fetch(); if (!this.kit) return;
    // the first pictures show all of it once, so that nothing has to be compiled later; after that whatever stands nowhere near is not even asked for
    const first = this.drawn < 2; if (first) this.drawn++; for (const m of this.made.values()) m.visible = first || (near && m.count > 0); if (!near) { this.beams.show(undefined); return; }
    let other = first || Math.hypot(x - this.seen.x, z - this.seen.z) > 4; at.forEach((v, i) => { if (v.w !== this.was[i]) { this.was[i] = v.w; other = true; } }); if (!other) return; this.seen.set(first ? Infinity : x, 0, z); // and what is too far away goes in the next one
    const { detail } = this.s.q, far = detail ? 50 : 32, feet = this.given.map((g, i) => new Matrix4().compose(new Vector3(at[i].x, at[i].y, at[i].z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), g.turn), new Vector3().setScalar(at[i].w))), away = at.map((v) => Math.hypot(v.x - x, v.z - z)), n = new Map<string, number>(), m = new Matrix4();
    this.items.forEach(({ item, i }, k) => {
      const small = SMALL.test(item.name); if (at[i].w <= 0 || (small && !first && (away[i] > far || (!detail && item.hue && k % 2)))) return;
      const mesh = this.made.get(item.name)!, j = n.get(item.name) ?? 0; n.set(item.name, j + 1); mesh.setMatrixAt(j, m.multiplyMatrices(feet[i], item.at)); if (item.hue) mesh.setColorAt(j, item.hue);
    });
    for (const [name, mesh] of this.made) { mesh.count = n.get(name) ?? 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    const stage = this.given.findIndex((g, i) => g.kind === 'show' && at[i].w > 0.9); this.beams.show(first ? feet[0] : feet[stage]);
    // there are more of them than lamps: the nearest ones shine
    const lit = this.given.map((g, i) => ({ l: LIT[g.kind], i })).filter(({ l, i }) => l && at[i].w > 0.9).sort((a, b) => away[a.i] - away[b.i]), { uLampAt, uLampWay, uLampHue } = this.lamps;
    for (let k = 0; k < LAMPS; k++) {
      const e = lit[k]; if (!e) { uLampAt.value[k].w = 0; continue; } const [pos, way, from, power, hue] = e.l!, p = pos.clone().applyMatrix4(feet[e.i]), w = way.clone().transformDirection(feet[e.i]);
      uLampAt.value[k].set(p.x, p.y, p.z, power); uLampWay.value[k].set(w.x, w.y, w.z, from); uLampHue.value[k].setRGB(...hue);
    }
  }
  dispose() { this.gone = true; this.beams.dispose(); for (const m of this.made.values()) { m.removeFromParent(); m.dispose(); m.geometry.dispose(); } for (const l of this.looks) l.dispose(); if (this.kit) { for (const t of [...this.kit.sheets.own, ...this.kit.sheets.raw]) t.dispose(); file = undefined; } }
}
