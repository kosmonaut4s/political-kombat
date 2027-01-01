import { CylinderGeometry, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, RingGeometry, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { markActor } from '@/game/rendering/PlanarReflection';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import { DEAL_CUES, ENVOY } from '../cinema/deal';
import type { Ground } from '../core/Ground';
import { ANGLES, beside, CHAPTERS, CLOCK, COURT, courtAt, Deal, EVEN, FURNITURE, KEPT, MOODS, ROUND, SEATED, type Signed, TABLES, tableAt, WHO } from '../guide/deal';
import { type Clip, MOVES, CAST } from '../people/cast';
import type { RoofGuest } from '../people/roofGuests';
import type { Extra } from '../WorldSession';
import { whole } from './city/LifeShape';
import { type Shared, uStill } from './city/shared';
import { hill, Kit, ramp, write } from './EggKit';
import { beam } from './FestLook';
import { AXIS, covers, fallLook, flames, type Glow, glassLook, pieceLook, type Pieces, piecesOf, piles, signature, TALL } from './DealLook';
import { type Board, boardOf, groundLook, HUES, INKS, neon, strip } from './VoteLook';

type Spot = { x: number; y: number; z: number };
/** Metres from which it is set up, from which its files are fetched, beyond which it is gone again, and from which on the plain chandelier is enough. */
const FAR = 230, SEEN = 150, GONE = 280, PLAIN = 26;
/** Metres: how high the chandelier floats and how many times as large as in its file it is, the writing behind whoever sits there, the large writing, the treaty in the middle, and the ring of light around a table. */
const HANGS = 3.2, GREAT = 3, NAME = 2.42, TITLE = 8.3, BOOK = 3.3, RING = 2.3, POOL = 3.9;
/** Seconds after somebody was asked: the signature is there, the mood rises, the light has run on to the next one, whose mood sinks; and how long a finished chapter is shown. */
const INK = 0.15, RISE = 0.55, SINK = 1.15, SHOWN = 2.4, SAYS = 3.6;
/** Whose light is whose, as numbers in HUES, and the candles below, at and above what they all have to come to. */
const OWN = [2, 0, 1] as const, CANDLES = [[2.5, 0.22, 0.3], [2.6, 1.42, 0.42], [0.35, 1.85, 1.5]] as const;
/** Figures of CAST: on the lowest level only the first four are there. */
const FIGURES = { fine: [7, 2, 0], low: [1, 2, 0] } as const, RESTS: readonly Clip[] = ['sittalk', 'sit', 'sittext'];
const IDLE: readonly [number, number, number] = [4, 0, 2];

interface Lamp { near: Group; far: Group; glow: Glow }
interface Table { root: Group; hung: Group; glow: Glow; lamp: Lamp | null; guest: RoofGuest; shine: [number, number, number]; name: Board; ring: ReturnType<typeof groundLook>; ray: ReturnType<typeof beam>; ink: ReturnType<typeof signature> & { mesh: Mesh; age: number }; shown: number; kick: number; says: string; till: number; glad: number }
interface Due { at: number; i: number; mood: number; up: boolean }

/** The talks before the Chancellery: three tables below floating chandeliers, whose candles say how somebody feels. They go on whether anybody is there or not; whoever has the treaty decides what happens. */
export class DealShow implements Extra {
  readonly at: Spot & { yaw: number } = { x: COURT.x, y: 0, z: COURT.z, yaw: COURT.yaw };
  /** somebody sits there, or nobody any more */ onCrowd: ((all: readonly RoofGuest[]) => void) | null = null;
  private stage: Stage | null = null; private filmed = -1; private walls: readonly Solid[] = []; private kept: readonly Solid[] | null = null;
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground, private readonly me: () => Spot, private readonly deal: () => Deal | null) {}
  get stands(): readonly Solid[] | null { return this.kept; }
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(COURT.x - x, COURT.z - z) < 24 ? this.walls : []; }
  /** The table somebody is at who has the treaty, or -1; not while a chapter is being put away. */
  nearest(x: number, z: number): number { return this.stage && !this.stage.busy && this.deal() ? tableAt(x, z) : -1; }
  /** Somebody was asked to sign, and that came of it. */
  sign(i: number, how: Signed, deal: Deal): void { this.stage?.sign(i, how, deal.moods, deal.chapter, this.me()); }
  /** The next picture of the film about it (cinema/deal.ts), or null when that is over. */
  film(s: number | null): void {
    const { stage } = this, was = this.filmed; this.filmed = s ?? -1; if (!stage) return; if (s === null) { stage.calm(); return; } if (was < 0) stage.film();
    for (const [at, i, moods] of DEAL_CUES.signs) if (was < at && s >= at) stage.sign(i, moods.every((m) => m === EVEN) ? 'done' : 'signed', moods, 1, null);
    stage.update(was < 0 ? 0 : MathUtils.clamp(s - was, 0, 0.1), { ...courtAt(...ENVOY), y: this.at.y }, 14, null, true);
  }
  update(dt: number, x: number, z: number): void {
    const away = Math.hypot(COURT.x - x, COURT.z - z); if (this.stage && away > GONE) this.drop(); if (this.filmed >= 0 || away > (this.stage ? GONE : FAR)) return;
    if (!this.stage) {
      // not before the ground below all of it is there
      const y = this.ground.top(COURT.x, COURT.z); if (y === null || this.ground.deep || [[-14, -14], [14, -14], [-14, 14], [14, 14]].some(([u, v]) => this.ground.top(COURT.x + u, COURT.z + v) === null)) return;
      this.at.y = y; this.walls = FURNITURE(y); this.kept = KEPT(y); this.stage = new Stage(this.world, this.shared, this.ground, this.at); this.onCrowd?.(this.stage.guests);
    }
    this.stage.update(dt, this.me(), away, this.deal());
  }
  private drop(): void { this.stage?.dispose(); this.stage = null; this.kept = null; this.walls = []; this.onCrowd?.([]); }
  dispose(): void { this.drop(); }
}

class Stage {
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly place = new Group(); private readonly low: boolean;
  private readonly tables: Table[]; private readonly title: Board; private readonly ways: ReturnType<typeof groundLook>; private readonly book = new Group(); private readonly treaty = new Group(); private readonly core: ReturnType<typeof beam>; private readonly halo: ReturnType<Kit['halo']>; private readonly spark: ReturnType<Kit['halo']>; private readonly bookGlow: Glow;
  private readonly panes: [pane: Object3D, before: Object3D][] = []; private minute: Object3D | null = null; private hour: Object3D | null = null; private cover: { value: number } | null = null;
  private readonly dues: Due[] = []; private time = 0; private own = new Deal([IDLE]); private next = 4; private asked = false; private gone = false; private had: Deal | null = null;
  /** a chapter is finished, or all of it, since so many seconds; where the treaty is taken to, and for how long already; the light that runs on to the next one */
  private end: { age: number; won: boolean; chapter: number } | null = null; private lent: { i: number; age: number; from: Spot } | null = null; private run: { i: number; age: number } | null = null;

  constructor(world: Object3D, private readonly shared: Shared, ground: Ground, private readonly at: Spot & { yaw: number }) {
    const { d, root, place } = this, low = (this.low = shared.q.id === 'LOW'), kit = (this.kit = new Kit(!low)); place.position.set(at.x, at.y, at.z); place.rotation.y = at.yaw; root.userData.layer = true; root.add(place, kit.group); world.add(root);
    const floor = (side: number, ahead: number) => { const p = courtAt(side, ahead); return (ground.top(p.x, p.z) ?? at.y) - at.y + 0.05; }, cast = low ? FIGURES.low : FIGURES.fine;
    this.tables = TABLES.map(({ side, ahead, turn, x, z }, i): Table => {
      const own = OWN[i], group = new Group(), hung = new Group(), glow: Glow = { hue: { value: [...CANDLES[1]] }, at: { value: new Vector3(x, at.y + HANGS + 1, z) }, mood: { value: new Vector3(IDLE[i], 0, 0) } }, chair = beside(TABLES[i], 0, -SEATED);
      group.position.set(side, 0, ahead); group.rotation.y = turn; group.add(hung); place.add(group);
      const name = boardOf(d, kit.time, 3, 0.98, low ? 512 : 1024, (c, w, h, state) => { const [who, line, quote] = state.split('|'); neon(c, who, w / 2, h * 0.34, h * 0.46, w * 0.9, INKS[own], 900); write(c, line, w / 2, h * 0.79, h * (quote ? 0.2 : 0.23), w * 0.94, quote ? '#ffffff' : '#bfeaff', quote ? 600 : 700); }); name.mesh.position.set(0, NAME, -SEATED - 0.75); group.add(name.mesh, this.pane(3, 0.98, name.mesh)); name.mesh.visible = true;
      const ring = groundLook(d, kit.time, `${tr(WHO[i].name).toUpperCase()}  ·  ${tr(['WILL MEHR', 'WILL WENIGER', 'WILL SPÄTER'][i])}  ·`, own, 2), circle = Array.from({ length: 65 }, (_, k) => { const a = (k / 64) * Math.PI * 2; return [Math.sin(a) * RING, Math.cos(a) * RING] as const; }), lit = new Mesh(d.add(strip(circle, 0.6, 3, (u, v) => floor(u + side, v + ahead), true)), ring.look); lit.position.set(side, 0, ahead); lit.renderOrder = 2;
      // the light of the candles lies on the ground, and stands in the damp air
      const spread = new RingGeometry(0.02, POOL, low ? 28 : 48, 5).rotateX(-Math.PI / 2), { position: p, uv } = spread.attributes; for (let k = 0; k < p.count; k++) { const u = p.getX(k), v = p.getZ(k); p.setY(k, floor(u + side, v + ahead) - 0.01); uv.setXY(k, Math.atan2(u, v) / (Math.PI * 2), Math.hypot(u, v) / POOL); }
      const pool = new Mesh(d.add(spread), fallLook(d, glow, kit.time, true)), cone = new Mesh(d.add(new CylinderGeometry(1, 2.5, HANGS + 0.9, low ? 24 : 40, 1, true).translate(0, (HANGS + 0.9) / 2, 0)), fallLook(d, glow, kit.time, false)), rise = cone.geometry.attributes.uv; for (let k = 0; k < rise.count; k++) rise.setY(k, 1 - rise.getY(k));
      pool.position.set(side, 0, ahead); pool.renderOrder = 1; cone.renderOrder = 8; group.add(cone); place.add(pool, lit);
      const ray = beam(d, kit.time, new CylinderGeometry(0.85, 0.2, 120, 24, 1, true).translate(0, 60 + HANGS + GREAT * TALL.lamp, 0), HUES[own].map((v) => v / 2.4) as [number, number, number]); group.add(ray.mesh);
      const ink = { ...signature(d, i, HUES[own]), age: -1 }, mesh = new Mesh(ink.shape, ink.look); mesh.position.set(0, 1.28, 0.5); mesh.rotation.y = 0; mesh.renderOrder = 6; mesh.visible = false; group.add(mesh);
      // somebody who sits is as high above the ground as their chair
      const shine: [number, number, number] = [0, 0, 0], guest: RoofGuest = { shine, avatar: cast[i], own: 0.13 + i * 0.31, x: chair.x, y: (ground.top(chair.x, chair.z) ?? at.y) + SEAT, z: chair.z, px: chair.x, pz: chair.z, heading: at.yaw + turn, clips: [RESTS[i]], off: i * 3.7, clip: RESTS[i], at: i * 3.7, from: RESTS[i], fromAt: 0, mix: 0, umbrella: false, there: 1, tilt: 0, speed: 0, guest: -1, guise: -1 };
      return { root: group, hung, glow, lamp: null, guest, shine, name, ring, ray, ink: { ...ink, mesh }, shown: IDLE[i], kick: 0, says: '', till: 0, glad: 0 };
    });
    // round the circle from each one to whom they annoy, and as far as the rings
    const gap = (RING + 0.42) / ROUND, way = ANGLES.map((a, i) => { const to = ANGLES[(i + 1) % 3], turn = -((((a - to) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)), n = 40; return strip(Array.from({ length: n + 1 }, (_, k) => { const b = a - gap + (turn + 2 * gap) * (k / n); return [Math.sin(b) * ROUND, Math.cos(b) * ROUND] as const; }), 1.15, OWN[i], floor); });
    this.ways = groundLook(d, kit.time, '§'); const lit = new Mesh(d.add(whole(way)), this.ways.look); lit.renderOrder = 2; place.add(lit);
    this.title = boardOf(d, kit.time, 11, 2.3, low ? 1024 : 2048, (c, w, h, state) => { const [ink, name, ask] = state.split('|'); neon(c, name, w / 2, h * 0.36, h * 0.44, w * 0.94, ink, 900); write(c, ask, w / 2, h * 0.79, h * 0.2, w * 0.92, '#dff6ff', 600); }); this.title.mesh.position.set(0, TITLE, -ROUND - 1.6); this.title.mesh.visible = true; place.add(this.title.mesh, this.pane(11, 2.3, this.title.mesh));
    this.core = beam(d, kit.time, new CylinderGeometry(1.5, 0.5, 130, 36, 1, true).translate(0, 65, 0), [1, 0.62, 0.2]); this.halo = kit.halo('#ffb640', 4.2, at.x, at.y + BOOK, at.z); this.spark = kit.halo('#ffffff', 1.9, at.x, at.y, at.z); place.add(this.core.mesh, this.book); root.add(this.treaty);
    this.bookGlow = { hue: { value: [...CANDLES[1]] }, at: { value: new Vector3(at.x, at.y + BOOK - 1.5, at.z) }, mood: { value: new Vector3(3, 0, 0) } };
  }
  /** Dark glass behind a writing of light, so that it can be read before a bright wall. */
  private pane(w: number, h: number, before: Object3D): Mesh { const m = new Mesh(this.d.add(new PlaneGeometry(w, h)), this.d.add(new MeshBasicMaterial({ color: 0x04050d, transparent: true, opacity: 0.66, depthWrite: false, side: DoubleSide }))); m.position.copy(before.position); m.position.z -= 0.03; m.renderOrder = 3; this.panes.push([m, before]); return m; }
  get guests(): readonly RoofGuest[] { return this.tables.map((t) => t.guest); }
  /** A chapter is being put away: nobody signs now. */
  get busy(): boolean { return this.end !== null || (this.lent !== null && this.lent.age < 0.45); }

  sign(i: number, how: Signed, moods: readonly number[], chapter: number, from: Spot | null): void {
    const { time, tables, dues } = this, to = (i + 1) % 3; if (how === 'again' || how === 'leaves') { const who = tables[how === 'again' ? i : to]; who.kick = 1; this.say(how === 'again' ? i : to, how === 'again' ? 'Ich habe doch gerade erst.' : 'Noch ein Zugeständnis, und ich gehe!'); return; }
    if (from) this.lent = { i, age: 0, from: { ...from } }; this.run = { i, age: -RISE }; tables[i].ink.age = -INK; const now = how === 'signed' ? moods : [EVEN, EVEN, EVEN];
    dues.push({ at: time + RISE, i, mood: now[i], up: true }, { at: time + SINK, i: to, mood: now[to], up: false }); if (how === 'signed') return;
    this.end = { age: -SINK, won: how === 'done', chapter }; if (how !== 'done') moods.forEach((mood, k) => dues.push({ at: time + SINK + SHOWN, i: k, mood, up: false }));
  }
  private say(i: number, line: string) { const t = this.tables[i]; t.says = line; t.till = this.time + SAYS; }
  /** The film begins: the candles are lit, one chandelier after the other. */
  film(): void { this.reset([0, 0, 0]); DEAL_CUES.moods.forEach((mood, i) => this.dues.push({ at: this.time + 1 + i * 0.9, i, mood, up: true })); }
  calm(): void { this.reset(IDLE); }
  private reset(moods: readonly number[]): void { this.dues.length = 0; this.end = null; this.lent = null; this.run = null; this.own = new Deal([IDLE]); this.next = this.time + 4; this.tables.forEach((t, i) => { t.shown = moods[i]; t.says = ''; t.ink.age = -1; t.ink.mesh.visible = false; t.glad = 0; }); }

  /** `away`: metres of the player from the middle */
  update(dt: number, me: Spot, away: number, deal: Deal | null, film = false): void {
    const { tables, kit, at, dues } = this, still = 1 - uStill.value, dim = 1 - this.shared.uniforms.uCalm.value; this.time += dt; kit.time.value = this.time; const { time } = this; if (!this.asked && (film || away < SEEN)) this.dress();
    if (deal !== this.had) { this.had = deal; if (deal) this.reset(deal.moods); else if (!this.end?.won) this.reset(IDLE); }
    // nobody is there: they go on all the same, and get nowhere
    if (!deal && !film && !this.end && time > this.next) { this.next = time + 5 + 3 * Math.abs(Math.sin(time)); const { own } = this, can = [0, 1, 2].filter((i) => !own.why(i) && own.moods.some((m, k) => m + (k === i ? 1 : k === (i + 1) % 3 ? -1 : 0) !== EVEN)), i = can[Math.floor(Math.random() * can.length)]; if (i !== undefined) { own.sign(i); this.sign(i, 'signed', own.moods, 0, null); } }
    for (let k = dues.length - 1; k >= 0; k--) if (dues[k].at <= time) { const [{ i, mood, up }] = dues.splice(k, 1), t = tables[i]; if (mood !== t.shown) { t.kick = 1; t.glad = up ? 3.4 : 0; const { glad, cross } = WHO[i]; if (this.end && this.end.age > SHOWN - 0.1) t.says = ''; else this.say(i, (up ? glad : cross)[Math.floor(Math.random() * 3)]); } t.shown = mood; }
    if (this.end && (this.end.age += dt) > (this.end.won ? 10 : SHOWN)) { const { won } = this.end; this.end = null; if (won && !film) this.reset(IDLE); }
    const { end } = this, even = end && end.age > 0 ? end.age : -1, party = end?.won ? hill(even, 0, 0.6, 8.6, 10) : 0, near = deal && !this.busy ? tableAt(me.x, me.z) : -1, can = near >= 0 && !deal!.why(near), full = even >= 0;
    tables.forEach((t, i) => this.pose(t, i, dt, { still, dim, party, full, away, film, me, hint: !can ? 0 : near === i ? 1 : (near + 1) % 3 === i ? -1 : 0 }));
    const ways = this.ways.power.value, go = (i: number) => 0.28 + (near === i && can ? 1.25 : 0) + (this.run?.i === i && this.run.age > 0 ? 1.1 : 0) + party; ways.set(0, 0, 0, 0); for (let i = 0; i < 3; i++) ways.setComponent(OWN[i], go(i));
    this.write(deal, film, even); this.carry(dt, me, deal, party, even, away, film); this.title.power.value = 0.8 + 0.1 * still * Math.sin(time * 2) + 0.5 * party; this.title.mesh.position.y = TITLE - 1.5 * party + 0.1 * still * Math.sin(time * 0.8);
    for (const [m, before] of this.panes) m.position.y = before.position.y; if (this.cover) this.cover.value = 0.75 + 0.15 * still * Math.sin(time * 1.7) + 0.7 * party;
    // it is always just before twelve, and never gets there
    if (this.minute && this.hour) { const k = (time % 12) / 12, late = (-Math.PI / 30) * (16 - 15 * k + 15 * ramp(k, 0.94, 1)); this.minute.rotation.z = -late + HANDS.minute; this.hour.rotation.z = HANDS.hour; }
    this.core.power.value = dim * (0.05 + 0.1 * MathUtils.smoothstep(away, 14, 60) + 0.5 * party); this.at.y = at.y;
  }

  private pose(t: Table, i: number, dt: number, { still, dim, party, full, away, film, me, hint }: { still: number; dim: number; party: number; full: boolean; away: number; film: boolean; me: Spot; hint: number }): void {
    const { time } = this, { guest: g, glow, hung, ink } = t, mood = glow.mood.value, own = OWN[i], close = Math.hypot(TABLES[i].x - me.x, TABLES[i].z - me.z); t.kick = Math.max(0, t.kick - dt / 0.8); t.glad = Math.max(0, t.glad - dt);
    mood.x += (t.shown - mood.x) * Math.min(1, dt * 7); if (Math.abs(mood.x - t.shown) < 0.01) mood.x = t.shown; mood.y = hint; mood.z = 0.7 * t.kick * t.kick + 0.5 * party * (0.5 + 0.5 * Math.sin(time * 6 + i * 2) * still);
    const want = full || party ? 1 : Math.sign(Math.round(t.shown) - EVEN) + 1; glow.hue.value.forEach((v, k) => { glow.hue.value[k] = v + (CANDLES[want][k] - v) * Math.min(1, dt * 5); });
    hung.position.y = HANGS + 0.07 * still * Math.sin(time * 0.9 + i * 2) + 0.9 * party * still; hung.rotation.y = time * 0.08 * still + i; hung.rotation.z = 0.05 * still * t.kick * Math.sin(t.kick * 18); glow.at.value.y = this.at.y + hung.position.y + GREAT * 0.33;
    const warm = 0.5 + 1.1 * (mood.x / 6) + 0.8 * mood.z; t.shine.forEach((_, k) => { t.shine[k] = (0.6 * glow.hue.value[k] + 0.4 * WARM[k]) * warm * 0.62; });
    if (t.lamp) { t.lamp.near.visible = !this.low && (film || close < PLAIN); t.lamp.far.visible = !t.lamp.near.visible; }
    t.ring.power.value.w = 0.55 + 0.6 * t.kick + (hint > 0 ? 0.5 + 0.3 * Math.sin(time * 7) * still : 0) + 0.5 * party; t.ray.power.value = dim * (0.1 + 0.26 * MathUtils.smoothstep(away, 14, 70) + 0.5 * t.kick + 0.8 * party) * (0.35 + (0.65 * mood.x) / 6);
    if (ink.age > -1) { ink.age += dt; const gone = ramp(ink.age, 2.1, 3); ink.drawn.value = MathUtils.clamp(ink.age / 0.75, 0, 1); ink.power.value = 1.15 * (1 - gone); ink.mesh.visible = ink.age > 0; ink.mesh.position.y = 1.28 + 0.5 * gone; if (gone >= 1) { ink.age = -1; ink.mesh.visible = false; } }
    const quote = time < t.till && t.says !== ''; t.name.put(`${tr(WHO[i].name)}|${quote ? tr(t.says) : `${tr(MOODS[t.shown])} · ${tr('{n} von {all}', { n: t.shown, all: 6 })}`}|${quote ? 1 : ''}`); t.name.power.value = 0.72 + 0.5 * t.kick + 0.35 * party; t.name.mesh.position.y = NAME + 0.03 * still * Math.sin(time * 1.3 + own);
    // whoever has got something claps, and goes on as before
    const does: Clip = party || t.glad > 0 ? 'sitclap' : RESTS[i], long = (c: Clip) => MOVES[CAST[g.avatar].sex][c].seconds; if (does !== g.clip) { g.from = g.clip; g.fromAt = g.at; g.clip = does; g.at = 0; g.mix = 1; } g.at = (g.at + dt) % long(g.clip); g.fromAt = (g.fromAt + dt) % long(g.from); g.mix = Math.max(0, g.mix - dt / 0.4);
  }

  /** What stands in the large writing. */
  private write(deal: Deal | null, film: boolean, even: number): void {
    if (even >= 0) { this.title.put(this.end!.won ? `#ffd98a|${tr('EINIGUNG!')}|${tr('Alle drei sind gleich unzufrieden. Das nennt man Kompromiss.')}` : `#ffd98a|${tr('Kapitel {n} steht!', { n: this.end!.chapter })}|${tr('Alle drei sind gleich unzufrieden. Weiter!')}`); return; }
    if (!deal || film) { this.title.put(`#4fe3ff|${tr('KOALITIONSVERHANDLUNG')}|${tr('Drei Tische, ein Vertrag, keine Eile')}`); return; }
    const n = Math.min(deal.chapter, CHAPTERS.length - 1); this.title.put(`#4fe3ff|${tr(CHAPTERS[n].name)}|${tr('Kapitel {n} von {all}: Alle drei auf zwei Kerzenarme bringen', { n: n + 1, all: CHAPTERS.length })}`);
  }

  private readonly to = new Vector3(); private readonly from = new Vector3();
  /** The large treaty over the middle, the one that is carried around, and the light that runs round the circle. */
  private carry(dt: number, me: Spot, deal: Deal | null, party: number, even: number, away: number, film: boolean): void {
    const { book, treaty, time, lent, run, at, to, from } = this, still = 1 - uStill.value, up = this.end?.won ? 7.5 * ramp(even, 0.1, 2.6) * (1 - ramp(even, 8.6, 10)) : 0;
    book.position.y = BOOK + up + 0.12 * still * Math.sin(time * 0.7); book.rotation.y = time * (0.35 * still) + up * 1.6; this.halo.at.position.set(at.x, at.y + book.position.y, at.z); this.halo.power((0.1 + 0.35 * party) * MathUtils.smoothstep(away, 4, 12)); this.bookGlow.mood.value.z = 0.8 * party; this.bookGlow.at.value.y = at.y + book.position.y - 1.6;
    if (run) { run.age += dt; const k = run.age / (SINK - RISE); if (k > 1) this.run = null; if (k > 0 && k <= 1) { const a = ANGLES[run.i], b = ANGLES[(run.i + 1) % 3], turn = (((a - b) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), c = a - turn * k, p = courtAt(Math.sin(c) * ROUND, Math.cos(c) * ROUND); this.spark.at.position.set(p.x, at.y + 0.35, p.z); this.spark.power(0.9 * Math.sin(Math.PI * Math.min(1, k * 1.05))); } else this.spark.power(0); } else this.spark.power(0);
    // whoever has the last signature keeps it
    if (lent && this.end?.won && lent.age > 0.85) this.lent = null; const has = !this.end?.won && (!!deal || film) || this.lent !== null; treaty.visible = has; if (!has) return;
    from.set(me.x, me.y + 2.2 + 0.04 * still * Math.sin(time * 2.6), me.z); let k = 0; if (lent) { lent.age += dt; k = hill(lent.age, 0, 0.3, 0.85, 1.25); if (lent.age > 1.3) this.lent = null; const t = TABLES[lent.i]; to.set(t.x, at.y + TALL.table + 0.3, t.z); from.lerp(to, k); from.y += 0.5 * Math.sin(Math.PI * k); }
    treaty.position.copy(from); treaty.rotation.set(0.35 * (1 - k), time * 1.1 * still, 0);
  }

  private dress(): void {
    this.asked = true; const { d, shared, low, kit } = this;
    void piecesOf(d, low, () => this.gone).then((p: Pieces | null) => {
      if (!p || this.gone) return; const like = (m: Mesh, look: Mesh['material'], to: Object3D, size = 1, shadow = true) => { const o = new Mesh(m.geometry, look); o.scale.copy(m.scale).multiplyScalar(size); o.castShadow = shadow; to.add(o); return o; };
      const unit = p.lamp.scale.x;
      for (const t of this.tables) {
        const wood = pieceLook(d, shared, p.art.table, t.glow, [1.15, 0.95, 0.85], 1.5), cloth = pieceLook(d, shared, p.art.chair, t.glow), brass = pieceLook(d, shared, p.art.lamp, t.glow, [1.1, 0.86, 0.5]), glass = glassLook(d, shared, t.glow), shine = flames(d, p.tips.geometry, t.glow, kit.time, low ? 0.3 : 0.36);
        like(p.table, wood, t.root); like(p.chair, cloth, t.root).position.set(0, 0, -SEATED);
        // one has everything, one has a single page, and one has time
        if (t === this.tables[0]) { const m = new Mesh(piles(d, p.thin), pieceLook(d, shared, p.art.book, t.glow, LEATHER, 1.4)); m.scale.setScalar(1e-4); m.castShadow = true; t.root.add(m); }
        if (t === this.tables[1]) { const { mesh } = kit.screen(0.3, 0.42, 256, (c, w, h) => { c.fillStyle = '#efe9da'; c.fillRect(0, 0, w, h); write(c, tr('VERTRAG'), w / 2, h * 0.17, h * 0.09, w * 0.8, '#222', 900); write(c, tr('Kurzfassung'), w / 2, h * 0.28, h * 0.05, w * 0.8, '#555', 600); write(c, tr('Nein.'), w / 2, h * 0.52, h * 0.17, w * 0.8, '#1b2a6b', 800); c.fillStyle = '#888'; c.fillRect(w * 0.16, h * 0.8, w * 0.68, 2); }, 0, { bright: 0.62, to: t.root }); mesh.rotation.set(-Math.PI / 2, 0, 0.1); mesh.position.set(0.04, TALL.table + 0.008, 0.22); }
        if (t === this.tables[2]) { const look = pieceLook(d, shared, p.art.clock, t.glow, [1.25, 1, 0.9], 1.3), box = new Group(); box.position.set(CLOCK.side, 0, CLOCK.ahead); box.rotation.y = CLOCK.turn; like(p.clock, look, box); [this.hour, this.minute] = [p.hour, p.minute].map((m) => { const o = like(m, look, box, 1, false); o.position.set(...AXIS); return o; }); t.root.add(box); }
         const near = new Group(), far = new Group(), shines = new Mesh(shine.shape, shine.look); shines.scale.setScalar(unit * GREAT); shines.renderOrder = 7;
        for (const [to, lamp, cups] of [[near, p.lamp, p.glass], [far, p.plain.lamp, p.plain.glass]] as const) { like(lamp, brass, to, GREAT); like(cups, glass, to, GREAT, false).renderOrder = 5; } t.hung.add(near, far, shines); t.lamp = { near, far, glow: t.glow }; markActor(t.root);
      }
      const leather = pieceLook(d, shared, p.art.book, this.bookGlow, LEATHER, 1.4), { shape, look, lit } = covers(d); this.cover = lit; like(p.book, leather, this.book, LARGE); like(p.book, leather, this.treaty, SMALL, false); for (const [to, size] of [[this.book, LARGE], [this.treaty, SMALL]] as const) { const m = new Mesh(shape, look); m.scale.setScalar(size); m.renderOrder = 4; to.add(m); } markActor(this.book);
    }).catch((e: unknown) => console.warn('deal', e));
  }
  dispose(): void { this.gone = true; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}
/** What skin keeps of its own colour in the light of the candles. */
const WARM = [1, 0.72, 0.5] as const;
/** Metres that the cushion is higher than what somebody sits on elsewhere. */
const SEAT = 0;
/** Dark red leather; how many times as large as a real one the treaty is over the middle and over the head; and the turn of the hands of the clock in its file, from twelve. */
const LEATHER = [1.7, 0.72, 0.66] as const, LARGE = 6.4, SMALL = 1.6, HANDS = { hour: -0.77, minute: -2.397 } as const;
