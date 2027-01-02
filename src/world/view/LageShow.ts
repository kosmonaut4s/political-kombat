import { Group, MathUtils, type Object3D, type PerspectiveCamera, RingGeometry, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { along, CALM, PARTS, wayOf } from '../cinema/lage';
import { type Key, keyAt } from '../cinema/night';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { type Bulletin, SIGNS } from '../guide/bulletin';
import { ANCHOR, airFor, blocks, DECK, HOME, isNear, type Pose, toWorld, WATCH } from '../guide/studio';
import { CAST, type Clip, MOVES } from '../people/cast';
import type { RoofGuest } from '../people/roofGuests';
import type { Extra } from '../WorldSession';
import { type Shared, uStill } from './city/shared';
import { DRY } from './city/SkyRain';
import { Kit, ramp, write } from './EggKit';
import { bandOf, FACES, Hologram, signsOf, wallOf } from './StudioLook';
import { type Puppet, puppet } from './TaleLook';
import { type Board, boardOf, neon } from './VoteLook';

/** Metres from which it is there, from which its files are fetched, beyond which it is gone, and from which on the plain models are enough. */
const FAR = 330, SEEN = 250, GONE = 400, PLAIN = 60;
/** Who says it: number in CAST on LOW and on all others; and seconds for which each picture stands on the wall while nobody watches. */
const WHO = { LOW: 1, MEDIUM: 9, HIGH: 9, ULTRA: 9 } as const, TURN = 8;
/** Light of its white lamps, of its blue ones, and of those of the camera. */
const WHITE = [2.5, 2.25, 1.85] as const, BLUE = [0.12, 1.05, 2.2] as const, RED = [2.8, 0.12, 0.1] as const;
/** Seconds in which it comes down to somebody, and in which it is gone again afterwards. */
const COMES = 2.8, LEAVES = 6;

/** The studio of the news: over Potsdamer Platz for whoever walks by, and once a day above the player, wherever that is. */
export class LageShow implements Extra {
  onCrowd: ((all: readonly RoofGuest[]) => void) | null = null;
  private stage: Stage | null = null; private watch: Watch | null = null; private walls: readonly Solid[] = []; private kept: readonly Solid[] | null = null;
  /** where the player is during a film, and whether it came to them */
  private eye = { x: 0, y: 0, z: 0, back: 3 }; private guest = false; private filmed = false; private left = -1;
  /** `told`: what there is to say today */
  constructor(private readonly world: Object3D, private readonly shared: Shared, private readonly ground: Ground, private readonly told: () => Bulletin) {}
  get stands(): readonly Solid[] | null { return this.kept; }
  solids(x: number, z: number): readonly Solid[] { return this.stage && Math.hypot(this.stage.pose.x - x, this.stage.pose.z - z) < 40 ? this.walls : this.watch && Math.hypot(WATCH.x - x, WATCH.z - z) < 20 ? this.kept ?? [] : []; }
  /** Somebody stands beside the camera that films it from below. */
  near(x: number, z: number): boolean { return !!this.stage?.dressed && !this.guest && isNear(x, z); }

  /** Makes it ready for somebody at this place. Gives back where it is from there, or null where it cannot hang anywhere or its files do not come. */
  async call(where: () => { x: number; y: number; z: number; heading: number }, wanted: () => boolean): Promise<{ x: number; y: number; z: number; yaw: number; up: number; off: number } | null> {
    const { ground } = this, find = () => airFor(where(), (a, b, c, r) => ground.clear(a, b, c, r) && !ground.leafy(a, b, c, r)), first = where();
    if (!this.near(first.x, first.z)) { const pose = find(); if (!pose) return null; this.set(pose, true); }
    for (const since = performance.now(); !this.stage?.dressed; await new Promise((ok) => setTimeout(ok, 120))) if (!wanted() || !this.stage || performance.now() - since > 20_000) { this.back(); return null; }
    // meanwhile they may have walked on
    const { x, y, z } = where(); if (this.guest && Math.hypot(x - first.x, z - first.z) > 0.1) { const pose = find(); if (!pose) { this.back(); return null; } this.set(pose, true); }
    if (!wanted()) { this.back(); return null; } const { pose } = this.stage;
    const dx = pose.x - x, dz = pose.z - z, off = Math.hypot(dx, dz); this.eye = { x, y, z, back: MathUtils.clamp(ground.sweep(x, y + 1.6, z, -dx / off, 0, -dz / off, 3.4, 0.3) - 0.2, 0.7, 3.2) }; return { x, y, z, yaw: Math.atan2(-dx, -dz), up: pose.y - y, off };
  }
  /** The next picture of the film (cinema/lage.ts), with its camera, or null when that is over. */
  film(now: { part: number; seconds: number; lens: PerspectiveCamera } | null): void {
    if (now && !PARTS[now.part]) now = { ...now, part: now.part < 0 ? 0 : PARTS.length - 1, seconds: now.part < 0 ? 0 : 99 };
    if (now) { if (!this.filmed) this.stage?.begin(wayOf(this.stage.pose, this.eye, this.eye.back), this.guest); this.filmed = true; this.stage?.film(now.part, now.seconds, now.lens, this.told()); return; }
    this.filmed = false; this.stage?.over(); if (this.guest) this.left = 0;
  }
  private back(): void { if (this.guest) { this.drop(); this.guest = false; } }
  private set(pose: Pose, guest: boolean): void { this.guest = guest; this.left = -1; this.stage ??= new Stage(this.world, this.shared); this.stage.move(pose, guest); this.walls = guest ? [] : blocks(pose); this.onCrowd?.(this.stage.guests); }

  update(dt: number, x: number, z: number): void {
    const { ground } = this, away = Math.hypot(WATCH.x - x, WATCH.z - z), there = ground.deep ? null : ground.top(WATCH.x, WATCH.z);
    if (this.watch && away > GONE) { this.watch.dispose(); this.watch = null; this.kept = null; } if (!this.watch && away < SEEN && there !== null) { this.watch = new Watch(this.world, this.shared, there); this.kept = [{ ring: [-1, 0, 1, 2].flatMap((i) => [WATCH.x - 1.5 + 0.7 * Math.cos((i * Math.PI) / 2), WATCH.z - 0.5 + 0.7 * Math.sin((i * Math.PI) / 2)]), base: there - 0.5, top: there + 1.7, thin: true }]; }
    this.watch?.update(dt, away, this.told());
    if (this.filmed) return;
    if (this.guest) {
      // it goes back to where it came from, up and away
      if (this.left >= 0 && this.stage) { this.left += dt; this.stage.lift = 1.4 * this.left ** 2.2; if (this.left > LEAVES || uStill.value) this.back(); } this.stage?.update(dt, 30, this.told()); return;
    }
    if (this.stage && away > GONE) this.drop(); if (!this.stage) { const y = away < FAR && !ground.deep ? ground.top(HOME.x, HOME.z) : null; if (y === null) return; this.set({ ...HOME, y: y + HOME.y }, false); }
    this.stage!.update(dt, Math.hypot(this.stage!.pose.x - x, this.stage!.pose.z - z), this.told());
  }
  private drop(): void { this.stage?.dispose(); this.stage = null; this.walls = []; this.onCrowd?.([]); DRY.value.makeTranslation(0, 1e6, 0); }
  dispose(): void { this.drop(); this.watch?.dispose(); this.watch = null; }
}

/** What is down there: a camera that looks up, and a sign. */
class Watch {
  private readonly kit: Kit; private readonly sign: Board; private camera: Puppet | null = null; private gone = false; private time = 0; private readonly lamp;
  constructor(world: Object3D, shared: Shared, y: number) {
    const kit = (this.kit = new Kit(shared.q.id !== 'LOW')), { group } = kit; group.position.set(WATCH.x, y, WATCH.z); group.rotation.y = Math.atan2(HOME.x - WATCH.x, HOME.z - WATCH.z); world.add(group);
    // the sign stands beside the camera, so that it covers nothing of what there is to see
    this.sign = boardOf(kit.d, kit.time, 2.5, 0.72, 768, (c, w, h, state) => { const [head, line] = state.split('|'); neon(c, head, w / 2, h * 0.36, h * 0.52, w * 0.94, '#5fd0ff', 900); write(c, line, w / 2, h * 0.8, h * 0.26, w * 0.94, '#eaf6ff', 700); }, 300); this.sign.mesh.visible = true; this.sign.power.value = 0.85; this.sign.mesh.position.set(-2.15, 2.35, 0.9); this.sign.mesh.rotation.y = Math.PI; group.add(this.sign.mesh);
    for (const r of [0.92, 1.18]) { const ring = kit.clear(new RingGeometry(r, r + 0.045, 64).rotateX(-Math.PI / 2), '#3fb8ff', r < 1 ? 0.9 : 0.4); ring.position.set(0, 0.035, 0); }
    this.lamp = kit.glare('#3f9dff', 3.6, 0, 0.03, 0); this.lamp.at.rotation.x = -Math.PI / 2;
    void puppet(kit.d, shared, () => this.gone, 'press', undefined, 2).then((p) => { if (!p) return; const c = Math.cos(group.rotation.y), s = Math.sin(group.rotation.y); p.root.position.set(1.45, 0, 0.35); p.state.uThick.value = 0.25; p.state.uMid.value.set(WATCH.x + 1.45 * c + 0.35 * s, y + 1.2, WATCH.z - 1.45 * s + 0.35 * c); p.state.uStage.value = 0.3; p.state.uLamps.value[0].fromArray(WHITE).multiplyScalar(0.5); p.bones.head.rotation.x = -0.2; group.add(p.root); this.camera = p; }, (e: unknown) => console.warn('lage', e));
  }
  update(dt: number, away: number, b: Bulletin): void { this.time += dt; this.kit.time.value = this.time; this.camera?.far(away > 26); this.camera?.state.uLamps.value[1].fromArray(RED).multiplyScalar(0.35 + 0.65 * (uStill.value ? 1 : Math.abs(Math.sin(this.time * 1.6)))); this.lamp.power(0.34); this.sign.put(`${tr(SIGNS.show)}|${tr(b.top.head).split('|').join(' ')}`); }
  dispose(): void { this.gone = true; this.kit.dispose(); }
}

class Stage {
  readonly guests: readonly RoofGuest[]; dressed = false; pose: Pose = HOME; /** metres above its place */ lift = 0;
  private readonly d = new Disposer(); private readonly kit: Kit; private readonly root = new Group(); private readonly inside = new Group(); private readonly wall; private readonly band; private readonly holo: Hologram; private readonly fans; private readonly spots;
  private readonly shine: [number, number, number] = [1, 0.95, 0.9]; private readonly parts: Puppet[] = []; private time = 0; private asked = false; private gone = false; private way: readonly Key[] = []; private p = 0; private was = { part: -1, seconds: 0 }; private comes = false;

  constructor(world: Object3D, private readonly shared: Shared) {
    const { d, root, inside } = this, low = shared.q.id === 'LOW', kit = (this.kit = new Kit(!low)), { time } = kit; root.userData.layer = true; root.add(kit.group, inside); world.add(root);
    this.wall = wallOf(d, time, low || shared.q.id === 'MEDIUM'); this.band = bandOf(d, time); this.holo = new Hologram(d, time, () => this.gone); inside.add(...this.wall.meshes, ...signsOf(d, time), this.holo.group); root.add(this.band.mesh); inside.visible = this.band.mesh.visible = false;
    this.fans = [45, 135, 225, 315].map((a) => { const r = (a * Math.PI) / 180; return kit.halo('#2fa8ff', 3.4, DECK.a * 0.76 * Math.sin(r), DECK.keel - 0.1, DECK.b * 0.76 * Math.cos(r)); });
    this.spots = [[-0.6, 2.15], [0.6, 2.15], [-1.75, 1.75], [1.75, 1.75]].map(([x, z]) => kit.halo('#ffe9c8', 0.75, x, DECK.top - 0.74, z - 0.14));
    const avatar = WHO[shared.q.id], { shine } = this; this.guests = [{ shine, avatar, own: 0.01, x: 0, y: 0, z: 0, px: 0, pz: 0, heading: 0, clips: ['talk'], off: 0, clip: 'talk', at: 0, from: 'talk', fromAt: 0, mix: 0, umbrella: false, there: 0, tilt: 0, speed: 0, guest: -1, guise: -1 }];
  }
  /** `hides`: until the film begins */
  move(pose: Pose, hides: boolean): void { this.pose = pose; this.lift = 0; this.root.visible = !hides; this.place(); if (!this.asked) this.dress(); }
  private place(): void {
    const { root, pose, lift, guests: [g] } = this, at = toWorld(pose, ANCHOR.x, ANCHOR.z), y = pose.y + lift; root.position.set(pose.x, y, pose.z); root.rotation.y = pose.turn; root.updateMatrix(); DRY.value.copy(root.matrix).invert(); Object.assign(g, { x: at.x, y: y + 0.004, z: at.z, px: at.x, pz: at.z, heading: pose.turn });
  }
  /** `away`: metres to the player; while nobody watches the wall shows one picture after the other. */
  update(dt: number, away: number, b: Bulletin): void { for (const p of this.parts) p.far(away > PLAIN); const face = FACES[Math.floor(this.time / TURN) % FACES.length]; this.wall.show(face, b); this.holo.show(b.top.prop); this.step(dt, b, 'talk'); }
  private step(dt: number, b: Bulletin, does: Clip): void {
    const { kit, wall, band, holo, fans, spots, guests: [g], shine } = this, still = uStill.value; this.time += dt; kit.time.value = this.time; if (!still) this.place();
    const hover = still ? 0 : 0.05 * Math.sin(this.time * 0.7); this.root.position.y += hover; g.y += hover; wall.update(dt); holo.update(dt); g.there = this.dressed && this.root.visible ? 1 : 0;
    band.put([tr(SIGNS.show), ...tr(b.top.head).split('|').slice(0, 1).map((w) => `${w} ${tr(b.top.head).split('|')[1] ?? ''}`), ...b.numbers.map(({ label, n }) => `${tr(label)}: ${n}`), tr(SIGNS.tomorrow)].map((s) => s.toUpperCase()).join('  +++  ') + '  +++');
    for (const [i, h] of fans.entries()) h.power(0.42 + (still ? 0 : 0.06 * Math.sin(this.time * 2.3 + i * 1.7))); for (const h of spots) h.power(0.16);
    // the wall behind them colours their edge a little
    shine[0] = 0.92 + wall.mood.r * 0.1; shine[1] = 0.88 + wall.mood.g * 0.08; shine[2] = 0.84 + wall.mood.b * 0.1;
    const all = MOVES[CAST[g.avatar].sex]; if (does !== g.clip) { g.from = g.clip; g.fromAt = g.at; g.clip = does; g.at = 0; g.mix = 1; } g.at = (g.at + dt) % all[does].seconds; g.fromAt = (g.fromAt + dt) % all[g.from].seconds; g.mix = Math.max(0, g.mix - dt / 0.35);
  }

  /** `way`: that of the camera through the whole film; `comes`: it is still on its way down when that begins */
  begin(way: readonly Key[], comes: boolean): void { this.root.visible = true; this.way = way; this.comes = comes; this.was = { part: -1, seconds: 0 }; this.holo.show(null); for (const p of this.parts) p.far(false); }
  private readonly to = new Vector3();
  /** A picture of the film: what is shown and said at that second, and where the camera is. */
  film(part: number, seconds: number, lens: PerspectiveCamera, b: Bulletin): void {
    const { was, to } = this, first = was.part < 0, dt = first ? 0 : MathUtils.clamp(part === was.part ? seconds - was.seconds : seconds, 0, 0.1), still = uStill.value; this.was = { part, seconds };
    this.lift = this.comes && !still && part === 0 ? 26 * (1 - ramp(seconds, 0, COMES)) ** 2 : 0; if (this.comes) this.place();
    this.wall.show(FACES[part], b, part === 2 && !still ? Math.min(1, seconds / 3) : 1); if (part > 0) this.holo.show(b.top.prop); this.step(dt, b, part === 3 && seconds > PARTS[3] - 1.6 ? 'wave' : 'talk');
    const goal = still ? CALM[part] : along(part, seconds); this.p = still || first ? goal : this.p + (goal - this.p) * (1 - Math.exp(-dt * 2.4));
    const [x, y, z, a, h, c, fov, wide] = keyAt(this.p, this.way), breath = still ? 0 : 0.012 * Math.sin(this.time * 1.1); to.set(a, h, c); lens.up.set(0, 1, 0); lens.position.set(x, y + breath, z); lens.lookAt(to); lens.near = 0.15;
    lens.fov = MathUtils.clamp(2 * MathUtils.RAD2DEG * Math.atan(Math.tan(wide * MathUtils.DEG2RAD) / lens.aspect), fov, 94); lens.updateProjectionMatrix(); lens.updateMatrixWorld();
  }
  over(): void { this.was = { part: -1, seconds: 0 }; }

  private dress(): void {
    this.asked = true; const { d, shared, inside, band, pose } = this, gone = () => this.gone;
    void Promise.all(['studio', 'newsdesk'].map((n) => puppet(d, shared, gone, n, undefined, 9))).then((all) => {
      if (this.gone) return; for (const p of all) { if (!p) return; const { state } = p; /* nobody runs into it: it never dissolves */ state.uThick.value = -1e4; state.uMid.value.set(pose.x, pose.y, pose.z); state.uStage.value = 0.08; state.uFire.value.set(0.66, 0.6, 0.5); state.uLamps.value[0].fromArray(WHITE); state.uLamps.value[1].fromArray(BLUE); inside.add(p.root); this.parts.push(p); }
      inside.visible = band.mesh.visible = true; this.dressed = true;
    }).catch((e: unknown) => console.warn('studio', e));
  }
  dispose(): void { this.gone = true; this.kit.dispose(); this.d.dispose(); this.root.removeFromParent(); }
}
