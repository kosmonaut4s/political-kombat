import { type BufferGeometry, CylinderGeometry, Group, MathUtils, Mesh, type Object3D, ShapeGeometry, Shape, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { markActor } from '@/game/rendering/PlanarReflection';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import { VOTE_CUES, voterAt } from '../cinema/vote';
import type { Ground } from '../core/Ground';
import { type FestPlace, type Hunt, LASTS, SOON } from '../guide/fests';
import { DOORS, FLOCK, GATES, type Gate, lawOf, LEAP, leapAt, LOBBY, placeAt, resultOf, seenFrom, spotOf, type Votes } from '../guide/vote';
import { copies, type Copies, part, whole } from './city/LifeShape';
import { LEVELS, partyLooks } from './city/RoofParties';
import { type Shared, uMown, uStill } from './city/shared';
import { block, hill, Kit, ramp, write } from './EggKit';
import { beam } from './FestLook';
import { ARCH, beads, type Bend, type Board, boardOf, castLook, type Cast, DOOR, groundLook, HUES, INKS, lightLook, moulded, neon, type Oak, oakLook, outline, partsOf, rainOf, strip, told } from './VoteLook';

type Spot = { x: number; y: number; z: number };
type Point = readonly [number, number];
/** Seconds the doors take to rise out of the ground, to open, and after the end: when the wings have fallen shut, and when all of it goes down again. */
const RISE = 3, OPEN = 1.1, SHUT = 0.7, DOWN = 7.3;
/** Metres: how deep they wait below the ground, how high the writing is, how many times as large as in its file the statue is, and how high it stands. */
const DEEP = 7.2, SIGN = 6.95, LAW = 9.3, BIG = 1.7, STAND = 0.62;
/** Metres up to which it is there at all, and from which on the plain ram is enough. */
const SEEN = 260, PLAIN = 32;
/** Rams in the air at most, and how many times as large as in its file one is. */
const MOST = 30, SIZE = 1.12;
/** After it was won the golden one climbs down: when, for how long, and in how many leaps it is through the door. */
const GOES = 0.5, TAKES = 2.3, HOPS = 3;

/** The moulding around a door: fillet, bead, a groove for the light, a flat band, a wave and an edge, and straight back behind it. */
const ROUND = (x: number, z: number, r: number, from: number, to: number, n: number): Point[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
const WAVE = (a: Point, b: Point, n: number): Point[] => Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * (k - Math.sin(k * Math.PI * 2) / 7)]; });
const FRAME: readonly (readonly Point[])[] = [
  [[-0.02, 0.08], [-0.02, 0.15], [0.03, 0.15], ...ROUND(0.075, 0.15, 0.042, Math.PI, 0, 10), [0.15, 0.15], [0.15, 0.1]],
  [[0.19, 0.1], [0.19, 0.19], [0.3, 0.19], [0.3, 0.215], ...WAVE([0.31, 0.215], [0.43, 0.33], 12), [0.47, 0.33], [0.47, -0.24], ...WAVE([0.44, -0.24], [0.31, -0.15], 10), [0.3, -0.13], [0.19, -0.13], [0.19, -0.17], [0.12, -0.17], [0.12, -0.21], [-0.02, -0.21], [-0.02, -0.16]],
], GROOVE: readonly Point[] = [[0.145, 0.112], [0.195, 0.112]];
/** The stand of the statue, from its upper face down: a plate, a hollow, the block with a groove for the light, and its foot. */
const BASE: readonly (readonly Point[])[] = [
  [[-0.06, STAND], ...ROUND(-0.05, STAND - 0.05, 0.05, Math.PI / 2, -Math.PI / 2, 8), ...WAVE([-0.08, STAND - 0.1], [-0.16, STAND - 0.18], 8), [-0.16, 0.2]],
  [[-0.16, 0.16], [-0.16, 0.13], ...ROUND(-0.1, 0.085, 0.045, Math.PI / 2, -Math.PI / 2, 8), [0, 0.04], [0, -0.5]],
], LINE: readonly Point[] = [[-0.165, 0.2], [-0.165, 0.16]];
/** An oval out of two halves of a circle, from above. */
const oval = (long: number, r: number, n: number): Bend[] => Array.from({ length: n * 2 + 3 }, (_, i) => { const right = i <= n || i === n * 2 + 2, a = (i === n * 2 + 2 ? 0 : i <= n ? (i / n) * Math.PI : Math.PI + ((i - n - 1) / n) * Math.PI) - Math.PI / 2; return [(right ? long : -long) + Math.cos(a) * r, Math.sin(a) * r, Math.cos(a), Math.sin(a)]; });
const dice = (a: number, b: number) => { const v = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return v - Math.floor(v); };

interface Door { group: Group; /** the two that open, as soon as they are there */ wings: [Group, Group]; cast: Cast; oak: Oak | null; rain: ReturnType<typeof rainOf>; sign: Board; beam: ReturnType<typeof beam>; kick: number; open: number }
interface Ram { gate: Gate; age: number; side: number; hue: number }

/** Three doors, the lobby before them with the ram under which Ulysses got away, and rams of light for every vote. Everything follows from the seconds since it has begun; only who has voted is told to it. */
export class VoteShow {
  readonly at: Spot & { yaw: number };
  /** it can be voted */
  on = false;
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly place = new Group();
  private readonly doors: Door[]; private readonly stand: { group: Group; cast: Cast; statue: Group; gold: Cast | null; near: Mesh | null; far: Mesh | null }; private readonly law: Board; private readonly floor: ReturnType<typeof groundLook>;
  private readonly show: Copies; private readonly dark = { value: 1 }; private readonly rams: Ram[] = []; private herd: { near: Copies; far: Copies } | null = null;
  private readonly idea: { halo: ReturnType<Kit['halo']>; sign: Board; /** seconds since it has left for a door, and which */ gone: number; to: Gate; from: Spot }; private has = false;
  private asked = false; private gone = false; private won: Gate | null = null; private since = -1; private near = 420;
  /** the whole square while it is on: passers-by walk around it */
  readonly stands: readonly Solid[]; private readonly walls: Solid[];

  constructor(world: Object3D, private readonly shared: Shared, private readonly ground: Ground, private readonly fest: { n: number; place: FestPlace }) {
    const { d, root, place } = this, low = shared.q.id === 'LOW', kit = (this.kit = new Kit(!low)), spot = spotOf(fest.place), law = lawOf(fest.n), { beams, near } = LEVELS[shared.q.id], { uTime, uGlow, uHaze } = shared.uniforms, k = DOOR.size;
    this.near = near; this.at = { ...spot, y: ground.height(spot.x, spot.z) ?? 1 }; place.position.set(spot.x, this.at.y, spot.z); place.rotation.y = spot.yaw; root.userData.layer = true; root.add(place, kit.group); world.add(root);
    const line = outline(low ? 20 : 44), flat = (x: number, y: number, z: number): [number, number, number] => [x, y, z];
    this.doors = DOORS.side.map((u, i) => {
      const group = new Group(), hue = HUES[i], cast = castLook(d, shared, 1, hue), rain = rainOf(d, kit.time, hue), ray = beam(d, kit.time, new CylinderGeometry(1.9, 0.9, 130, 32, 1, true).translate(0, 65, 0), hue.map((v) => v / 2.4) as [number, number, number]);
      const frame = new Mesh(d.add(whole([...FRAME.map((p) => told(moulded(line, p, flat), 0)), told(moulded(line, GROOVE, flat), 0, 1), ...(low ? [] : beads(line, 0.245, 0.2, 0.036).map((g) => told(g, 0))), told(unindexed(block(4.9, 0.62, 1.5, 0, -0.56, 0.05, 0.05)), 1)].map(unindexed))), cast.look); frame.castShadow = true;
      const sign = boardOf(d, kit.time, 3.9, 1.3, low ? 512 : 1024, (c, w, h, state) => { const [word, count] = state.split('|'); neon(c, word, w / 2, h * 0.36, h * 0.52, w * 0.9, INKS[i], 900); if (count) neon(c, count, w / 2, h * 0.8, h * 0.26, w * 0.86, INKS[i], 700); });
      sign.mesh.position.set(0, SIGN, 0.36); rain.mesh.position.z = -0.1; ray.mesh.position.set(u, 0, -DOORS.back - 1.6); group.position.set(u, -DEEP, -DOORS.back); group.add(frame, rain.mesh, sign.mesh); place.add(group, ray.mesh); markActor(frame);
      return { group, wings: [new Group(), new Group()], cast, oak: null, rain, sign, beam: ray, kick: 0, open: 0 };
    });
    this.law = boardOf(d, kit.time, 11.4, 2.3, low ? 1024 : 2048, (c, w, h, state) => {
      const [top, name, ask] = state.split('|'), ink = top === '0' ? '#ffd98a' : INKS[Number(top) - 1] ?? '#ff6a6a'; neon(c, name, w / 2, h * 0.34, h * 0.42, w * 0.92, ink, 900); write(c, ask, w / 2, h * 0.78, h * 0.21, w * 0.92, '#dff6ff', 600);
    });
    this.law.mesh.position.set(0, LAW, -DOORS.back - 0.3); place.add(this.law.mesh); this.law.put(`0|${law.name}|${law.ask}`);
    // the stand of the statue: seen from the lobby it stands across the way, so that one can see who hangs below it
    const group = new Group(), cast = castLook(d, shared), ring = oval(1.02, 0.86, low ? 14 : 30), up = (x: number, y: number, z: number): [number, number, number] => [x, z, y], lid = new ShapeGeometry(shapeOf(ring, -0.06)).rotateX(-Math.PI / 2).translate(0, STAND, 0);
    const foot = new Mesh(d.add(whole([...BASE.map((p) => told(moulded(ring, p, up), 1)), told(moulded(ring, LINE, up), 1, 1), told(lid, 1)].map(unindexed))), cast.look), statue = new Group(); foot.castShadow = true; markActor(foot); group.position.set(0, -DEEP, LOBBY.ahead); group.add(foot); place.add(group, statue);
    this.stand = { group, cast, statue, gold: null, near: null, far: null };
    // the light on the ground follows every step of it
    const floor = (x: number, z: number) => { const p = placeAt(this.at, x, z); return (ground.height(p.x, p.z) ?? this.at.y) - this.at.y + 0.05; }, circle = Array.from({ length: 73 }, (_, i) => { const a = (i / 72) * Math.PI * 2; return [Math.sin(a) * LOBBY.r, Math.cos(a) * LOBBY.r] as const; });
    const ways = DOORS.side.map((u, i) => { const a = [Math.sin(u * 0.13) * LOBBY.r, LOBBY.ahead - Math.cos(u * 0.13) * LOBBY.r], b = [u, -DOORS.back + 0.9]; return strip(Array.from({ length: 25 }, (_, j) => { const t = j / 24, s = t * t * (3 - 2 * t); return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * t] as const; }), 1.5, i, floor); });
    const rim = strip(circle, 0.84, 3, (x, z) => floor(x, z + LOBBY.ahead), true).translate(0, 0, LOBBY.ahead); this.floor = groundLook(d, kit.time, `${tr('LOBBY')}  ·  ${tr('MEINUNGEN GRATIS')}  ·`); const lit = new Mesh(d.add(whole([...ways, rim])), this.floor.look); lit.renderOrder = 2; place.add(lit);
    // lamps behind the doors, as over every roof where people dance
    const lamps = [-8.6, -3.1, 3.1, 8.6, -6.2, 6.2, -1, 1].slice(0, beams), { light } = partyLooks(d, { uTime, uGlow, uHaze, uCalm: this.dark }, [{ id: 'vote', title: 'Hammelsprung', line: '', x: spot.x, y: 0, z: spot.z, turn: 0, foot: spot }], 0.1);
    this.show = copies(d.add(whole(lamps.map((u, i) => part(new CylinderGeometry(2.6, 0.1, 80, 14, 6, true).translate(0, 40, 0), [u, 0.3, -DOORS.back - 2.4], 1, i)))), light, 1); d.add(this.show.mesh.geometry); this.show.mesh.renderOrder = 13; root.add(this.show.mesh); this.show.data.set([spot.x, this.at.y, spot.z, spot.yaw, 0, 0, 0.52, 0.9]); this.show.show(1);
    const sign = boardOf(d, kit.time, 0.8, 0.8, 128, (c, w, h, state) => { neon(c, state, w / 2, h * 0.54, h * 0.72, w, '#ffc860', 900); }); sign.put('§'); root.add(sign.mesh); sign.mesh.onBeforeRender = (_, __, lens) => { sign.mesh.quaternion.setFromRotationMatrix(lens.matrixWorld); sign.mesh.updateMatrixWorld(); }; this.idea = { halo: kit.halo('#ffb640', 1.5, 0, 0, 0), sign, gone: -1, to: 0, from: { x: 0, y: 0, z: 0 } };
    this.stands = [{ ring: this.ring(-9.5, 9.5, -11, 12.5), base: this.at.y - 0.5, top: this.at.y + 3 }];
    this.walls = [...DOORS.side.flatMap((u) => [-1, 1].map((s) => this.ring(u + s * (ARCH.inner.half * k + 0.06) - (s < 0 ? 0.62 : 0), u + s * (ARCH.inner.half * k + 0.06) + (s < 0 ? 0 : 0.62), -DOORS.back - 0.3, -DOORS.back + 0.32))), this.ring(-1.9, 1.9, LOBBY.ahead - 0.86, LOBBY.ahead + 0.86)].map((ring) => ({ ring, base: this.at.y - 0.6, top: this.at.y + 5.8 })); this.walls[6].top = this.at.y + 3.2;
  }

  /** Where somebody is as seen from the middle. */
  seen(x: number, z: number): { side: number; ahead: number } { return seenFrom(this.at, x, z); }
  /** The player has got an opinion in the lobby, or has none any more. */
  opinion(has: boolean): void { this.has = has; }
  /** Somebody has gone through a door. `from`: where the player's own opinion flies off. */
  vote(gate: Gate, from: Spot | null = null): void {
    this.doors[gate].kick = 1; if (this.rams.length < MOST) this.rams.push({ gate, age: 0, side: (Math.random() - 0.5) * 0.9, hue: gate }); if (from) { this.has = false; this.idea.gone = 0; this.idea.to = gate; this.idea.from = { ...from }; }
  }

  /** `t`: seconds since it has begun; `me`: the player; `away`: metres to them. */
  update(dt: number, t: number, hunt: Hunt | null, me: Spot, away: number): void {
    const { kit, doors, shared, stand, at } = this, calm = uStill.value, still = 1 - calm, dim = 1 - shared.uniforms.uCalm.value, won = hunt?.won ?? null, u = won === null ? -1 : t - won, lost = won === null && t > LASTS ? t - LASTS : -1, over = Math.max(u, lost), time = (kit.time.value += dt);
    this.won = won === null ? null : resultOf(hunt?.votes ?? [0, 0, 0]); this.since = u; this.on = t >= 0 && over < 0; if (!this.asked && away < SEEN) this.dress();
    const law = lawOf(this.fest.n), gate = this.won, votes = hunt?.votes ?? [0, 0, 0]; if (gate !== null) this.law.put(`${gate + 1}|${['Angenommen!', 'Abgelehnt!', 'Zur Hälfte angenommen!'][gate]}|${gate === 1 ? 'Alles bleibt, wie es ist.' : law.holds}`); else if (lost >= 0) this.law.put('9|Nicht beschlussfähig|Vertagt auf unbestimmte Zeit, also auf Dienstag.'); else this.law.put(`0|${law.name}|${law.ask}`);
    const here = ramp(t, -SOON + 2.4, -SOON + 3.6) * (1 - ramp(over, DOWN - 0.4, DOWN + 0.5)), glitch = (k: number) => k * (calm || k > 0.99 ? 1 : 0.55 + 0.45 * Math.sign(Math.sin(time * 41)));
    this.law.power.value = glitch(here) * (0.9 + 0.1 * still * Math.sin(time * 2)); this.law.mesh.visible = here > 0.01; this.law.mesh.position.y = LAW + 0.12 * still * Math.sin(time * 0.9);
    doors.forEach((g, i) => {
      const mine = gate === i, late = i === 2 ? 0 : 0.5, up = ramp(t, -SOON + late, -SOON + late + RISE) * (1 - ramp(over, DOWN - (mine ? 0 : 0.9), DOWN + 1.5 - (mine ? 0 : 0.9)));
      g.kick = Math.max(0, g.kick - dt / 0.7); const open = ramp(t, -0.3 + late * 0.5, OPEN + late * 0.5) * (mine ? 1 - ramp(u, DOWN - 0.9, DOWN - 0.2) : 1 - (over < 0 ? 0 : ramp(over, 0.15 + i * 0.12, SHUT + 0.15 + i * 0.12))); g.open = open;
      g.group.position.y = -DEEP * (1 - up); g.group.visible = up > 0.001; const sway = still * 0.03 * Math.sin(time * 1.3 + i * 2) * open + 0.14 * g.kick * Math.sin(g.kick * 16), angle = 1.86 * open + sway; g.wings[0].rotation.y = -angle; g.wings[1].rotation.y = angle;
      const glad = mine ? hill(u, 0, 0.3, 6.6, 7.6) : 0, lit = up * (0.3 + 0.62 * open + 1.5 * g.kick * g.kick + 0.9 * glad) * (over >= 0 && !mine ? 1 - 0.75 * ramp(over, 0.3, 1) : 1);
      g.rain.lit.value = lit; g.cast.lit.value = 0.35 + 0.65 * lit; g.cast.kick.value = 0.5 * g.kick * g.kick; if (g.oak) g.oak.lit.value = lit;
      g.sign.put(`${GATES[i].toUpperCase()}|${t < 0 && over < 0 ? '' : tr(votes[i] === 1 ? '{n} Stimme' : '{n} Stimmen', { n: votes[i] })}`); g.sign.power.value = glitch(ramp(up, 0.9, 1)) * (0.85 + 0.9 * g.kick + 0.5 * glad * (0.5 + 0.5 * Math.sin(u * 9) * still)) * (over >= 0 && !mine ? 0.3 : 1); g.sign.mesh.visible = up > 0.9;
      const far = MathUtils.smoothstep(away, 14, 60); g.beam.mesh.visible = up > 0.01; g.beam.lifted.value = up; g.beam.power.value = dim * up * (t < 0 ? 0.26 : 0.1 + 0.22 * far + 0.5 * g.kick + 0.7 * glad) * (over >= 0 && !mine ? 1 - ramp(over, 0.4, 1.4) : 1);
    });
    const rise = ramp(t, -SOON + 1.2, -SOON + 1.2 + RISE) * (1 - ramp(over, DOWN - 0.9, DOWN + 0.6)); stand.group.position.y = -DEEP * (1 - rise); stand.group.visible = rise > 0.001; if (this.place.visible && doors[2].open > 0.01) uMown.value.set(at.x, at.z, Math.cos(at.yaw), Math.sin(at.yaw)); else uMown.value.y = 1e5; stand.cast.lit.value = 0.55 + 0.35 * still * Math.sin(time * 1.6) + (this.has ? 0.3 : 0); this.statue(u, rise, time, away);
    const ways = this.floor.power.value, call = this.on ? 1 : 0; ways.set(0, 0, 0, 0); const lead = (this.has ? 1.5 : 0.35) * call; ways.set(lead + doors[0].kick, lead + doors[1].kick, lead + doors[2].kick, here * (this.on && !this.has ? 1.15 + 0.35 * still * Math.sin(time * 4) : 0.55)); if (gate !== null) ways.setComponent(gate, 1.4 * hill(u, 0.2, 0.8, 6, 7));
    const party = dim * (t < 0 ? 0.35 * ramp(t, -SOON + 2, -SOON + 6) : u >= 0 ? 1.3 * (1 - ramp(u, DOWN - 0.6, DOWN + 0.6)) : lost >= 0 ? 1 - ramp(lost, 0.2, 1.4) : 0.5); this.dark.value = 1 - party; this.show.mesh.visible = party > 0.02 && away < this.near;
    this.thought(dt, time, me); this.leap(dt, u, away); this.place.visible = t > -SOON - 1; at.y = this.place.position.y;
  }

  /** The golden ram: it stands there, nods for every vote, and at the end leads the others through the door that has won. */
  private readonly way = new Vector3();
  private statue(u: number, rise: number, time: number, away: number): void {
    const { stand: { statue: s, gold, near, far } } = this, nod = Math.max(...this.doors.map((g) => g.kick)), still = 1 - uStill.value; if (!gold || !near || !far) return;
    const k = MathUtils.clamp((u - GOES) / TAKES, 0, 1), hop = k * HOPS, in1 = hop % 1, air = k > 0 && k < 1 ? 4 * in1 * (1 - in1) : 0, side = this.won === null ? 0 : DOORS.side[this.won], turn = ramp(u, 0.1, GOES + 0.15);
    s.visible = rise > 0.001 && k < 1; near.visible = away < PLAIN; far.visible = !near.visible;
    this.way.set(side * MathUtils.smoothstep(k, 0, 0.62), STAND * (1 - Math.min(1, hop)) + 1.5 * air - DEEP * (1 - rise), LOBBY.ahead - 17 * k); s.position.copy(this.way);
    s.rotation.set(air ? -0.3 * (1 - 2 * in1) : 0, MathUtils.lerp(-Math.PI / 2, -Math.PI - Math.atan2(side, 11) * (1 - k), turn), 0);
    gold.pose.value.set(-0.95 * air, 0.85 * air, 0.14 * nod * Math.sin(nod * 12) + 0.035 * still * Math.sin(time * 1.1) - 0.2 * air); gold.kick.value = 0.25 * nod * nod + (u >= 0 ? 0.3 * hill(u, 0, 0.3, 1, 1.6) : 0); gold.lit.value = 0.8;
  }

  /** What the player thinks: a paragraph over the head, that flies to the writing over the door. */
  private thought(dt: number, time: number, me: Spot): void {
    const { idea: o } = this, flies = o.gone >= 0, { mesh, power } = o.sign; if (flies) o.gone += dt / 0.6; const k = flies ? Math.min(1, o.gone) : 0; if (k >= 1) o.gone = -1;
    const show = flies || this.has; mesh.visible = show; if (!show) { o.halo.power(0); return; }
    const p = placeAt(this.at, DOORS.side[o.to], -DOORS.back), from = flies ? o.from : me, s = k * k * (3 - 2 * k), x = MathUtils.lerp(from.x, p.x, s), y = MathUtils.lerp(from.y + 2.35 + 0.05 * Math.sin(time * 3), this.at.y + SIGN, s) + Math.sin(k * Math.PI) * 1.2, z = MathUtils.lerp(from.z, p.z, s);
    mesh.position.set(x, y, z); power.value = 0.42 - 0.1 * k; o.halo.at.position.set(x, y, z); o.halo.power(0.14);
  }

  private filmed = -1;
  /** The next picture of the film about it (cinema/vote.ts), `s` seconds after that has begun. Null when it is over, and the clock of the city counts again. */
  film(s: number | null): void {
    if (s === null) { this.filmed = -1; this.has = false; this.idea.gone = -1; this.rams.length = 0; return; }
    const was = this.filmed, { up, opens, votes, idea, goes } = VOTE_CUES, past = (at: number) => was < at && s >= at, at = placeAt(this.at, ...voterAt(s)), me = { ...at, y: this.ground.height(at.x, at.z) ?? this.at.y }; this.filmed = s;
    for (const [when, gate] of votes) if (past(when)) this.vote(gate); if (past(idea)) this.has = true; if (past(goes)) this.vote(0, me);
    this.update(was < 0 ? 0 : MathUtils.clamp(s - was, 0, 0.1), s < up ? s - SOON : s - opens, { n: this.fest.n, sum: 0, goal: 10, won: null, votes: GATES.map((_, i) => votes.filter(([when, gate]) => gate === i && s > when + 0.5).length + (i === 0 && s > goes ? 1 : 0)) as Votes }, me, 12);
  }

  private leap(dt: number, u: number, away: number): void {
    const { herd, rams } = this; for (let i = rams.length - 1; i >= 0; i--) if ((rams[i].age += dt) > LEAP) rams.splice(i, 1); if (!herd) return;
    const all: Ram[] = [...rams], low = this.shared.q.id === 'LOW'; if (this.won !== null && u > 0) for (let i = 0; i < FLOCK.many; i += low ? 2 : 1) { const age = u - GOES - 0.55 - i * FLOCK.every; if (age > 0 && age < LEAP) all.push({ gate: this.won, age, side: (dice(i, 1) - 0.5) * 1.3, hue: i % 3 === 1 ? 3 : this.won }); }
    // a few alone are worth the fine ones, and leave a picture of themselves behind
    const few = all.length < 3 && away < PLAIN && !low, to = few ? herd.near : herd.far; let n = 0;
    for (const { gate, age, side, hue } of all) for (const [late, much] of few && !uStill.value ? ([[0, 1], [0.09, 0.4], [0.18, 0.2]] as const) : ([[0, 1]] as const)) {
      const l = leapAt(age - late), ahead = -DOORS.back + l.ahead, p = placeAt(this.at, DOORS.side[gate] + side, ahead); if (n >= MOST || l.there * much < 0.02) continue;
      to.data.set([p.x, (this.ground.height(p.x, p.z) ?? this.at.y) + l.up, p.z, this.at.yaw + Math.PI, l.pitch, l.stretch, l.there * much, hue], n++ * 8);
    }
    to.show(n); (few ? herd.far : herd.near).show(0);
  }

  private dress(): void {
    this.asked = true; const { d, shared } = this, low = shared.q.id === 'LOW';
    void partsOf(d, low, () => this.gone).then((parts) => {
      if (!parts || this.gone) return; const { door, ram, art } = parts, k = DOOR.size, like = (m: Mesh, look: Mesh['material'], unit = m.scale.x) => { const o = new Mesh(m.geometry, look); o.scale.setScalar(unit); o.castShadow = true; return o; };
      this.doors.forEach((g, i) => {
        const p = placeAt(this.at, DOORS.side[i], -DOORS.back - 0.35), { look, lit } = (g.oak = oakLook(d, shared, art, HUES[i], new Vector3(p.x, this.at.y + 2.6, p.z))), wood = new Group(); lit.value = 0; wood.scale.setScalar(k); wood.position.x = -DOOR.mid * k; wood.add(like(door.frame, look));
        (['right', 'left'] as const).forEach((side, j) => { const w = g.wings[j]; w.position.fromArray(DOOR.hinges[side]); w.add(like(door[side], look)); wood.add(w); }); markActor(wood); g.group.add(wood);
      });
      const unit = ram.near.scale.x, gold = castLook(d, shared, unit), near = like(low ? ram.far : ram.near, gold.look), far = like(ram.far, gold.look); this.stand.statue.scale.setScalar(BIG); this.stand.statue.add(near, far); markActor(this.stand.statue); Object.assign(this.stand, { gold, near, far });
      const light = lightLook(d, shared, unit, SIZE), herd = (g: BufferGeometry) => { const c = copies(g, light, MOST); d.add(c.mesh.geometry); c.mesh.renderOrder = 5; this.root.add(c.mesh); return c; }; this.herd = { near: herd(ram.near.geometry), far: herd(ram.far.geometry) };
    }).catch((e: unknown) => console.warn('fest', e));
  }

  private ring(a: number, b: number, c: number, e: number): number[] { return ([[a, c], [b, c], [b, e], [a, e]] as const).flatMap(([side, ahead]) => { const p = placeAt(this.at, side, ahead); return [p.x, p.z]; }); }
  /** Nobody walks through a wing that stands open, a door that is shut, or the statue. */
  solids(x: number, z: number): readonly Solid[] {
    if (Math.hypot(this.at.x - x, this.at.z - z) > 24 || this.doors[2].group.position.y < -DEEP * 0.5) return [];
    const out = [...this.walls], base = this.at.y - 0.6, top = this.at.y + 5.2; if (this.since > GOES) out.pop();
    DOORS.side.forEach((u, i) => { const w = ARCH.inner.half * DOOR.size, back = -DOORS.back; if (this.doors[i].open < 0.5) out.push({ ring: this.ring(u - w, u + w, back - 0.12, back + 0.12), base, top }); else for (const s of [-1, 1]) out.push({ ring: this.ring(u + s * (w + 0.12) - 0.1, u + s * (w + 0.12) + 0.1, back - 1.9, back - 0.2), base, top, thin: true }); });
    return out;
  }
  dispose(): void { this.gone = true; uMown.value.y = 1e5; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}

const unindexed = (g: BufferGeometry): BufferGeometry => { if (!g.index) return g; const out = g.toNonIndexed(); g.dispose(); return out; };
const shapeOf = (line: readonly Bend[], out: number): Shape => { const s = new Shape(); line.forEach(([x, y, nx, ny], i) => { if (i) s.lineTo(x + nx * out, -(y + ny * out)); else s.moveTo(x + nx * out, -(y + ny * out)); }); return s; };
