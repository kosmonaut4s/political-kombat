import { BufferAttribute, BufferGeometry, DataTexture, FloatType, Group, type InstancedBufferAttribute, type InstancedBufferGeometry, Matrix4, Mesh, NearestFilter, type Object3D, PlaneGeometry, RGBAFormat, type ShaderMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { readSheet } from '@/game/engine/assets';
import { assetUrl } from '@/services/assetUrl';
import { CHUNK, type Chunk } from '../../core/chunk';
import { resultOf, ticketOf, type Trade, type Worker, type Workers } from '../../guide/workers';
import { type Copies, copies, warm } from './LifeShape';
import { SPRITE, type Sprites } from './LifeSprites';
import { HEAD } from './PropsNear';
import { type Shared, uStill } from './shared';
import { digitCell, HOLO, holoLook, HOLOS, HUE, placeOf, SHINE, shineLook, sloganCell, SLOGANS, tradeNo, WORDS, wordsOf, workerLook } from './WorkerLook';
import { readWorker, shapeWorker } from './WorkerModel';
import { callsOut, PART, Poser, wide } from './WorkerMoves';

/** For each level: metres up to which they are drawn, up to which in full, and up to which with all that is only light. */
const FAR = { LOW: [90, 0, 26], MEDIUM: [120, 12, 34], HIGH: [160, 22, 46], ULTRA: [190, 32, 60] } as const;
/** Quads of light for all of them together, soft lights, and metres that the light of the lamps runs in a second and in all. */
const QUADS = 230, WAVE = { pace: 13, reach: 72, lamps: 46 } as const;
export const WORKER_SPRITES = 150;
const soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
type Hue = readonly [number, number, number];
const WARM: Hue = [3, 1.9, 0.75], PINK: Hue = [2.7, 0.22, 1.5], CYAN: Hue = [0.1, 1.35, 2.3];
const FLAT = new Matrix4().makeRotationX(-Math.PI / 2);

interface Crew { parts: readonly string[]; told: Float32Array; row: number; moves: DataTexture; near: { mesh: Mesh<InstancedBufferGeometry>; row: InstancedBufferAttribute } | null; far: { mesh: Mesh<InstancedBufferGeometry>; row: InstancedBufferAttribute } }

/** Draws the robots that work, and everything that is only light around them. What they do stands in guide/workers.ts, and is the same for everybody. */
export class WorkerShow {
  readonly root = new Group();
  /** not in the mirror */
  readonly unseen: Object3D[] = [];
  private readonly crews = new Map<Trade, Crew | 'comes'>();
  private readonly poser = new Poser();
  private readonly letters; private readonly holos: Copies; private n = 0;
  private readonly shine: ShaderMaterial; private readonly strips = new Map<Worker, { mesh: Mesh; holes: boolean; at: number }>();
  /** the heads of the lamps of every piece: x, height and z */
  private readonly lamps = new Map<string, Float32Array>();
  private readonly one = new Matrix4(); private readonly two = new Matrix4(); private readonly base = new Matrix4();

  constructor(private readonly s: Shared, private readonly d: Disposer, private readonly workers: Workers, private readonly gone: () => boolean) {
    this.letters = wordsOf(d); this.holos = copies(d.add(new PlaneGeometry()), holoLook(s, d, this.letters), QUADS, HOLOS); this.holos.mesh.renderOrder = 14; this.shine = shineLook(s, d); this.root.add(this.holos.mesh); this.unseen.push(this.holos.mesh);
  }
  add(c: Chunk, key: string) { const a = c.city?.a.lamps; if (!a) return; const out = new Float32Array(a.length / 2); for (let i = 0, k = 0; i < a.length; i += 6) { out[k++] = c.cx * CHUNK + a[i] / 100; out[k++] = a[i + 1] / 100 + (a[i + 4] ? HEAD.whip : HEAD.lantern); out[k++] = c.cz * CHUNK + a[i + 2] / 100; } this.lamps.set(key, out); }
  remove(key: string) { this.lamps.delete(key); }

  /** Their models come when the first of a kind is near. */
  private async hire(trade: Trade) {
    this.crews.set(trade, 'comes');
    const { s, d, gone } = this, carries = trade === 'demo', size = s.q.id === 'LOW' ? 0.5 : 1, sheet = async (name: string, color: boolean) => { const t = await readSheet(assetUrl(`assets/workers/${name}.webp`), false, size); if (color) t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, s.q.anisotropy); return t; };
    const [pack, ...art] = await Promise.all([readWorker(trade), sheet(trade, true), sheet(`${trade}-n`, false), ...(carries ? [sheet('horn', true), sheet('horn-n', false)] : [])]); if (gone()) { for (const t of art) t.dispose(); return; }
    for (const t of art) d.add(t); await s.gr.upload(art); if (gone()) return;
    const { parts } = pack.info, many = this.workers.all.filter((w) => w.round.trade === trade).length, row = wide(parts.length) * 4, told = new Float32Array(row * many), moves = d.add(new DataTexture(told, row / 4, many, RGBAFormat, FloatType)); moves.minFilter = moves.magFilter = NearestFilter; moves.generateMipmaps = false; moves.needsUpdate = true;
    const look = workerLook(s, d, tradeNo(trade), moves, this.letters, { body: art[0], fine: art[1], body2: art[2], fine2: art[3] }, (parts.length + 1) * 3);
    const make = (level: number) => { const { geometry, row: of } = shapeWorker(pack.levels[level], many), mesh = new Mesh(d.add(geometry), look); mesh.frustumCulled = false; mesh.visible = false; return { mesh, row: of }; }, far = make(1), near = FAR[s.q.id][1] ? make(0) : null;
    await warm(s, this.root, far.mesh); if (gone()) return; this.root.add(far.mesh); if (near) this.root.add(near.mesh); this.crews.set(trade, { parts, told, row, moves, near, far });
  }

  // --- what is only light
  private put(m: Matrix4, kind: number, hue: Hue, strength: number, { own = 0, goes = 0, long = 1, cell }: { own?: number; goes?: number; long?: number; cell?: readonly [number, number, number, number] } = {}) {
    if (strength <= 0.01 || this.n === QUADS) return; const e = m.elements, { data } = this.holos, o = this.n++ * HOLOS.length * 4; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = e[c * 4 + r];
    data.set([hue[0], hue[1], hue[2], strength, kind, own, goes, long], o + 12); data.set(cell ?? [0, 0, 1, 1], o + 20);
  }
  /** A quad in the metres of `base`: its middle, its size, and how it is turned. */
  private at(base: Matrix4, x: number, y: number, z: number, w: number, h: number, yaw = 0, pitch = 0, roll = 0): Matrix4 {
    const { one, two } = this; one.copy(base).multiply(two.makeTranslation(x, y, z)); if (yaw) one.multiply(two.makeRotationY(yaw)); if (pitch) one.multiply(two.makeRotationX(pitch)); if (roll) one.multiply(two.makeRotationZ(roll)); return one.multiply(two.makeScale(w, h, 1));
  }
  private lay(base: Matrix4, y: number, size: number, x = 0, z = 0): Matrix4 { return this.one.copy(base).multiply(this.two.makeTranslation(x, y, z)).multiply(FLAT).multiply(this.two.makeScale(size, size, 1)); }
  private number(base: Matrix4, n: number, digits: number, x: number, y: number, z: number, h: number, hue: Hue, k: number, yaw = 0) {
    const w = h * 0.6; for (let i = 0; i < digits; i++) { const v = Math.floor(n / 10 ** (digits - 1 - i)) % 10; if (!v && i < digits - 1 && n < 10 ** (digits - 1 - i)) continue; const u = (i - (digits - 1) / 2) * w; this.put(this.at(base, x + u * Math.cos(yaw), y, z - u * Math.sin(yaw), w, h, yaw), HOLO.text, hue, k, { cell: placeOf(digitCell(v)), own: i }); }
  }
  /** A quad from one place to another that always shows its broad side. */
  private span(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, eye: { x: number; y: number; z: number }): Matrix4 {
    const y = new Vector3(bx - ax, by - ay, bz - az), x = new Vector3(eye.x - ax, eye.y - ay, eye.z - az).cross(y).normalize().multiplyScalar(-w), z = new Vector3().crossVectors(x, y).normalize(); return this.one.makeBasis(x, y, z).setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  }
  private from(told: Float32Array, o: number, out: Matrix4): Matrix4 { const t = told; return out.set(t[o], t[o + 1], t[o + 2], t[o + 3], t[o + 4], t[o + 5], t[o + 6], t[o + 7], t[o + 8], t[o + 9], t[o + 10], t[o + 11], 0, 0, 0, 1); }

  /** where two fight on the pavement nobody works */
  update(time: number, dt: number, eye: { x: number; y: number; z: number }, height: (x: number, z: number) => number | null, sprites: Sprites, fight: { x: number; z: number; r: number } | null) {
    const { s, crews, workers } = this, [far, close, lit] = FAR[s.q.id], counts = new Map<Crew, [near: number, far: number, all: number]>(), still = uStill.value > 0; this.n = 0; const drawn = new Set<Worker>();
    for (const w of workers.all) {
      const away = Math.hypot(w.x - eye.x, w.y - eye.y, w.z - eye.z), { trade } = w.round; if (away > far + 12 || !w.there) continue;
      const crew = crews.get(trade); if (!crew) { void this.hire(trade).catch((e: unknown) => { console.warn(`worker ${trade}`, e); }); continue; }
      if (trade === 'sweep' && away < far) { this.strip(w, time, height); drawn.add(w); }
      if (crew === 'comes' || away > far || (fight && Math.hypot(w.x - fight.x, w.z - fight.z) < fight.r)) continue;
      const count = counts.get(crew) ?? counts.set(crew, [0, 0, 0]).get(crew)!, n = count[2]++, o = n * crew.row; this.poser.write(w, crew.parts, crew.told, o, time, dt, still, (x, z) => height(x, z) ?? w.y);
      const fine = crew.near && away < close; if (fine) crew.near!.row.array[count[0]++] = n; else crew.far.row.array[count[1]++] = n;
      this.from(crew.told, o + crew.parts.length * PART, this.base); this.light(w, crew, o, time, away, lit, eye, height, sprites, still);
    }
    for (const c of crews.values()) if (c !== 'comes') {
      const [near, rest, all] = counts.get(c) ?? [0, 0, 0]; for (const [level, n] of [[c.near, near], [c.far, rest]] as const) if (level) { level.mesh.visible = n > 0; level.mesh.geometry.instanceCount = n; if (n) level.row.needsUpdate = true; } if (all) c.moves.needsUpdate = true;
    }
    for (const [w, { mesh }] of this.strips) if (!drawn.has(w)) { mesh.geometry.dispose(); mesh.removeFromParent(); const i = this.unseen.indexOf(mesh); if (i >= 0) this.unseen.splice(i, 1); this.strips.delete(w); }
  }
  /** Everything of light is there: on with it. */
  shown() { this.holos.show(this.n); }

  /** A small robot that listens shows what it carries: a parcel of light over its flap, which opens when somebody asks (`open`: seconds since then). */
  parcel(b: { x: number; y: number; z: number; yaw: number; id: number }, time: number, open: number) {
    const t = uStill.value ? 0.6 : time, { base } = this, g = soft(open / 0.8) * soft((9 - open) / 0.8), turn = t * 0.6 + b.id, y = 1.02 + Math.sin(t * 1.7 + b.id) * 0.02 + g * 0.06, size = 0.34, h = 0.26, hue = HUE[3]; base.makeRotationY(b.yaw).setPosition(b.x, b.y, b.z);
    this.put(this.at(base, 0, 0.78, 0, 0.3, 0.3), HOLO.beam, hue, 0.5); this.put(this.at(base, 0, 0.78, 0, 0.3, 0.3, Math.PI / 2), HOLO.beam, hue, 0.5);
    for (let i = 0; i < 4; i++) { const a = turn + (i * Math.PI) / 2, s = Math.sin(a) * size * 0.5, c = Math.cos(a) * size * 0.5; this.put(this.at(base, s, y, c, size, h, a), HOLO.wire, hue, 0.95, { own: i, long: size / h });
      // four flaps, each of them a quarter of a turn and more
      const f = g * 2.3, l = size * 0.5, out = 1 - (Math.cos(f) * l * 0.5) / (size * 0.5); this.put(this.at(base, s * out, y + h / 2 + Math.sin(f) * l * 0.5, c * out, size, l, a, Math.PI / 2 - f), HOLO.wire, WARM, 0.8, { long: 2 }); }
    if (g > 0.02) { this.put(this.at(base, 0, y + 0.1 + g * 0.3, 0, 0.5 * g, 0.55), HOLO.beam, WARM, 1.1 * g); for (let i = 0; i < 3; i++) { const u = t * 0.35 + i / 3, l = u - Math.floor(u), a = i * 2.1 + Math.floor(u); this.put(this.at(base, Math.sin(a) * 0.3 * l, y + 0.1 + l * 0.62, Math.cos(a) * 0.3 * l, 0.12, 0.166, a + t, 0, Math.sin(l * 8 + i) * 0.3), HOLO.paper, WARM, g * soft(l * 5) * soft((1 - l) * 4), { long: 0.72 }); } }
  }

  /** The clean strip along a whole round: only what lies just behind the one that sweeps is seen of it. */
  private strip(w: Worker, time: number, height: (x: number, z: number) => number | null) {
    const old = this.strips.get(w); if (old && (!old.holes || Math.abs(time - old.at) < 3)) return;
    const { course } = w, n = Math.ceil(course.all / 0.5), at = new Float32Array((n + 1) * 6), long = new Float32Array((n + 1) * 4), index: number[] = []; let holes = false;
    for (let i = 0; i <= n; i++) {
      const v = (i / n) * course.all, p = course.place(v), c = Math.cos(p.yaw), q = Math.sin(p.yaw); for (const k of [0, 1]) { const u = (k * 2 - 1) * SHINE.wide * 0.5, x = p.x + c * u, z = p.z - q * u, y = height(x, z); holes ||= y === null; at.set([x, (y ?? w.y) + 0.012, z], (i * 2 + k) * 3); long.set([v, k * 2 - 1], (i * 2 + k) * 2); }
      if (i < n) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new BufferGeometry(); g.setIndex(index); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('aLong', new BufferAttribute(long, 2));
    if (old) { old.mesh.geometry.dispose(); old.mesh.geometry = g; Object.assign(old, { holes, at: time }); return; }
    const mesh = new Mesh(g, this.shine), { uGone, uAll, uHonour } = this.shine.uniforms; mesh.renderOrder = 4; mesh.frustumCulled = false; mesh.userData.worker = w.n;
    mesh.onBeforeRender = () => { uGone.value = w.s; uAll.value = course.all; uHonour.value = w.act && w.age < 9 ? soft(w.age) * soft((9 - w.age) / 2) : 0; this.shine.uniformsNeedUpdate = true; };
    this.strips.set(w, { mesh, holes, at: time }); this.root.add(mesh); this.unseen.push(mesh);
  }

  /** What one of them throws onto the street and into the air. */
  private light(w: Worker, crew: Crew, o: number, time: number, away: number, lit: number, eye: { x: number; y: number; z: number }, height: (x: number, z: number) => number | null, sprites: Sprites, still: boolean) {
    const { base } = this, { trade } = w.round, hue = HUE[tradeNo(trade)], s = Math.sin(w.yaw), c = Math.cos(w.yaw), { told } = crew, self = o + (crew.parts.length + 1) * PART, works = told[self + 4], reach = told[self + 5], t = still ? 0 : time, act = w.act && w.age < 9 ? w.act : 0, fade = act ? soft(w.age / 0.5) * soft(9 - w.age) : 0;
    const slope = (u: number, v: number) => (height(w.x + u, w.z + v) ?? w.y) - (height(w.x - u, w.z - v) ?? w.y), east = slope(0.5, 0), south = slope(0, 0.5), place = (side: number, ahead: number): [number, number] => [w.x + side * c + ahead * s, w.z + ahead * c - side * s], long = trade === 'sweep' ? 2.1 : trade === 'demo' ? 0.9 : 1.5;
    sprites.put(SPRITE.shade, w.x, w.y + 0.025, w.z, 0.92, east, south, long); if (trade === 'sweep') { const [x, z] = place(0, 0.55); sprites.put(SPRITE.shade, x, w.y + 0.026, z, 0.7, east, south, 1.3); }
    if (away > lit) return; const near = soft((lit - away) / 8), glad = Math.max(w.mood, fade); this.put(this.lay(base, 0.03, trade === 'sweep' ? 3.4 : 2.7), HOLO.ground, hue, 0.75 * near, { own: w.n, goes: glad });
    if (act && w.age < 1.6 && !still) this.put(this.lay(base, 0.04, 7), HOLO.ring, hue, 0.9 * near, { goes: w.age / 1.6 });
    if (trade === 'sweep') {
      // the brushes throw up a little water
      for (const side of [-0.3, 0.3]) { const [x, z] = place(side, 0.78); sprites.put(SPRITE.glow, x, w.y + 0.06, z, 0.01, 0.2, 0.13, 0.75); if (!still) for (let i = 0; i < 3; i++) { const u = time * 1.3 + i / 3 + side, l = u - Math.floor(u), [a, b] = place(side * (1 + l * 0.9), 0.8 + Math.sin(i * 2.1 + Math.floor(u)) * 0.16); sprites.put(SPRITE.steam, a, w.y + 0.06 + l * 0.12, b, 0.14, 0.3, 0.3, 0.16 + l * 0.35, 0.3 + l * 0.65); } }
      const [x, z] = place(0, 1.5); sprites.put(SPRITE.pool, x, w.y + 0.03 + (x - w.x) * east + (z - w.z) * south, z, 0.22, east, south, 2.2);
      // two lamps that turn: they are bright when they look this way
      for (const side of [1, -1]) { const turn = w.yaw + t * 5 * side, [a, b] = place(side * 0.233, 0.34), k = 0.2 + 0.8 * Math.max(0, Math.cos(turn - Math.atan2(eye.x - a, eye.z - b))) ** 4; sprites.put(SPRITE.glow, a, w.y + 1.16, b, 0.85 * k, 0.3 * k, 0.02 * k, 0.5 + 0.5 * k); }
    } else if (trade === 'lamp') this.lamp(w, crew, o, time, near, works, reach, fade, eye, sprites, still);
    else if (trade === 'vote') this.vote(w, time, near, act, still);
    else if (trade === 'office') {
      const up = 1.72 + Math.sin(t * 1.3 + w.n) * 0.02, k = near * Math.max(0.55, glad); this.put(this.at(base, 0, up, 0, 0.92, 0.36), HOLO.panel, hue, k, { own: w.n * 0.37, long: 2.55 }); this.put(this.at(base, -0.27, up, 0.015, 0.3, 0.15), HOLO.text, hue, k, { cell: placeOf(WORDS.number), own: w.n }); this.number(base, callsOut(w, time), 3, 0.17, up, 0.015, 0.26, [3.2, 1.15, 0.08], k);
      this.put(this.at(base, 0, 1.46, 0.02, 0.5, 0.3, 0, Math.PI), HOLO.beam, hue, 0.35 * k);
      if (act === 1) { const g = soft(w.age / 0.9), y = 0.72 + g * 0.38, x = g * 0.52, z = 0.4 + Math.sin(g * Math.PI) * 0.3; this.put(this.at(base, x, y, z, 0.32 * g + 0.02, 0.4 * g + 0.02, Math.sin(t * 1.5) * 0.15), HOLO.panel, WARM, fade * near, { own: 0.4, long: 0.8 }); this.number(base, ticketOf(w), 3, x, y, z + 0.014, 0.15 * g, WARM, fade * near, Math.sin(t * 1.5) * 0.15); }
      if (act === 2) { const g = soft(w.age / 0.5), hit = 1 + Math.max(0, 0.9 - w.age) * 1.4; this.put(this.at(base, 0.6, 1.0, 0.45, 0.62 * g, 0.44 * g), HOLO.panel, hue, fade * near, { own: 0.1, long: 1.4 }); if (w.age > 0.5) this.put(this.at(base, 0.6, 1.0, 0.48, 0.56 * hit, 0.086 * hit, 0, 0, 0.2), HOLO.text, PINK, fade * near, { cell: placeOf(WORDS.granted) }); }
    } else this.demo(w, crew, o, time, near, works, act, fade, still);
  }

  /** At a lamp its hand throws light up to the glass, and the lamp thanks it. When somebody asks for light, it runs from lamp to lamp. */
  private lamp(w: Worker, crew: Crew, o: number, time: number, near: number, works: number, reach: number, fade: number, eye: { x: number; y: number; z: number }, sprites: Sprites, still: boolean) {
    const hand = o + crew.parts.indexOf('hand') * PART, { told } = crew, k = 0.02, z = 0.5, hx = told[hand + 1] * k + told[hand + 2] * z + told[hand + 3], hy = told[hand + 5] * k + told[hand + 6] * z + told[hand + 7], hz = told[hand + 9] * k + told[hand + 10] * z + told[hand + 11], t = still ? 0 : time;
    sprites.put(SPRITE.glow, hx, hy, hz, 0.3 + 0.7 * reach, 0.19 + 0.44 * reach, 0.06 + 0.2 * reach, 0.35 + 0.5 * reach);
    if (w.stop >= 0 && works > 0.02) {
      const [, x, zz] = w.round.stops[w.stop], lx = x / 10, lz = zz / 10, ly = w.y + HEAD.lantern, g = works * (0.85 + 0.15 * Math.sin(t * 9)); this.put(this.span(hx, hy, hz, lx, ly, lz, 0.55, eye), HOLO.beam, WARM, 1.5 * g * near); sprites.put(SPRITE.glow, lx, ly, lz, 1.6 * g, 1.05 * g, 0.42 * g, 2.1); sprites.put(SPRITE.pool, lx, w.y + 0.03, lz, 0.5 * works, 0, 0, 6);
      if (!still) for (let i = 0; i < 7; i++) { const u = time * 0.5 + i * 0.37, l = u - Math.floor(u), a = i * 2.4 + Math.floor(u) * 1.3, r = 0.2 + l * 0.55; this.put(this.span(lx + Math.sin(a) * r, ly - l * l * 1.1 - 0.07, lz + Math.cos(a) * r, lx + Math.sin(a) * r, ly - l * l * 1.1 + 0.07, lz + Math.cos(a) * r, 0.14, eye), HOLO.spark, WARM, works * (1 - l) * near); }
    }
    if (!w.act || w.age > 9) return;
    // the light runs over the square: a beam from its hand into the sky, a ring over the ground, and a column of light from every lamp that the ring has reached
    const gone = w.age - 0.5; if (!still && gone > 0) { const s = soft(w.age / 0.9) * fade; this.put(this.span(hx, hy, hz, hx, hy + 26 * s, hz, 1.5, eye), HOLO.beam, WARM, 1.5 * s); for (const late of [0, 0.5, 1]) { const d = (gone - late) * WAVE.pace, k = soft(d / 4) * (1 - d / WAVE.reach); if (k > 0) this.put(this.lay(this.base, 0.22 + late * 0.1, d * 2), HOLO.ring, late ? (late === 1 ? CYAN : PINK) : WARM, k * 1.5, { goes: 0.98, own: 1 }); } }
    const all: [d: number, x: number, y: number, z: number][] = []; for (const a of this.lamps.values()) for (let i = 0; i < a.length; i += 3) { const d = Math.hypot(a[i] - w.x, a[i + 2] - w.z); if (d < WAVE.reach) all.push([d, a[i], a[i + 1], a[i + 2]]); } all.sort((a, b) => a[0] - b[0]);
    for (const [d, x, y, zz] of all.slice(0, WAVE.lamps)) {
      const since = w.age - 0.5 - d / WAVE.pace; if (since < 0) continue; const g = still ? fade * 0.5 : (Math.exp(-since * 0.7) * 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(since * 5 + d))) * soft(since * 6) * fade, hue = still ? 0 : d * 0.05 + w.age * 0.4, r = 1.5 + 0.5 * Math.sin(hue), b = 0.6 + 0.5 * Math.sin(hue + 2.1);
      if (!still) this.put(this.span(x, y, zz, x, y + 15 * soft(since * 1.6), zz, 1.1, eye), HOLO.beam, [1.9 * r, 1.1, 1.9 * b], 1.1 * g);
      sprites.put(SPRITE.glow, x, y, zz, r * g, 0.95 * g, b * g, 2.4 + 2.2 * g); sprites.put(SPRITE.pool, x, w.y + 0.05, zz, 0.55 * g, 0, 0, 7);
    }
  }

  /** A ballot box of light turns over its head. Whoever votes sees the paper fly, and then a result as it has never been before. */
  private vote(w: Worker, time: number, near: number, act: number, still: boolean) {
    const { base } = this, t = still ? 1.3 : time, hue = HUE[2], turn = still ? 0.5 : time * 0.45 + w.n, y = 1.74 + Math.sin(t * 1.6 + w.n) * 0.025, size = 0.44, h = 0.42, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i < 4; i++) { const a = turn + (i * Math.PI) / 2; this.put(this.at(base, Math.sin(a) * size * 0.5, y, Math.cos(a) * size * 0.5, size, h, a), HOLO.wire, hue, 0.85 * near, { own: i, long: size / h }); }
    this.put(this.at(base, 0, y + h / 2, 0, size, size, turn, Math.PI / 2), HOLO.wire, hue, 0.7 * near); this.put(this.at(base, 0, y + h / 2 + 0.004, 0, 0.26, 0.03, turn, Math.PI / 2), HOLO.panel, PINK, 1.3 * near, { long: 8 });
    this.put(this.at(base, 0, 1.44, 0, 0.3, 0.2), HOLO.beam, hue, 0.5 * near); this.put(this.at(base, 0, 1.44, 0, 0.3, 0.2, Math.PI / 2), HOLO.beam, hue, 0.5 * near);
    for (let i = 0; i < (still ? 1 : 3); i++) { const u = t * 0.3 + i / 3, l = u - Math.floor(u), q = soft(l / 0.6), yy = y + h / 2 + 0.52 * (1 - q) - Math.max(0, l - 0.6) * 0.8, sway = Math.sin(l * 9 + i) * 0.16 * (1 - q); this.put(this.at(base, sway * c, yy, -sway * s, 0.17, 0.235, turn, 0, sway * 1.6), HOLO.paper, hue, soft(l * 6) * soft((1 - l) * 5) * near, { long: 0.72 }); }
    if (!act) return;
    if (w.age < 1.5) { const q = soft(w.age / 1.3), a = (1 - q) * 1.2; this.put(this.at(base, 0, 1 + q * (y + h / 2 - 1) + Math.sin(q * Math.PI) * 0.5, 1.1 * (1 - q), 0.3 - 0.12 * q, 0.42 - 0.17 * q, a * 2), HOLO.paper, PINK, soft(w.age * 5) * near, { long: 0.72 }); return; }
    // nobody has ever seen a result that adds up
    const grow = soft((w.age - 1.5) / 1.6), k = soft((9 - w.age) / 1.2) * near, [yes, no] = resultOf(w); this.put(this.at(base, 0, y + 0.95, 0, 0.9, 0.14), HOLO.text, hue, k, { cell: placeOf(WORDS.result) });
    for (const [x, v, tint] of [[-0.56, yes, CYAN], [0.56, no, PINK]] as const) { const now = v * grow; this.put(this.at(base, x, y + 0.02, 0, 0.17, 0.8), HOLO.bar, tint, k, { goes: Math.min(1, now / 125), long: 0.21 }); this.number(base, Math.round(now), 3, x - 0.045, y + 0.56, 0, 0.19, tint, k); this.put(this.at(base, x + 0.19, y + 0.56, 0, 0.14, 0.14), HOLO.text, tint, k, { cell: placeOf(WORDS.percent) }); }
  }

  /** The sign in its left hand changes what it wants, and what it shouts can be seen. */
  private demo(w: Worker, crew: Crew, o: number, time: number, near: number, works: number, act: number, fade: number, still: boolean) {
    const { base, two } = this, { told, parts } = crew, hand = o + parts.indexOf('handL') * PART, mouth = o + parts.indexOf('horn') * PART, t = still ? 0 : time, at = new Vector3(0.42, 0.0, 0.06), put = (from: number, v: Vector3) => new Vector3(told[from] * v.x + told[from + 1] * v.y + told[from + 2] * v.z + told[from + 3], told[from + 4] * v.x + told[from + 5] * v.y + told[from + 6] * v.z + told[from + 7], told[from + 8] * v.x + told[from + 9] * v.y + told[from + 10] * v.z + told[from + 11]);
    // in the metres of the robot: the pole stands upright in its hand and only leans a little
    const g = put(hand, at).applyMatrix4(two.copy(base).invert()), lean = Math.sin(t * 2.1) * 0.05, hue = HUE[4], calls = Math.max(works, act ? fade : 0), high = 1.12, says = act ? (act - 1) % SLOGANS.length : (Math.floor(time / 8) + w.n * 3) % SLOGANS.length, since = act ? w.age : time / 8 % 1 * 8, k = near * (0.7 + 0.5 * calls) * soft(since * 3 + 0.2), px = g.x - lean * high, py = g.y + high;
    for (const a of [0, Math.PI / 2]) this.put(this.at(base, g.x - (lean * high) / 2, g.y + high / 2 - 0.1, g.z, 0.022, high + 0.1, a, 0, lean), HOLO.bar, hue, 0.8 * near, { goes: 1, long: 0.02 });
    this.put(this.at(base, px, py + 0.1, g.z, 1.72, 0.46, 0, 0, lean), HOLO.panel, hue, near, { own: w.n * 0.41, long: 3.74 }); const cell = placeOf(sloganCell(says)); this.put(this.at(base, px, py + 0.1, g.z + 0.012, 1.6, 0.2, 0, 0, lean), HOLO.text, hue, k * 1.15, { cell, own: w.n }); if (!still) this.put(this.at(base, px, py + 0.1, g.z + 0.05, 1.66, 0.215, 0, 0, lean), HOLO.text, CYAN, k * 0.16, { cell, own: w.n });
    if (calls < 0.05 || still) return; const m = put(mouth, new Vector3(-0.215, 0.79, 0.2)).applyMatrix4(two.copy(base).invert()); for (let i = 0; i < 6; i++) { const u = time * 0.9 + i / 6, l = u - Math.floor(u), r = 0.3 + l * 1.5; this.put(this.at(base, m.x, m.y + l * 0.12, m.z + 0.06 + l * 1.7, r, r), HOLO.ring, hue, calls * (1 - l) ** 2 * 0.8 * near, { goes: 0.62, own: 1 }); }
  }
}
