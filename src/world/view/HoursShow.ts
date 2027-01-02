import { DoubleSide, Group, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, Object3D, type PerspectiveCamera, PlaneGeometry, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { audio } from '@/game/audio/AudioManager';
import { markActor } from '@/game/rendering/PlanarReflection';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { CHAIR, DOOR, FRONT, FURNITURE, type Hours, KEPT, lineAt, PEOPLE, PLACE, placeAt, RETURN, SECONDS, type Thing, THINGS } from '../guide/hours';
import { CAST, type Clip, MOVES } from '../people/cast';
import type { RoofGuest } from '../people/roofGuests';
import type { Extra } from '../WorldSession';
import { whole } from './city/LifeShape';
import { type Shared, uStill } from './city/shared';
import { chairOf, type Glow, pieceLook } from './DealLook';
import { Kit, ramp, type Screen, write } from './EggKit';
import { corridorLook } from './HoursLook';
import { type Puppet, puppet } from './TaleLook';
import { type Board, boardOf, groundLook, INKS, neon, strip } from './VoteLook';

type Spot = { x: number; y: number; z: number };
/** Metres from which it is set up, from which its files are fetched, beyond which it is gone again, and from which on the plain pieces are enough. */
const FAR = 200, SEEN = 130, GONE = 250, PLAIN = 24;
/** How many of CAST there are on each level, how many wait while nobody is in office, and metres a second they walk, and run when they come back. */
const KINDS = { LOW: 4, MEDIUM: 12, HIGH: 22, ULTRA: 22 } as const, IDLE = 5, WALK = 1.45, RUN = 2.9;
/** The writing behind the desk, over the heads of those who were helped. */
const TITLE = { side: 0, ahead: -3.5, up: 3.15, w: 5.6, h: 1.32 } as const;
/** The light of the lamp on the desk, of the office behind the door, and of what is glued to them. */
const LAMP = [1.06, 0.72, 0.4] as const, OFFICE = [0.62, 0.8, 0.62] as const, COOL = [0.12, 1.15, 1.9] as const, RED = [2.4, 0.16, 0.12] as const;
/** Skin in that light, and what those do who wait. */
const WARM = [1, 0.78, 0.56] as const, WAITS: readonly Clip[] = ['wait', 'phone', 'idle', 'text', 'look', 'wait', 'photo', 'idle', 'text', 'look'];
/** Seconds of something that flies to whoever needs it, until it lies there again, and how the stamp comes down. */
const FLIES = 0.5, AGAIN = 1.5, PAPER = { x: 0.315, z: -0.245 } as const;
const toWorld = (side: number, ahead: number): [number, number] => { const p = placeAt(side, ahead); return [p.x, p.z]; };
/** A place at the door: metres to its left and in front of it. */
const atDoor = (left: number, before: number): [number, number] => { const s = Math.sin(DOOR.turn), c = Math.cos(DOOR.turn); return [DOOR.side + left * c + before * s, DOOR.ahead - left * s + before * c]; };
/** Where those stand who were helped, in two rows behind the desk as for a photo, and how they get there: around it, and along behind the others. */
const gladAt = (i: number): [number, number] => [1.7 - 0.84 * (i >> 1) - 0.42 * (i % 2), i % 2 ? -2.2 : -1.66], gladWay = (i: number): [number, number][] => { const to = gladAt(i); return [[-1.55, 1.15], [-2.35, -0.9], [-2.45, -2.75], [to[0], -2.75], to]; };

interface Body { g: RoofGuest; shine: [number, number, number]; /** where they still have to go, in metres around the desk, and how fast */ way: [number, number][]; pace: number; /** the way they look once they are there, and what they do */ face: number; does: Clip; /** is behind the door once they are there */ leaves: boolean; /** seconds before they set out */ late: number; gone: boolean }
/** The consultation hour on the square: a desk, a lamp, ten people, and a door without an office. */
export class HoursShow implements Extra {
  readonly at: Spot & { yaw: number } = { ...PLACE, y: 0 };
  /** somebody stands there, or nobody any more */ onCrowd: ((all: readonly RoofGuest[]) => void) | null = null;
  /** the camera looks out of the eyes of whoever sits there, or not any more */ onEyes: ((through: boolean) => void) | null = null; private eyes = false;
  private stage: Stage | null = null; private walls: readonly Solid[] = []; private kept: readonly Solid[] | null = null; private hours: Hours | null = null; private lens: PerspectiveCamera | null = null;
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground) {}
  get stands(): readonly Solid[] | null { return this.kept; }
  get ready(): boolean { return this.stage !== null; }
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(PLACE.x - x, PLACE.z - z) < 30 ? this.walls : []; }
  /** The chair, and the way somebody looks who sits on it. */
  get chair(): { x: number; z: number; heading: number } { return { ...placeAt(0, CHAIR), heading: PLACE.yaw }; }
  begin(hours: Hours | null): void { this.hours = hours; this.lens = null; this.stage?.begin(hours); if (!hours) this.through(false); }
  private through(on: boolean): void { if (on !== this.eyes) { this.eyes = on; this.onEyes?.(on); } }
  /** Something from the desk was given. */
  gave(thing: Thing, right: boolean): void { this.stage?.gave(thing, right); }
  /** What a finger or the mouse is at, or the keys have chosen. */
  point(thing: Thing | null): void { if (this.stage) this.stage.held = thing; }
  /** What lies there in the picture, from 0 to 1 from its left upper corner. */
  pick(u: number, v: number): Thing | null { const { lens, stage } = this; return lens && stage ? stage.pick(lens, u, v) : null; }
  /** The camera while somebody is in office: false as soon as nobody is. */
  readonly film = (lens: PerspectiveCamera): boolean => { if (!this.hours || !this.stage) return false; this.lens = lens; this.through(this.stage.film(lens, this.hours)); return true; };
  update(dt: number, x: number, z: number): void {
    const away = Math.hypot(PLACE.x - x, PLACE.z - z); if (this.stage && away > GONE) this.drop(); if (away > (this.stage ? GONE : FAR)) return;
    if (!this.stage) {
      const at = placeAt(0, 0), y = this.ground.top(at.x, at.z); if (y === null || this.ground.deep || [[-6, -4], [8, -4], [-6, 10], [8, 10]].some(([u, v]) => { const p = placeAt(u, v); return this.ground.top(p.x, p.z) === null; })) return;
      this.at.y = y; this.walls = FURNITURE(y); this.kept = KEPT(y); this.stage = new Stage(this.world, this.shared, this.at, (px, pz) => this.ground.top(px, pz) ?? y); this.onCrowd?.(this.stage.guests); this.stage.begin(this.hours);
    }
    this.hours?.update(dt); this.stage.update(dt, away, this.hours);
  }
  private drop(): void { this.through(false); this.stage?.dispose(); this.stage = null; this.kept = null; this.walls = []; this.onCrowd?.([]); }
  dispose(): void { this.drop(); }
}

class Stage {
  readonly guests: readonly RoofGuest[]; held: Thing | null = null;
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly place = new Group(); private readonly gate = new Group(); private readonly low: boolean;
  private desk: Puppet | null = null; private room: Puppet | null = null; private readonly title: Board; private readonly next: Board; private readonly sign: Board; private twelve: Screen | null = null; private readonly corridor = { value: 0 }; private readonly lanes: ReturnType<typeof groundLook>; private readonly halo: ReturnType<Kit['halo']>; private readonly burst: ReturnType<Kit['halo']>; private readonly glow: Glow;
  private readonly bodies: readonly Body[]; private time = 0; private asked = false; private gone = false; private line = '';
  /** how far the door is open, and seconds it stays open at least */ private open = 0; private hold = 0; private red = 0;
  /** what flies or is shaken: since when, and whether it was the right thing */ private readonly moves = new Map<Thing, { t: number; right: boolean }>(); private hover = new Map<Thing, number>();

  constructor(world: Object3D, private readonly shared: Shared, at: Spot & { yaw: number }, private readonly floor: (x: number, z: number) => number) {
    const { d, root, place, gate } = this, low = (this.low = shared.q.id === 'LOW'), kit = (this.kit = new Kit(!low)); place.position.set(at.x, at.y, at.z); place.rotation.y = at.yaw; place.updateMatrix(); root.userData.layer = true; root.add(place, kit.group); world.add(root); gate.position.set(DOOR.side, 0, DOOR.ahead); gate.rotation.y = DOOR.turn; place.add(gate);
    this.title = boardOf(d, kit.time, TITLE.w, TITLE.h, low ? 1024 : 2048, (c, w, h, state) => { const [ink, name, more] = state.split('|'); neon(c, name, w / 2, h * 0.38, h * 0.46, w * 0.94, ink, 900); write(c, more, w / 2, h * 0.81, h * 0.19, w * 0.92, '#dff6ff', 600); });
    const sign = new Group(), pane = new Mesh(d.add(new PlaneGeometry(TITLE.w, TITLE.h)), d.add(new MeshBasicMaterial({ color: 0x04050d, transparent: true, opacity: 0.66, depthWrite: false, side: DoubleSide }))); pane.position.z = -0.03; pane.renderOrder = 3; this.title.mesh.visible = true; sign.add(this.title.mesh, pane); sign.position.set(TITLE.side, TITLE.up, TITLE.ahead); place.add(sign);
    const led = (w: number, h: number, dots: number) => boardOf(d, kit.time, w, h, low ? dots / 2 : dots, (c, a, b, state) => { const [ink, text, more] = state.split('|'); write(c, text, a / 2, b * (more ? 0.36 : 0.52), b * (more ? 0.46 : 0.6), a * 0.94, ink, 800); if (more) write(c, more, a / 2, b * 0.78, b * 0.24, a * 0.94, '#e8f6ff', 600); }, 700);
    this.next = led(1.38, 0.32, 1024); this.next.mesh.visible = true; this.next.power.value = 0.8; this.next.mesh.position.set(0, 0.43, 0.491); place.add(this.next.mesh); this.sign = led(1.08, 0.222, 1024); this.sign.mesh.visible = true; this.sign.power.value = 0.9; this.sign.mesh.position.set(0, 2.295, 0.0995); gate.add(this.sign.mesh);
    // the boards are nothing but light: what they hang on would mirror through it
    const dark = d.add(new MeshBasicMaterial({ color: 0x020305 })); for (const { mesh } of [this.next, this.sign]) { const back = new Mesh(mesh.geometry, dark); back.position.z = -0.0015; mesh.add(back); }
    const hall = new Mesh(d.add(new PlaneGeometry(0.97, 2.09).translate(0, 1.045, 0)), corridorLook(d, kit.time, this.corridor)); hall.position.z = -0.045; gate.add(hall);
    // light on the ground: the way of the line to the desk, and the other one to the door
    this.lanes = groundLook(d, kit.time, '§'); const path = (from: [number, number], to: [number, number], lane: number) => strip(Array.from({ length: 9 }, (_, k) => [from[0] + ((to[0] - from[0]) * k) / 8, from[1] + ((to[1] - from[1]) * k) / 8] as const), 0.42, lane, (x, z) => this.floor(...toWorld(x, z)) - at.y + 0.035), end = lineAt(8);
    const lit = new Mesh(d.add(whole([path([end.side, end.ahead], [0.55, 1.45], 0), path([-0.35, 1.45], atDoor(0, 0.75), 1)])), this.lanes.look); lit.renderOrder = 2; place.add(lit);
    this.halo = kit.halo('#8fe8ff', 0.62, 0, 0, 0, place); this.burst = kit.halo('#ffe2a0', 1.5, 0, 0, 0, place);
    const dice = (n: number) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
    this.bodies = Array.from({ length: PEOPLE }, (_, i): Body => { const { side, ahead } = lineAt(i), [x, z] = toWorld(side, ahead), shine: [number, number, number] = [0.4, 0.34, 0.3], own = dice(i + 40), does = WAITS[i % WAITS.length]; return { shine, way: [], pace: WALK, face: 0, does, leaves: false, late: 0, gone: i >= IDLE, g: { shine, avatar: (i * 5 + 1) % KINDS[shared.q.id], own, x, y: this.floor(x, z), z, px: x, pz: z, heading: at.yaw + Math.PI, clips: [does], off: own * 9, clip: does, at: own * 2, from: does, fromAt: 0, mix: 0, umbrella: false, there: i < IDLE ? 1 : 0, tilt: 0, speed: 0, guest: -1, guise: -1 } }; });
    this.guests = this.bodies.map((b) => b.g); const mid = placeAt(0, CHAIR); this.glow = { hue: { value: [1.5, 1.1, 0.7] }, at: { value: new Vector3(mid.x, at.y + 2.4, mid.z) }, mood: { value: new Vector3(3, 0, 0) } };
  }
  begin(hours: Hours | null): void { this.line = ''; this.moves.clear(); this.held = null; this.hold = 0; this.red = 0; this.bodies.forEach((b, i) => { b.way = []; b.leaves = false; b.late = 0; b.gone = hours ? false : i >= IDLE; }); this.queue(Array.from({ length: PEOPLE }, (_, i) => i), 0, !hours); }

  /** They close up. `from`: who is the first of them in the line, 0 steps up to the desk. */
  private queue(line: readonly number[], first: number, still = false): void {
    line.forEach((who, k) => { const b = this.bodies[who], n = k + first, at: [number, number] = n === 0 && !still ? [FRONT.side, FRONT.ahead] : ((s) => [s.side, s.ahead] as [number, number])(lineAt(still ? n : n - 1)), [x, z] = this.at(b); if (Math.hypot(at[0] - x, at[1] - z) > 0.05) b.way = [at]; b.face = n === 0 ? Math.PI : Math.atan2(-0.72, -0.55) + (((who * 7) % 5) - 2) * 0.12; b.does = n === 0 ? 'talk' : WAITS[who % WAITS.length]; });
  }
  /** Where somebody is, in metres around the desk. */
  private at({ g }: Body): [number, number] { const x = g.x - PLACE.x, z = g.z - PLACE.z, s = Math.sin(PLACE.yaw), c = Math.cos(PLACE.yaw); return [x * c - z * s, x * s + z * c]; }
  gave(thing: Thing, right: boolean): void { this.moves.set(thing, { t: 0, right }); if (!right) this.red = 1; }

  /** `away`: metres of the player from the desk */
  update(dt: number, away: number, hours: Hours | null): void {
    const { kit, desk, room } = this, still = 1 - uStill.value; this.time += dt; kit.time.value = this.time; const { time } = this; if (!this.asked && (hours || away < SEEN)) this.dress();
    if (hours) this.follow(hours); this.write(hours); for (const b of this.bodies) this.walk(b, dt, hours);
    // the door opens for whoever is near it, and stays open while all of them come back
    this.hold = Math.max(0, this.hold - dt); this.red = Math.max(0, this.red - dt / 0.9); const near = this.hold > 0 || this.bodies.some((b) => { if (b.gone || !(b.leaves || b.late < 0)) return false; const [x, z] = this.at(b); return Math.hypot(x - DOOR.side, z - DOOR.ahead) < 2.1; });
    this.open = MathUtils.clamp(this.open + (near ? dt / 0.35 : -dt / 0.8), 0, 1); const swing = ramp(this.open, 0, 1), flare = 0.12 * still * Math.sin(time * 9) * swing; this.corridor.value = 0.2 + 0.95 * swing;
    if (room) { const { bones, state } = room, [a, b] = state.uLamps.value, hot = hours?.phase === 'back'; bones.leaf.rotation.y = 1.75 * swing; bones.grip.rotation.z = -0.55 * ramp(this.open, 0, 0.2) * (1 - ramp(this.open, 0.35, 0.7)); const k = 0.42 + 0.35 * swing + flare; if (hot) a.set(RED[0], RED[1], RED[2]); else a.set(COOL[0] * k, COOL[1] * k, COOL[2] * k); b.set(0.34, 0.42, 0.32).multiplyScalar(0.8 + 0.5 * swing); state.uFire.value.set(OFFICE[0], OFFICE[1], OFFICE[2]).multiplyScalar(0.35 + 1.1 * swing); room.far(!hours && away > PLAIN); }
    if (desk) this.play(desk, dt, hours, still);
    const { power } = this.lanes, sent = this.bodies.some((b) => b.leaves && !b.gone); power.value.setComponent(0, hours ? 0.5 : 0.3); power.value.setComponent(1, sent ? 1.1 : 0.16); this.title.power.value = 0.8 + 0.08 * still * Math.sin(time * 2); this.next.power.value = 0.75 + 0.5 * this.red; desk?.far(!hours && away > PLAIN);
  }
  /** What has changed since the last picture: who has to go where. */
  private follow(h: Hours): void {
    const line = `${h.phase}/${h.line.join()}`; if (line === this.line) return; const before = this.line, was = before.split('/')[1]?.split(',').filter(Boolean).map(Number) ?? []; this.line = line;
    if (h.phase === 'open') { this.queue(h.line, 1); return; }
    // whoever has just been at the desk goes their way
    if (before && !before.startsWith('back')) for (const i of was) if (!h.line.includes(i)) { const b = this.bodies[i], p = h.people[i]; if (p.mark === 'sent') this.away(b); else if (p.mark) this.glad(i, h); }
    if (h.phase === 'serve') this.queue(h.line, 0);
    else if (h.phase === 'back') { audio.play('fall', { gain: 0.5, rate: 1.3 }); this.hold = 2.6; h.line.forEach((i, n) => { const b = this.bodies[i], [x, z] = atDoor(0, -0.5), [wx, wz] = toWorld(x, z); Object.assign(b.g, { x: wx, z: wz, y: this.floor(wx, wz), heading: PLACE.yaw + DOOR.turn }); b.gone = false; b.leaves = false; b.late = -0.9 - n * 0.24; b.g.there = 0; const s = lineAt(n - 1); b.way = [atDoor(0, 0.9), n ? [s.side, s.ahead] : [0.5, 1.7]]; b.pace = RUN; b.face = n ? Math.atan2(-0.72, -0.55) : Math.PI; b.does = n % 2 ? 'scold' : 'deny'; }); }
    else for (const [i, b] of this.bodies.entries()) { const p = h.people[i]; if (p.mark === 'solved' || p.mark === 'heard') { b.does = h.won ? (['clap', 'cheer', 'clap', 'wave'] as const)[i % 4] : 'look'; } else if (!b.gone) { b.does = h.won ? 'wait' : (['scold', 'deny', 'phone'] as const)[i % 3]; } }
  }
  private away(b: Body): void { b.leaves = true; b.pace = WALK * 1.15; b.way = [atDoor(0, 0.95), atDoor(0, -0.75)]; b.does = 'wait'; }
  private glad(i: number, h: Hours): void { const b = this.bodies[i], k = h.people.filter((p, n) => n !== i && (p.mark === 'solved' || p.mark === 'heard')).length, to = gladAt(k); b.way = gladWay(k); b.pace = WALK * 1.15; b.face = Math.atan2(-to[0] * 0.5, 3); b.does = (['laugh', 'phone', 'idle', 'talk', 'listen'] as const)[i % 5]; }
  private walk(b: Body, dt: number, hours: Hours | null): void {
    const { g, way } = b, s = MOVES[CAST[g.avatar].sex]; if (b.gone) { g.there = Math.max(0, g.there - dt * 4); return; }
    if (b.late < 0) { b.late += dt; if (b.late < 0) return; b.late = 0; }
    const [x, z] = this.at(b), behind = (x - DOOR.side) * Math.sin(DOOR.turn) + (z - DOOR.ahead) * Math.cos(DOOR.turn) < -0.12 && Math.hypot(x - DOOR.side, z - DOOR.ahead) < 1.2; g.there = behind ? Math.max(0, g.there - dt * 7) : Math.min(1, g.there + dt * (hours?.phase === 'back' ? 9 : 2.5));
    let does = b.does, heading = b.face;
    if (way.length) {
      const [tx, tz] = way[0], dx = tx - x, dz = tz - z, far = Math.hypot(dx, dz), step = b.pace * dt; heading = Math.atan2(dx, dz);
      // somebody who turns sharply does not run sideways
      const off = Math.abs(MathUtils.euclideanModulo(heading + PLACE.yaw - g.heading + Math.PI, Math.PI * 2) - Math.PI), go = Math.min(step * (off > 1.2 ? 0.35 : 1), far), [wx, wz] = toWorld(x + (dx / (far || 1)) * go, z + (dz / (far || 1)) * go); g.x = wx; g.z = wz; g.y = this.floor(wx, wz); does = b.pace > 2 ? 'hurry' : 'walk'; if (far - go < 0.03) { way.shift(); if (!way.length && b.leaves) { b.gone = true; } }
    }
    const turn = MathUtils.euclideanModulo(heading + PLACE.yaw - g.heading + Math.PI, Math.PI * 2) - Math.PI; g.heading += MathUtils.clamp(turn, -dt * 8, dt * 8);
    if (!way.length && hours && hours.line[0] === this.bodies.indexOf(b)) does = hours.phase === 'end' ? b.does : hours.at > (hours.who?.long ?? 0) ? 'wait' : hours.who?.back ? 'scold' : 'talk';
    if (does !== g.clip) { g.from = g.clip; g.fromAt = g.at; g.clip = does; g.at = 0; g.mix = 1; } const m = s[g.clip], rate = m.metres ? (b.pace * m.seconds) / m.metres : 1; g.at = (g.at + dt * rate) % m.seconds; g.fromAt = (g.fromAt + dt) % s[g.from].seconds; g.mix = Math.max(0, g.mix - dt / 0.28);
    // the lamp on the desk reaches the first one, and the office lights up whoever goes in
    const lamp = 0.34 + 0.5 * Math.exp(-((x - 0.1) ** 2 + (z - 1) ** 2) * 0.5), door = 0.5 * this.open * Math.exp(-((x - DOOR.side) ** 2 + (z - DOOR.ahead) ** 2) * 0.6); b.shine[0] = WARM[0] * lamp + OFFICE[0] * door + 0.5 * this.red * (lamp - 0.34); b.shine[1] = WARM[1] * lamp + OFFICE[1] * door; b.shine[2] = WARM[2] * lamp + OFFICE[2] * door;
  }
  /** What lies on the desk: it is lifted, given away or shaken off. */
  private play(desk: Puppet, dt: number, hours: Hours | null, still: number): void {
    const { bones, rest, state } = desk, { time } = this, used = hours ? 1 - hours.left / SECONDS : 0, [a, b] = state.uLamps.value; let lit: Vector3 | null = null, flash = 0;
    for (const k of THINGS) {
      const o = bones[k], r = rest[k], m = this.moves.get(k), up = MathUtils.clamp((this.hover.get(k) ?? 0) + (this.held === k && hours?.open ? dt : -dt) / 0.14, 0, 1); this.hover.set(k, up); const lift = ramp(up, 0, 1); o.position.copy(r); o.position.y += 0.055 * lift + 0.006 * lift * Math.sin(time * 5) * still; o.rotation.set(0, 0.22 * lift * Math.sin(time * 2.2) * still, 0); o.scale.setScalar(1 + 0.09 * lift); if (up > 0.3) lit = o.position;
      if (!m) continue; m.t += dt; const { t, right } = m;
      if (!right) { const q = Math.max(0, 1 - t / 0.6); o.position.y += 0.09 * Math.abs(Math.sin(t * 11)) * q; o.rotation.z = 0.3 * Math.sin(t * 30) * q; if (t > 0.6) this.moves.delete(k); continue; }
      if (k === 'stamp') {
        // the stamp comes to the paper itself, and everybody hears it
        const go = ramp(t, 0, 0.3), down = ramp(t, 0.34, 0.42), back = ramp(t, 0.75, 1.15), on = go * (1 - back); o.position.x += (PAPER.x - r.x) * on; o.position.z += (PAPER.z - r.z) * on; o.position.y = r.y + 0.34 * Math.sin(Math.PI * Math.min(1, go * 0.62)) * (1 - down) * (1 - back) + 0.24 * Math.sin(Math.PI * back) * (t > 0.75 ? 1 : 0) - 0.018 * down * (1 - back); o.scale.setScalar(1 + 0.25 * on); if (t - dt < 0.4 && t >= 0.4) audio.play('hitHeavy', { gain: 0.6, rate: 0.9 }); flash = Math.max(flash, 1 - Math.abs(t - 0.46) / 0.2); this.burst.at.position.set(PAPER.x, r.y + 0.06, PAPER.z); if (t > 1.2) this.moves.delete(k); continue;
      }
      const v = ramp(t, 0, FLIES), come = ramp(t, AGAIN - 0.35, AGAIN);
      if (t < AGAIN - 0.35) { o.position.lerpVectors(r, HANDS, v); o.position.y += 0.34 * Math.sin(Math.PI * v); o.rotation.y = 5 * v; o.scale.setScalar(t > FLIES + 0.12 ? 0.0001 : 1.1 - 0.35 * v); this.burst.at.position.copy(HANDS); flash = Math.max(flash, 1 - Math.abs(t - FLIES - 0.08) / 0.26); } else { o.scale.setScalar(Math.max(0.0001, come * (1 + 0.25 * Math.sin(Math.PI * come)))); if (t > AGAIN) this.moves.delete(k); }
    }
    this.burst.power(Math.max(0, flash) * 0.9); if (lit) this.halo.at.position.set(lit.x, lit.y + 0.09, lit.z + 0.06); this.halo.power(lit ? 0.3 : 0);
    // three minutes are an hour on this clock
    bones.minute.rotation.z = -Math.PI * 2 * used; bones.hour.rotation.z = -(Math.PI / 6) * (11 + used); const low = hours && hours.phase === 'serve' && hours.left < 30 ? 0.5 + 0.5 * Math.sin(time * 9) * still : 0, k = 0.45 + 0.05 * Math.sin(time * 1.7) * still; a.set(COOL[0] * k * (1 - low) + RED[0] * low + 1.4 * this.red, COOL[1] * k * (1 - low) * (1 - this.red * 0.8), COOL[2] * k * (1 - low) * (1 - this.red * 0.8)); b.set(0.1, 0.9, 1.3);
    state.uFire.value.set(LAMP[0], LAMP[1], LAMP[2]).multiplyScalar(hours ? 1 : 0.8);
  }
  private readonly point = new Vector3();
  /** Which of the six lies there in the picture, with a little room around each. */
  pick(lens: PerspectiveCamera, u: number, v: number): Thing | null {
    const { desk, place, point } = this; if (!desk) return null; lens.updateMatrixWorld(); let best: Thing | null = null, least = 0.062;
    for (const k of THINGS) { point.copy(desk.rest[k]); point.y += 0.1; point.applyMatrix4(place.matrix).project(lens); const far = Math.hypot(((point.x + 1) / 2 - u) * lens.aspect, (1 - point.y) / 2 - v); if (point.z < 1 && far < least * Math.max(1, lens.aspect)) { least = far / Math.max(1, lens.aspect); best = k; } }
    return best;
  }

  private write(h: Hours | null): void {
    const { title, next, sign } = this, left = h?.line.length ?? 0;
    if (!h) { title.put(`${INKS[0]}|${tr('BÜRGERSPRECHSTUNDE')}|${tr('Heute geöffnet, sobald jemand am Schreibtisch sitzt.')}`); next.put(`#ffb347|${tr('PLATZ FREI')}|${tr('Bitte warten. Oder selbst hinsetzen.')}`); sign.put(`#9dff9a|${tr('ZIMMER 12')}|${tr('Zuständig, aber anders')}`); return; }
    if (h.phase === 'end') title.put(h.won ? `${INKS[2]}|${tr('FEIERABEND')}|${tr('{n} von {all} Anliegen erledigt', { n: h.done, all: PEOPLE })}` : `${INKS[1]}|${tr('GESCHLOSSEN')}|${tr('Bitte kommen Sie gestern wieder.')}`); else if (h.phase === 'back') title.put(`${INKS[1]}|${tr('ALLE SIND ZURÜCK')}|${tr('Zimmer 12 dankt für Ihr Verständnis.')}`); else title.put(`${INKS[0]}|${tr('BÜRGERSPRECHSTUNDE')}|${left > 1 ? tr('Vor Ihnen: {n}', { n: left - 1 }) : tr('Sie sind die Letzten.')}`);
    next.put(h.phase === 'end' ? `#ffb347|${tr('FEIERABEND')}|` : `#9dff9a|${tr('NUMMER {n}', { n: 815 + PEOPLE - left })}|${tr('Bitte ausreden.')}`); sign.put(h.phase === 'back' ? `#ff6a5a|${tr('ZIMMER 12')}|${tr('Nicht zuständig')}` : h.who?.back ? `#ff6a5a|${tr('ZIMMER 12')}|${tr('Heute geschlossen')}` : `#9dff9a|${tr('ZIMMER 12')}|${tr('Zuständig, aber anders')}`);
  }

  private readonly eye = new Vector3(); private readonly to = new Vector3(); private readonly eye2 = new Vector3(); private readonly to2 = new Vector3();
  /** Through the eyes of whoever sits at the desk, or upright from above them; at the door when all of them come back; and from the front when it is over. Says whether it is through their eyes. */
  film(lens: PerspectiveCamera, h: Hours): boolean {
    const { eye, to, eye2, to2, place, time } = this, { phase, t } = h, still = 1 - uStill.value, high = Math.tan(MathUtils.degToRad(lens.fov / 2)), wide = high * lens.aspect, tall = lens.aspect < 1;
    // far enough away for the whole desk, and turned so that the face of the next one is where the words do not cover it
    const sits = () => { const breath = 0.014 * still * Math.sin(time * 0.8), far = 0.84 / wide, back = Math.max(1.12, far * 1.3 - 0.2); if (tall) eye.set(breath, 0.79 + far * 0.74, 0.15 - far * 0.67); else eye.set(breath, 1.55 + (back - 1.12) * 0.5, 0.12 - back); const up = Math.atan2(1.62 - eye.y, FRONT.ahead - eye.z) - Math.atan((tall ? 0.34 : 0.6) * high); to.set(eye.x, eye.y + Math.tan(up), eye.z + 1); };
    if (phase === 'open') { sits(); const k = still ? ramp(t, 1.1, 3.1) : 1, a = 0.35 - 0.5 * still * ramp(t, 0, 1.9); if (k < 1) { eye2.set(6.4 * Math.sin(a + 0.5), 3.3 - 0.5 * ramp(t, 0, 1.6), 7.4 * Math.cos(a) - 0.6 * t); to2.set(-0.6, 1.1, 0.8); eye2.lerp(eye, k); eye2.x += 2.4 * Math.sin(Math.PI * k); eye2.y += 0.5 * Math.sin(Math.PI * k); eye.copy(eye2); to.lerpVectors(to2, to, k * k); } }
    else if (phase === 'back') { const far = (tall ? 4.6 : 4.1) - 0.35 * still * Math.min(1, t / RETURN), [x, z] = atDoor(-0.35, far); eye.set(x, 1.5, z); to.set(DOOR.side + 0.15, tall ? 0.9 : 1.2, DOOR.ahead); }
    else if (phase === 'end') { const a = 0.3 * Math.sin(0.6 + t * 0.14 * still), far = tall ? 8.6 : 5.4, /* beside the card */ aside = tall ? 0 : 1.15 * Math.max(1, lens.aspect / 1.78) ** 2; eye.set(aside * 0.5 + Math.sin(a) * far, 1.85, Math.cos(a) * far - 0.6); to.set(aside, tall ? 0.2 : 1.55, -1.2); } else sits();
    // not localToWorld: the picture itself moves the whole city and the camera down by the height of the ground
    lens.position.copy(eye.applyMatrix4(place.matrix)); lens.up.set(0, 1, 0); lens.lookAt(to.applyMatrix4(place.matrix)); lens.updateMatrixWorld(); return !tall && (phase === 'serve' || (phase === 'open' && (!still || t > 2.9)));
  }

  private dress(): void {
    this.asked = true; const { d, shared, low, place, gate } = this, gone = () => this.gone, fail = (e: unknown) => console.warn('hours', e);
    void puppet(d, shared, gone, 'bureau', undefined, 1.7).then((fig) => { if (!fig) return; fig.state.uThick.value = 0.4; fig.state.uMid.value.set(0, -9, 0); fig.state.uStage.value = 0.3; place.add(fig.root); this.desk = fig; }).catch(fail);
    void puppet(d, shared, gone, 'room', undefined, 1.9).then((fig) => {
      if (!fig) return; fig.state.uMid.value.set(0, -9, 0); fig.state.uStage.value = 0.25; fig.state.uTint.value.set(0.30, 0.42, 0.37); gate.add(fig.root); this.room = fig;
      this.twelve = this.kit.screen(0.5, 0.5, low ? 128 : 256, (c, w, h) => { c.clearRect(0, 0, w, h); write(c, '12', w / 2, h * 0.53, h * 0.72, w * 0.94, '#14201a', 800); }, '', { bright: 1, to: fig.bones.leaf }); const { leaf } = fig.rest; this.twelve.mesh.position.set(-leaf.x, 1.57 - leaf.y, 0.0285 - leaf.z);
    }).catch(fail);
    void chairOf(d, low, gone).then((got) => { if (!got || this.gone) return; const { chair, art } = got, one = new InstancedMesh(chair.geometry, pieceLook(d, shared, art, this.glow), 1), o = new Object3D(); d.add(one); o.position.set(0, 0, CHAIR); o.scale.copy(chair.scale); o.updateMatrix(); one.setMatrixAt(0, o.matrix); one.castShadow = !low; one.computeBoundingSphere(); place.add(one); markActor(one); }).catch(fail);
  }
  dispose(): void { this.gone = true; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}
/** Where somebody takes what they are given. */
const HANDS = new Vector3(FRONT.side, 1.16, FRONT.ahead - 0.22);
