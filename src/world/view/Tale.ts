import { AdditiveBlending, AlwaysDepth, BufferAttribute, BufferGeometry, type Camera, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, LessEqualDepth, MathUtils, Mesh, type Object3D, PlaneGeometry, RingGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { audio } from '@/game/audio/AudioManager';
import type { SfxId } from '@/game/audio/sfx';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { beside, CABINET, Chase, CLUES, Counters, CRIES, deskAt, goalOfTale, LAST, LIGHT, type Line, LUNCH, NEAR, OFFICE, PACE, SHOCK, STAMPS, START, SWITCH, TRACK, Trail, type Who } from '../guide/tale';
import type { Extra } from '../WorldSession';
import { SPARED } from './city/CodeTrail';
import { life, VEIL } from './city/LifeField';
import { type Shared, uStill } from './city/shared';
import { clearOf, glide, type Part } from './clearOf';
import { Kit, ramp, type Screen } from './EggKit';
import { type Puppet, puppet, read, type Skins, skins } from './TaleLook';
import { ClerkRig, FuseRig, LanternRig, POSE, type Pose } from './TalePose';
import { cabinet, clue, desk, lever, type Moves } from './TaleShapes';

/** Metres up to which a figure is there at all, from which on the plain one is enough (of a thing on a weak machine much earlier), and up to which the things of a chapter stand. */
const SEEN = 170, PLAIN = 26, WEAK = 9, STANDS = 150, HEARD = 40, /** and to the camera, from where on words do not get any larger */ READS = 4;
/** The thing that stands at the place of every chapter, out of its own file. */
const THINGS = [null, 'cabinet', 'cabinet', 'counter', 'lever', 'lever'] as const;
/** Metres of the sheet on which their words are written. */
const WORDS = { x: 2.7, y: 0.92 };
/** How high their eyes are. */
const EYE: Readonly<Record<Who, number>> = { lantern: 1.36, fuse: 0.95 };
/** How wide the trail of light leaves them out: the hand of the fuse gets as far as 0.714 when she waves. */
export const WIDE = 0.75;
/** The lantern follows beside the player: metres it may stay behind, from which on it comes another way, and between two places it goes to. */
const mid = new Vector3(), away = new Vector3(), BEHIND = 0.3, LOST = 22, STEP = 0.4;
/** How many footprints are drawn, and how many of them lie behind the player. */
const PRINTS = 110, PAST = 30;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), { clamp, damp } = MathUtils;

interface Actor { who: Who; group: Group; kit: Kit; d: Disposer; fig: Puppet | null; /** what moves it */ rig: LanternRig | FuseRig | null; asked: boolean; /** half steps it has made */ step: number; /** seconds that its mouth still moves for what is read on a card */ reads: number; x: number; y: number; z: number; pose: Pose; words: Screen; /** seconds that they are still there, and how many it were */ says: number; since: number; /** how large its words are for somebody who is not right before them */ size: number; halo: ReturnType<Kit['halo']>; shade: Group }

export interface TaleHost {
  /** the player: `foot` while they walk on their own feet */
  me(): { x: number; y: number; z: number; heading: number; foot: boolean };
  /** something lies over the world: a card, a film, a fight */
  held(): boolean;
  /** she has struck, and the player is thrown that way */
  throws(dx: number, dz: number): void;
  /** people get out of the way */
  clear(x: number, z: number, r: number): void;
  note(text: string): void;
  /** the eye of the player, and what lies over their picture: signs, and the map */
  lens: Camera; covers(): readonly Part[];
}
/** What can be done where the player stands. */
export interface TaleUse { id: 'start' | 'talk' | 'cabinet' | 'switch' | (typeof CLUES)[number]['id']; title: string }

/** The story of the light as it is seen in the city: two figures that walk and talk, the footprints that only the lantern shows, and what stands at the places of the chapters. Only this player sees any of it. */
export class Tale implements Extra {
  readonly group = new Group();
  readonly trail = new Trail(); chase: Chase | null = null; counters: Counters | null = null;
  /** the lantern goes along; after the end only when it is asked to */ along = true;
  /** she is caught, or the last stamp is there: what comes next is up to the screen */
  onWon: (() => void) | null = null;
  private readonly lantern: Actor; private readonly fuse: Actor; private readonly fine: boolean;
  private readonly crumbs: { x: number; y: number; z: number }[] = []; /** where the player was when the last of them was left */ private trod = { x: 1e9, y: 0, z: 0 }; /** and in the last picture, and how fast they are */ private was = { x: 0, z: 0, speed: 0 }; /** the lever has been pulled, and they still talk about it */ private lit = false; private prints: Prints | null = null; private pool: Pool;
  private readonly set = new Map<string, { kit: Kit; /** null while it is on its way */ moves: Moves | null; x: number; y: number; z: number; r: number }>();
  private readonly shock: { kit: Kit; edge: Mesh; fill: Mesh; bolts: Mesh; wave: Mesh; t: number };
  private time = 0; private told = 0; private spread = 0; private over = 0; private readonly loud: { at: number; id: SfxId; rate: number; gain: number }[] = [];
  /** which film has the stage, and its seconds */ private film: { name: 'meet' | 'burst' | 'light'; t: number } | null = null;

  constructor(world: Object3D, private readonly shared: Shared, private readonly ground: Ground, /** chapters that are done */ private n: number, private readonly host: TaleHost) {
    this.fine = shared.q.id !== 'LOW'; this.group.userData.layer = true; world.add(this.group); this.lantern = this.actor('lantern'); this.fuse = this.actor('fuse'); this.pool = new Pool(this.group);
    const kit = new Kit(this.fine), flat = (g: BufferGeometry) => g.rotateX(-Math.PI / 2); this.group.add(kit.group);
    this.shock = { kit, edge: kit.clear(flat(new RingGeometry(SHOCK - 0.16, SHOCK, 72)), '#7fe6ff', 1.5), fill: kit.clear(flat(new RingGeometry(0.4, SHOCK, 72, 1)), '#3aa9ff', 0.16), wave: kit.clear(flat(new RingGeometry(0.86, 1, 72)), '#c9f4ff', 2.6), bolts: kit.clear(bolts(this.fine ? 16 : 9), '#bdf0ff', 3.4), t: 9 }; kit.group.visible = false;
    // to put a figure together holds the picture: everybody the story still needs is there before the player walks off, only the sheets wait until somebody is near
    for (const [who, till] of [['lantern', LAST], ['fuse', LAST - 1], ['clerk', 3]] as const) if (n <= till) this.bring(read(who));
    this.along = n < LAST; this.go(n);
  }
  private actor(who: Who): Actor {
    const kit = new Kit(this.fine), group = new Group(), shade = new Group(); kit.shade(who === 'fuse' ? 1.5 : 1.1, who === 'fuse' ? 1.3 : 1.1); shade.add(...kit.group.children); kit.group.add(shade); group.add(kit.group); group.visible = false; group.userData.layer = true; this.group.add(group);
    const ink = { wide: 1, high: 1 }, aside = new Vector2(), late = new Vector2(), words = kit.screen(WORDS.x, WORDS.y, 768, (c, w, h, state) => { const { wide, high } = bubble(c, w, h, state); ink.wide = wide / w; ink.high = high / h; }, '', { bright: 0.92 }), { mesh } = words; mesh.renderOrder = 5; mesh.visible = false; let was = 0;
    // it always faces whoever looks; and of somebody right before the camera the words would cover the whole picture
    mesh.onBeforeRender = (_, __, camera) => { mesh.quaternion.copy(kit.group.quaternion).invert().multiply(camera.quaternion); mesh.scale.setScalar(a.size * Math.min(1, mid.setFromMatrixPosition(mesh.matrixWorld).distanceTo(camera.position) / READS)); mesh.updateMatrixWorld();
      // what somebody says at the edge of the picture steps out from behind the signs there, but not before their own face; `aside` is how far it has to, `late` what it still lacks
      if (camera !== this.host.lens) return; const { elements: e } = mesh.matrixWorld, { elements: p } = camera.projectionMatrix, deep = -mid.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z, x = 0.5 + (mid.x * p[0]) / deep / 2, y = 0.5 - (mid.y * p[5]) / deep / 2, half = (mesh.scale.x * WORDS.x * ink.wide * p[0]) / deep / 4, high = (mesh.scale.y * WORDS.y * p[5]) / deep / 2;
      const in_ = deep > 0.3 && x > 0 && x < 1 && y > -high && y < 1, to = in_ ? clearOf({ left: x - half, right: x + half, top: y + high * (0.5 - ink.high), bottom: y + high / 2 }, [...this.host.covers(), { left: x - (0.45 * p[0]) / deep / 2, right: x + (0.45 * p[0]) / deep / 2, top: y + high / 2, bottom: y + high / 2 + (0.9 * p[5]) / deep / 2 }], p[5] / p[0], aside) : { x: 0, y: 0 }, now = performance.now(); if (a.says > a.since - 0.1) late.set(0, 0); else glide(late, aside, to, Math.min(0.1, (now - was) / 1000)); was = now; aside.copy(to);
      const right = ((aside.x + late.x) * 2 * deep) / p[0], up = (-(aside.y + late.y) * 2 * deep) / p[5], { elements: c } = camera.matrixWorld; for (let i = 0; i < 3; i++) e[12 + i] += c[i] * right + c[4 + i] * up;
      /* there it could stand in the ground or in somebody */ mesh.material.depthFunc = aside.lengthSq() + late.lengthSq() > 1e-5 ? AlwaysDepth : LessEqualDepth;
    };
    const halo = kit.halo(who === 'lantern' ? '#ffb35a' : '#ff7a3c', who === 'lantern' ? 3.6 : 2.6, 0, who === 'lantern' ? 1.4 : 0.7, 0), a: Actor = { who, group, kit, d: new Disposer(), fig: null, rig: null, asked: false, step: 0, reads: 0, x: 0, y: 0, z: 0, pose: { ...POSE }, words, says: 0, since: 0, size: 1, halo, shade };
    // it shines from behind them, or it would lie over them like a mist; and right before the camera it would do so over the whole picture
    halo.at.onBeforeRender = (_, __, lens) => { mid.setFromMatrixPosition(kit.group.matrixWorld).y += halo.at.position.y; halo.at.material.opacity = this.film ? 1 : MathUtils.smoothstep(lens.position.distanceTo(mid), 1.6, 5.5); halo.at.matrixWorld.setPosition(mid.addScaledVector(away.copy(mid).sub(lens.position).normalize(), 0.45)); };
    return a;
  }

  get chapter(): number { return this.n; }
  /** It stands where it has always stood. */
  private get home(): boolean { return this.n === 0 || (this.n === LAST && !this.along); }
  /** After the end: it comes along, or goes home. */
  walk(on: boolean): void { const { lantern: l } = this; if (this.along === on) return; this.ring('heal', l.x, l.z, on ? 1.4 : 0.9, 0.35); this.along = on; this.crumbs.length = 0; if (this.home) this.put(l, START.x, START.z, START.yaw); }
  /** Another chapter begins. */
  go(n: number): void {
    this.n = n; const thing = THINGS[n]; if (thing) this.bring(read(thing)); /* now, and not when somebody runs towards it */ this.over = 0; this.lit = false; this.chase = null; SPARED.clerk.w = -1; this.counters = n === 3 ? new Counters() : null; if (n === 1) this.trail.seen = 0; if (n !== 1) { this.prints?.dispose(); this.prints = null; }
    for (const [id, s] of this.set) if (!this.wanted().some((w) => w.id === id)) { s.kit.dispose(); this.set.delete(id); }
    if (n !== 3) { this.office?.d.dispose(); this.office = null; } if (this.home) this.put(this.lantern, START.x, START.z, START.yaw);
  }
  /** Where the player is wanted. */
  get goal(): { x: number; z: number } | null { const c = this.chase; return c && this.n === 2 ? c.at : goalOfTale(this.n, this.trail); }
  /** Something to count in this chapter. */
  get count(): { done: number; all: number } | null { return this.n === 1 ? { done: Math.round(this.trail.seen), all: Math.round(TRACK.long) } : this.n === 2 ? { done: this.chase?.hits ?? 0, all: CRIES.length } : this.n === 3 ? { done: this.counters?.stamps ?? 0, all: STAMPS.length } : null; }
  say(who: Who, text: string, seconds = 3.4): void { const a = this[who]; a.words.put(tr(text)); a.says = a.since = seconds; }
  /** One of the two says this line on a card right now, or nobody does. */
  reads(line: Line | null): void { for (const a of [this.lantern, this.fuse]) a.reads = a.who === line?.who ? 0.4 + tr(line.text).length * 0.052 : 0; }
  private put(a: Actor, x: number, z: number, yaw: number, y = this.ground.height(x, z)): void { a.x = x; a.z = z; if (y !== null) a.y = y; a.pose.yaw = yaw; }
  /** Heard the less the further away it is. */
  private ring(id: SfxId, x: number, z: number, rate = 1, gain = 1, wait = 0): void { const me = this.host.me(), k = Math.max(0, 1 - Math.hypot(me.x - x, me.z - z) / HEARD) ** 1.4 * gain; if (k > 0.02) this.loud.push({ at: performance.now() + wait * 1000, id, rate, gain: k }); }

  near(x: number, y: number, z: number): TaleUse | null {
    const far = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z), { lantern: l } = this;
    if (this.home) return l.fig && far(l) < NEAR.lantern ? { id: this.n ? 'talk' : 'start', title: 'Mit der Laterne reden' } : null;
    if (this.n === 1) { if (far(CABINET) < NEAR.cabinet) return { id: 'cabinet', title: 'Den Kasten öffnen' }; const c = CLUES.find((e) => far(TRACK.at(e.far)) < NEAR.clue); if (c) return { id: c.id, title: c.act }; }
    if (this.n === 4 && far(SWITCH) < NEAR.switch && Math.abs(y - SWITCH.y) < 1.5) return { id: 'switch', title: 'Hauptschalter umlegen' };
    return null;
  }
  /** The main fuse is so near that a key pressed now is meant for her and nobody else. */
  get hunting(): boolean { const me = this.host.me(); return this.n === 2 && !!this.chase && Math.hypot(this.chase.at.x - me.x, this.chase.at.z - me.z) < 20; }
  /** Somebody has turned round to the lantern that walks behind them. */
  get chats(): boolean { const me = this.host.me(), { lantern: l } = this, dx = l.x - me.x, dz = l.z - me.z; return this.n > 0 && !this.hunting && this.along && me.foot && l.group.visible && Math.hypot(dx, dz) < NEAR.lantern && Math.abs(wrap(Math.atan2(dx, dz) - me.heading)) < 0.7; }

  update(dt: number, x: number, z: number): void {
    if (this.loud.length) { const t = performance.now(); for (const l of this.loud.filter((e) => e.at <= t)) { audio.play(l.id, { rate: l.rate, gain: l.gain }); this.loud.splice(this.loud.indexOf(l), 1); } }
    this.time += dt; const me = this.host.me(), held = this.host.held();
    this.places(x, z); this.follow(dt, me); if (!held) this.play(dt, me); else if (this.n === 2 && this.chase?.mood === 'caught') this.play(dt, me);
    this.fuses(dt, me); this.footprints(dt, x, z); this.pictures(dt, me);
  }

  /** What stands at the places of this chapter. */
  private wanted(): { id: string; x: number; z: number; yaw: number; y?: number; make(k: Kit): Moves | Promise<Moves | null>; r: number }[] {
    const box = { id: 'cabinet', ...CABINET, make: (k: Kit) => this.thing(k, 'cabinet', (fig) => cabinet(k, fig, this.shared)), r: 0.95 };
    if (this.n === 1) return [...CLUES.map((c, i) => ({ id: c.id, ...TRACK.at(c.far), make: (k: Kit) => clue(k, i), r: 0 })), box];
    if (this.n === 2) return [box];
    if (this.n === 3) return Array.from({ length: OFFICE.desks }, (_, i) => ({ id: `desk-${i}`, ...deskAt(i), make: (k: Kit) => { const { seats, worn } = this.staff(); return this.thing(k, 'counter', (fig) => desk(k, fig, this.shared, i, seats[i]), worn); }, r: 1 }));
    if (this.n >= 4) return [{ id: 'switch', x: SWITCH.x, z: SWITCH.z, yaw: SWITCH.yaw, y: SWITCH.y, make: (k) => this.thing(k, 'lever', (fig) => lever(k, fig, this.shared)), r: 0.7 }];
    return [];
  }
  /** One of them, from its file. Nobody dissolves it by standing close, and in a film a lamp beside the camera shines on it too. */
  private async thing(k: Kit, name: string, as: (fig: Puppet) => Moves, worn?: Promise<Skins | null>): Promise<Moves | null> {
    const fig = await puppet(k.d, this.shared, () => this.gone || ![...this.set.values()].some((s) => s.kit === k), name, (await worn) ?? undefined, 2.6); if (!fig) return null;
    const moves = as(fig), { state } = fig; state.uThick.value = -1e3; k.group.add(fig.root); return (o) => { fig.far(o.near > (this.fine ? PLAIN : WEAK)); state.uStage.value = this.film ? 0.6 : 0; moves(o); };
  }
  /** Somebody behind every counter: all of them share one sheet, as the counters do, and each has bones of his own. */
  private office: { d: Disposer; worn: Promise<Skins | null>; seats: { rig: ClerkRig | null }[] } | null = null;
  private staff(): NonNullable<Tale['office']> {
    if (this.office) return this.office; const d = new Disposer(), gone = (): boolean => this.office !== o, o: NonNullable<Tale['office']> = (this.office = { d, worn: skins(d, this.shared, () => this.office?.d !== d, 'counter'), seats: Array.from({ length: OFFICE.desks }, (): { rig: ClerkRig | null } => ({ rig: null })) });
    this.bring(skins(o.d, this.shared, gone, 'clerk').then((worn) => worn && Promise.all(o.seats.map(async (seat) => { const fig = await puppet(o.d, this.shared, gone, 'clerk', worn); if (fig) seat.rig = new ClerkRig(fig); }))));
    return o;
  }
  private places(x: number, z: number): void {
    for (const w of this.wanted()) {
      const far = Math.hypot(w.x - x, w.z - z), had = this.set.get(w.id); if (had) { if (far > STANDS + 30) { had.kit.dispose(); this.set.delete(w.id); } continue; }
      if (far > STANDS) continue; const y = w.y ?? this.ground.height(w.x, w.z); if (y === null) continue;
      const kit = new Kit(this.fine), s = { kit, moves: null as Moves | null, x: w.x, y, z: w.z, r: w.r }; kit.group.position.set(w.x, y, w.z); kit.group.rotation.y = w.yaw; kit.group.visible = false; this.group.add(kit.group); this.set.set(w.id, s);
      this.bring(Promise.resolve(w.make(kit)).then((moves) => { s.moves = moves; kit.group.visible = !!moves; }), () => { setTimeout(() => { if (this.set.get(w.id) === s) { kit.dispose(); this.set.delete(w.id); } }, 5000); });
    }
    for (const [id, s] of this.set) {
      s.kit.time.value = this.time; const k = id.startsWith('desk-') ? +id.slice(5) : -1, c = this.counters; if (k >= 0 && c?.open === k) SPARED.clerk.set(s.x, s.y + 1, s.z, WIDE); // the others have closed
      s.moves?.({ time: this.time, open: k >= 0 ? (c?.open === k ? 1 : 0) : id === 'cabinet' ? (this.film?.name === 'burst' ? ramp(this.film.t, BURST, BURST + 0.12) : this.n > 1 ? 1 : 0) : id === 'switch' ? (this.film?.name === 'light' ? ramp(this.film.t, LEVER, LEVER + 0.35) : this.n > 4 || this.lit ? 1 : 0) : 0, left: k >= 0 && c?.open === k ? 1 - c.t / c.stays : 0, near: Math.hypot(s.x - x, s.z - z), nth: c?.stamps ?? 0, side: wrap(Math.atan2(x - s.x, z - s.z) - s.kit.group.rotation.y) });
    }
  }

  /** The lantern walks where there was room beside the player, so it never runs into anything. */
  private follow(dt: number, me: ReturnType<TaleHost['me']>): void {
    const { lantern: l, crumbs, film } = this; if (film) return;
    // the ground at its place may come long after the lantern itself: until then it would stand in it up to its hips
    if (this.home) { l.y = this.ground.height(l.x, l.z) ?? l.y; return; }
    const on = this.along && me.foot && !(this.n === 2 && this.chase?.mood === 'caught' && this.over > 0.6 && Math.hypot(l.x - this.fuse.x, l.z - this.fuse.z) < 2.4), { trod } = this, side = () => { const at = beside(me, (...a) => this.ground.sweep(...a)), y = this.ground.height(at.x, at.z); Object.assign(trod, { x: me.x, y: me.y, z: me.z }); return { ...at, y: y !== null && Math.abs(y - me.y) < 0.8 ? y : me.y }; };
    if (!this.along || !me.foot) { crumbs.length = 0; l.pose.run = damp(l.pose.run, 0, 8, dt); l.group.userData.gone = true; return; }
    if (!crumbs.length || Math.hypot(trod.x - me.x, trod.z - me.z) > 6 || Math.abs(trod.y - me.y) > 5) {
      // it comes out of the dark beside whoever has just got out or come up
      const at = side(), back = l.group.userData.gone || !l.group.visible || Math.hypot(l.x - me.x, l.z - me.z) > LOST || Math.abs(l.y - me.y) > 3 /* the lift: it does not climb through the roof */; crumbs.length = 0; crumbs.push(at); if (back) { this.put(l, at.x, at.z, me.heading, at.y); l.pose.kick = 1; this.ring('heal', l.x, l.z, 1.4, 0.35); } l.group.userData.gone = false;
    } else if (Math.hypot(trod.x - me.x, trod.z - me.z) > STEP) crumbs.push(side());
    // it goes as fast as the player, and a little faster for the way that is left to where it wants to stand
    const { was } = this; was.speed = damp(was.speed, dt > 0 ? Math.min(9, Math.hypot(me.x - was.x, me.z - was.z) / dt) : 0, 12, dt); was.x = me.x; was.z = me.z;
    let left = 0; for (let i = crumbs.length - 1; i > 0; i--) left += Math.hypot(crumbs[i].x - crumbs[i - 1].x, crumbs[i].z - crumbs[i - 1].z); left += Math.hypot(crumbs[0].x - l.x, crumbs[0].z - l.z) + Math.hypot(me.x - trod.x, me.z - trod.z);
    const want = !on || left < BEHIND ? 0 : Math.min(10, was.speed + (left - BEHIND) * 3), pace = (l.group.userData.pace = damp((l.group.userData.pace as number) ?? 0, want, 9, dt)) as number; let go = pace * dt; const x0 = l.x, z0 = l.z;
    while (go > 0 && crumbs.length) { const c = crumbs[0], d = Math.hypot(c.x - l.x, c.z - l.z); if (d <= go && crumbs.length > 1) { l.x = c.x; l.z = c.z; l.y = c.y; go -= d; crumbs.shift(); continue; } if (d > 0.05) { const k = Math.min(1, go / d); l.x += (c.x - l.x) * k; l.z += (c.z - l.z) * k; l.y += (c.y - l.y) * k; } break; }
    const dx = l.x - x0, dz = l.z - z0, d = Math.hypot(dx, dz), { pose: p } = l; p.way += d; p.run = damp(p.run, clamp(pace / 2.2, 0, 1), 10, dt);
    const look = pace > 0.4 && d > 1e-4 ? Math.atan2(dx, dz) : Math.atan2(me.x - l.x, me.z - l.z); p.yaw += wrap(look - p.yaw) * (1 - Math.exp(-dt * (pace > 0.4 ? 9 : 4)));
  }

  private play(dt: number, me: ReturnType<TaleHost['me']>): void {
    const { lantern: l, fuse: f } = this;
    if (this.n === 0) { const d = Math.hypot(l.x - me.x, l.z - me.z); l.pose.wave = damp(l.pose.wave, d < 32 && d > 2.2 ? 1 : 0, 4, dt); if (d < 26 && this.time > this.told) { this.told = this.time + 9; this.say('lantern', 'Psst! Du da! Hast Du kurz Zeit?', 4); } }
    if (this.n === 1) {
      const was = this.trail.seen; if (me.foot) this.trail.update(me.x, me.z); const { seen } = this.trail;
      for (const c of CLUES) if (was < c.far - 14 && seen >= c.far - 14) this.say('lantern', 'Da hat sie etwas verloren!');
      if (was < 5 && seen >= 5) this.say('lantern', 'Siehst Du? Zwei Federn. Das ist sie.'); if (was < TRACK.long - 14 && seen >= TRACK.long - 14) this.say('lantern', 'Da drin rumpelt es!', 5);
    }
    if (this.n === 2) this.hunt(dt, me);
    if (this.n === 3 && this.counters) {
      const c = this.counters, was = c.open; if (Math.hypot(me.x - OFFICE.x, me.z - OFFICE.z) > OFFICE.r + 12) { if (c.open >= 0) { c.open = -1; c.t = -1.5; } return; }
      c.update(dt, me.foot ? me : null); if (c.open >= 0 && c.open !== was) { const at = deskAt(c.open); this.ring('uiConfirm', at.x, at.z, 1, 1); this.ring('tick', at.x, at.z, 2, 0.8, 0.12); }
      if (c.got) { const at = deskAt(was); this.ring('hitMetal', at.x, at.z, 0.55, 0.7); this.ring('land', at.x, at.z, 0.7, 1); this.ring('combo', at.x, at.z, 1, 0.5, 0.15); f.pose.kick = 1; f.pose.glad = 1; const text = STAMPS[c.stamps - 1]; this.host.note(`${tr('Stempel {n} von {all}.', { n: c.stamps, all: STAMPS.length })} ${tr(text)}`); if (c.stamps >= STAMPS.length) this.over = 0.01; else this.say('fuse', ['Einer!', 'Zwei!', 'Weiter, weiter!', 'Nur noch einer!'][c.stamps - 1], 2.4); }
      if (c.missed) { this.ring('noEnergy', deskAt(was).x, deskAt(was).z, 1, 0.7); this.host.note(LUNCH); }
      if (this.over) { this.over += dt; if (this.over > 2.6) { this.over = 0; this.counters = null; this.onWon?.(); } }
    }
    if (this.n === 4 && Math.hypot(SWITCH.x - me.x, SWITCH.z - me.z) < 9 && Math.abs(me.y - SWITCH.y) < 2 && this.time > this.told) { this.told = this.time + 12; this.say('fuse', 'Da ist er! Ich halte so lange die Luft an.', 4); }
  }

  /** The chase on the square. */
  private hunt(dt: number, me: ReturnType<TaleHost['me']>): void {
    const { fuse: f, shock: s } = this, c = (this.chase ??= new Chase(CABINET.x + 14, CABINET.z)), far = Math.hypot(c.at.x - me.x, c.at.z - me.z); if (far > 90) return;
    c.update(dt, me.foot && Math.abs(me.y - f.y) < 2.5 ? me : null); const at = c.at;
    if (c.bang) { s.t = 0; f.pose.kick = 1; this.ring('hitShock', at.x, at.z, 1, 1); this.ring('thunder', at.x, at.z, 1.6, 0.5); this.host.clear(at.x, at.z, SHOCK + 3); }
    if (c.struck) { const dx = me.x - at.x, dz = me.z - at.z, d = Math.hypot(dx, dz) || 1; this.host.throws(dx / d, dz / d); this.say('fuse', 'Finger weg! Ich stehe unter Strom!', 2.6); }
    if (c.touched) { f.pose.kick = 1; this.ring('hitMetal', at.x, at.z, 1.5, 0.6); this.ring('combo', at.x, at.z, 1.2, 0.6); this.say('fuse', CRIES[c.hits - 1], 3.6); if (c.mood === 'caught') this.over = 0.01; }
    if (c.mood === 'charge' && c.t < dt * 1.5) { this.ring('buff', at.x, at.z, 1.5, 0.7); if (far < SHOCK + 2) this.say('lantern', 'Weg da! Raus aus dem Kreis!', 2); }
    if (c.mood === 'worn' && c.t < dt * 1.5 && !c.hits) this.say('lantern', 'Jetzt! Sie ist leer!', 2.2);
    if (this.over) { this.over += dt; if (this.over > 3.4) { this.over = 0; this.onWon?.(); } }
    if ((this.spread -= dt) < 0) { this.spread = 0.4; if (c.speed > 1) this.host.clear(at.x + Math.sin(at.yaw) * 2, at.z + Math.cos(at.yaw) * 2, 2); }
  }

  /** Where she is, and how she holds herself. */
  private fuses(dt: number, me: ReturnType<TaleHost['me']>): void {
    const { fuse: f, chase: c, shock: s } = this, p = f.pose; if (this.film) return;
    if (c && this.n === 2) {
      const at = c.at; this.put(f, at.x, at.z, p.yaw + wrap((c.mood === 'caught' ? Math.atan2(me.x - at.x, me.z - at.z) : at.yaw) - p.yaw) * (1 - Math.exp(-dt * 10))); p.way += c.speed * dt; p.run = damp(p.run, clamp(c.speed / 3, 0, 1), 12, dt); p.charge = damp(p.charge, c.power, 16, dt); p.worn = damp(p.worn, c.mood === 'worn' ? 1 : 0, 6, dt); p.sits = damp(p.sits, c.mood === 'caught' && c.t > 0.5 ? 1 : 0, 6, dt); p.glad = 0;
    } else {
      const at = this.n === 3 ? { x: OFFICE.x, z: OFFICE.z, y: null } : this.n === 4 ? { x: SWITCH.x + Math.cos(SWITCH.yaw) * 1.7, z: SWITCH.z - Math.sin(SWITCH.yaw) * 1.7, y: SWITCH.y } : null; Object.assign(p, { charge: 0, worn: 0, sits: 0, run: damp(p.run, 0, 8, dt) });
      if (at) { this.put(f, at.x, at.z, p.yaw + wrap(Math.atan2(me.x - at.x, me.z - at.z) - p.yaw) * (1 - Math.exp(-dt * 4)), at.y ?? undefined); p.glad = damp(p.glad, p.kick > 0.05 || this.over ? 1 : 0, 6, dt); }
    }
    const show = s.t < 0.7 || p.charge > 0.02; s.kit.group.visible = show; if (!show) return;
    s.t += dt; s.kit.group.position.set(f.x, f.y + 0.09, f.z); const on = p.charge; s.edge.visible = s.fill.visible = on > 0.02; s.edge.scale.setScalar(1 + 0.012 * Math.sin(this.time * 30) * on); s.fill.scale.setScalar(Math.max(0.05, on)); (s.edge.material as { opacity?: number }).opacity = 1; s.fill.visible &&= Math.sin(this.time * (10 + 26 * on)) > -0.6;
    const u = s.t / 0.55; s.wave.visible = u < 1; s.wave.scale.setScalar(Math.max(0.01, SHOCK * 1.25 * (1 - (1 - Math.min(1, u)) ** 2.4))); s.bolts.visible = s.t < 0.3 && (uStill.value > 0 || Math.floor(s.t * 28) % 2 === 0); s.bolts.rotation.y = Math.floor(s.t * 28) * 1.3;
  }

  private footprints(dt: number, x: number, z: number): void {
    const { lantern: l } = this, on = this.n === 1 && !this.film; if (on && !this.prints && Math.hypot(START.x - x, START.z - z) < 900) this.prints = new Prints(this.group, this.ground);
    this.prints?.update(this.time, this.trail.seen, l, l.group.visible ? 1 : 0); this.pool.update(dt, this.ground, l, l.group.visible && l.pose.up < 1 ? (this.n === 1 ? 1 : 0.55) * (1 - 0.3 * l.pose.stiff) : 0);
  }

  private pictures(dt: number, me: { x: number; y: number; z: number }): void {
    if (this.n === 1 && Math.hypot(CABINET.x - me.x, CABINET.z - me.z) < SEEN) this.dress(this.fuse); // she has to be in the cabinet before it bursts
    for (const a of [this.lantern, this.fuse]) {
      const d = Math.hypot(a.x - me.x, a.z - me.z), is = a.who === 'lantern' ? this.home || !!this.film || (this.along && !a.group.userData.gone) : !!this.film || (this.n > 1 && this.n < LAST), there = is && d < SEEN;
      a.group.visible = there && (!this.film || a.group.userData.shown !== false); SPARED[a.who].set(a.x, a.y + a.pose.up, a.z, there ? WIDE : -1); if (!there) continue; if (!a.fig) { this.dress(a); continue; }
      a.says -= dt; a.pose.kick = Math.max(0, a.pose.kick - dt / 0.55); const { mesh } = a.words, talks = a.says > 0 && d < 40; mesh.visible = talks; if (talks) { const k = Math.min(1, a.says / 0.2) * clamp(0.55 + d * 0.07, 0.75, 1.9); a.size = k; mesh.position.y = (a.who === 'lantern' ? 2.05 : 1.45) + a.pose.up + 0.5 * k; }
      a.kit.group.position.set(a.x, a.y, a.z); a.kit.group.rotation.y = a.pose.yaw; a.shade.scale.setScalar(1 / (1 + a.pose.up)); a.kit.time.value = this.time;
      // it looks at whoever talks: at the other one, or at the player
      const { fig: { root, state }, rig } = a, other = a === this.lantern ? this.fuse : this.lantern, to = other.reads > 0 && other.group.visible ? { x: other.x, y: other.y, z: other.z, eye: EYE[other.who] } : { ...me, eye: 1.5 }, dx = to.x - a.x, dz = to.z - a.z, apart = Math.hypot(dx, dz), side = wrap(Math.atan2(dx, dz) - a.pose.yaw), sees = apart < 25 && Math.abs(side) < 1.8;
      a.reads = Math.max(0, a.reads - dt); const speaks = talks || a.reads > 0, talk = speaks ? 0.3 + 0.7 * Math.abs(Math.sin(this.time * 8.3) * Math.sin(this.time * 5.1 + 1)) : 0, sight = { side: sees ? clamp(side, -1.2, 1.2) : 0.4 * Math.sin(this.time * 0.5), high: sees ? clamp(Math.atan2(to.y + to.eye - a.y - a.pose.up - EYE[a.who], Math.max(0.8, apart)), -0.6, 0.7) : 0, talk, waits: this.n === 3 && !this.film && !this.over };
      root.position.set(a.x, a.y + a.pose.up, a.z); root.rotation.set(0, a.pose.yaw, 0); a.fig.far(d > PLAIN); /* the camera of the player must not end up in them, that of a film may come close */ state.uThick.value = 0.2; state.uStage.value = this.film ? 1 : 0; state.uMid.value.setFromMatrixPosition(root.matrixWorld).y += this.film ? 1e3 : a.who === 'lantern' ? 1.2 : 0.7;
      rig!.pose(a.pose, sight, dt); const step = Math.floor(rig!.walk.phase * 2); if (step !== a.step) { a.step = step; if (rig!.walk.much > 0.5 && !this.film) this.ring(a.who === 'lantern' ? 'stepStone' : 'tick', a.x, a.z, a.who === 'lantern' ? 1.6 : 0.8 + Math.random() * 0.4, 0.35); }
      a.halo.at.position.y = (a.who === 'lantern' ? 1.4 : 0.7) + a.pose.up; if (rig instanceof LanternRig) a.halo.power(rig.power * (this.film ? 0.2 : 0.26 + 0.32 * MathUtils.smoothstep(d, 2, 14))); else a.halo.power((0.12 + 0.7 * a.pose.charge + 0.8 * a.pose.kick) * (this.film ? 0.35 : 0.35 + 0.65 * MathUtils.smoothstep(d, 2, 9)) * (1 - 0.8 * a.pose.worn * (0.5 + 0.5 * Math.sin(this.time * 17))));
    }
  }
  private dress(a: Actor): void {
    if (a.asked) return; a.asked = true; const gone = () => this.gone;
    this.bring(puppet(a.d, this.shared, gone, a.who).then((fig) => { if (!fig) return; a.rig = a.who === 'lantern' ? new LanternRig(fig) : new FuseRig(fig); a.fig = fig; a.group.add(fig.root); }), () => { setTimeout(() => { a.asked = false; }, 5000); });
  }
  /** how many are on their way: the city is not whole before they are here */ private due = 0;
  get waits(): boolean { return this.due > 0; }
  private bring(job: Promise<unknown>, failed?: () => void): void { this.due++; void job.catch((e: unknown) => { console.warn('tale', e); failed?.(); }).finally(() => { this.due--; }); }
  private gone = false;

  /** A film has the stage: `at` is its middle, and everything of the story moves by the seconds of the film. Null when it is over. */
  stage(name: 'meet' | 'burst' | 'light' | null, spot?: { x: number; y: number; z: number; yaw: number }): void {
    const { lantern: l, fuse: f } = this; this.film = name && { name, t: 0 }; this.scene = spot ?? null; life.veil(0, 0, 0, 0); for (const a of [l, f]) { a.group.userData.shown = true; a.words.mesh.visible = false; a.says = 0; }
    if (!name) { this.lit = this.n === 4; Object.assign(l.pose, { ...POSE, yaw: l.pose.yaw }); Object.assign(f.pose, { ...POSE, yaw: f.pose.yaw }); this.crumbs.length = 0; }
  }
  private scene: { x: number; y: number; z: number; yaw: number } | null = null;
  /** The next picture of a film, `t` seconds after it has begun. */
  act(t: number): void {
    const { film: f, scene: o } = this; if (!f || !o) return; const was = f.t, dt = Math.max(0, t - was); f.t = t; this.time += dt; const s = Math.sin(o.yaw), c = Math.cos(o.yaw), past = (at: number) => was < at && t >= at;
    /** in the axes of the film: to the right and towards the camera */
    const stand = (a: Actor, x: number, z: number, yaw: number, p: Partial<Pose>, y = 0) => { a.x = o.x + c * x + s * z; a.z = o.z - s * x + c * z; const h = this.ground.height(a.x, a.z); a.y = (h !== null && Math.abs(h - o.y) < 1 ? h : o.y) + y; Object.assign(a.pose, { ...POSE, kick: a.pose.kick, ...p, yaw: o.yaw + yaw }); };
    ACTS[f.name]({ t, past, stand, lantern: this.lantern, fuse: this.fuse, say: (who, text, long) => this.say(who, text, long), veil: (r, much) => life.veil(o.x, o.z, r, much) });
    this.places(o.x, o.z); this.pictures(dt, { x: o.x + s * 6, y: o.y, z: o.z + c * 6 }); this.pool.update(dt, this.ground, this.lantern, f.name === 'light' ? 0.4 : 1 - 0.3 * this.lantern.pose.stiff);
  }

  /** They are not walked through, and passers-by go round what stands there. */
  solids(x: number, z: number): readonly Solid[] {
    const out: Solid[] = [], ring = (px: number, pz: number, r: number, base: number, high: number) => { if (Math.hypot(px - x, pz - z) < 9) out.push({ ring: Array.from({ length: 6 }, (_, i) => [px + Math.cos((i * Math.PI) / 3) * r, pz + Math.sin((i * Math.PI) / 3) * r]).flat(), base: base - 0.2, top: base + high, thin: true }); };
    for (const s of this.set.values()) if (s.r) ring(s.x, s.z, s.r, s.y, 2.2); const { fuse: f, lantern: l } = this; if (f.group.visible && this.n > 2) ring(f.x, f.z, 0.4, f.y, 1.2); if (l.group.visible && this.home) ring(l.x, l.z, 0.35, l.y, 2);
    return out;
  }
  dispose(): void { this.gone = true; life.veil(0, 0, 0, 0); for (const a of Object.values(SPARED)) a.w = -1; for (const a of [this.lantern, this.fuse]) { a.kit.dispose(); a.d.dispose(); } for (const s of this.set.values()) s.kit.dispose(); this.set.clear(); this.office?.d.dispose(); this.office = null; this.shock.kit.dispose(); this.prints?.dispose(); this.pool.dispose(); this.group.removeFromParent(); }
}

/** Seconds into the films at which the doors burst, and the switch goes over. */
export const BURST = 5.2, LEVER = 9.4;
interface Stage { t: number; past(at: number): boolean; stand(a: Actor, x: number, z: number, yaw: number, p: Partial<Pose>, y?: number): void; lantern: Actor; fuse: Actor; say(who: Who, text: string, seconds?: number): void; /** the city is dark from so many metres on */ veil(r: number, much: number): void }
const beat = (t: number, from: number, to: number) => ramp(t, from, from + 0.25) * (1 - ramp(t, to - 0.25, to));
/** What the two do in the films, by the second. */
const ACTS: Record<'meet' | 'burst' | 'light', (o: Stage) => void> = {
  // it stands like any lamp until somebody comes near, wakes up, and stretches its legs for the first time in two hundred years
  meet({ t, stand, lantern, fuse, past, veil }) {
    // two weak moments, then it is gone; it comes back from here on
    veil(t < 10.6 ? -VEIL : (t - 10.6) * 170 - VEIL, t > 16 ? 0 : 0.97 * ramp(t, 1.5, 3.1) * (uStill.value ? 1 : 1 - 0.55 * beat(t, 1.9, 2.5)));
    const wakes = ramp(t, 4.3, 4.9), step = ramp(t, 8.6, 9.8); fuse.group.userData.shown = false; if (past(4.4)) lantern.pose.kick = 1;
    stand(lantern, -0.25, 0.55 * step - 0.4, 0.95 * ramp(t, 5.4, 6.2) * (1 - 0.35 * ramp(t, 8.4, 9)), { stiff: 1 - wakes, wave: beat(t, 9.9, 13), glad: beat(t, 6.4, 8.2) + ramp(t, 10, 10.4), run: beat(t, 8.5, 9.9), way: 1.1 * step, up: 0.16 * Math.sin(Math.PI * clamp((t - 4.5) / 0.5, 0, 1)) });
  },
  burst({ t, stand, lantern, fuse, past, say }) {
    const u = t - BURST, leap = clamp(u / 0.75, 0, 1), runs = Math.max(0, t - 9.3); fuse.group.userData.shown = u > 0; if (past(BURST) || past(BURST + 0.76)) fuse.pose.kick = 1; if (past(6.9)) say('fuse', 'Ich habe Feierabend!', 2.2);
    stand(lantern, -2.1, 1.2, 1.9 - 0.4 * ramp(t, 5.2, 5.5), { up: 0.22 * Math.sin(Math.PI * clamp((t - 5.35) / 0.45, 0, 1)), wave: beat(t, 2.2, 4), run: 0 });
    stand(fuse, runs * 2.2, 0.35 + 2.1 * leap + runs * 1.6, runs > 0 ? 0.95 : 0.9 * Math.sin(ramp(t, 6.4, 8.8) * Math.PI * 2), { up: u > 0 ? Math.sin(Math.PI * leap) * 1.15 : 0, run: ramp(t, 9.2, 9.5), way: runs * 4.6, charge: beat(t, 8.2, 9.2) * 0.6 });
  },
  // the lever is on the right hand of the hero; the fuse leaves with her case, and turns round once more
  light({ t, stand, lantern, fuse, past, say, veil }) {
    // she lets go, and after the lever the light runs over the city, slowly at first
    const runs = Math.max(0, t - LEVER - 0.5); veil(runs ? runs * 24 + runs * runs * 34 - VEIL : -VEIL, t > 19 ? 0 : 0.98 * ramp(t, 4.2, 5.8) * (uStill.value ? 1 : 1 - 0.5 * beat(t, 4.7, 5.3)));
    const leaves = Math.max(0, t - 19.5), turns = beat(t, 21.4, 23.6); if (past(LEVER)) lantern.pose.kick = fuse.pose.kick = 1; if (past(10.3)) say('lantern', 'Da ist es wieder!', 2); if (past(21.5)) say('fuse', 'Tschüss, Berlin!', 2.2);
    const cheer = ramp(t, 11.2, 11.6), hop = cheer * (1 - ramp(t, 18.6, 19.2)) * Math.abs(Math.sin(t * 5)) * (uStill.value ? 0.1 : 0.34), way = Math.min(leaves, 1.9) * 1.3 + Math.max(0, t - 23.6) * 1.3;
    stand(lantern, -2.2, -0.3, 0.5, { glad: cheer, wave: beat(t, 20.2, 26), up: hop * 0.6, stiff: 0 }); stand(fuse, 1.9 + way, 0.2 + way * 0.35, leaves ? 1.2 * (1 - turns) - 0.1 * turns : -0.4, { glad: cheer, up: hop, run: leaves && !turns ? 1 : 0, way: way * 1.1, wave: turns });
  },
};

/** A speech bubble with one to three lines. */
function bubble(c: CanvasRenderingContext2D, w: number, h: number, state: string | number): { wide: number; high: number } {
  const words = String(state).split(' '), lines: string[] = []; if (!state) return { wide: w, high: h }; c.font = '700 74px "Barlow Condensed", "Arial Narrow", Arial, sans-serif'; for (const e of words) { const last = lines.at(-1); if (last !== undefined && c.measureText(`${last} ${e}`).width < w * 0.86) lines[lines.length - 1] = `${last} ${e}`; else lines.push(e); }
  const size = lines.length > 2 ? 62 : 74, high = lines.length * size * 1.08 + 40, wide = Math.min(w - 8, Math.max(...lines.map((l) => c.measureText(l).width)) * (size / 74) + 76), x = (w - wide) / 2, y = h - high - 34;
  c.fillStyle = '#f6f1e4'; c.strokeStyle = '#14161b'; c.lineWidth = 9; c.beginPath(); c.roundRect(x, y, wide, high, 26); c.moveTo(w / 2 - 24, y + high - 5); c.lineTo(w / 2 + 6, h - 4); c.lineTo(w / 2 + 28, y + high - 5); c.stroke(); c.fill();
  c.fillStyle = '#14161b'; c.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, w / 2, y + 22 + size * 1.08 * (i + 0.5), w * 0.94)); return { wide: wide + 10, high: h - y + 5 };
}
/** Jagged lines of light from a middle, some along the ground and some up. */
function bolts(n: number): BufferGeometry {
  const at: number[] = [], roll = (i: number) => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + roll(i) * 0.4, up = roll(i + 50) * 0.9, long = SHOCK * (0.6 + 0.4 * roll(i + 9)); let [px, py, pz] = [0, 0.7, 0]; for (let k = 1; k <= 7; k++) { const f = k / 7, x = Math.cos(a) * long * f + (roll(i * 7 + k) - 0.5) * 0.8, z = Math.sin(a) * long * f + (roll(i * 5 + k) - 0.5) * 0.8, y = 0.7 * (1 - f) + up * 3 * f * (1 - f) * 2 + 0.1 + (roll(i * 3 + k) - 0.5) * 0.4, w = 0.07 * (1.1 - f); at.push(px, py - w, pz, px, py + w, pz, x, y + w, z, px, py - w, pz, x, y + w, z, x, y - w, z); [px, py, pz] = [x, y, z]; } }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
}

/** The footprints: two springs with soles, which only shine where the lantern is. A light runs along them, the way she went. */
class Prints {
  private readonly d = new Disposer(); private readonly mesh: InstancedMesh; private readonly own: InstancedBufferAttribute; private from = -1; private short = true;
  private readonly at = { value: new Vector3() }; private readonly time = { value: 0 };
  constructor(to: Object3D, private readonly ground: Ground) {
    const map = canvasTexture(this.d, 96, 192, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.roundRect(20, 10, 56, 104, 27); c.fill(); c.beginPath(); c.roundRect(25, 128, 46, 50, 16); c.fill(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(56, 24); c.lineTo(34, 68); c.lineTo(47, 68); c.lineTo(40, 102); c.lineTo(64, 56); c.lineTo(50, 56); c.fill(); c.lineWidth = 5; for (const y of [142, 153, 164]) { c.beginPath(); c.moveTo(24, y); c.lineTo(72, y); c.stroke(); } });
    const look = this.d.add(new ShaderMaterial({ uniforms: { uMap: { value: map }, uLamp: this.at, uTime: this.time, uStill }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: 'attribute float aNth; varying vec2 vUv; varying vec3 vAt; varying float vN; void main() { vUv = uv; vN = aNth; vec4 w = instanceMatrix * vec4( position, 1.0 ); vAt = w.xyz; gl_Position = projectionMatrix * modelViewMatrix * w; }',
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uLamp; uniform float uTime, uStill; varying vec2 vUv; varying vec3 vAt; varying float vN;
        void main() { float a = texture2D( uMap, vUv ).a, d = distance( vAt.xz, uLamp.xy ), near = ( 1.0 - smoothstep( ${(LIGHT * 0.45).toFixed(1)}, ${LIGHT.toFixed(1)}, d ) ) * uLamp.z, run = pow( max( 0.0, 0.5 + 0.5 * sin( vN * 0.42 - uTime * mix( 7.0, 1.0, uStill ) ) ), 6.0 );
          gl_FragColor = vec4( mix( vec3( 0.1, 0.75, 1.5 ), vec3( 0.75, 1.7, 2.4 ), run ) * a * near * ( 0.75 + 0.9 * run ), 1.0 ); }` }));
    const g = this.d.add(new PlaneGeometry(0.2, 0.4).rotateX(-Math.PI / 2)); this.own = new InstancedBufferAttribute(new Float32Array(PRINTS), 1); g.setAttribute('aNth', this.own); this.mesh = this.d.add(new InstancedMesh(g, look, PRINTS)); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; to.add(this.mesh);
  }
  update(time: number, seen: number, lamp: { x: number; z: number }, power: number): void {
    this.time.value = time; this.at.value.set(lamp.x, lamp.z, power); const from = Math.max(0, Math.floor(seen / PACE) - PAST); if (from === this.from && !this.short) return; this.from = from; this.short = false; const e = this.mesh.instanceMatrix.array as Float32Array;
    for (let i = 0; i < PRINTS; i++) {
      const n = from + i, s = n * PACE, at = TRACK.at(s), side = n % 2 ? 0.13 : -0.13, x = at.x + Math.cos(at.yaw) * side, z = at.z - Math.sin(at.yaw) * side, y = s < TRACK.long - 1.2 ? this.ground.height(x, z) : null; if (y === null && s < TRACK.long - 1.2) this.short = true;
      // lies on the slope of the ground: a print is small enough for its yaw alone; its toes point where she went
      const c = Math.cos(at.yaw + Math.PI), q = Math.sin(at.yaw + Math.PI), k = y === null ? 0 : 1; e.set([c * k, 0, -q * k, 0, 0, k, 0, 0, q * k, 0, c * k, 0, x, (y ?? -99) + 0.035, z, 1], i * 16); this.own.setX(i, n);
    }
    this.mesh.instanceMatrix.needsUpdate = this.own.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.d.dispose(); }
}

/** The warm light of the lantern on the ground: a round cloth that lies over kerbs and steps. */
class Pool {
  private readonly d = new Disposer(); private readonly mesh: Mesh; private readonly power = { value: 0 }; private readonly was = new Vector2(1e9, 0); private readonly at: BufferAttribute;
  constructor(to: Object3D) {
    const rings = 9, round = 28, g = this.d.add(new BufferGeometry()), far: number[] = [0], index: number[] = []; for (let r = 1; r <= rings; r++) for (let i = 0; i < round; i++) far.push(r / rings);
    for (let i = 0; i < round; i++) { index.push(0, 1 + ((i + 1) % round), 1 + i); for (let r = 0; r < rings - 1; r++) { const a = 1 + r * round + i, b = 1 + r * round + ((i + 1) % round); index.push(a, b, a + round, b, b + round, a + round); } }
    this.at = new BufferAttribute(new Float32Array(far.length * 3), 3); g.setAttribute('position', this.at); g.setAttribute('aFar', new BufferAttribute(new Float32Array(far), 1)); g.setIndex(index);
    this.mesh = new Mesh(g, this.d.add(new ShaderMaterial({ uniforms: { uPower: this.power }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute float aFar; varying float vF; void main() { vF = aFar; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'uniform float uPower; varying float vF; void main() { float k = max( 0.0, 1.0 - vF ) * mix( 0.25, 1.0, smoothstep( 0.02, 0.13, vF ) ); /* it stands in its own light */ gl_FragColor = vec4( vec3( 0.34, 0.17, 0.045 ) * ( k * k + 0.9 * k * k * k * k ) * uPower, 1.0 ); }' }))); this.mesh.frustumCulled = false; to.add(this.mesh);
  }
  update(dt: number, ground: Ground, { x, y, z }: { x: number; y: number; z: number }, power: number): void {
    this.power.value = damp(this.power.value, power, 6, dt); this.mesh.visible = this.power.value > 0.01; if (!this.mesh.visible || Math.hypot(this.was.x - x, this.was.y - z) < 0.12) return; this.was.set(x, z);
    // on a roof the ground is far below
    const n = this.at.count, up = y - (ground.height(x, z) ?? y) > 1.5, reach = LIGHT * 0.44; for (let i = 0; i < n; i++) { const r = i ? Math.floor((i - 1) / 28) + 1 : 0, a = ((i - 1) % 28) * (Math.PI / 14), px = x + Math.cos(a) * (r / 9) * reach, pz = z + Math.sin(a) * (r / 9) * reach; this.at.setXYZ(i, px, (up ? y : ground.height(px, pz) ?? y) + (r > 2 ? 0.04 : 0.015), pz); } this.at.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.d.dispose(); }
}
