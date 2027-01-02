import { Group, MathUtils, type Object3D, type PerspectiveCamera, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { audio } from '@/game/audio/AudioManager';
import { tr } from '@/i18n';
import { CALM, keyAt, MIDDLE } from '../cinema/night';
import { CHANCELLERY } from '../city/places';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { AGAIN, around, BEHIND, blocks, CAMERAS, CELLS, ENTRY, FLASHES, hourIn, isNear, LECTERN, offAt, OUT, PARTS, PRESS, STEPS, toHouse, toWorld } from '../guide/night';
import { CAST, type Clip, MOVES } from '../people/cast';
import type { RoofGuest } from '../people/roofGuests';
import type { Extra } from '../WorldSession';
import { life } from './city/LifeField';
import { NightGlass } from './city/NightGlass';
import { type Shared, uStill } from './city/shared';
import { Kit, write } from './EggKit';
import { type Puppet, puppet, skins } from './TaleLook';
import { type Board, boardOf, neon } from './VoteLook';

type Spot = { x: number; y: number; z: number };
/** Metres from which it is set up, from which its files are fetched, beyond which it is gone again, and from which on the plain models are enough. */
const FAR = 220, SEEN = 170, GONE = 270, PLAIN = 26;
/** How many of CAST, and how many of those who wait and of their cameras there are on each level. */
const KINDS = { LOW: 4, MEDIUM: 12, HIGH: 22, ULTRA: 22 } as const, MANY = { LOW: [3, 2], MEDIUM: [6, 3], HIGH: [8, 3], ULTRA: [8, 3] } as const;
/** What they do while they wait, half a minute each; and metres a second of whoever comes out. */
const WAITS: readonly Clip[] = ['wait', 'phone', 'text', 'look', 'drink', 'talk', 'idle', 'text'], PACE = 1.32;
/** The writing over the door, in metres of the entrance. */
const SIGN = { y: 3.9, z: 1.556, w: 4.46, h: 0.72 } as const;
/** Light of the lamps of the press, and of the entrance. */
const LAMP = [3.1, 2.65, 2.0] as const, WARM = [2.5, 1.9, 1.15] as const, RED = [2.8, 0.12, 0.1] as const, GREEN = [0.3, 2.2, 0.8] as const;

/** What is before the chancellery: its entrance, a lectern for whoever has something to announce, and the press, which has waited for that since eight. Whoever waits with them sees the film about that night. */
export class NightShow implements Extra {
  /** the middle of the film */ readonly at: Spot & { yaw: number } = { ...toWorld(0, MIDDLE), y: 0, yaw: CHANCELLERY.turn };
  onCrowd: ((all: readonly RoofGuest[]) => void) | null = null;
  private stage: Stage | null = null; private walls: readonly Solid[] = []; private kept: readonly Solid[] | null = null; private filmed = false;
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground) {}
  get stands(): readonly Solid[] | null { return this.kept; }
  solids(x: number, z: number): readonly Solid[] { return Math.hypot(this.at.x - x, this.at.z - z) < 40 ? this.walls : []; }
  /** Somebody stands there with the press. */
  near(x: number, z: number): boolean { return !!this.stage?.dressed && isNear(x, z); }
  /** Before the light has come there nobody sees them negotiate. It comes with whoever walks up to the house. */
  get awake(): boolean { return life.power(CHANCELLERY.x + 2, CHANCELLERY.z) > 0.7; }
  /** The next picture of the film (cinema/night.ts), with its camera, or null when that is over. */
  film(now: { part: number; seconds: number; lens: PerspectiveCamera } | null): void {
    // before its first paragraph it is the first picture, after the last one the last
    if (now && !PARTS[now.part]) now = { ...now, part: now.part < 0 ? 0 : PARTS.length - 1, seconds: now.part < 0 ? 0 : 99 }; this.filmed = !!now; NightGlass.film = now; if (now) this.stage?.film(now.part, now.seconds, now.lens); else this.stage?.over();
  }
  update(dt: number, x: number, z: number): void {
    const away = Math.hypot(this.at.x - x, this.at.z - z); if (this.stage && away > GONE) this.drop(); if (this.filmed || away > (this.stage ? GONE : FAR)) return;
    if (!this.stage) {
      // not before the ground below all of it is there
      const y = this.ground.top(this.at.x, this.at.z); if (y === null || this.ground.deep || [[-8, 15], [8, 15], [-8, 27], [8, 27]].some(([a, b]) => { const p = toWorld(a, b); return this.ground.top(p.x, p.z) === null; })) return;
      this.at.y = y; this.walls = blocks(y); this.kept = around(y); this.stage = new Stage(this.world, this.shared, (a, b) => { const p = toWorld(a, b); return this.ground.top(p.x, p.z) ?? y; }); this.onCrowd?.(this.stage.guests);
    }
    this.stage.update(dt, away, x, z);
  }
  private drop(): void { this.stage?.dispose(); this.stage = null; this.kept = null; this.walls = []; this.onCrowd?.([]); }
  dispose(): void { NightGlass.film = null; this.drop(); }
}

class Stage {
  readonly guests: readonly RoofGuest[]; dressed = false;
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly place = new Group(); private readonly door = new Group();
  private readonly sign: Board; private readonly pool; private readonly bulbs; private readonly shots; private readonly press: { g: RoofGuest; shine: [number, number, number]; turn: number; shoots: boolean }[]; private readonly says: { g: RoofGuest; shine: [number, number, number] };
  private entry: Puppet | null = null; private desk: Puppet | null = null; private readonly cameras: Puppet[] = [];
  private time = 0; private asked = false; private gone = false; private open = 0; private on = 0;
  /** of the film: paragraph and second of the picture before, how far the camera has come, how many lights were out already, and when the last one was heard */
  private was = { part: -1, seconds: 0 }; private way = 0; private out = 0; private heard = 0; private readonly seen = new Vector3();

  constructor(world: Object3D, private readonly shared: Shared, private readonly floor: (x: number, z: number) => number) {
    const { d, root, place, door } = this, { id } = shared.q, low = id === 'LOW', kit = (this.kit = new Kit(!low)), [people] = MANY[id]; root.userData.layer = true; place.position.set(CHANCELLERY.x, 0, CHANCELLERY.z); place.rotation.y = CHANCELLERY.turn; root.add(place); place.add(kit.group, door); world.add(root);
    door.position.set(0, floor(0, ENTRY + 2), ENTRY); this.sign = boardOf(d, kit.time, SIGN.w, SIGN.h, low ? 768 : 1536, (c, w, h, state) => { const [ink, title, line] = state.split('|'); neon(c, title, w / 2, h * 0.36, h * 0.5, w * 0.94, ink, 900); write(c, line, w / 2, h * 0.8, h * 0.3, w * 0.94, '#dff6ff', 700); }, 300); this.sign.mesh.visible = true; this.sign.mesh.position.set(0, SIGN.y, SIGN.z); door.add(this.sign.mesh);
    // the lamps of the press light up the place where somebody is going to stand
    this.pool = kit.glare('#ffe2b4', 9.5, LECTERN.x, floor(0, LECTERN.z) + 0.05, LECTERN.z - 0.4); this.pool.at.rotation.x = -Math.PI / 2;
    this.bulbs = CAMERAS.slice(0, MANY[id][1]).map(({ x, z, turn }) => { const c = Math.cos(turn), s = Math.sin(turn), [u, v] = [-1.0, 0.24]; return kit.halo('#ffe0b0', 1.9, x + u * c + v * s, floor(x, z) + 1.57, z - u * s + v * c); });
    const dice = (n: number) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
    this.press = PRESS.slice(0, people).map(({ x, z, turn, shoots }, i) => { const p = toWorld(x, z), shine: [number, number, number] = [0.3, 0.28, 0.3]; return { shine, turn, shoots, g: this.guest((i * 5 + 1) % KINDS[id], p.x, floor(x, z), p.z, CHANCELLERY.turn + Math.PI + turn, WAITS[i % WAITS.length], dice(i + 4) * 20, shine, 1) }; });
    this.shots = this.press.map(({ shoots }, i) => (shoots ? kit.halo('#eaf4ff', 2.6, PRESS[i].x, floor(PRESS[i].x, PRESS[i].z) + 1.62, PRESS[i].z - 0.45) : null));
    const shine: [number, number, number] = [0.9, 0.78, 0.62], p = toWorld(0, ENTRY + 0.6); this.says = { shine, g: { ...this.guest(2, p.x, door.position.y + 0.03, p.z, CHANCELLERY.turn, 'idle', 0, shine, 0), /* nothing in the hair, and no glasses that shine */ own: 0.01 } }; this.guests = [this.says.g, ...this.press.map((q) => q.g)];
  }
  private guest(avatar: number, x: number, y: number, z: number, heading: number, clip: Clip, off: number, shine: [number, number, number], there: number): RoofGuest { return { shine, avatar, own: (off * 0.37) % 1, x, y, z, px: x, pz: z, heading, clips: [clip], off, clip, at: off % 1, from: clip, fromAt: 0, mix: 0, umbrella: false, there, tilt: 0, speed: 0, guest: -1, guise: -1 }; }

  /** `away`: metres of the player at `x`, `z` from the middle */
  update(dt: number, away: number, x: number, z: number): void {
    this.seen.set(x, 0, z);
    if (!this.asked && away < SEEN) this.dress(); const plain = away > PLAIN; this.entry?.far(away > PLAIN + 12); this.desk?.far(plain); for (const c of this.cameras) c.far(plain);
    this.step(dt, -1, 0); this.press.forEach(({ g }, i) => { const t = (this.time + g.off) / 26; this.play(g, WAITS[(Math.floor(t) * 3 + i) % WAITS.length], dt); });
  }
  /** What goes on in and around it, in the film and without it. */
  private step(dt: number, part: number, seconds: number): void {
    const { kit, entry, desk, door, says } = this, still = 1 - uStill.value, out = part === OUT ? seconds : part > OUT ? 99 : -1; this.time += dt; kit.time.value = this.time; this.on += (life.power(CHANCELLERY.x + 2, CHANCELLERY.z + 2) - this.on) * Math.min(1, dt * 2); const { on, time } = this;
    this.open += ((out > STEPS.opens ? 1 : 0) - this.open) * Math.min(1, dt * 3.2);
    if (entry) { const k = 0.62 * this.open, { left, right } = entry.bones, [a, b] = entry.state.uLamps.value; left.position.x = entry.rest.left.x - k; right.position.x = entry.rest.right.x + k; a.fromArray(WARM).multiplyScalar(0.06 + 0.94 * on); b.fromArray(this.open > 0.1 ? GREEN : RED).multiplyScalar(0.3 + 0.7 * on); }
    if (desk) { const [a, b] = desk.state.uLamps.value; a.set(0.25, 0.9, 1.7).multiplyScalar(0.35 + 0.5 * on); b.fromArray(out > STEPS.stands ? RED : [0.12, 0.02, 0.02]); }
    // whoever speaks is followed by all of them
    const at = out < STEPS.goes ? 0 : Math.min(1, ((out - STEPS.goes) * PACE) / (LECTERN.z - BEHIND - ENTRY - 0.6)), blink = 0.55 + 0.45 * Math.sin(time * 5) * still;
    this.cameras.forEach((c, i) => { const { x, z, turn } = CAMERAS[i], to = Math.atan2(-x, LECTERN.z - BEHIND - z) - turn, idle = 0.12 * still * Math.sin(time * 0.23 + i * 2); c.bones.head.rotation.y = MathUtils.euclideanModulo((out > 0 ? to : to * 0.6 + idle) + Math.PI, Math.PI * 2) - Math.PI; const [a, b] = c.state.uLamps.value; a.fromArray(LAMP).multiplyScalar(out > 0 ? 1.25 : 0.8); b.fromArray(RED).multiplyScalar(out > 0 ? 1 : 0.25 * blink); });
    const glow = out > 0 ? 1 : 0.62; this.pool.power(0.34 * glow); const from = toHouse(this.seen.x, this.seen.z);
    // a lamp glares at whoever is before it, not at whoever stands behind
    this.bulbs.forEach((b, i) => { const { x, z, turn } = CAMERAS[i], a = from.x - x, c = from.z - z, far = Math.hypot(a, c) || 1; b.power(0.6 * glow * MathUtils.smoothstep((Math.sin(turn) * a + Math.cos(turn) * c) / far, 0.1, 0.8)); });
    this.shots.forEach((s, i) => { let k = 0; if (out > 0) FLASHES.forEach((t, n) => { if (n % this.shots.length === i || (n + 3) % this.shots.length === i) { const u = out - t; if (u >= 0 && u < 0.28) k = Math.max(k, 1 - u / 0.28); } }); s?.power(1.5 * k * k); });
    // they come out of the door, walk to the lectern and say it
    const { g } = says; g.there = out > 0.05 ? 1 : 0; if (out >= 0) { const z = ENTRY + 0.6 + at * (LECTERN.z - BEHIND - ENTRY - 0.6), p = toWorld(0, z); g.x = p.x; g.z = p.z; g.y = at < 0.45 ? door.position.y + 0.03 : this.floor(0, z); this.play(g, out < STEPS.goes ? 'idle' : at < 1 ? 'walk' : part === OUT ? 'talk' : seconds < 2.6 ? 'deny' : 'look', dt, at < 1 ? PACE : 0); }
    if (part < 0) this.sign.put(`#ffb45a|${tr('SITZUNG LÄUFT')}|${tr('Bitte nicht klopfen. Es geht um alles.')}`); else if (out > STEPS.stands && part === OUT) this.sign.put(`#7dffb0|${tr('EINIGUNG!')}|${tr('Man trifft sich wieder.')}`);
    else if (part >= AGAIN) this.sign.put(`#ffb45a|${tr('SITZUNG LÄUFT')}|${tr('Beginn: 20 Uhr. Ende: offen.')}`); else { const min = Math.floor((hourIn(part, seconds) * 60) / 10) * 10; this.sign.put(`#8fe6ff|${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}|${tr('Die Sitzung dauert an.')}`); } this.sign.power.value = 0.25 + 0.75 * on;
  }
  private play(g: RoofGuest, does: Clip, dt: number, pace = 0): void { const all = MOVES[CAST[g.avatar].sex], m = all[does]; if (does !== g.clip) { g.from = g.clip; g.fromAt = g.at; g.clip = does; g.at = 0; g.mix = 1; } g.at = (g.at + dt * (m.metres && pace ? (pace * m.seconds) / m.metres : 1)) % m.seconds; g.fromAt = (g.fromAt + dt) % all[g.from].seconds; g.mix = Math.max(0, g.mix - dt / 0.35); }

  private readonly eye = new Vector3(); private readonly to = new Vector3();
  /** A picture of the film: what they do at that second, and where the camera is. */
  film(part: number, seconds: number, lens: PerspectiveCamera): void {
    const { was } = this, first = was.part < 0, dt = first ? 0 : MathUtils.clamp(part === was.part ? seconds - was.seconds : seconds, 0, 0.1), out = part === OUT ? seconds : part > OUT ? 99 : -1; if (first) { this.way = 0; this.out = 0; } this.was = { part, seconds };
    for (const p of [this.entry, this.desk, ...this.cameras]) p?.far(false); this.seen.copy(lens.position); this.step(dt, part, seconds);
    this.press.forEach(({ g, shoots }, i) => this.play(g, out > 2.6 && out < 90 ? (shoots ? 'photo' : 'listen') : out > 90 ? (['scold', 'deny', 'laugh', 'text'] as const)[i % 4] : WAITS[(i + part) % WAITS.length], dt));
    // every light that goes out is heard, as far as they can be told apart
    if (part < OUT) { const hour = hourIn(part, seconds), dark = Array.from({ length: CELLS }, (_, i) => offAt(i)).filter((h) => h < hour).length; if (dark > this.out && this.time - this.heard > 0.1) { this.heard = this.time; audio.play(dark === CELLS - 1 ? 'noEnergy' : 'tick', { gain: dark === CELLS - 1 ? 0.5 : 0.4, rate: 0.8 + 0.4 * ((dark * 0.618) % 1) }); this.out = dark; } }
    const long = PARTS[part][0], goal = uStill.value ? CALM[part] : part + Math.min(1, seconds / long); this.way = uStill.value || first ? goal : this.way + (goal - this.way) * (1 - Math.exp(-dt * 1.6));
    const [x, y, z, a, b, c, fov, wide] = keyAt(this.way), { eye, to } = this, e = toWorld(x, z), t = toWorld(a, c), breath = uStill.value ? 0 : 0.02 * Math.sin(this.time * 1.1); eye.set(e.x, y + breath, e.z); to.set(t.x, b, t.z); lens.up.set(0, 1, 0); lens.position.copy(eye); lens.lookAt(to); lens.near = 0.15;
    lens.fov = MathUtils.clamp(2 * MathUtils.RAD2DEG * Math.atan(Math.tan(wide * MathUtils.DEG2RAD) / lens.aspect), fov, 78); lens.updateProjectionMatrix(); lens.updateMatrixWorld();
  }
  over(): void { this.was = { part: -1, seconds: 0 }; this.says.g.there = 0; }

  private dress(): void {
    this.asked = true; const { d, shared, place, door, floor } = this, gone = () => this.gone, lit = (p: Puppet, x: number, y: number, z: number, thick: number) => { p.state.uThick.value = thick; p.state.uMid.value.set(x, y, z); p.state.uStage.value = 0.35; };
    void (async () => {
      const [entry, desk, worn] = await Promise.all([puppet(d, shared, gone, 'entry', undefined, 4.6), puppet(d, shared, gone, 'rostrum'), skins(d, shared, gone, 'press')]); if (!entry || !desk || !worn || this.gone) return; const mid = new Vector3();
      place.updateMatrix(); lit(entry, ...mid.set(0, door.position.y + 1.6, ENTRY + 0.6).applyMatrix4(place.matrix).toArray(), 0.3); door.add(entry.root); this.entry = entry;
      desk.root.position.set(LECTERN.x, floor(LECTERN.x, LECTERN.z), LECTERN.z); lit(desk, ...mid.copy(desk.root.position).setY(desk.root.position.y + 1).applyMatrix4(place.matrix).toArray(), 0.2); place.add(desk.root); this.desk = desk;
      for (const { x, z, turn } of CAMERAS.slice(0, MANY[shared.q.id][1])) { const c = await puppet(d, shared, gone, 'press', worn, 2); if (!c) return; c.root.position.set(x, floor(x, z), z); c.root.rotation.y = turn; lit(c, ...mid.copy(c.root.position).setY(c.root.position.y + 1.2).applyMatrix4(place.matrix).toArray(), 0.25); place.add(c.root); this.cameras.push(c); }
      this.dressed = true;
    })().catch((e: unknown) => { this.dressed = true; console.warn('night', e); });
  }
  dispose(): void { this.gone = true; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}
