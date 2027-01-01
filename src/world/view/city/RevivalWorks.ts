import { CustomBlending, DstColorFactor, Euler, InstancedMesh, Matrix4, Mesh, OneFactor, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Vector4 } from 'three';
import { assetUrl } from '@/services/assetUrl';
import type { Solid } from '../../core/chunk';
import { SCAFFOLD } from '../../city/life';
import { Scaffold } from '../site/Scaffold';
import { type Kit, type Lamps, LAMPS, lampsOf, netLook, readKit, siteLook } from '../site/SiteKit';
import { type Bay, BAY, DEEP, GAP } from '../site/Wrap';
import { type Shared, uStill } from './shared';

/** One model of a site: where it stands from its middle on, and which way it looks. `spin`: it turns round its own axis. */
export interface Item { name: string; at: Matrix4; spin?: Matrix4 }
export interface Yard { x: number; z: number; turn: number; /** which of LAYOUTS */ kind: Layout }
type Layout = 'light' | 'mortar' | 'store' | 'fence' | 'fenceDark' | 'front';

const pose = (x: number, z: number, yaw = 0, k = 1, y = 0, tilt = 0) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(tilt, yaw, 0, 'YXZ')), new Vector3(k, k, k));
export const put = (name: string, x: number, z: number, yaw = 0, k = 1, y = 0, tilt = 0): Item => ({ name, at: pose(x, z, yaw, k, y, tilt) });
const cones = (...l: [number, number][]) => l.map(([x, z], i) => put('cone', x, z, i * 1.9));
const bags = (x: number, z: number, n: number) => Array.from({ length: n }, (_, i) => put('cement', x + (i % 2 ? 0.02 : -0.02), z, ((i * 5) % 3 - 1) * 0.07, 1, i * 0.165));
/** Everything of a site lies within its place in life.ts, 3 by 2 metres, and what is above that is out of reach. */
export const LAYOUTS: Readonly<Record<Layout, readonly Item[]>> = {
  light: [put('lights', 0, -0.15, -Math.PI / 2, 0.94), ...cones([-1.2, 0.76], [0.1, 0.78], [1.22, 0.74])],
  mortar: [put('mixer', -0.72, -0.58), put('gravel', 0.72, -0.2, 0, 0.55), ...bags(-1.12, 0.45, 5), ...bags(-0.6, 0.5, 3), put('barrow', 0.35, 0.62, 1.35)],
  // a lantern stands at its back on the left
  store: [put('spool', 0.8, -0.42, -0.2), put('generator', -0.5, 0.36, 0.15), ...bags(-0.15, -0.5, 5), put('toolbox', 0.9, 0.55, 0.4), ...cones([-1.24, 0.74], [0.3, 0.76])],
  fence: [put('fence', 0, 0), put('lamp', 0, 0, 0, 1, 1.14)], fenceDark: [put('fence', 0, 0)], front: [],
};
/** Along the wall, and `out` metres away from it. */
const beside = (along: number, out: number): [number, number] => { const c = Math.cos(SCAFFOLD.turn), s = Math.sin(SCAFFOLD.turn); return [SCAFFOLD.x + c * along + s * out, SCAFFOLD.z - s * along + c * out]; };
const BAYS: readonly Bay[] = Array.from({ length: SCAFFOLD.fields }, (_, i) => { const [x, z] = beside(i * BAY, 0); return { x, z, turn: SCAFFOLD.turn, wide: BAY, low: 0, levels: SCAFFOLD.floors, end: i === SCAFFOLD.fields - 1 }; });
/** Its poles stand in the way. */
export const POLES: readonly Solid[] = Array.from({ length: SCAFFOLD.fields + 1 }, (_, i) => [GAP, GAP + DEEP].map((out): Solid => { const [x, z] = beside(i * BAY, out), t = 0.07; return { ring: [x - t, z - t, x + t, z - t, x + t, z + t, x - t, z + t], base: SCAFFOLD.y - 0.5, top: SCAFFOLD.y + 2, thin: true }; })).flat();
const WHITE: readonly [number, number, number] = [1, 0.9, 0.72];

let file: Promise<Kit> | undefined;
const load = () => (file ??= readKit(assetUrl('assets/works/works.glb'), [assetUrl('assets/works/works.webp'), assetUrl('assets/works/works-n.webp')]).catch((e: unknown) => { file = undefined; throw e; }));

/** The building sites of a district that is being put in order: real machines, material and barriers. They are only fetched where somebody comes near one that is still there. */
export class RevivalWorks {
  private kit: Kit | null = null; private asked = false; private gone = false; private t = 0; private drawn = 0;
  private readonly lamps: Lamps = lampsOf(); private readonly items: { item: Item; i: number; foot: Matrix4 }[]; private readonly was: Float32Array; private readonly made = new Map<string, InstancedMesh>();
  private readonly m = new Matrix4(); private readonly v = new Vector3();
  private look: ReturnType<typeof siteLook> | null = null; private net: ReturnType<typeof netLook> | null = null; private front: Scaffold | null = null;
  /** What the floodlights throw onto the stone in front of them: narrow at the mast, wide further out. It makes brighter what is there, so that the stone stays stone. */
  private readonly pool = new Mesh(new PlaneGeometry(14, 13).rotateX(-Math.PI / 2).translate(0, 0.03, 8), new ShaderMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uOn: { value: 0 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = vec2( uv.x * 2.0 - 1.0, 1.0 - uv.y ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform float uOn; varying vec2 vAt; void main() { float l = ( 1.0 - smoothstep( 0.2, 1.0, abs( vAt.x ) / ( 0.3 + 0.7 * vAt.y ) ) ) * smoothstep( 0.0, 0.25, vAt.y ) * ( 1.0 - smoothstep( 0.3, 1.0, vAt.y ) ); gl_FragColor = vec4( vec3( 6.5, 5.6, 4.1 ) * l * uOn, 1.0 ); }' }));

  constructor(private readonly s: Shared, private readonly yards: readonly Yard[]) {
    this.pool.visible = false; this.pool.renderOrder = 1; s.world.add(this.pool);
    this.was = new Float32Array(yards.length).fill(-1); this.items = yards.flatMap((y, i) => LAYOUTS[y.kind].map((item) => ({ item, i, foot: new Matrix4() })));
  }
  /** Whether there is something to be seen, so that nobody runs into what is not there yet. */
  get there() { return this.made.size > 0; }
  get poles(): readonly Solid[] { return this.front?.group.visible ? POLES : []; }

  private async fetch() {
    this.asked = true;
    try {
      const kit = await load(); if (this.gone) return; await this.s.gr.upload(kit.sheets.own); if (this.gone) return;
      const drum = kit.pieces.get('mixer-drum')!; for (const { item, i } of [...this.items]) if (item.name === 'mixer') this.items.push({ item: { name: 'mixer-drum', at: item.at.clone().multiply(pose(drum.at![0], drum.at![2], 0, 1, drum.at![1], drum.tilt)), spin: new Matrix4() }, i, foot: new Matrix4() });
      const look = this.look = siteLook(this.s, kit.sheets.own, this.lamps);
      for (const name of new Set(this.items.map((e) => e.item.name))) {
        const m = new InstancedMesh(kit.pieces.get(name)!.shape, look, this.items.filter((e) => e.item.name === name).length);
        m.name = name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; this.made.set(name, m); this.s.world.add(m);
      }
      this.net = netLook(this.s, this.lamps); this.front = new Scaffold(BAYS, kit, { own: look, raw: look }, this.net, this.s.q.detail ? 24 : 13, this.s.q.shadow > 0); this.s.world.add(this.front.group);
      this.kit = kit;
    } catch (e) { console.error('Baustellen: Modelle fehlen', e); }
  }

  /** `at`: where each site stands and how far it has grown (w); 0 is away. */
  update(dt: number, near: boolean, at: readonly Vector4[]) {
    if (near && !this.asked && at.some((v) => v.w > 0)) void this.fetch(); if (!this.kit) return;
    // the first pictures show all of it once, so that nothing has to be compiled later
    const first = this.drawn < 2; if (first) this.drawn++;
    for (const m of this.made.values()) m.visible = first || (near && m.count > 0); this.pool.visible = near && this.pool.material.uniforms.uOn.value > 0; const up = near ? at[this.yards.findIndex((y) => y.kind === 'front')].w : 0; this.front!.group.visible = first || up > 0; if (!near) return;
    if (up > 0) { const { group } = this.front!; group.position.y = SCAFFOLD.y; group.scale.y = up; group.updateMatrixWorld(); this.front!.see(); }
    const t = this.t += dt * (uStill.value ? 0.25 : 1); this.lamps.uBlink.value.forEach((_, k, l) => { l[k] = 0.08 + 0.92 * Math.max(0, Math.sin((t * 1.1 + k * 0.5) * Math.PI * 2)) ** 0.6; });
    let other = first; at.forEach((v, i) => { if (v.w !== this.was[i]) { this.was[i] = v.w; other = true; } });
    if (other) { this.stand(at); this.shine(at); } else this.stand(at, 'mixer-drum');
  }
  private stand(at: readonly Vector4[], only?: string) {
    for (const [name, mesh] of this.made) {
      if (only && name !== only) continue; let n = 0;
      for (const { item, i, foot } of this.items) {
        const v = at[i], y = this.yards[i]; if (item.name !== name || v.w <= 0) continue;
        foot.compose(this.v.set(v.x, v.y, v.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), y.turn), new Vector3(v.w, v.w, v.w)).multiply(item.at); if (item.spin) foot.multiply(item.spin.makeRotationY(this.t * 1.9)); mesh.setMatrixAt(n++, foot);
      }
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
    }
  }
  /** The tower with floodlights lights up what stands around it. */
  private shine(at: readonly Vector4[]) {
    let n = 0; this.pool.material.uniforms.uOn.value = 0; for (const { item, i } of this.items) if (item.name === 'lights' && at[i].w > 0) {
      const v = at[i], m = this.m.compose(this.v.set(v.x, v.y, v.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.yards[i].turn), new Vector3(1, 1, 1)).multiply(item.at);
      this.lamps.uLampAt.value[n].set(...new Vector3(0, 3.7, 0.4).applyMatrix4(m).toArray(), v.w > 0.9 ? 3 : 0); this.lamps.uLampWay.value[n].set(...new Vector3(0, -0.6, 0.8).transformDirection(m).toArray(), 0.1); this.lamps.uLampHue.value[n].setRGB(...WHITE); n++;
      this.pool.position.setFromMatrixPosition(m); this.pool.rotation.y = this.yards[i].turn - Math.PI / 2; this.pool.material.uniforms.uOn.value = Math.max(0, v.w * 5 - 4);
    }
    // and the lowest of those that hang on the scaffold what is behind them
    const up = at[this.yards.findIndex((y) => y.kind === 'front')].w > 0.9, way = new Vector3(0, -0.6, 0.8).applyAxisAngle(new Vector3(0, 1, 0), SCAFFOLD.turn);
    for (const { at: p } of this.front!.spots.filter((l) => l.at.y < 9).slice(0, LAMPS - n)) { this.lamps.uLampAt.value[n].set(p.x, p.y + SCAFFOLD.y, p.z, up ? 1.8 : 0); this.lamps.uLampWay.value[n].set(...way.toArray(), 0.35); this.lamps.uLampHue.value[n].setRGB(...WHITE); n++; }
    for (; n < LAMPS; n++) this.lamps.uLampAt.value[n].w = 0;
  }
  dispose() { this.gone = true; this.pool.removeFromParent(); this.pool.geometry.dispose(); this.pool.material.dispose(); for (const m of this.made.values()) { m.removeFromParent(); m.dispose(); m.geometry.dispose(); } this.look?.dispose(); this.net?.dispose(); this.front?.group.removeFromParent(); this.front?.group.traverse((o) => { if ((o as InstancedMesh).isInstancedMesh) { (o as InstancedMesh).geometry.dispose(); (o as InstancedMesh).dispose(); } }); this.kit?.sheets.own.forEach((t) => t.dispose()); this.made.clear(); }
}
