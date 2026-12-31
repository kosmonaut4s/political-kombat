import { BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineSegments, type Material, Mesh, type Object3D, type PerspectiveCamera, PlaneGeometry } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import type { Chunk, Solid } from '../../core/chunk';
import { chainsOf } from './PropsChains';
import { furniture, leftovers, makeSolid } from './PropsFurniture';
import { halosOf, type Lights, makeLights, PLAIN } from './PropsLights';
import { type Bearing, DRIVES } from '../../play/drive';
import { isShut, KERB_RIDES, type KerbRide, type Lent, type Moved, type Moving, type Place, type Ride } from '../../play/seat';
import { ball, copies, EACH, type Kind, lookOf, Near, nearestOf, STEP, TAKEN, type Things, thingsOf } from './PropsNear';
import { type Kerb, kerbside } from './CarsModel';
import { tubsNear } from './PropsGreen';
import { belongs, BUSHES, makeTrees, type Own, type Trees } from './PropsTrees';
import { yardsOf } from './PropsYards';
import type { Frame, Layer, Shared } from './shared';

const RIDDEN = KERB_RIDES, homeOf = (kind: Ride, x: number, z: number) => `${kind} ${Math.round(x * 100)} ${Math.round(z * 100)}`;
interface Led { mesh: Mesh; at: Float32Array; send(): void; kind: KerbRide }

/** What the instruments of something ridden show, see the shader: 2 when it stands, 3 at its very fastest. */
/** What the shader is told of one that is ridden: tens say how far the brake levers are pulled, in twenty steps, the rest is 2 and how fast it goes. */
export const gauge = (b: Pick<Bearing, 'kind' | 'speed' | 'brake'>) => 10 * Math.round(b.brake * 20) + 2 + Math.min(1, Math.abs(b.speed) / DRIVES[b.kind].turbo);

const WIRE = new LineBasicMaterial({ color: 0x0b0c12 });

interface Piece { things: Things; /** glows of the lamps in backyards and of the chains between the lamps */ yards: number[]; /** what those hang on */ wires: Float32Array; far: (Mesh | LineSegments)[] }

/**
 * Trees, lamps, benches and everything else that stands about. A chunk holds a plain version of what can be seen from afar: pictures of its trees,
 * sticks and glows. Around the player the same things are drawn once more in all detail, and there the shaders leave the plain ones out.
 */
export class Props implements Layer {
  private readonly pieces = new Map<string, Piece>();
  private readonly root = new Group();
  private readonly own: Own & { lens: PerspectiveCamera | null } = { uAt: { value: { x: 0, y: 0 } }, uMirror: { value: 0 }, lens: null };
  private d = new Disposer();
  private level: QualityId | null = null;
  private trees!: Trees;
  private lights!: Lights;
  private near: Near[] = [];
  private unseen: Object3D[] = [];
  /** where it was last looked what is near; NaN when that has to be done again */
  private readonly last = { x: NaN, z: NaN };

  constructor(private readonly s: Shared) {
    this.root.userData.layer = true; s.world.add(this.root);
    s.gr.canvas.addEventListener('webglcontextrestored', this.again);
  }
  /** The pictures of the trees are painted by the graphics chip and are lost together with its memory. */
  private readonly again = () => { this.level = null; this.quality(); };

  quality() {
    const { s, own, root } = this, { q } = s;
    if (this.level === q.id) return;
    this.level = q.id; this.clear();
    const d = this.d = new Disposer(), fine = q.density > 0.5, close = 10 + 14 * q.density, reach = 24 + 44 * q.density, far = 40 + 60 * q.density;
    const t = this.trees = makeTrees(d, s, own, close, reach), l = this.lights = makeLights(d, s, own), { solid, shade } = makeSolid(d, s), g = furniture(fine);
    const put = (kinds: Kind[], shape: ConstructorParameters<typeof Near>[1], mat: Material, o: ConstructorParameters<typeof Near>[3], mirrored = false) => { const n = new Near(kinds, shape, mat, o); d.add(n.mesh.geometry); root.add(n.mesh); this.near.push(n); if (!mirrored) this.unseen.push(n.mesh); return n; };
    for (const f of t.frames) {
      const only = belongs(t.frames, f.id), bush = !f.wood, k = bush ? BUSHES : 1, kinds: Kind[] = [bush ? 'bush' : 'tree']; if (bush && !fine) continue;
      put(kinds, f.near, t.leaf, { to: close * k, wide: 7 * k, shade: t.leafShade, only });
      put(kinds, f.middle, t.leaf, { from: close * k, to: reach * k, wide: 7 * k, most: 512, only });
      if (f.wood) put(kinds, f.wood, t.bark, { to: reach, wide: 7, most: 512, shade: t.barkShade, only });
    }
    put(['lit'], t.chain, t.lamp, { to: 130, wide: 6 }, true).mesh.renderOrder = 12;
    for (const [kind, to] of [['lantern', PLAIN], ['whip', PLAIN], ['signal', PLAIN], ['mast', PLAIN], ['flagpole', PLAIN], ['column', 600]] as const) put([kind], g[kind], solid, { to, shade, wide: 3 }, true);
    put(['bollard'], g.bollard, solid, { to: far * 0.75, most: 512, ...(fine ? { shade } : {}) }); put(['bench'], g.bench, solid, { to: far, shade });
    if (fine) { put(['uplit', 'fungi'], new PlaneGeometry(2, 2), t.pool, { to: 120, wide: 4.5, most: 512 }, true).mesh.renderOrder = 11; put(['lid'], g.lid, solid, { to: 50 }); put(['lid'], l.puffs, l.steam, { to: 90, wide: 3 }).mesh.renderOrder = 13; put(['lantern', 'whip'], l.hood, l.cone, { to: PLAIN, wide: 4.5 }).mesh.renderOrder = 14; }
    // what can be used is there on every device
    const more = leftovers(); put(['vending'], more.vending, solid, { to: far, shade, wide: 3 }, true); put(['planter'], more.planter, solid, { to: far, shade, wide: 2 }); put(['scooter'], more.scooter, solid, { to: 50, shade });
    // the scooter from here stands in until the one from the file has come
    for (const k of RIDDEN as readonly Kerb[]) kerbside(k).then((shape) => {
      if (this.d !== d) { shape.dispose(); return; }
      const old = this.near.findIndex((n) => n.kinds[0] === k); if (old >= 0) { const [n] = this.near.splice(old, 1); n.mesh.removeFromParent(); this.unseen.splice(this.unseen.indexOf(n.mesh), 1); }
      put([k], shape, solid, { to: 60, shade }); this.last.x = NaN;
    }, (e: unknown) => console.warn(`${k} fehlt`, e));
    if (fine) {
      put(['site'], more.site, solid, { to: far, shade, wide: 4 }, true); put(['noentry'], more.noentry, solid, { to: far, wide: 2 }, true);
      put(['bins'], more.bins, solid, { to: far * 0.7, shade, wide: 3 });
      put(['fungi'], more.fungi, solid, { to: 46 }); put(['fungi'], l.flies, l.fly, { to: 85, wide: 5 }).mesh.renderOrder = 14;
    }
    for (const p of this.pieces.values()) this.plain(p);
    this.last.x = NaN;
  }

  add(c: Chunk, key: string) {
    const { glows, light } = yardsOf(c), things = thingsOf(c), chains = chainsOf(c, things, light), p: Piece = { things, yards: [...glows, ...chains.glows], wires: new Float32Array(chains.wires), far: [] };
    if (p.yards.length) this.s.glow.add({ ...c, city: { ...c.city!, a: { ...c.city!.a, glow: light } } }, key);
    this.pieces.set(key, p); this.plain(p); this.tidy();
  }
  /** What of a chunk is seen from afar. */
  private plain(p: Piece) {
    const { things: t, yards, far } = p, { trees, lights, own } = this, posts = new Float32Array([...t.lantern, ...t.whip, ...t.signal, ...t.mast, ...t.flagpole]);
    for (const [list, shape, mat, above] of [[new Float32Array([...t.tree, ...t.bush]), trees.far, trees.picture, 26], [posts, lights.post, lights.stick, 9], [new Float32Array([...halosOf(t), ...yards]), lights.quad, lights.halo, 1]] as const) {
      if (!list.length) continue;
      const { geometry } = copies(shape.clone(), list), m = new Mesh(geometry, mat);
      geometry.boundingSphere = ball(list, above); m.onBeforeRender = (_r, _s, lens) => { own.uMirror.value = lens === own.lens ? 0 : 1; };
      if (mat === lights.halo) m.renderOrder = 15;
      this.root.add(m); far.push(m);
    }
    if (p.wires.length) { const g = new BufferGeometry().setAttribute('position', new BufferAttribute(p.wires, 3)), m = new LineSegments(g, WIRE); this.root.add(m); far.push(m); }
  }
  private bare(p: Piece) { for (const m of p.far) { m.geometry.dispose(); m.removeFromParent(); } p.far.length = 0; }
  remove(key: string) { const p = this.pieces.get(key); if (p) { this.bare(p); this.pieces.delete(key); this.last.x = NaN; } }

  // --- what somebody can use, see WorldSession
  /** what does not stand any more where it belongs, by that place: who is alone has moved the last few of them, together with others the server says which. Without `at` somebody rides it. */
  private away = new Map<string, Moved>();
  /** the one that the player rides */
  private taken: string | null = null;
  private ridden: Led | null = null;
  /** The server is told, and it keeps all of them; null for whoever is alone. */
  onMove: ((m: Moving) => void) | null = null;
  private get lists(): Partial<Things>[] { return [...[...this.pieces.values()].map((p) => p.things), ...[...this.away.values()].flatMap(({ kind, at }) => (at ? [{ [kind]: at }] : []))]; }
  /** Nothing stands twice: at its own place there is only what has not been moved. */
  private tidy() {
    for (const { things } of this.pieces.values()) for (const kind of RIDDEN) for (let a = things[kind], i = 0; i < a.length; i += EACH) { const gone = this.away.has(homeOf(kind, a[i], a[i + 2])), is = a[i + 1] < TAKEN / 2; if (gone !== is) a[i + 1] += gone ? TAKEN : -TAKEN; }
    this.last.x = NaN;
  }
  /** What the server says about all of them. */
  moved(all: readonly Moved[]) {
    const mine = this.taken === null ? undefined : this.away.get(this.taken); this.away = new Map(all.filter((m) => !isShut(m.kind)).map((m) => [homeOf(m.kind, m.x, m.z), m]));
    if (this.taken !== null && mine) this.away.set(this.taken, mine);
    this.tidy();
  }
  solids(x: number, z: number): Solid[] { const out: Solid[] = []; for (const { things } of this.pieces.values()) if (things.planter) tubsNear(things.planter, x, z, 14, out); return out; }
  nearest(kinds: readonly (KerbRide | 'bench' | 'vending')[], x: number, z: number, reach: number): { kind: KerbRide | 'bench' | 'vending' } & Omit<Place, 'kind'> | null {
    const n = nearestOf(this.lists, kinds, x, z, reach); if (!n) return null;
    const { list: a, i } = n; return { kind: n.kind as KerbRide | 'bench', x: a[i], y: a[i + 1], z: a[i + 2], turn: a[i + 3] };
  }
  /** Takes the nearest one from where it stands. It can be led about from now on. */
  take(kind: KerbRide, x: number, z: number): boolean {
    const n = nearestOf(this.lists, [kind], x, z, 0.5), r = n && this.made(kind, n.list.slice(n.i, n.i + EACH)); if (!n || !r) return false;
    const [key, m] = [...this.away].find(([, { at }]) => at === n.list) ?? [homeOf(kind, n.list[n.i], n.list[n.i + 2]), { kind, x: n.list[n.i], z: n.list[n.i + 2], at: null }];
    m.at = null; this.away.delete(key); this.away.set(key, m); this.taken = key; this.ridden = r; this.tidy(); this.onMove?.({ do: 'take', kind, x: m.x, z: m.z }); return true;
  }
  private made(kind: KerbRide, place: Float32Array): Led | null {
    const like = this.near.find((e) => e.kinds[0] === kind); if (!like) return null;
    const { geometry, buffer } = copies(like.mesh.geometry, place), mesh = new Mesh(geometry, like.mesh.material); mesh.frustumCulled = false; mesh.castShadow = like.mesh.castShadow; mesh.customDepthMaterial = like.mesh.customDepthMaterial;
    this.root.add(mesh); return { mesh, kind, at: buffer.array as Float32Array, send: () => { buffer.needsUpdate = true; } };
  }
  /** One more of them, for somebody else who rides through the city; null until its shape is there. */
  lend(kind: KerbRide): Lent | null {
    const r = this.made(kind, new Float32Array([0, TAKEN, 0, 0, 1, 1, 0, 0.5])); if (!r) return null;
    return { kind, lead: (x, y, z, turn, lean, b) => { r.at.set([x, y, z, turn, b.spin, 1 + b.wheel]); r.at[7] = gauge(b); r.send(); lean(r.mesh); }, end: () => r.mesh.removeFromParent() };
  }
  /** Where it is now; it leans with whoever sits on it. */
  lead(x: number, y: number, z: number, turn: number, lean: (o: Object3D) => void, b: Bearing) { const r = this.ridden; if (r) { r.at.set([x, y, z, turn, b.spin, 1 + b.wheel]); r.at[7] = gauge(b); r.send(); lean(r.mesh); } }
  /** Leaves it there, or has it back where it was. */
  leave(stay: boolean) {
    const { ridden: r, taken } = this, m = taken === null ? undefined : this.away.get(taken); if (!r) return;
    r.at[5] = 1; if (stay && m) m.at = r.at.slice(); else if (taken !== null) this.away.delete(taken);
    this.onMove?.({ do: 'leave', at: stay ? Array.from(r.at.subarray(0, 4)) : null });
    // whoever is alone finds the oldest ones where they belong again
    if (!this.onMove && this.away.size > 6) this.away.delete([...this.away.keys()][0]);
    r.mesh.removeFromParent(); this.ridden = this.taken = null; this.tidy();
  }

  update({ x, z, lens }: Frame) {
    const { own, last } = this;
    own.lens = lens; own.uAt.value.x = x; own.uAt.value.y = z;
    if (!(Math.hypot(x - last.x, z - last.z) < STEP)) { last.x = x; last.z = z; const all = this.lists; for (const n of this.near) n.pick(all, x, z); }
    const look = lookOf(lens, x, z); if (this.s.rear?.on) look.cos = -2;
    for (const n of this.near) n.show(look);
  }
  hidden() { return this.unseen; }

  private clear() { for (const p of this.pieces.values()) this.bare(p); for (const n of this.near) n.mesh.removeFromParent(); this.near = []; this.unseen = []; this.d.dispose(); }
  dispose() { this.clear(); this.pieces.clear(); this.s.gr.canvas.removeEventListener('webglcontextrestored', this.again); this.root.removeFromParent(); }
}
