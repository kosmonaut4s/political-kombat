import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, type Object3D, type Texture, Vector2, Vector3, Vector4 } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { getLanguage, tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import { BAR, HOLE_CUES, payerAt } from '../cinema/hole';
import type { Ground } from '../core/Ground';
import { type FestPlace, type Hunt, LASTS, SOON } from '../guide/fests';
import { BARS, barsOf, EDGE, GRASP, holeOf, missing, WIDE, wideAt } from '../guide/hole';
import { placeAt } from '../guide/vote';
import { copies, type Copies } from './city/LifeShape';
import { type Shared, uMown, uStill } from './city/shared';
import { hill, Kit, ramp } from './EggKit';
import { beam } from './FestLook';
import { bandLook, barLook, crackLook, glintLook, type Hole, notes, piecesOf, ragged, rockLook, shaftLook, shaftShape, shineLook } from './HoleLook';
import { neon } from './VoteLook';

type Spot = { x: number; y: number; z: number };
/** Seconds the first cracks need to come all the way, the hole needs to fall in, and to close when it is over; and from when on nothing is there any more. */
const CRACKS = 46, FALLS = 0.9, SHUTS = 1.5, GONE = 7.6;
/** Metres up to which it is there at all, and up to which the finer rocks are worth it. */
const SEEN = 260, FINE = 34;
/** Metres long a bar is, seconds one needs to fly into the hole and to fall to where nobody sees it, and how many of them fly at most. */
const LONG = 0.78, FLIES = 0.75, SINKS = 1.1, MOST = 14;
/** Rings of broken ground: metres from the rim, how many, how long the smallest and the largest are, and how deep they sit. */
const RUBBLE = [{ out: 0.12, many: 26, long: [0.85, 1.5], deep: 0.16 }, { out: 0.62, many: 24, long: [0.4, 0.85], deep: 0.1 }, { out: 1.35, many: 30, long: [0.14, 0.42], deep: 0.03 }] as const;
const dice = (a: number, b: number) => { const v = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return v - Math.floor(v); };

interface Rock { a: number; out: number; long: number; deep: number; turn: [number, number, number]; kind: 0 | 1; fine: boolean; rank: number; jump: number; grey: number }
interface Flight { from: Spot; age: number; spin: number; side: number }

/** The hole in the budget with its shaft, the broken street around it, and the gold that is thrown in. Everything follows from the seconds since it has begun and from how much is in it; only who has thrown something, or came too near, is told to it. */
export class HoleShow {
  readonly at: Spot & { yaw: number };
  /** something can be thrown in */
  on = false;
  /** metres from its middle to the rim right now */
  wide = 0;
  readonly bars: readonly { x: number; z: number; turn: number }[];
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly hole: Hole;
  private readonly lie: number[]; private readonly taken: number[]; private has = false; private readonly flights: Flight[] = [];
  private readonly rocks: Rock[] = []; private heaps: { near: Copies; far: Copies }[] = []; private gold: { bars: Copies; glints: Copies } | null = null; private readonly cracks: Mesh[] = [];
  private readonly suck: ReturnType<typeof notes>; private readonly spit: ReturnType<typeof notes>; private readonly shine: ReturnType<typeof shineLook> & { mesh: Mesh }; private readonly band: ReturnType<typeof bandLook> & { mesh: Mesh; art: Texture }; private readonly beam: ReturnType<typeof beam>; private readonly halo: ReturnType<Kit['halo']>;
  private asked = false; private gone = false; private kick = 0; private gulp = 0; private said = ''; private late = 0; private filmed = -1;
  /** passers-by walk around it */
  readonly stands: readonly Solid[];

  constructor(world: Object3D, private readonly shared: Shared, private readonly ground: Ground, fest: { n: number; place: FestPlace }) {
    const { d, root } = this, low = shared.q.id === 'LOW', kit = (this.kit = new Kit(!low)), spot = holeOf(fest.place), lie = lieOf(ground, spot); this.at = { ...spot, y: lie.y }; root.userData.layer = true; root.add(kit.group); world.add(root);
    this.hole = { hole: { value: new Vector4(spot.x, lie.y, spot.z, 0) }, lean: { value: new Vector2(...lie.lean) }, lit: { value: new Vector3() }, time: kit.time };
    this.bars = barsOf(fest.place, (x, z) => { const y = ground.top(x, z); if (y === null) return true; if (Math.abs(y - lie.y) > 0.7 || ground.low(x, z, 0.6).length) return false; let free = true; ground.near(x, z, 0.8, (s) => { if (s.base < y + 2 && s.top > y + 0.12) free = false; }); return free; }); this.lie = this.bars.map(({ x, z }) => (ground.top(x, z) ?? lie.y) + 0.02); this.taken = this.bars.map(() => -Infinity);
    RUBBLE.forEach((ring, j) => { const many = low ? Math.ceil(ring.many * 0.55) : ring.many; for (let i = 0; i < many; i++) { const s = (k: number) => dice(i + j * 50, k), long = ring.long[0] + (ring.long[1] - ring.long[0]) * s(1) * s(1); this.rocks.push({ a: ((i + 0.8 * (s(2) - 0.5)) / many) * Math.PI * 2 - Math.PI, out: ring.out + (s(3) - 0.35) * (j === 2 ? 1.5 : 0.34), long, deep: ring.deep * (0.6 + s(4)), turn: [(s(5) - 0.5) * 1.1, (s(6) - 0.5) * 1.3, s(7) * 6.283], kind: s(8) > 0.5 ? 1 : 0, fine: !low && j === 0, rank: s(9), jump: 0.6 + 2.2 * s(10) * (j + 1) * 0.6, grey: 0.35 + 0.6 * s(11) }); } });
    this.suck = notes(d, this.hole, low ? 46 : 130, false); this.spit = notes(d, this.hole, low ? 60 : 190, true); root.add(this.suck.mesh, this.spit.mesh); this.spit.power.value = 99;
    const shine = shineLook(d, this.hole), cone = new Mesh(d.add(new CylinderGeometry(1.5, 0.92, 1, 48, 1, true).translate(0, 0.5, 0)), shine.look); cone.renderOrder = 6; this.shine = { ...shine, mesh: cone };
    const dots = low ? 1024 : 2048, art = canvasTexture(d, dots, Math.round(dots / 12), (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }, true); art.anisotropy = low ? 2 : 8; const band = bandLook(d, this.hole, art), ring = new Mesh(d.add(new CylinderGeometry(1, 1, 1, 72, 1, true)), band.look); ring.renderOrder = 7; this.band = { ...band, mesh: ring, art };
    this.beam = beam(d, kit.time, new CylinderGeometry(1.3, 0.8, 130, 40, 1, true).translate(0, 65, 0)); this.halo = kit.halo('#ffb04a', 9, spot.x, lie.y + 1, spot.z); this.halo.at.material.depthTest = false; root.add(cone, ring, this.beam.mesh); for (const m of [cone, ring, this.beam.mesh]) m.position.set(spot.x, lie.y, spot.z);
    const far = WIDE.first * 1.15 + WIDE.gulp + 1.6; this.stands = [{ ring: Array.from({ length: 10 }, (_, i) => [spot.x + Math.cos((i / 10) * Math.PI * 2) * far, spot.z + Math.sin((i / 10) * Math.PI * 2) * far]).flat(), base: lie.y - 0.5, top: lie.y + 3 }];
  }

  /** Metres from its middle. */
  far(x: number, z: number): number { return Math.hypot(x - this.at.x, z - this.at.z); }
  /** The bar somebody can pick up, or -1; `t`: seconds since it has begun. */
  reach(me: Spot, wheels: boolean, t: number): number { const r = wheels ? GRASP.wheels : GRASP.foot; return this.bars.findIndex((b, i) => t - this.taken[i] > BARS.back && Math.hypot(b.x - me.x, b.z - me.z) < r && Math.abs(me.y - this.lie[i]) < 2); }
  /** The player has picked that one up. */
  take(i: number, t: number): void { this.taken[i] = t; this.has = true; }
  /** The player has nothing in their hands any more. */
  drop(): void { this.has = false; }
  /** Somebody at `from` throws a bar in; `mine`: it is the one the player has carried. */
  give(from: Spot, mine: boolean): void { if (mine) this.has = false; if (this.flights.length < MOST) this.flights.push({ from: { x: from.x, y: from.y + (mine ? 2.3 : 1.5), z: from.z }, age: 0, spin: 5 + Math.random() * 5, side: (Math.random() - 0.5) * 0.5 }); }
  /** Somebody has come too near and is thrown out there. */
  out(x: number, z: number): void { this.kick = 1; this.pour(x, z, 0.35); }
  private pour(x: number, z: number, k: number): void { const { hole } = this.hole; this.spit.from.value.set(x, hole.value.y + 0.1, z, k); this.spit.power.value = 0; }

  /** `t`: seconds since it has begun; `me`: the player; `away`: metres to them. */
  update(dt: number, t: number, hunt: Hunt | null, me: Spot, away: number): void {
    const { kit, hole: { hole }, at, shared } = this, calm = uStill.value, still = 1 - calm, dim = 1 - shared.uniforms.uCalm.value, won = hunt?.won ?? null, u = won === null ? -1 : t - won, lost = won === null && t > LASTS ? t - LASTS : -1, over = Math.max(u, lost), full = hunt ? hunt.sum / hunt.goal : 0, time = (kit.time.value += dt);
    this.on = t >= 0 && over < 0; if (!this.asked && away < SEEN) this.dress();
    this.kick = Math.max(0, this.kick - dt / 0.9); this.gulp = Math.max(0, this.gulp - dt / 2.4);
    for (let i = this.flights.length - 1; i >= 0; i--) { const f = this.flights[i], was = f.age; f.age += dt; if (was < FLIES && f.age >= FLIES) { this.kick = Math.max(this.kick, 0.8); this.gulp = 1; } if (f.age > FLIES + SINKS) this.flights.splice(i, 1); }
    // it falls in with a jolt, grows with every bar before it is smaller than before, and closes with a last gulp
    const fall = t < 0 ? 0 : Math.min(1, t / FALLS), open = fall < 1 ? 1.12 * ramp(fall, 0, 0.8) - 0.12 * ramp(fall, 0.8, 1) : 1, goal = won !== null ? wideAt(1) : wideAt(full), swell = WIDE.gulp * Math.sin(Math.PI * Math.min(1, (1 - this.gulp) * 1.35)) * (this.gulp > 0 ? 1 : 0), shut = over < 0 ? 1 : (1 + 0.35 * hill(over, 0, 0.35, 0.35, 0.7)) * (1 - ramp(over, 0.35, SHUTS));
    this.late = t < 0.05 ? goal : MathUtils.damp(this.late || goal, goal, 1.6, dt); this.wide = (this.late + swell + 0.05 * still * Math.sin(time * 1.7)) * open * shut; hole.value.w = this.wide;
    const crack = ramp(t, -SOON, -SOON + CRACKS) * 6.5 + 1.8 * ramp(t, -6, 0), shakes = t < 0 ? 0.25 + 0.75 * Math.max(0, Math.sin(time * (3 + 5 * ramp(t, -20, 0)))) ** 3 * (calm ? 0.3 : 1) : 1; this.hole.lit.value.set((t < 0 ? 0.25 + 0.5 * ramp(t, -30, 0) * shakes : 0.78 + 0.1 * still * Math.sin(time * 2.1)) * (over < 0 ? 1 : 1 - ramp(over, SHUTS, GONE - 1)) + 1.1 * hill(over, 0, 0.3, 1, 2.2), 0.9 * this.kick * this.kick, t < 0 ? crack : (6.5 - 2.2 * ramp(t, 1, 12)) * (over < 0 ? 1 : 1 - ramp(over, SHUTS + 0.6, GONE - 0.8)));
    for (const m of this.cracks) m.visible = t > -SOON && over < GONE && away < SEEN; if (this.cracks[0]) this.cracks[0].visible &&= this.wide > 0.05;
    this.suck.mesh.visible = this.wide > 0.4 && away < 140 && over < 0.7; this.suck.power.value = (0.45 + 0.55 * this.kick) * ramp(t, 0.5, 2.5); const s = this.spit; s.power.value += dt; s.mesh.visible = s.power.value < 7.5;
    const near = MathUtils.smoothstep(away, 16, 70), wide = Math.max(0.01, this.wide); this.shine.mesh.scale.set(wide, 5.4 + 2.2 * this.kick, wide); this.shine.power.value = dim * this.hole.lit.value.x * 0.85 * ramp(this.wide, 0.2, 1.5); this.shine.mesh.visible = this.wide > 0.1;
    this.beam.mesh.scale.set(Math.max(0.5, wide * 0.8), 1, Math.max(0.5, wide * 0.8)); this.beam.power.value = dim * (t < 0 ? 0.24 * ramp(t, -SOON, -SOON + 3) : over < 0 ? 0.1 + 0.5 * near + 0.3 * this.kick : u >= 0 ? 0.75 * hill(u, SHUTS - 0.5, SHUTS, 4.5, GONE - 1) : 0.3 * (1 - ramp(lost, 0.3, 1.4))); this.beam.lifted.value = ramp(t, -0.5, 0.5);
    this.halo.at.scale.setScalar(4 + wide * 1.5); this.halo.power(dim * (this.wide > 0.1 ? 0.14 * near + 0.2 * this.kick : 0));
    this.tell(t, full, won !== null, lost >= 0, time); const b = this.band; b.mesh.visible = t > -SOON + 2 && over < GONE && away < SEEN; if (b.mesh.visible) { const r = (t < 0 ? WIDE.first : this.late) * 0.85 + 1.5; b.mesh.scale.set(r, r * 0.262, r); b.mesh.position.y = at.y + 5.3 + 0.12 * still * Math.sin(time * 0.8); b.power.value = ramp(t, -SOON + 2, -SOON + 4) * (1 - ramp(over, GONE - 1.2, GONE - 0.2)) * (0.8 + 0.8 * this.kick); b.hue.value.set(1, lost >= 0 ? 0.35 : 1, lost >= 0 ? 0.3 : 1); }
    if (u >= SHUTS - 0.1 && u < SHUTS + 0.6 && s.power.value > 3) this.pour(at.x, at.z, 1);
    if (this.wide > 0.3 && away < 90) uMown.value.set(at.x, at.z, this.wide + 1.3, 0); else uMown.value.y = 1e5;
    this.heap(t, over, away); this.gild(t, over, time, me);
  }

  /** What runs around in the air: how much is missing, as everybody can see it grow. */
  private tell(t: number, full: number, won: boolean, lost: boolean, time: number): void {
    const sum = missing(full, this.on ? Math.floor(t * 2) / 2 : 0), text = won ? `${tr('HAUSHALT AUSGEGLICHEN')}  ·  ${tr('GILT BIS MORGEN FRÜH')}  ·` : lost ? `${tr('INS NÄCHSTE JAHR ÜBERTRAGEN')}  ·  ${tr('WIE IMMER')}  ·` : t < 0 ? `${tr('ACHTUNG, HAUSHALTSLOCH')}  ·  ${tr('BITTE ABSTAND HALTEN')}  ·` : `${tr('ES FEHLEN {n} CREDITS', { n: sum.toLocaleString(getLanguage() === 'en' ? 'en-US' : 'de-DE') })}  ·  ${tr('GOLD BITTE HIER')}  ·`; if (text === this.said || (this.on && time - this.toldAt < 0.45 && this.said)) return; this.said = text; this.toldAt = time;
    const { art } = this.band, c = (art.image as HTMLCanvasElement).getContext('2d')!, { width: w, height: h } = art.image as HTMLCanvasElement; c.setTransform(1, 0, 0, 1, 0, 0); c.shadowBlur = 0; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); neon(c, text, w / 2, h * 0.54, h * 0.66, w * 0.96, won ? '#ffe08a' : lost ? '#ff8a8a' : '#ffc14d', 900); art.needsUpdate = true;
  }
  private toldAt = -9;

  /** The broken street: thrown up when the ground falls in, pushed along with the rim, and swallowed when it closes. */
  private heap(t: number, over: number, away: number): void {
    const { heaps, hole: { hole } } = this; if (!heaps.length) return; const counts = heaps.map(() => [0, 0]), { x, y, z } = this.at, [lx, lz] = this.hole.lean.value.toArray(), there = t > -0.05 && over < SHUTS + 1.6, close = away < FINE;
    if (there) for (const k of this.rocks) {
      const jump = Math.max(0, 1 - Math.max(0, t) / (0.75 + 0.5 * k.rank)), up = k.jump * 4 * jump * (1 - jump) * (t < 2 ? 1 : 0), sink = over < 0 ? 0 : ramp(over, 0.5 + k.rank * 0.5, SHUTS + k.rank), room = MathUtils.clamp((hole.value.w / WIDE.first + 0.14 - k.rank) * 6, 0, 1); if (room * (1 - sink) < 0.02) continue;
      const r = hole.value.w * ragged(k.a) + k.out, px = Math.cos(k.a) * r, pz = Math.sin(k.a) * r, size = k.long * (0.35 + 0.65 * room) * (1 - 0.5 * sink), heap = heaps[k.kind], fine = k.fine && close, n = counts[k.kind][fine ? 0 : 1]++;
      (fine ? heap.near : heap.far).data.set([x + px, y + px * lx + pz * lz - k.deep * size - sink * 1.2 + up + (jump > 0 && t < 2 ? -0.5 * ramp(jump, 0.9, 1) : 0), z + pz, k.turn[2] + jump * 5, k.turn[0] + jump * 7, k.turn[1], size, k.grey], n * 8);
    }
    heaps.forEach((h, i) => { h.near.show(counts[i][0]); h.far.show(counts[i][1]); });
  }

  /** The gold: what lies there, what the player carries, and what flies into the hole. */
  private gild(t: number, over: number, time: number, me: Spot): void {
    const { gold, at } = this; if (!gold) return; let n = 0, m = 0; const still = 1 - uStill.value, put = (x: number, y: number, z: number, turn: number, nose: number, side: number, size: number, own: number) => gold.bars.data.set([x, y, z, turn, nose, side, size, own], n++ * 8), ends = over < 0 ? 1 : 1 - ramp(over, 0.2, 1);
    if (t > -12 && ends > 0.01) this.bars.forEach((b, i) => {
      const back = t - this.taken[i] - BARS.back; if (back < 0) return; const k = Math.min(1, back / 0.5) * ramp(t, -12 + i * 0.3, -11.4 + i * 0.3) * ends; if (k < 0.02) return;
      put(b.x, this.lie[i] + 0.16 + 0.05 * still * Math.sin(time * 1.8 + i), b.z, b.turn + time * 0.35 * still, 0.16, 0, LONG * k, 1); gold.glints.data.set([b.x, this.lie[i], b.z, 0, 0, 0, 2.6 * k, k * (this.has ? 0.3 : 1)], m++ * 8);
    });
    if (this.filmed >= 0 && this.filmed < HOLE_CUES.lifts) { const b = placeAt(at, ...BAR), y = (this.ground.top(b.x, b.z) ?? at.y) + 0.02; put(b.x, y + 0.16 + 0.05 * still * Math.sin(time * 1.8), b.z, at.yaw + 0.4 + time * 0.35 * still, 0.16, 0, LONG, 1); gold.glints.data.set([b.x, y, b.z, 0, 0, 0, 2.6, 1], m++ * 8); }
    if (this.has && Number.isFinite(me.x)) put(me.x, me.y + 2.2 + 0.05 * still * Math.sin(time * 3), me.z, time * 1.4 * still, 0.12, 0, LONG * 0.9, 1);
    for (const f of this.flights) {
      const k = Math.min(1, f.age / FLIES), down = Math.max(0, f.age - FLIES), a = Math.atan2(f.from.z - at.z, f.from.x - at.x) + f.side, r = this.wide * 0.3, x = at.x + Math.cos(a + down * 4) * r, z = at.z + Math.sin(a + down * 4) * r;
      put(MathUtils.lerp(f.from.x, x, k), MathUtils.lerp(f.from.y, at.y + 0.1, k) + 4 * k * (1 - k) * 1.5 - 1.6 * down - 7 * down * down, MathUtils.lerp(f.from.z, z, k), f.age * f.spin, f.age * f.spin * 0.7, 0, LONG * (1 - 0.6 * ramp(down, 0.6, SINKS)), 0.6);
    }
    gold.bars.show(n); gold.glints.show(m);
  }

  /** The next picture of the film about it (cinema/hole.ts), `s` seconds after that has begun. Null when it is over, and the clock of the city counts again. */
  film(s: number | null): void {
    if (s === null) { this.filmed = -1; this.has = false; this.flights.length = 0; this.spit.power.value = 99; this.late = 0; return; }
    const was = this.filmed, { opens, lifts, gives, out } = HOLE_CUES, past = (at: number) => was < at && s >= at, p = placeAt(this.at, ...payerAt(s)), me = { ...p, y: this.ground.top(p.x, p.z) ?? this.at.y }; this.filmed = s;
    if (past(lifts)) this.has = true; if (past(gives)) this.give(me, true); if (past(out)) this.out(this.at.x + (me.x - this.at.x) * 0.62, this.at.z + (me.z - this.at.z) * 0.62);
    this.update(was < 0 ? 0 : MathUtils.clamp(s - was, 0, 0.1), s < opens ? (s - opens) * 3 : s - opens, null, me, 12);
  }

  private dress(): void {
    this.asked = true; const { d, shared, hole, root, at, ground } = this, low = shared.q.id === 'LOW';
    void piecesOf(d, low, () => this.gone).then((all) => {
      if (!all || this.gone) return; const { art, rocks, bar } = all, unit = bar.scale.x, stone = rockLook(d, shared, hole, art, unit), many = (shape: BufferGeometry, look: Parameters<typeof copies>[1], n: number) => { const c = copies(shape, look, n); d.add(c.mesh.geometry); root.add(c.mesh); return c; };
      const words = canvasTexture(d, 1024, 80, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); neon(c, `${tr('ZINSEN')} · ${tr('ALTLASTEN')} · −1.000.000.000 · ${tr('SCHATTENHAUSHALT')} ·`, w / 2, h * 0.54, h * 0.72, w * 0.97, '#ffffff', 900); }, true);
      const shaft = new Mesh(d.add(shaftShape(low ? 56 : 132, low ? 20 : 46)), shaftLook(d, shared, hole, art, words)); shaft.frustumCulled = false; shaft.visible = false;
      const dirt = new Mesh(d.add(apron(ground, at, low ? 48 : 96)), crackLook(d, shared, hole, art)); dirt.renderOrder = 1; dirt.visible = false; root.add(shaft, dirt); this.cracks.push(shaft, dirt);
      this.heaps = rocks.map(({ near, far }) => ({ near: many(near.geometry, stone, this.rocks.length), far: many(far.geometry, stone, this.rocks.length) }));
      const glints = many(new CylinderGeometry(0.2, 0.34, 1, 16, 1, true).translate(0, 0.5, 0), glintLook(d, hole), this.bars.length + 1); glints.mesh.renderOrder = 5; this.gold = { bars: many(bar.geometry, barLook(d, shared, hole, art.stamp, unit), this.bars.length + MOST + 2), glints };
    }).catch((e: unknown) => console.warn('fest', e));
  }

  /** Whoever drives does not fall in: the broken street stops them. On foot one is thrown out again. */
  solids(x: number, z: number, wheels: boolean): readonly Solid[] {
    if (!wheels || this.wide < 0.5 || this.far(x, z) > 24) return []; const { at, wide } = this, r = wide + 0.5; return [{ ring: Array.from({ length: 10 }, (_, i) => [at.x + Math.cos((i / 10) * Math.PI * 2) * r, at.z + Math.sin((i / 10) * Math.PI * 2) * r]).flat(), base: at.y - 0.6, top: at.y + 1.6 }];
  }
  /** Up to where a bar is thrown in, and from where on somebody is thrown out. */
  gives(wheels: boolean): number { return this.wide + (wheels ? EDGE.wheels : EDGE.foot); }
  get throws(): number { return this.wide > 0.8 ? this.wide + EDGE.out : 0; }
  dispose(): void { this.gone = true; uMown.value.y = 1e5; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}

/** How the square lies there: its height in the middle and how much it rises to x and to z, a little above its highest places, so that no grass or stone looks through. */
function lieOf(ground: Ground, { x, z }: { x: number; z: number }): { y: number; lean: [number, number] } {
  const all: [number, number, number][] = []; for (let r = 0.5; r <= 7; r += 0.5) for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, px = Math.cos(a) * r, pz = Math.sin(a) * r, h = ground.top(x + px, z + pz); if (h !== null) all.push([px, h, pz]); }
  if (!all.length) return { y: 1, lean: [0, 0] }; const mid = all.reduce((s, p) => s + p[1], 0) / all.length, rise = (k: 0 | 2) => all.reduce((s, p) => s + p[k] * (p[1] - mid), 0) / all.reduce((s, p) => s + p[k] * p[k], 0), a = rise(0), b = rise(2);
  return { y: mid + Math.max(...all.map(([px, h, pz]) => h - mid - a * px - b * pz)) + 0.03, lean: [a, b] };
}
/** The ground around the middle as it is, for the dirt and the cracks. */
function apron(ground: Ground, at: Spot, round: number): BufferGeometry {
  const rows = 22, far = 14, xyz: number[] = [], index: number[] = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= round; i++) { const a = (i / round) * Math.PI * 2, r = (j / rows) * far, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r; xyz.push(x, (ground.top(x, z) ?? at.y) + 0.025, z); if (i < round && j < rows) { const k = j * (round + 1) + i; index.push(k, k + 1, k + round + 1, k + 1, k + round + 2, k + round + 1); } }
  const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(xyz, 3)); g.setIndex(index); g.computeBoundingSphere(); return g;
}
