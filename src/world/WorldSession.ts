import type { Object3D, PerspectiveCamera } from 'three';
import { audio } from '@/game/audio/AudioManager';
import { buildFighterDef } from '@/game/characters/derive';
import type { CharacterConfig } from '@/game/characters/types';
import { Steps } from '@/game/cinematic/Steps';
import { pruneModels } from '@/game/engine/assets';
import type { KeyMap, PadMap } from '@/game/input/actions';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { PostParams } from '@/game/rendering/PostPipeline';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import type { Play } from '@/game/animation/Animator';
import { Walker } from './actor/Walker';
import type { Worn } from './actor/wear';
import { WorldCamera } from './camera/WorldCamera';
import { chunkOf, keyOf, type Solid, type Thing } from './core/chunk';
import { fly, land, standing } from './core/fly';
import { Ground } from './core/Ground';
import { createMover, floor, type Mover, SPEED, STEP_SECONDS } from './core/mover';
import { Trace } from './core/Trace';
import { STATIONS, trainsNear } from './city/hochbahn';
import { type Command, WorldInput } from './input/WorldInput';
import type { Crowd, Person, Stage } from './people/crowd';
import { CitySound, type Fleet, type Vehicle } from './sound/CitySound';
import { Chunks, type Source } from './stream/Chunks';
import type { Keeper } from './stream/Chunks';
import type { Brawl } from './fight/Brawl';
import { OVER as ROOF, Passenger } from './guide/Passenger';
import type { Taxi } from './guide/Taxi';
import type { Ghost, Row } from './online/creatures';
import type { Robots } from './view/city/LifeRobots';
import { calm } from './fight/passerby';
import { type Cab, DRIVE, type Lent, type Moved, type Moving, type Place, type Ride, type Seat, steer } from './play/seat';

/** The picture of a world: the one of the city, or the plain one of the test area. */
/** What the sound calls the tram and the boats. */
const HULLS: Readonly<Record<'tram' | 'taxi' | 'police', Vehicle['kind']>> = { tram: 'tram', taxi: 'watertaxi', police: 'policeboat' };
export interface View extends Keeper {
  /** what stands in the world is put in here */
  readonly world: Object3D;
  /** metres around the player that have to be loaded */
  readonly sight: Readonly<Record<QualityId, number>>;
  quality(q: QualityProfile): void;
  /** keeps a place free of passers-by, for a fight or a film, until it gets null */
  stage?(at: Stage | null): void;
  /** somebody has won here */
  celebrate?(x: number, z: number): void;
  /** what the sound of the city listens to, in a picture that has it */
  readonly people?: { readonly crowd: Crowd; shows(p: Person): boolean };
  /** the little robots that help, and the secret files that are not there any more */
  readonly life?: { readonly robots: Robots; readonly taxi: Taxi; roll(x: number, z: number): number | null; found: readonly string[]; /** the other players, and what belongs to them */ others: readonly { x: number; z: number }[]; cabs: readonly Cab[]; cabOf(from: number): Ghost | undefined; hear(from: number, rows: readonly Row[]): void; tell(): Row[] };
  readonly cars?: { readonly traffic: Fleet | null; /** the taxis of the other players */ cabs: readonly Cab[] };
  /** tram and boats: what of them is in somebody's way there, and those that are near, the nearest first, for the ear */
  readonly rides?: { solids(time: number, x: number, z: number): readonly Solid[]; readonly near: readonly { kind: 'tram' | 'taxi' | 'police'; x: number; y: number; z: number; speed: number }[] };
  /** what stands in the street and can be used: `take`, `lead` and `leave` are for what is ridden, see Props */
  readonly props?: { onMove: ((m: Moving) => void) | null; moved(all: readonly Moved[]): void; nearest(kinds: readonly (Seat | 'vending')[], x: number, z: number, reach: number): { kind: Seat | 'vending'; x: number; y: number; z: number; turn: number } | null; take(kind: Ride, x: number, z: number): boolean; lead(x: number, y: number, z: number, turn: number, lean: (o: Object3D) => void): void; leave(stay: boolean): void; /** one more, for somebody else */ lend(kind: Ride): Lent | null };
  /** others are here as well, and the time is the same for all of them */
  together?: boolean;
  readonly fireworks?: { onBurst: ((metres: number, size: number) => void) | null };
  /** `floor` is the height of what the player is above; `post` turns the look of this picture into the one that is shown */
  draw(lens: PerspectiveCamera, x: number, y: number, z: number, floor: number, time: number, dt: number, post?: (own: PostParams) => PostParams): void;
  dispose(): void;
}

/** Seconds after which the time of the city begins anew for everybody: whole rounds of the traffic lights, and four times that of the cars (view/city/Cars.ts). */
export const HOUR = 3584;

/** Somebody or something beside the player that is no part of the loaded world, and what the button of a thing does with it. `title` is all that the button says. */
export interface Near { title: string; use(): void }
/** What moves in the world besides the player. */
export interface Extra { update(dt: number, x: number, z: number): void }

export interface WorldOptions {
  /** everything else is fetched while somebody still thinks about who they are */
  hero: CharacterConfig | Promise<CharacterConfig>;
  source: Source;
  view(gr: GameRenderer): View;
  start: { x: number; z: number; heading: number };
  /** where somebody would rather begin; where that is not possible any more, at the start */
  last?: { x: number; z: number; heading: number } | null;
  /** the buttons of the fight, for those in the street */
  controls?: { keys: KeyMap; pad: PadMap };
  /** what the mouse and the fingers are used on */
  area: HTMLElement;
  onThing(t: Thing | Near | null): void;
  onUse(t: Thing): void;
  /** asked in every picture; what it gives comes before every thing */
  near?(): Near | null;
  /** the same for what comes after every thing */
  also?(): Near | null;
  onMap(): void;
  /** somebody wants to be somebody else */
  onFigure(): void;
  onLeave(): void;
}

/** Metres within which something can be used. */
const REACH = 1.9;
/** How much stronger a jump is with the cheat: onto the roof of the Brandenburg Gate. */
const LEAP = 5;
/** Metres above the ground from which on somebody is over the city and no longer on something that stands in it. */
const OVER = 5;
/** Metres that the camera is further back behind a taxi than behind somebody who walks. */
const RIDE = 6.5;

/**
 * Runs the open world: walking in fixed steps of a sixtieth of a second, the figure, the camera and the pieces of the world around it. It has a
 * loop of its own like the fight, and like that it draws with the one renderer of the app, never at the same time as somebody else.
 */
export class WorldSession {
  readonly ground = new Ground();
  readonly camera = new WorldCamera();
  /** silent where there is no city */
  readonly sound: CitySound;
  readonly mover: Mover;
  readonly chunks: Chunks;
  readonly view: View;
  /** set by the screen, for admins only */
  cheats = { fly: false, speed: 1, leap: false };
  /** a controller asks for their panel; also set by the screen, for admins only */
  onCheats: (() => void) | null = null;
  readonly extras: Extra[] = [];
  /** somebody watches: this looks for them until it says no or they walk */
  watch: ((lens: PerspectiveCamera) => boolean) | null = null;
  /** rides on the elevated railway, and what is called when one begins or ends */
  readonly rail = new Passenger(); onRail: ((aboard: boolean) => void) | null = null; private leaves = false;
  /** the player sits in a taxi or a train and is taken along */
  get aboard(): boolean { return this.rail.aboard || !!this.cab?.aboard; }
  /** fights in the street, where there are people */
  brawl: Brawl | null = null;
  /** only there while the world is live: nobody who still waits for it, or is already somewhere else, loses a key to it */
  private input: WorldInput | null = null;
  private readonly steps = new Steps('stepStone', (id, gain = 1, pan = 0, rate = 1) => audio.play(id, { gain: gain * 0.7, pan, rate }));
  private walker!: Walker;
  private readonly trace: Trace;
  /** what the player sits on, and how fast that goes */
  private seat: { kind: Seat; speed: number } | null = null;
  /** seconds on a bench since the last rest that has counted */
  private rested = 0;
  /** called for every few seconds on a bench */
  onRest: (() => void) | null = null;
  /** a ride has ended at a place where nobody rides */
  onQuiet: (() => void) | null = null;
  private thing: Thing | Near | null = null;
  /** the last jump that was asked for; whoever opens or closes something over the world does not want it any more */
  private jump = 0;
  /** the same for the last figure */
  private change = 0;
  private flew = false;
  private raf = 0;
  private last = 0;
  private work = 0;
  private acc = 0;
  private clock = 0;
  /** the time of the city, for its lights, cars and shows; and by how much that of the server is ahead of this device, null for whoever is alone */
  private day = 0; private ahead: number | null = null;
  private gone = false;
  private still = false;
  /** seconds since somebody has looked around */
  private idle = 0;
  /** called after every picture, for what lies over it and moves with it */
  onFrame: ((now: number) => void) | null = null;

  private constructor(private readonly gr: GameRenderer, private readonly o: WorldOptions) {
    this.mover = createMover(o.start.x, 0, o.start.z, o.start.heading); this.trace = new Trace(this.mover);
    this.camera.yaw = o.start.heading;
    const view = this.view = o.view(gr);
    this.sound = new CitySound({ ground: this.ground, people: () => view.people?.crowd.people ?? [], cars: () => view.cars?.traffic ?? null, cabs: () => (view.life ? [view.life.taxi, ...view.life.cabs] : []), robots: () => view.life?.robots.seen.filter((b) => b.there) ?? [], vehicles: () => [...(view.rides?.near.map((r) => ({ ...r, kind: HULLS[r.kind] })) ?? []), ...(view.rides ? trainsNear(this.day, this.mover.x, this.mover.z).map((t) => ({ ...t, kind: 'tram' as const })) : [])], ride: () => { const { seat } = this; return seat && seat.kind !== 'bench' ? { kind: seat.kind, speed: seat.speed } : null; } });
    this.sound.lean = gr.quality.id === 'LOW';
    if (view.fireworks) view.fireworks.onBurst = (metres, size) => this.sound.burst(metres, size);
    this.chunks = new Chunks(o.source, [this.ground, this.view, this.sound], this.view.sight[gr.quality.id]);
  }

  /** Builds the world around the start. Whatever goes wrong on the way, nothing of it is left behind. */
  static async open(gr: GameRenderer, o: WorldOptions): Promise<WorldSession> {
    const s = new WorldSession(gr, o);
    try {
      const figure = Promise.resolve(o.hero).then((hero) => FighterView.load(hero, buildFighterDef(hero), 0, 0, gr.quality)).then((v) => { if (s.gone) v.dispose(); else s.walker = new Walker(v).addTo(s.view.world); });
      const begin = async () => {
        if (o.last && await s.jumpTo(o.last.x, o.last.z, o.last.heading).catch(() => false)) return;
        await s.chunks.first(o.start.x, o.start.z);
        s.mover.y = s.ground.height(o.start.x, o.start.z)!; s.trace.reset();
      };
      await Promise.all([figure, begin()]);
      return s;
    } catch (e) { s.dispose(); throw e; }
  }

  /** Nothing is drawn before this: until then the picture may still belong to somebody else. */
  start() {
    this.input = new WorldInput(this.o.area, this.o.controls?.keys, this.o.controls?.pad); this.input.onCommand = (c) => this.command(c);
    this.picture(0, 0); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  /** While the large map lies over it the world stands still, draws nothing and hears nobody. It goes on where it was. */
  hold(on: boolean) {
    this.jump++; this.change++;
    if (!this.input || on === this.still) return;
    this.still = on; this.input.mute(on); cancelAnimationFrame(this.raf);
    if (!on) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  }
  /** While a card lies over the world it goes on, but hears nobody. */
  listen(on: boolean) { if (!on) this.jump++; this.change++; this.input?.mute(!on); }
  /** Nothing of the world runs, is drawn or listens until `resume`: somebody else has the picture. */
  pause() { this.hold(true); }
  /** Goes on, if wanted somewhere else, as soon as there is ground to stand on. */
  async resume(at?: { x: number; z: number; heading: number }): Promise<void> {
    try { if (at) await this.jumpTo(at.x, at.z, at.heading); } finally { this.hold(false); }
  }
  /** Seconds the world has been running. */
  get time() { return this.day; }
  /** From now on the city runs as it does for everybody: `now` is the time of the server in milliseconds. Null: alone, and it just goes on. The message that has come fastest is right. */
  sync(now: number | null) { this.ahead = now === null ? null : Math.max(this.ahead ?? -Infinity, (now - performance.now()) / 1000); this.view.together = now !== null; }
  /** The own figure with its shadow. There is none any more when a film ends because the world has ended. */
  figure(visible: boolean) { const { parent } = this.walker.view.group; if (parent) parent.visible = visible; }
  /** Puts the player on the nearest free place there, once its ground is loaded; false if nobody waits for it any more. Fails where there is none; the player then stays where they are. */
  async jumpTo(x: number, z: number, heading = this.mover.heading): Promise<boolean> {
    const mine = ++this.jump; this.rise();
    if (!this.ground.has(keyOf(chunkOf(x), chunkOf(z)))) await this.chunks.first(x, z);
    if (this.gone || mine !== this.jump) return false;
    // from here on nothing may wait: the next picture would forget the piece again, which is far away from where the player still is
    const at = standing(this.ground, x, z);
    if (!at) throw new Error('Dort ist kein Platz.');
    Object.assign(this.mover, at, { vx: 0, vy: 0, vz: 0, heading, grounded: true }); this.rail.quit(); this.camera.yaw = heading; this.trace.reset(); this.acc = 0;
    return true;
  }
  /** Somebody else goes on from here, as soon as their figure is there; false if nobody waits for it any more. Fails where it cannot be loaded; the old one then stays. */
  async dress(hero: CharacterConfig): Promise<boolean> {
    const mine = ++this.change, wanted = () => !this.gone && mine === this.change, v = await FighterView.load(hero, buildFighterDef(hero), 0, 0, this.gr.quality);
    if (wanted()) await this.gr.upload(v.model.textures);
    if (!wanted()) { v.dispose(); return false; }
    const old = this.walker;
    this.figure(false); this.walker = new Walker(v).wear(this.worn).addTo(this.view.world);
    // the city only looks for new figures to light when it sees another number of them than before
    this.advance(0); old.dispose(); pruneModels([]);
    return true;
  }
  private worn: Worn = {};
  /** The things from the shop that the player has on. */
  wear(worn: Worn) { this.worn = worn; this.walker.wear(worn); }
  private mime: { clip: string; t: number; seconds: number } | null = null;
  /** The player waves, dances and so on, until they go on or it is over. */
  emote(clip: string, seconds: number) { this.mime = { clip, t: 0, seconds }; }
  get gesture(): Play | null { return this.mime && { clip: this.mime.clip, frame: this.mime.t * 60 }; }
  get seated(): Seat | null { return this.seat?.kind ?? null; }
  /** Sits down on a bench, or gets on something. */
  sit({ kind, x, y, z, turn }: Place): boolean {
    const { mover: m, view } = this; if (this.seat) return false;
    if (kind === 'bench') {
      // on the half that is nearer
      const side = ((m.x - x) * Math.cos(turn) - (m.z - z) * Math.sin(turn) < 0 ? -1 : 1) * 0.42; x += Math.cos(turn) * side + Math.sin(turn) * 0.02; z += -Math.sin(turn) * side + Math.cos(turn) * 0.02;
    } else if (calm(x, z) || !view.props?.take(kind, x, z)) return false;
    Object.assign(m, { x, y, z, vx: 0, vy: 0, vz: 0, heading: turn, grounded: true }); this.trace.reset(); this.seat = { kind, speed: 0 }; this.rested = 0; this.camera.yaw = turn; return true;
  }
  /** Gets up or off; what was ridden stays there, unless it would stand at a place of silence. */
  rise() {
    const { seat, mover: m } = this; if (!seat) return;
    this.seat = null; if (seat.kind !== 'bench') { this.view.props?.leave(!calm(m.x, m.z)); m.vx = m.vz = 0; }
    // beside it, where there is room
    const s = Math.sin(m.heading), c = Math.cos(m.heading), out = seat.kind === 'bench' ? [[s * 0.55, c * 0.55]] : [[c * 0.7, -s * 0.7], [-c * 0.7, s * 0.7]];
    for (const [dx, dz] of out) { const at = standing(this.ground, m.x + dx, m.z + dz); if (at && Math.hypot(at.x - m.x, at.z - m.z) < 1.2 && Math.abs(at.y - m.y) < 0.6) { Object.assign(m, at); break; } }
    this.trace.reset();
  }
  cover(finger: number) { this.input?.cover(finger); }
  climb(up: number, finger: number) { this.input?.climb(up, finger); }
  stats() { return this.gr.frameStats(); }
  hurry() { this.input?.toggleRun(); }
  get thumb(): WorldInput['thumb'] { return this.input?.thumb ?? { walk: null, hurry: false }; }
  give(c: Command) { this.input?.give(c); }
  quality(q: QualityProfile) { this.view.quality(q); this.chunks.reach = this.view.sight[q.id]; this.sound.lean = q.id === 'LOW'; }

  private command(c: Exclude<Command, 'jump'>) {
    if (c === 'view') this.camera.swap(); else if (c === 'map') this.o.onMap(); else if (c === 'figure') { if (!this.cheats.fly) this.o.onFigure(); /* whoever flies sinks with the same key */ } else if (c === 'leave') this.o.onLeave(); else if (c === 'cheats') this.onCheats?.(); else if (c === 'strike' || c === 'lp' || c === 'hp' || c === 'lk' || c === 'hk') { if (!this.cheats.fly && !this.seat && !this.aboard && !this.cab?.film) this.brawl?.strike(c === 'strike' ? 'auto' : c, c !== 'strike' && !!this.input?.low); } else if (this.thing) { if ('use' in this.thing) this.thing.use(); else this.o.onUse(this.thing); }
  }

  /** whether the last step was one of somebody who wants to run */
  private hurries = false;
  private step(input: WorldInput) {
    const { yaw } = this.camera, asked = input.intent(), { right, ahead, up, run, jump } = this.brawl?.holds ? { ...asked, right: 0, ahead: 0, jump: false } : asked, s = Math.sin(yaw), c = Math.cos(yaw), { cheats } = this;
    const wish = { x: s * ahead - c * right, z: c * ahead + s * right, run, jump, speed: cheats.speed, leap: cheats.leap ? LEAP : 1 };
    if (this.seat && (cheats.fly || this.brawl?.holds)) this.rise();
    if (this.seat) { this.sits(this.seat, wish); return; }
    // nobody climbs stairs in the air: the picture is always where the body is
    if (cheats.fly) { this.trace.reset(); fly(this.mover, { ...wish, up }, this.ground); this.flew = true; return; }
    if (this.flew) { this.flew = false; land(this.mover, this.ground); this.trace.reset(); }
    this.trace.step(wish, this.ground); this.hurries = run && Math.hypot(right, ahead) > 0.01;
  }

  private sits(seat: { kind: Seat; speed: number }, want: { x: number; z: number; run: boolean; jump: boolean }) {
    const { mover: m, ground } = this;
    if (seat.kind === 'bench') {
      if (want.jump || Math.hypot(want.x, want.z) > 0.3) { this.rise(); return; }
      if ((this.rested += STEP_SECONDS) > 6) { this.rested = 0; this.onRest?.(); }
      this.trace.reset(); return;
    }
    if (calm(m.x, m.z)) { this.rise(); this.onQuiet?.(); return; }
    const { fast } = DRIVE[seat.kind], next = steer(seat.kind, seat.speed, m.heading, Math.hypot(m.vx, m.vz), want, STEP_SECONDS), k = next.speed / fast;
    seat.speed = next.speed; this.trace.step({ x: Math.sin(next.heading) * k, z: Math.cos(next.heading) * k, run: true, jump: false, speed: fast / SPEED.run }, ground); this.hurries = false;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    this.gr.tick(now, this.work);
    // the time of a picture can lie before the moment in which it was asked for, and a figure cannot go back in time
    const from = performance.now(), dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    this.advance(dt); this.onFrame?.(now);
    this.work = performance.now() - from;
  };

  /** Goes on by so many seconds and draws one picture. Public so that a test can do it without waiting. */
  advance(dt: number) {
    const { input } = this;
    if (!input) return;
    const { brawl } = this; input.fighting = !!brawl?.active;
    const turned = input.poll(dt);
    if (brawl) brawl.guard = input.guards && !this.cheats.fly && !this.seat && !this.aboard && !this.cab?.film;
    this.camera.turn(turned.yaw, turned.pitch);
    this.acc += dt / STEP_SECONDS;
    this.ground.moving = this.view.rides?.solids(this.day, this.mover.x, this.mover.z) ?? [];
    // a device that is far too slow loses time instead of falling further and further behind
    for (let n = 0; this.acc >= 1; n++) { if (n < 6 && !this.aboard) this.step(input); this.acc--; }
    this.follow(dt, !!(turned.yaw || turned.pitch));
    this.clock += dt; this.day += dt;
    if (this.ahead !== null) { const off = (performance.now() / 1000 + this.ahead) % HOUR - this.day; this.day += Math.abs(off) > 0.4 ? off : off * Math.min(1, dt * 2); }
    this.chunks.update(this.mover.x, this.mover.z, this.clock * 1000);
    this.picture(dt, this.acc);
  }

  private get cab(): Taxi | undefined { return this.view.life?.taxi; }
  /** The taxi before the camera. That one looks where the ride goes, unless somebody looks around. */
  private follow(dt: number, turned: boolean) {
    const { cab, camera, mover, seat } = this;
    if (seat && seat.kind !== 'bench') {
      camera.away = DRIVE[seat.kind].away; this.idle = turned ? 0 : this.idle + dt;
      if (this.idle > 0.8 && seat.speed > 1) { const by = mover.heading - camera.yaw; camera.turn(Math.atan2(Math.sin(by), Math.cos(by)) * (1 - Math.exp(-dt * 1.6)), 0); }
      return;
    }
    if (this.train(dt, turned)) return;
    if (!cab || cab.phase === 'none') { camera.away = 0; return; }
    const film = cab.film; cab.update(dt, this.ground, mover); camera.away = cab.aboard ? RIDE : 0;
    if (film && !cab.film) camera.yaw = mover.heading;
    if (!cab.aboard) return;
    this.trace.reset(); this.idle = turned ? 0 : this.idle + dt;
    this.gaze(dt, cab.yaw);
  }
  /** The camera slowly looks where the ride goes. */
  private gaze(dt: number, yaw: number) {
    const { camera } = this; if (this.idle > 1.5) { const k = 1 - Math.exp(-dt * 1.8), by = yaw - camera.yaw; camera.turn(Math.atan2(Math.sin(by), Math.cos(by)) * k, (-0.2 - camera.pitch) * k); }
  }
  /** The same for the train; true while somebody sits in it. */
  private train(dt: number, turned: boolean): boolean {
    const { rail, mover, camera } = this, was = rail.aboard, off = rail.update(this.day, mover, !this.brawl?.active && !this.cheats.fly && !this.cab?.aboard && !this.cab?.film);
    if (!rail.aboard) return false;
    if (!was) { camera.yaw = mover.heading; this.onRail?.(true); }
    this.trace.reset(); this.idle = turned ? 0 : this.idle + dt; camera.away = RIDE; this.gaze(dt, mover.heading);
    if (off >= 0 && !this.leaves) { const { x, z } = STATIONS[off].door; this.leaves = true; this.jumpTo(x, z).then((there) => { if (there) this.onRail?.(false); }, () => undefined).finally(() => { this.leaves = false; }); }
    return true;
  }

  private picture(dt: number, alpha: number) {
    const { mover: m, camera, walker, ground } = this, { x, y, z, shown, heading } = this.trace.at(alpha, dt), speed = Math.hypot(m.vx, m.vz), below = floor(ground, x, y, z) ?? y;
    camera.update(dt, x, y, z, shown, walker.view.eye, speed, ground);
    if (this.cab?.film) this.cab.look(camera.lens, ground);
    if (this.rail.aboard) camera.lens.position.y = Math.max(camera.lens.position.y, y + ROOF);
    if (this.watch && (speed > 0.5 || !m.grounded || !this.watch(camera.lens))) this.watch = null;
    if (this.mime && ((this.mime.t += dt) > this.mime.seconds || speed > 0.25 || !m.grounded || this.seat || this.brawl?.active)) this.mime = null;
    walker.update(dt, this.time, { x, y: shown, z, floor: below, heading, speed, rise: m.vy, grounded: m.grounded, hurry: this.hurries }, camera.body && !this.aboard, this.seat ? { clip: this.seat.kind, frame: 0 } : this.brawl?.act(speed < 0.25) ?? this.gesture, !!this.seat || !!this.mime || undefined);
    if (this.seat && this.seat.kind !== 'bench') this.view.props?.lead(x, shown, z, walker.turn, (o) => walker.carry(o));
    this.steps.hear(walker.view);
    for (const e of this.extras) e.update(dt, m.x, m.z);
    this.sound.update(dt, m.x, m.z, camera.yaw);
    const t = this.o.near?.() ?? (this.aboard || this.cab?.film ? null : ground.thing(m.x, m.y, m.z, camera.perspective === 'first' ? camera.yaw : m.heading, REACH) ?? this.o.also?.() ?? null), other = t?.title !== this.thing?.title;
    this.thing = t; if (other) this.o.onThing(t);
    // the wet streets mirror at the height that is called the floor: far below somebody on a roof that is still the ground
    const low = ground.height(x, z) ?? below;
    this.view.draw(camera.lens, x, y, z, below - low > OVER ? low : below, this.day, dt);
  }

  dispose() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf); this.onFrame = null;
    this.input?.dispose(); this.input = null; this.chunks.dispose(); this.walker?.dispose(); this.sound.dispose(); this.view.dispose();
  }
}
