import { BufferGeometry, Float32BufferAttribute, Group, type Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Disposer } from '@/game/arenas/kit';
import { markActor } from '@/game/rendering/PlanarReflection';
import type { QualityProfile } from '@/game/rendering/quality';
import { assetUrl } from '@/services/assetUrl';
import { frameOf, type Held, wheelTurn } from '../../play/cabin';
import { OPENS } from '../../play/climb';
import { Board } from './Cabins';
import { gliderLook, ROW } from './GlidersLook';
import type { Shared } from './shared';
import { Copies } from './SkyDrones';

const SOLID = ['body', 'doorL', 'doorR', 'seat', 'wheel', 'pilot', 'sign'] as const, CLEAR = ['glass', 'paneL', 'paneR'] as const;
type Piece = (typeof SOLID)[number] | (typeof CLEAR)[number];
/** All of the far model that is one piece there: nothing of it moves, and nobody looks through its glass. */
const PLAIN = ['body', 'doorL', 'doorR', 'glass', 'paneL', 'paneR'];
/** One row for the shader. */
const EACH = ROW.length * 4;
/** Where the doors turn. */
const HINGE = [new Vector3(1, 0.8, 0.66), new Vector3(-1, 0.8, 0.66)], ACROSS = new Vector3(1, 0, 0);
/** Where the instruments are behind the wheel, metres from its middle, and degrees they lean. */
const DIAL = [0, -0.025, 0.216, 0.33, 0.1, 20] as const;

/** Who sits in one of them. */
export interface Crew { held?: Held | null; /** how far the door on the right is open */ gate?: number; speed?: number; /** metres over the ground */ above?: number; /** the player looks out of it */ within?: boolean }
export interface Glide { x: number; y: number; z: number; yaw: number; pitch: number; bank: number }

let file: Promise<Map<string, BufferGeometry>> | undefined;
/** Only read once. The places are whole numbers in the file; here they are metres from the middle of the car. */
const read = () => (file ??= new GLTFLoader().loadAsync(assetUrl('assets/sky/glider.glb')).then(({ scene }) => {
  const all = new Map<string, BufferGeometry>(); scene.updateMatrixWorld();
  scene.traverse((o) => { if (!(o as Mesh).isMesh) return; const { geometry: g } = o as Mesh, p = g.attributes.position, at = new Float32Array(p.count * 3), v = new Vector3(); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(at, i * 3); g.setAttribute('position', new Float32BufferAttribute(at, 3)); all.set(o.name, g); });
  return all;
}).catch((e: unknown) => { file = undefined; throw e; }));

/** The hover cars that are close enough for their model: with doors, seats and whoever flies them, or, further away, in one piece. */
export class Gliders {
  readonly group = new Group();
  private readonly rows = new Map<Piece | 'plain' | 'tag', { copies: Copies; n: number }>(); private readonly base = new Float32Array(16); private readonly dials: { board: Board; mesh: Mesh; used: boolean }[] = []; private readonly plane = new PlaneGeometry(1, 1);
  private near = 42; private few = 6; private mid = 150; private most = 22; private asked = false; private gone = false; private looks: ReturnType<typeof gliderLook>[] = [];
  constructor(private readonly d: Disposer, private readonly s: Shared) { d.add(this.plane); d.add({ dispose: () => { this.gone = true; for (const { board } of this.dials) board.dispose(); } }); this.group.matrixAutoUpdate = false; markActor(this.group); }

  quality(q: QualityProfile) { const low = q.id === 'LOW'; this.near = low ? 26 : 42; this.few = low ? 3 : 6; this.mid = low ? 90 : 150; this.most = low ? 12 : 22; }
  /** Called when the city is there: first come the streets. */
  load() {
    if (this.asked) return; this.asked = true;
    read().then((all) => {
      if (this.gone) return; const { d, s } = this, solid = gliderLook(d, s, false), clear = gliderLook(d, s, true), of = (name: string) => { const g = all.get(name); if (!g) throw new Error(`Modell fehlt: ${name}`); return g; }; this.looks = [solid, clear];
      const put = (k: Piece | 'plain' | 'tag', g: BufferGeometry, look: typeof solid, room: number) => { const copies = new Copies(d, g.clone(), look, ROW, room); if (look === clear) copies.mesh.renderOrder = 3; this.rows.set(k, { copies, n: 0 }); this.group.add(copies.mesh); };
      for (const k of SOLID) put(k, of(`near_${k}`), solid, 8); for (const k of CLEAR) put(k, of(`near_${k}`), clear, 8);
      put('plain', mergeGeometries(PLAIN.map((k) => of(`far_${k}`))), solid, 24); put('tag', of('far_sign'), solid, 24);
    }).catch(() => { this.asked = false; });
  }

  begin(foot: number, within: boolean) { for (const r of this.rows.values()) r.n = 0; for (const o of this.dials) o.used = false; for (const { uniforms: { uFoot } } of this.looks) uFoot.value.set(foot, within ? 1 : 0); }
  private row(k: Piece | 'plain' | 'tag', q?: Quaternion, hinge?: Vector3, push?: Vector3) {
    const r = this.rows.get(k)!, { data } = r.copies, i = r.n++ * EACH; data.set(this.base, i); data[i + 16] = q?.x ?? 0; data[i + 17] = q?.y ?? 0; data[i + 18] = q?.z ?? 0; data[i + 19] = q?.w ?? 1;
    if (hinge && q) T.copy(hinge).applyQuaternion(q).negate().add(hinge); else T.set(0, 0, 0); if (push) T.add(push); T.toArray(data, i + 20);
  }
  /** Draws one of them; false when it is too far away for that, or the model is not there yet. `seed`: its own number; `who`: it was taken by somebody, otherwise its pilot sits in it. */
  put({ x, y, z, yaw, pitch, bank }: Glide, far: number, there: number, seed: number, taxi: boolean, paint: ArrayLike<number>, neon: ArrayLike<number>, burn: number, who: Crew | null): boolean {
    const body = this.rows.get('body'), plain = this.rows.get('plain'); if (!body || !plain || far > this.mid) return false;
    const { base } = this; base.set([x, y, z, yaw, pitch, bank, there, seed, paint[0], paint[1], paint[2], taxi ? 1 : 0, neon[0], neon[1], neon[2], burn]);
    if (far > this.near || body.n >= this.few) { if (plain.n >= this.most) return false; this.row('plain'); if (taxi) this.row('tag'); return true; }
    const h = who?.held ?? null, doors = [h && !h.post.guest ? h.door : 0, who?.gate ?? 0];
    this.row('body'); this.row('glass'); for (const [i, side] of (['L', 'R'] as const).entries()) { Q.setFromAxisAngle(ACROSS, doors[i] * OPENS); this.row(`door${side}`, Q, HINGE[i]); this.row(`pane${side}`, Q, HINGE[i]); }
    if (taxi) this.row('sign');
    if (!h) { this.row('seat'); this.row('wheel'); if (!who) this.row('pilot'); return true; }
    const { post: { hip, wheel }, sat } = h; this.row('seat', undefined, undefined, P.set(sat.hip.x - hip[0], sat.hip.y - hip[1], sat.hip.z - hip[2]));
    // the wheel is built as it leans: only what it is turned by the hands is left to do
    wheelTurn(h.post, h.wheel, Q).multiply(wheelTurn(h.post, 0, R).invert()); this.row('wheel', Q, H.set(...wheel), P.set(0, 0, -sat.pull));
    this.dial({ x, y, z, yaw, pitch, bank }, wheel, who!); return true;
  }
  private dial(at: Glide, [x, y, z]: readonly [number, number, number], { speed = 0, above = 0 }: Crew) {
    let o = this.dials.find((e) => !e.used); if (!o) { const board = new Board(), mesh = new Mesh(this.plane, this.d.add(new MeshBasicMaterial({ map: board.picture, toneMapped: false }))), root = new Group(); mesh.position.set(x + DIAL[0], y + DIAL[1], z + DIAL[2]); mesh.scale.set(DIAL[3], DIAL[4], 1); mesh.rotation.set((-DIAL[5] * Math.PI) / 180, Math.PI, 0, 'YXZ'); root.matrixAutoUpdate = false; root.add(mesh); this.group.add(root); this.dials.push((o = { board, mesh, used: false })); }
    o.used = true; frameOf(at, o.mesh.parent!.matrix as Matrix4); o.mesh.parent!.matrixWorldNeedsUpdate = true; o.board.tell(speed, Math.max(0, Math.round(above)), Math.min(1, Math.abs(speed) / 42), 0, true);
  }
  end() { for (const { copies, n } of this.rows.values()) copies.show(n); for (const o of this.dials) o.mesh.parent!.visible = o.used; }
}
const T = new Vector3(), P = new Vector3(), H = new Vector3(), Q = new Quaternion(), R = new Quaternion();
