import { type Cat, type District, FOUNTAIN, type Levels, type Walked } from './city/life';
import { type Color, DefaultLoadingManager, Matrix4, type Object3D, type PerspectiveCamera, Vector3 } from 'three';
import { audio, type MusicId } from '@/game/audio/AudioManager';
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
import { createMover, floor, move, type Mover, STEP_SECONDS } from './core/mover';
import { Trace } from './core/Trace';
import { STATIONS, trainsNear } from './city/hochbahn';
import { type Command, WorldInput } from './input/WorldInput';
import type { Crowd, Person, Stage } from './people/crowd';
import type { RoofGuest } from './people/roofGuests';
import type { Folk } from './under/folk';
import type { Frame } from './view/city/shared';
import { CitySound, type Fleet, type Vehicle } from './sound/CitySound';
import { machines } from './sound/machines';
import { Chunks, type Source } from './stream/Chunks';
import type { Keeper } from './stream/Chunks';
import type { Brawl } from './fight/Brawl';
import type { Fest } from './view/Fest';
import { OVER as ROOF, Passenger } from './guide/Passenger';
import { Kerb, type Taxi } from './guide/Taxi';
import type { Ghost, Row } from './online/creatures';
import type { Drones } from './guide/drones';
import type { Press } from './guide/Press';
import type { Scout } from './guide/Scout';
import type { Workers } from './guide/workers';
import type { Robot, Robots } from './view/city/LifeRobots';
import { calm } from './fight/passerby';
import { glide, lifted, LIT, onLine } from './play/glide';
import { LANDS, River, roll } from './play/hull';
import { coarse, soar } from './play/soar';
import { services } from './view/city/RidesPlan';
import { lies as airLies, type SkyTaken } from './view/city/SkyTaken';
import { Bearing, carried, drive, DRIVES, fits, type Motion, still } from './play/drive';
import type { Roads } from './view/city/CarsRoads';
import type { Boarding } from './view/city/Rides';
import type { Shared } from './view/city/shared';
import { Below } from './under/Below';
import { across, doorNear, DOORS, type End, STANDS } from './under/doors';
import type { Front } from './cinema/news';
import type { Flash } from './guide/headlines';
import { type Held, held, hold, lay, LOOKS, seatIn } from './play/cabin';
import type { Newsdesk } from './view/Newsdesk';
import type { Aim, Face } from './view/press';
import { ashore, atDoor, beside, type Climb, climbOn, during, platform, sided } from './play/climb';
import { type Adrift, type Cab, type CarRide, type DoorRide, type Driven, type Gates, type Host, type HullRide, hasDoor, isBoat, isCar, isHull, isShut, isSky, type KerbRide, type Pillion, type Lent, type Moved, type Moving, type Place, type Pose, type Ride, type SkyRide, type Seat, takesGuests } from './play/seat';

/** A car that can be taken; `flies`: it is still on its way above the streets. */
export interface Offer<K extends Ride = CarRide | HullRide | SkyRide> extends Driven<K> { flies: boolean; pace?: number }
/** The picture of a world: the one of the city, or the plain one of the test area. */
/** What the sound calls the tram and the boats. */
const HULLS: Readonly<Record<'tram' | 'taxi' | 'police', Vehicle['kind']>> = { tram: 'tram', taxi: 'watertaxi', police: 'policeboat' };
export interface View extends Keeper {
  /** what stands in the world is put in here */
  readonly world: Object3D;
  /** what every layer of the city may use */
  readonly shared?: Shared;
  /** metres around the player that have to be loaded */
  readonly sight: Readonly<Record<QualityId, number>>;
  quality(q: QualityProfile): void;
  /** the same while something lies over the world, without keeping the page busy; `hurry` makes it ready */
  level?(q: QualityProfile): Promise<void>;
  /** keeps a place free of passers-by, for a fight or a film, until it gets null */
  stage?(at: Stage | null): void;
  /** somebody has won here */
  celebrate?(x: number, z: number): void;
  /** the walls of lamps, and how they report something about the player, see guide/headlines.ts */
  readonly fronts?: readonly Front[];
  report?(news: Flash, aim: (seconds: number) => Aim): void;
  /** the arenas of the city: which of them is fought in, and the frames of that fight; null when it is over */
  readonly arenas?: { fight(id: string | null, pf: number): void };
  /** how far the districts have come back to life, and what stands there because of it */
  readonly districts?: { set(id: string, levels: Levels, now?: boolean, lit?: Readonly<Record<string, number>>): string[]; levels(id: string): Levels; moving(id: string): boolean; at(x: number, z: number, cat: Cat, /** only what has been repaired there */ mended?: boolean): number; walk(x: number, z: number, far: number, pace: number, hx?: number, hz?: number): number; walked(x: number, z: number): boolean; explored(id: string): number; readonly walks: Walked; recall(walked: Walked, asleep: boolean): void; fill(id: string): void };
  /** the Weltzeituhr on Alexanderplatz: it goes by the time that is put in, and shows what time it is in another city */
  readonly clock?: { now(): number; readonly runs: boolean; ask(): { name: string; time: string } | null };
  readonly revival?: { celebrate(id: string, at?: { x: number; z: number }): void; wake(at: { x: number; z: number }, cat: Cat, power: number): void; lead(from: { x: number; z: number } | null, to?: { x: number; z: number }): void; shine(id: string, seconds: number, all: boolean): void; keep(id: string, rounds: number): void; agree(d: District, seconds: number): void; flood(d: District): void; show(id: string): void; readonly trail: { touch(x: number, y: number, z: number, far: number, pace: number, hx?: number, hz?: number): void; set(rush: number, wide: number): void }; hide(on: boolean): void; solids(x: number, z: number): readonly Solid[]; readonly stands: readonly Solid[] };
  /** what the sound of the city listens to, in a picture that has it */
  readonly people?: { readonly crowd: Crowd; /** who has come to see something, moved by whoever asked them */ watchers: readonly RoofGuest[]; shows(p: Person): boolean; /** where a film is played on a roof */ stage: { x: number; z: number } | null; /** what they are made of, once some of them are there */ readonly drawn: readonly Object3D[]; /** the same figures below the city, where they are other people */ dive(to: Object3D | null): void; below(folk: Folk, f: Frame, glow: Color): void };
  /** the little robots that help, and the secret files that are not there any more */
  readonly life?: { readonly robots: Robots; readonly taxi: Taxi; readonly workers: Workers; readonly drones: Drones; readonly press: Press; parcel(b: Robot): void; roll(x: number, z: number): number | null; found: readonly string[]; /** the other players, and what belongs to them */ others: readonly { x: number; z: number }[]; cabs: readonly Cab[]; cabOf(from: number): Ghost | undefined; hear(from: number, rows: readonly Row[]): void; tell(): Row[] };
  readonly cars?: { readonly traffic: (Fleet & { readonly roads: Roads }) | null; /** cars that somebody can take, see Cars */ readonly taken: { onMove: ((m: Moving) => void) | null; moved(all: readonly Moved[]): void }; nearest(x: number, z: number, reach: number): Offer<CarRide> | null; pace(car: number): number; take(o: Offer<CarRide>): boolean; lead(at: Partial<Driven>): void; leave(stay: boolean): void; lend(kind: CarRide, car: number): Lent; solids(x: number, z: number): readonly Solid[] };
  /** what comes off everything that is driven */
  readonly fx?: { ride(id: string | number, kind: Ride, x: number, y: number, z: number, heading: number, b: Bearing, dt: number, grounded: boolean): void; crash(x: number, y: number, z: number, nx: number, nz: number, power: number, ground: number): void; land(x: number, y: number, z: number, wide: number, power: number): void };
  /** tram and boats: what of them is in somebody's way there, those that are near, the nearest first, for the ear, and what somebody can do with them, see Rides */
  readonly rides?: { onMove: ((b: Boarding) => void) | null; moved(all: readonly Adrift[]): void; nearest(time: number, x: number, z: number): Offer<HullRide> | null; take(o: Offer<HullRide>): boolean; lead(at: Partial<Driven>): void; leave(stay: boolean, time: number): void; lose(): void; again(): void; lend(kind: HullRide, n: number): Lent | null; solids(time: number, x: number, z: number): readonly Solid[]; readonly near: readonly { kind: 'tram' | 'taxi' | 'police'; x: number; y: number; z: number; speed: number }[] };
  /** what flies high over the city, and what of it somebody could get into there */
  readonly sky?: { readonly taken: SkyTaken; nearest(x: number, z: number): Offer<SkyRide> | null };
  /** what stands in the street and can be used: `take`, `lead` and `leave` are for what is ridden, see Props */
  readonly props?: { /** tubs with plants that are in somebody's way there */ solids(x: number, z: number): readonly Solid[]; onMove: ((m: Moving) => void) | null; moved(all: readonly Moved[]): void; nearest(kinds: readonly (KerbRide | 'bench' | 'vending')[], x: number, z: number, reach: number): { kind: KerbRide | 'bench' | 'vending'; x: number; y: number; z: number; turn: number } | null; take(kind: KerbRide, x: number, z: number): boolean; lead(x: number, y: number, z: number, turn: number, lean: (o: Object3D) => void, b: Bearing): void; leave(stay: boolean): void; /** one more, for somebody else */ lend(kind: Ride): Lent | null };
  /** the player is below the city, in light of this colour */
  under?(glow: Color, dt: number): void;
  /** others are here as well, and the time is the same for all of them */
  together?: boolean;
  /** the plan of the whole city, which lies between the houses of the horizon when they are seen from above */
  spread?(plan: HTMLCanvasElement, area: { x0: number; z0: number; x1: number; z1: number }): void;
  readonly fireworks?: { onBurst: ((metres: number, size: number) => void) | null };
  /** Nothing of the pieces that have come waits to be built or for its shaders. And: nobody looks, so all of it is done at once. */
  readonly whole?: boolean; hurry?(lens: PerspectiveCamera): Promise<void>;
  /** `floor` is the height of what the player is above; `post` turns the look of this picture into the one that is shown */
  draw(lens: PerspectiveCamera, x: number, y: number, z: number, floor: number, time: number, dt: number, post?: (own: PostParams) => PostParams): void;
  dispose(): void;
}

/** Seconds after which the time of the city begins anew for everybody: whole rounds of the traffic lights, and four times that of the cars (view/city/Cars.ts). */
export const HOUR = 3584;

/** Somebody or something beside the player that is no part of the loaded world, and what the button of a thing does with it. `title` is all that the button says. */
export interface Near { title: string; use(): void }
/** What moves in the world besides the player. */
export interface Extra { update(dt: number, x: number, z: number): void; /** something of it is still on the way */ readonly waits?: boolean; /** what somebody at x, z could run into */ solids?(x: number, z: number): readonly Solid[]; /** all of that, for the passers-by: another list whenever something has come or gone */ readonly stands?: readonly Solid[] | null; /** the player goes below the city or comes back: whoever has this goes on there and puts its figures in here, everything else waits */ dive?(to: Object3D): void }

export interface WorldOptions {
  /** everything else is fetched while somebody still thinks about who they are */
  hero: CharacterConfig | Promise<CharacterConfig>;
  source: Source;
  view(gr: GameRenderer): View | Promise<View>;
  start: { x: number; z: number; heading: number };
  /** where somebody would rather begin; where that is not possible any more, at the start */
  last?: { x: number; z: number; heading: number } | null;
  /** the buttons of the fight, for those in the street */
  controls?: { keys: KeyMap; pad: PadMap };
  /** what the mouse and the fingers are used on */
  area: HTMLElement;
  onThing(t: Thing | Near | null): void;
  /** also with nothing there: something may be open that the same button closes */
  onUse(t: Thing | null): void;
  /** Something is being read, and the button closes it before it does anything else. */
  reads?(): boolean;
  /** asked in every picture; what it gives comes before every thing */
  near?(): Near | null;
  /** the same for what comes after every thing */
  also?(): Near | null;
  /** the same below the city, where nothing of all that is */
  deep?(): Near | null;
  onMap(): void;
  /** The city is seen from above now, or not any more. */
  onAbove?(on: boolean): void;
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
/** What the player drives: how it moves, how it looks, which car it is, and for as long as it still comes down to them from where and since when. */
interface Wheel { kind: Ride; /** the player is just getting in or out */ climb?: Climb | null; q: Motion; b: Bearing; car: number; /** metres along the rails, and whether the timetable has taken over */ s: number; urged: boolean; comes: { t: number; /** seconds it needs */ long: number; x: number; y: number; z: number; yaw: number; pitch: number; bank: number; at: { x: number; y: number; z: number; yaw: number }; /** the way on foot to the door, and how many metres of it are done */ walk?: { way: readonly (readonly [number, number])[]; long: number; gone: number } } | null }
/** Somebody else takes the player along: first on foot to the door on the right, then the seat is asked for, then they get in. */
interface Mate { readonly host: Host; held: Held; /** where the car stood */ readonly at: Pose; walk: ReturnType<WorldSession['path']>; /** on the way up in the light of the airship: from where, and since when */ readonly up: { x: number; y: number; z: number; t: number; long: number; /** they had seen themselves from behind before they sat down in there, where that is no use */ behind?: boolean } | null; climb: Climb | null; now: Pose }
/** Metres a car may move before the player gives up on it. */
const GONE = 0.6;
/** Metres from which a car above the street hears somebody who wants to stop it; seconds in which it comes down, and in which somebody gets into one that stands. */
export const HAILS = 9; /** and for a moment after that from further away: the fast ones are gone in no time */ const HEARS = 20, COMES = 1.05, GETS_IN = 0.3;
/** Seconds in which a jump is not lost that comes a little too early, or a little too late after an edge. */
const EARLY = 0.13, LATE = 0.1;
/** Milliseconds between two presses that belong together. */
const TAP = 350;
/** Metres from somebody at the water within which a boat must be able to lie. */
const BERTH = 13;
/** Seconds without a look around, from which on the camera swings behind a vehicle that stands. */
const SWINGS = 90;
const FRAME = new Matrix4(), EYE = new Vector3();
/** Milliseconds after which the world begins even if it is not all there yet, and in how many steps the camera looks once around before. */
const PATIENCE = 60_000, TURN = 8, /** milliseconds for which everybody has to be here, how long that may take, and how long it may take until the pictures follow each other evenly */ CALM = 800, GATHERS = 20_000, EVENS = 5000;
/** A model or a picture is on its way. */
let fetching = false; DefaultLoadingManager.onStart = () => { fetching = true; }; DefaultLoadingManager.onLoad = () => { fetching = false; };
export class WorldSession {
  readonly ground = new Ground();
  readonly camera = new WorldCamera();
  /** silent where there is no city */
  readonly sound: CitySound;
  readonly mover: Mover;
  /** where boats can go, and the ground as the camera behind one knows it */
  readonly river = new River(); private readonly bed = this.river.above(this.ground); private readonly wide = coarse(this.ground);
  readonly chunks: Chunks;
  /** set by the screen, for admins only */
  cheats = { fly: false, speed: 1, leap: false };
  /** what a law of the city does to everybody who walks: how many times as fast, and how many times as strong a jump (guide/vote.ts) */
  gait = { speed: 1, leap: 1 };
  /** a controller asks for their panel; also set by the screen, for admins only */
  onCheats: (() => void) | null = null;
  /** an admin wants to fly or to stop it: three quick jumps, and two to end it */
  onFly: ((on: boolean) => void) | null = null;
  private taps = 0; private tapped = -Infinity;
  readonly extras: Extra[] = [];
  /** somebody watches: this looks for them until it says no or they walk */
  watch: ((lens: PerspectiveCamera) => boolean) | null = null;
  /** a drone with a camera that they steer from where they stand: it gets their hands, and the city is seen from right behind it */
  scout: Scout | null = null;
  /** rides on the elevated railway, and what is called when one begins or ends */
  readonly rail = new Passenger(); readonly under: Below;
  /** where the figures of the players are */
  private get scene(): Object3D { return this.under.on ? this.under.view!.world : this.view.world; } onRail: ((aboard: boolean) => void) | null = null; private leaves = false;
  /** the player sits in a taxi or a train and is taken along */
  get aboard(): boolean { return this.rail.aboard || !!this.cab?.aboard || !!this.mate; }
  /** beside whom the player sits, or is just about to */
  private mate: Mate | null = null; /** called when it comes to nothing: the seat was not to be had, or the driver has gone */ onLift: ((why: 'taken' | 'over') => void) | null = null;
  /** On the way to the seat beside somebody, or in it. */
  get along(): boolean { return !!this.mate; }
  /** where the own car is in this picture, for whoever rides along, and how far their door is open */
  pose: Pose | null = null; gate: () => number = () => 0; gates: () => Gates = () => [0, 0];
  /** fights in the street, where there are people */
  brawl: Brawl | null = null;
  /** what happens in the city for everybody, see view/Fest.ts */
  fest: Fest | null = null;
  /** what goes on here has music of its own */
  song: MusicId | null = null;
  /** tells the walls of lamps what the player has done */
  press: Newsdesk | null = null;
  /** only there while the world is live: nobody who still waits for it, or is already somewhere else, loses a key to it */
  private input: WorldInput | null = null;
  /** The pointer of the mouse has been given free with the wheel. */
  get mouseFree(): boolean { return !!this.input?.freed; }
  private readonly steps = new Steps('stepStone', (id, gain = 1, pan = 0, rate = 1) => { const { x, y, z } = this.mover; if (!this.sound.tread(x, y, z, gain * 0.7, pan, rate)) audio.play(id, { gain: gain * 0.7, pan, rate }); });
  private walker!: Walker;
  private readonly trace: Trace;
  /** what the player sits on, and how fast that goes */
  private seat: { kind: Seat } | null = null;
  private wheel: Wheel | null = null;
  /** seconds on a bench since the last rest that has counted */
  private rested = 0;
  /** called for every few seconds on a bench */
  onRest: (() => void) | null = null;
  /** a ride has ended at a place where nobody rides */
  onQuiet: ((/** nobody flies over it */ above?: boolean) => void) | null = null;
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
  private still = false; /** the world runs, but something hides it until all is there */ private hidden = false;
  /** seconds since somebody has looked around */
  private idle = 0;
  /** called after every picture, for what lies over it and moves with it */
  onFrame: ((now: number) => void) | null = null;

  private constructor(private readonly gr: GameRenderer, private readonly o: WorldOptions, readonly view: View) {
    this.mover = createMover(o.start.x, 0, o.start.z, o.start.heading); this.trace = new Trace(this.mover);
    this.camera.yaw = o.start.heading; this.under = new Below(gr);
    this.sound = new CitySound({ ground: this.ground, show: () => this.fest?.music ?? null, song: () => this.song, lively: (x, z) => view.districts?.at(x, z, 'klang') ?? 1, fountain: () => (view.districts?.at(FOUNTAIN.x, FOUNTAIN.z, 'platz', true) ?? 1) > 0.4, light: () => this.light, at: () => ({ y: this.mover.y, time: this.day }), people: () => view.people?.crowd.people ?? [], cars: () => view.cars?.traffic ?? null, cabs: () => (view.life ? [view.life.taxi, ...view.life.cabs] : []), robots: () => (view.life ? [...view.life.robots.seen, ...view.life.workers.all].filter((b) => b.there) : []), machines: () => (view.life ? machines(view.life, (x, z) => this.ground.height(x, z)) : []), vehicles: () => [...(view.rides?.near.map((r) => ({ ...r, kind: HULLS[r.kind] })) ?? []), ...(view.rides ? trainsNear(this.day, this.mover.x, this.mover.z).map((t) => ({ ...t, kind: 'tram' as const })) : [])], ride: () => { const { wheel, mate } = this; return mate?.host.sits ? { kind: mate.host.kind, speed: Math.abs(mate.now.speed), burn: mate.now.b.burn > 0.5, slide: Math.abs(mate.now.b.side) } : wheel ? { kind: wheel.kind, speed: Math.abs(wheel.q.speed), burn: wheel.q.burns, slide: Math.abs(wheel.q.side), revs: DRIVES[wheel.kind].gears > 1 ? wheel.q.revs : undefined } : null; } });
    this.sound.lean = gr.quality.id === 'LOW';
    if (view.fireworks) view.fireworks.onBurst = (metres, size) => this.sound.burst(metres, size);
    this.chunks = new Chunks(o.source, [this.ground, this.river, this.view, this.sound], this.view.sight[gr.quality.id]);
  }

  /** Builds the world around the start. Whatever goes wrong on the way, nothing of it is left behind. */
  static async open(gr: GameRenderer, o: WorldOptions): Promise<WorldSession> {
    const s = new WorldSession(gr, o, await o.view(gr));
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
    this.input = new WorldInput(this.o.area, this.o.controls?.keys, this.o.controls?.pad); this.input.onCommand = (c) => this.command(c); this.input.onTap = (at) => this.tap(at);
    this.picture(0, 0); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  /**
   * Has everything around the player fetched, built and drawn once in every direction, while something else lies over the world: whoever walks off afterwards waits for nothing more.
   * `tell` hears what is done, from 0 to 1. A slow device begins after PATIENCE all the same, and one without a graphics chip at once: it would need minutes.
   */
  async settle(tell: (share: number) => void, gone: () => boolean): Promise<void> {
    const { view, chunks, camera, mover: { x, z }, gr } = this; if (gr.software || !view.hurry) { tell(1); return; }
    const until = performance.now() + PATIENCE, yaw = camera.yaw, stops = () => this.gone || gone() || performance.now() > until;
    // a page in the background gets no pictures, but it goes on loading
    let last = performance.now(); const next = () => new Promise<void>((yes) => { const t = setTimeout(yes, 200); requestAnimationFrame(() => { clearTimeout(t); setTimeout(yes); }); }).then(() => { const now = performance.now(); this.clock += (now - last) / 1000; last = now; if (!stops()) chunks.update(x, z, this.clock * 1000); });
    for (;;) { const { here, all } = chunks.near(x, z); tell((here / all) * 0.5); if (here >= all || stops()) break; await next(); }
    // what comes only with its first picture brings more with it: done is it when no other shader has come for a whole turn, and nothing is on its way
    for (let i = 0, calm = 0, had = -1; (calm < TURN || i < TURN * 2) && !stops(); i++) {
      // a shader that takes for ever holds nobody up: what it belongs to is seen once it is there
      await Promise.race([view.hurry(camera.lens), new Promise((yes) => setTimeout(yes, until - performance.now()))]); if (stops()) break;
      camera.yaw = yaw + (i / TURN) * Math.PI * 2; this.picture(1 / 60, 0); const now = gr.gl.info.programs!.length; calm = now === had && view.whole && !fetching ? calm + 1 : 0; had = now;
      tell(0.5 + 0.5 * Math.min(1, i / (TURN * 2), Math.max(0.8, calm / TURN))); await next();
    }
    camera.yaw = yaw; tell(1);
  }
  /**
   * The world goes on behind whatever still lies over it until everybody who belongs here has come, nothing is on its way and the pictures follow each other evenly: whoever walks off then waits for nothing more.
   * `tell` hears how far that is, from 0 to 1. It never takes longer than GATHERS.
   */
  async gather(tell: (share: number) => void, gone: () => boolean): Promise<void> {
    const { view, gr } = this; if (gr.software || !view.hurry) { tell(1); return; }
    const from = performance.now(); let last = from, since = from, here = from, had = -1, gaps: number[] = []; this.hidden = true; this.input?.mute(true);
    while (!this.gone && !gone() && last - from < GATHERS) {
      await new Promise<void>((yes) => { const t = setTimeout(yes, 200); requestAnimationFrame(() => { clearTimeout(t); yes(); }); });
      const now = performance.now(), n = gr.gl.info.programs!.length; gaps.push(now - last); last = now; tell(1 - Math.exp((from - now) / 3000));
      if (n !== had || !view.whole || fetching || this.extras.some((e) => e.waits)) { had = n; since = here = now; gaps = []; continue; }
      if (now - since < CALM) continue;
      const sorted = [...gaps].sort((a, b) => a - b); if (now - here > EVENS || sorted.at(-1)! < sorted[sorted.length >> 1] * 2 + 8) break;
      since = now; gaps = [];
    }
    this.hidden = false; tell(1);
  }
  /** While the large map lies over it the world stands still, draws nothing and hears nobody. It goes on where it was. */
  hold(on: boolean) {
    this.jump++; this.change++;
    if (!this.input || on === this.still) return;
    this.still = on; this.input.mute(on); cancelAnimationFrame(this.raf);
    if (!on) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  }
  /** While a card lies over the world it goes on, but hears nobody. */
  listen(on: boolean) { if (!on) this.jump++; this.change++; this.input?.mute(!on || this.still || this.hidden); }
  /** Nothing of the world runs, is drawn or listens until `resume`: somebody else has the picture. */
  pause() { this.hold(true); }
  /** Goes on, if wanted somewhere else, as soon as there is ground to stand on. */
  async resume(at?: { x: number; z: number; heading: number }): Promise<void> {
    try { if (at) await this.jumpTo(at.x, at.z, at.heading); } finally { this.hold(false); }
  }
  /** Whether somebody else has the picture. When that ends, a jump that was begun before is given up. */
  get paused(): boolean { return this.still; }
  /** Seconds the world has been running. */
  get time() { return this.day; }
  /** Seconds by the clock of the server, or of this device for whoever is alone. */
  get now(): number { return this.ahead === null ? Date.now() / 1000 : performance.now() / 1000 + this.ahead; }
  /** From now on the city runs as it does for everybody: `now` is the time of the server in milliseconds. Null: alone, and it just goes on. The message that has come fastest is right. */
  sync(now: number | null) { this.ahead = now === null ? null : Math.max(this.ahead ?? -Infinity, (now - performance.now()) / 1000); this.view.together = now !== null; }
  /** Where their head is, for the camera of the press. It keeps its distance from a car, and from what flies even more. */
  get face(): Face { const { x, y, z, heading } = this.mover, sits = !!this.seated || !!this.along, rides = sits && this.seated !== 'bench'; return { x, y: y + (sits ? 1.15 : 1.6 * this.walker.view.body.anim.stature.scale), z, heading, far: this.aboard ? 4 : rides ? 2.6 : 1 }; }
  /** The own figure with its shadow. There is none any more when a film ends because the world has ended. */
  figure(visible: boolean) { const { parent } = this.walker.view.group; if (parent) parent.visible = visible; }
  /** Puts the player on the nearest free place there, once its ground is loaded; false if nobody waits for it any more. Fails where there is none; the player then stays where they are. */
  async jumpTo(x: number, z: number, heading = this.mover.heading): Promise<boolean> {
    const mine = ++this.jump; this.rise(true); this.sinks = null; if (this.under.on) this.surface();
    if (!this.ground.has(keyOf(chunkOf(x), chunkOf(z)))) await this.chunks.first(x, z);
    if (this.gone || mine !== this.jump) return false;
    // from here on nothing may wait: the next picture would forget the piece again, which is far away from where the player still is
    const at = standing(this.ground, x, z);
    if (!at) throw new Error('Dort ist kein Platz.');
    this.scout?.recall(); Object.assign(this.mover, at, { vx: 0, vy: 0, vz: 0, heading, grounded: true }); this.rail.quit(); this.camera.yaw = heading; this.trace.reset(); this.acc = 0;
    return true;
  }
  /** Puts the player down at the other end of a lift, at once: both ends are loaded. */
  lift(at: { x: number; y: number; z: number; heading: number }) {
    this.jump++; Object.assign(this.mover, at, { vx: 0, vy: 0, vz: 0, grounded: true }); this.camera.yaw = at.heading; this.trace.reset(); this.acc = 0;
  }
  /** Everything of the players goes to the city, or to what lies below it. */
  private move(down: boolean) { const { under, ground } = this; under.on = down; ground.deep = down ? under.ground : null; if (!down) under.leave(); this.walker.addTo(this.scene); for (const e of this.extras) e.dive?.(this.scene); this.view.people?.dive(down ? this.scene : null); this.sound.hush(down); this.watch = null; this.thing = null; this.o.onThing(null); }
  /** Through the middle of a passage: the same steps go on in its other half, and the camera looks the same way as before. */
  private pass(way: { from: End; to: End }) {
    const { mover: m, camera } = this, { turn, ...at } = across(way, m.x, m.y, m.z), s = Math.sin(turn), c = Math.cos(turn); Object.assign(m, at, { vx: m.vx * c + m.vz * s, vz: m.vz * c - m.vx * s, heading: m.heading + turn }); camera.yaw += turn; this.move(!!way.to.line); this.trace.reset(); this.acc = 0;
  }
  /** Where the player is, or the nearest stairs for whoever is below: from there they go on the next time. */
  get stand(): { x: number; z: number; heading: number } { const { mover: m } = this, d = this.under.on && doorNear(m.x, m.z, Infinity); return d ? { x: d.mouth.x - Math.sin(d.yaw) * 2, z: d.mouth.z - Math.cos(d.yaw) * 2, heading: d.yaw + Math.PI } : m; }
  /** Whoever is below is in the street above again, wherever that is. */
  private surface() { const { mover: m } = this; this.move(false); this.under.light = 1; m.y = this.ground.top(m.x, m.z) ?? m.y; this.trace.reset(); }
  /** Somebody else goes on from here, as soon as their figure is there; false if nobody waits for it any more. Fails where it cannot be loaded; the old one then stays. */
  async dress(hero: CharacterConfig): Promise<boolean> {
    const mine = ++this.change, wanted = () => !this.gone && mine === this.change, v = await FighterView.load(hero, buildFighterDef(hero), 0, 0, this.gr.quality);
    if (wanted()) await this.gr.upload(v.model.textures);
    if (!wanted()) { v.dispose(); return false; }
    const old = this.walker;
    this.figure(false); this.walker = new Walker(v).wear(this.worn).addTo(this.scene);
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
      // on the half that is nearer, or on the other one when somebody sits there
      const near = ((m.x - x) * Math.cos(turn) - (m.z - z) * Math.sin(turn) < 0 ? -1 : 1) * 0.42, half = (side: number) => [x + Math.cos(turn) * side + Math.sin(turn) * 0.02, z - Math.sin(turn) * side + Math.cos(turn) * 0.02] as const;
      const free = [half(near), half(-near)].find(([px, pz]) => !this.under.on || !this.under.folk.sitting(px, pz)); if (!free) return false; [x, z] = free;
    } else if (isShut(kind) || isSky(kind) || calm(x, z) || !view.props?.take(kind, x, z)) return false;
    const climb = kind === 'bench' ? null : this.climber(kind, { x, y, z, yaw: turn }); this.camera.glide(m.x - x, m.y - y, m.z - z); Object.assign(m, { x, y, z, vx: 0, vy: 0, vz: 0, heading: turn, grounded: true }); this.trace.reset(); this.seat = { kind }; this.wheel = kind === 'bench' ? null : { kind, climb, q: still(), b: new Bearing(kind), car: 0, s: 0, urged: false, comes: null }; this.idle = 1; this.rested = 0; this.camera.yaw = turn; return true;
  }
  private heard = 0;
  /** What somebody could get into here: a car, a tram or a boat; with `high` what flies high above them. */
  hail(high = false): Offer | null { return high ? this.flyer() : this.car() ?? this.hull(); }
  /** where what flies high would land, as seen from where */
  private field: { x: number; z: number; until: number; kind: Ride; at: { x: number; y: number; z: number } | null } | null = null;
  private land(o: Offer<SkyRide>): { x: number; y: number; z: number } | null {
    const { mover: m, field: f, ground, clock } = this, { x, y, z } = m; if (o.kind === 'sky-ship') return { x, y, z };
    if (f && clock < f.until && f.kind === o.kind && Math.hypot(f.x - x, f.z - z) < 0.5) return f.at;
    let at: { x: number; y: number; z: number } | null = null;
    for (let r = 2.6; r < 16 && !at; r += 1.6) for (let i = 0; i < 14 && !at; i++) {
      const a = m.heading + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.45, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, h = ground.height(px, pz);
      if (h !== null && Math.abs(h - y) < 1.6 && h > (this.river.level(px, pz) ?? -Infinity) && !calm(px, pz) && fits(ground, o.kind, px, pz, o.yaw)) at = { x: px, y: h, z: pz };
    }
    this.field = { x, z, until: clock + 0.7, kind: o.kind, at }; return at;
  }
  private flyer(): Offer<SkyRide> | null {
    const { mover: { x, y, z, grounded }, ground } = this; if (this.seat || !grounded || calm(x, z)) return null; const o = this.view.sky?.nearest(x, z); if (!o) return null; if (!o.flies) return Math.abs(o.y - y) < 1.6 ? o : null;
    // nobody is fetched out of a house or from below a bridge
    let open = true; ground.near(x, z, 0.4, (s) => { if (s.top > y + 2.5) open = false; }); return open && this.land(o) ? o : null;
  }
  /** where the boat that was asked about last would come to, as seen from where */
  private berth: { x: number; z: number; until: number; at: ReturnType<River['moor']> } | null = null;
  private moor(o: Offer): ReturnType<River['moor']> {
    const { x, z } = this.mover, { berth: b, clock } = this; if (b && clock < b.until && Math.hypot(b.x - x, b.z - z) < 0.5) return b.at;
    const at = this.river.moor(this.ground, x, z, o.yaw, BERTH); this.berth = { x, z, until: clock + 0.7, at }; return at;
  }
  private hull(): Offer<HullRide> | null {
    const { x, y, z, grounded } = this.mover; if (this.seat || !grounded || calm(x, z)) return null; const o = this.view.rides?.nearest(this.day, x, z);
    return o && y - o.y > -1.5 && y - o.y < (o.kind === 'tram' ? 1.5 : 6) && (!o.flies || this.moor(o)) ? o : null;
  }
  /** The nearest car somebody could get into here, and only where it has room to come down. */
  private car(): Offer<CarRide> | null {
    const { x, y, z } = this.mover, { cars } = this.view; if (!cars || this.seat || !this.mover.grounded || calm(x, z)) return null;
    const o = cars.nearest(x, z, this.clock < this.heard ? HEARS : HAILS), good = o && Math.abs((o.flies ? this.ground.height(o.x, o.z) ?? Infinity : o.y) - y) < 1.6 && (!o.flies || this.place(o)) ? o : null;
    if (good && Math.hypot(good.x - x, good.z - z) < HAILS) this.heard = this.clock + 1.2; return good;
  }
  /** Where it comes down: on the road below it, a little further on when it is fast. */
  private place(o: Offer<CarRide>): { x: number; y: number; z: number } | null {
    const s = Math.sin(o.yaw), c = Math.cos(o.yaw), run = Math.min(4, (this.view.cars?.pace(o.car) ?? 0) * 0.45);
    for (const [l, a] of [[run, 0], [0, 0], [-2.5, 0], [run, 1.5], [run, -1.5]]) { const x = o.x + s * l + c * a, z = o.z + c * l - s * a, y = this.ground.height(x, z); if (y !== null && !calm(x, z) && fits(this.ground, o.kind, x, z, o.yaw)) return { x, y, z }; }
    return null;
  }
  /** Stops a car and gets in. Whoever has driven it so far is glad to get away. */
  board(o: Offer): boolean {
    if (isSky(o.kind)) return this.boardSky(o as Offer<SkyRide>);
    if (isHull(o.kind)) return this.boardHull(o as Offer<HullRide>); const car = o as Offer<CarRide>;
    const at = o.flies ? this.place(car) : { x: o.x, y: o.y - DRIVES[o.kind].float, z: o.z }; if (this.seat || !at || !this.view.cars?.take(car)) return false;
    this.seat = { kind: o.kind }; this.wheel = { kind: o.kind, q: still(), b: new Bearing(o.kind), car: o.car, s: 0, urged: false, comes: { t: o.flies ? 0 : COMES - GETS_IN, long: COMES, x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: o.pitch, bank: o.bank, at: { ...at, yaw: o.yaw }, walk: this.path(o.kind as CarRide, { ...at, yaw: o.yaw }) } };
    this.mover.vx = this.mover.vz = 0; this.trace.reset(); return true;
  }
  /** Takes over a tram as it drives, or calls a boat to the bank. */
  private boardHull(o: Offer<HullRide>): boolean {
    const { mover: m, view } = this, { kind, x, y, z, yaw } = o, at = o.flies ? this.moor(o) : { x, y, z, yaw }; if (this.seat || !at || !view.rides?.take(o)) return false;
    const w: Wheel = this.wheel = { kind, q: still(), b: new Bearing(kind), car: o.car, s: 0, urged: false, comes: null }; this.seat = { kind }; this.berth = null;
    if (kind === 'tram') w.s = services()[0].line.near(x, z);
    // one that stands is entered through its door, one that drives is taken over as it is
    const walk = kind === 'tram' && (o.pace ?? 0) < 0.3 && this.toDoor({ x, y, z, yaw });
    if (walk) { w.comes = { t: 0, long: 0, x, y, z, yaw, pitch: 0, bank: 0, at, walk }; m.vx = m.vz = 0; this.trace.reset(); return true; }
    if (kind === 'tram') { w.q.speed = o.pace ?? 0; this.enter({ x, y, z, yaw }); m.vx = Math.sin(yaw) * w.q.speed; m.vz = Math.cos(yaw) * w.q.speed; return true; }
    const long = o.flies ? Math.min(4, 1 + Math.hypot(at.x - x, at.z - z) / 9) : GETS_IN;
    w.comes = { t: 0, long, x, y, z, yaw, pitch: 0, bank: 0, at }; m.vx = m.vz = 0; this.trace.reset(); return true;
  }
  /** Calls down what flies high, or lets the airship take somebody up in its light. */
  private boardSky(o: Offer<SkyRide>): boolean {
    const { mover: m, view } = this, { kind, x, y, z, yaw } = o, at = o.flies ? this.land(o) : { x, y, z }; if (this.seat || !at || !view.sky?.taken.take(o)) return false;
    this.seat = { kind }; this.field = null; this.wheel = { kind, q: still(), b: new Bearing(kind), car: o.car, s: 0, urged: false, comes: { t: 0, long: o.flies ? Math.max(1.8, Math.min(5.5, Math.hypot(x - at.x, y - at.y, z - at.z) / 24)) : GETS_IN, x, y, z, yaw, pitch: o.pitch, bank: o.bank, at: { ...at, yaw }, ...(kind === 'sky-car' && { walk: this.path(kind, { ...at, yaw }) }) } };
    m.vx = m.vz = 0; this.trace.reset(); return true;
  }
  /** The place in front of the door of a tram, on the side where the player is. */
  private stop(at: { x: number; y: number; z: number; yaw: number }) { this.obstacles(); return platform(at, this.mover, (x, z) => { const p = standing(this.ground, x, z); return p && Math.hypot(p.x - x, p.z - z) < 0.5 ? p : null; }); }
  /** On foot to that place, around the front of the tram where it is in the way; null where nobody can stand there. */
  private toDoor(at: { x: number; y: number; z: number; yaw: number }) {
    const { mover: m } = this, { x, z, yaw } = at, to = this.stop(at); if (!to) return null;
    const s = Math.sin(yaw), c = Math.cos(yaw), wide = (m.x - x) * c - (m.z - z) * s, side = (to.x - x) * c - (to.z - z) * s, bow = 11.4, way: [number, number][] = [[m.x, m.z], ...(wide * side < 1.7 * Math.abs(side) ? [[x + c * side + s * bow, z - s * side + c * bow] as [number, number]] : []), [to.x, to.z]];
    return { way, long: way.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0), 0), gone: 0 };
  }
  /** Where somebody gets out of a boat or a tram that lies there, seen from it: the bank, or in front of a door; null where there is nothing of that. */
  private exit(kind: HullRide, at: { x: number; y: number; z: number; yaw: number }): Vector3 | null {
    this.obstacles(); const tram = kind === 'tram', to = tram ? this.stop(at) : this.river.shore(this.ground, at.x, at.z, 1.8, LANDS); return to && (tram ? atDoor : ashore)(at, to);
  }
  /** On foot around the car to the door of its driver, or to that of a guest; undefined where nobody can stand there. */
  private path(kind: DoorRide | Pillion, { x, y, z, yaw }: { x: number; y: number; z: number; yaw: number }, guest = false) {
    const { mover: m } = this, s = Math.sin(yaw), c = Math.cos(yaw), d = DRIVES[kind], [u, v] = beside(kind, guest), to = [Math.abs(u), v] as const, g = guest ? -1 : 1, a = ((m.x - x) * c - (m.z - z) * s) * g, l = (m.x - x) * s + (m.z - z) * c, wide = d.wide + 0.5, long = d.long + d.wide + 0.5;
    const spot = (u: number, v: number) => [x + c * u * g + s * v, z - s * u * g + c * v] as const, end = spot(...to), h = this.ground.height(...end); if (h === null || Math.abs(h - y) > 0.6) return undefined;
    const on = a < to[0] - 0.15, over = l + to[1] >= 0 ? 1 : -1, way = [[m.x, m.z] as const, ...(on ? [...(Math.abs(l) < long ? [spot(-wide, over * long)] : []), spot(wide, over * long)] : []), end];
    return { way, long: way.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0), 0), gone: 0 };
  }
  /** One picture of that way; true when they have arrived. */
  private strolls(w: NonNullable<NonNullable<Wheel['comes']>['walk']>, dt: number): boolean {
    const { mover: m } = this, pace = Math.max(2.6, w.long / 2); w.gone = Math.min(w.long, w.gone + pace * dt); let left = w.gone, i = 1; const far = (n: number) => Math.hypot(w.way[n][0] - w.way[n - 1][0], w.way[n][1] - w.way[n - 1][1]);
    while (i < w.way.length - 1 && left > far(i)) left -= far(i++); const l = far(i) || 1, dx = (w.way[i][0] - w.way[i - 1][0]) / l, dz = (w.way[i][1] - w.way[i - 1][1]) / l, there = w.gone >= w.long, x = w.way[i - 1][0] + dx * left, z = w.way[i - 1][1] + dz * left;
    Object.assign(m, { x, z, y: this.ground.height(x, z) ?? m.y, vx: there ? 0 : dx * pace, vz: there ? 0 : dz * pace, vy: 0, grounded: true, ...(w.long > 0.3 && { heading: Math.atan2(dx, dz) }) }); this.trace.reset(); return there;
  }
  /** How the player gets into something from where they stand. */
  private climber(kind: Ride, at: { x: number; y: number; z: number; yaw: number }): Climb {
    const { mover: m } = this, s = Math.sin(at.yaw), c = Math.cos(at.yaw), dx = m.x - at.x, dz = m.z - at.z, from = new Vector3(dx * c - dz * s, m.y - at.y - (isCar(kind) ? DRIVES[kind].float : 0), dx * s + dz * c), side = from.x < 0 ? -1 : 1;
    if (!hasDoor(kind)) { from.x = side * Math.min(0.9, Math.max(0.45, Math.abs(from.x))); from.z = Math.min(0.5, Math.max(-0.9, from.z)); from.y = Math.min(0.2, Math.max(-0.2, from.y)); }
    const yaw = m.heading - at.yaw; return { k: 0, out: false, from, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
  }
  /** Gets out or off the way it is done: with the door, and one leg after the other. Where there is no time or no room for that, at once. */
  getOff() {
    if (this.mate) { this.getDown(this.mate); return; }
    const { wheel: w, mover: m } = this; if (!w || w.comes || (isSky(w.kind) && w.kind !== 'sky-car') || this.brawl?.holds || Math.hypot(m.vx, m.vz) > 3.5) { this.rise(); return; }
    if (w.climb?.out) return; if (w.climb) { w.climb = { ...w.climb, out: true }; return; }
    if (isHull(w.kind)) { const from = this.exit(w.kind, { ...m, yaw: m.heading }); if (!from) { this.rise(); return; } m.vx = m.vz = 0; w.q.speed = w.q.side = w.q.turn = 0; w.climb = { k: 1, out: true, from, yaw: 0 }; return; }
    const s = Math.sin(m.heading), c = Math.cos(m.heading), [a, l] = beside(w.kind), x = m.x + c * a + s * l, z = m.z - s * a + c * l; this.obstacles(); const at = standing(this.ground, x, z);
    if (!at || Math.hypot(at.x - x, at.z - z) > 0.05 || Math.abs(at.y - m.y) > 0.5) { this.rise(); return; }
    m.vx = m.vy = m.vz = 0; if (isSky(w.kind)) m.y = at.y; w.q.speed = w.q.side = 0; w.climb = { k: 1, out: true, from: new Vector3(a, at.y - m.y - (isCar(w.kind) ? DRIVES[w.kind].float : 0), l), yaw: 0 };
  }
  /** Goes to the seat beside somebody. */
  join(host: Host): boolean {
    const now = host.pose(0), h = held(host.kind, true); if (!now || !h || this.seat || this.aboard || this.sinks || calm(this.mover.x, this.mover.z)) return false;
    const { x, y, z } = this.mover, { kind } = host; this.obstacles(); const walk = kind === 'sky-ship' || isBoat(kind) ? undefined : kind === 'tram' ? this.toDoor(now) : this.path(kind, now, true); if (walk === null) return false;
    this.mate = { host, held: h, at: now, now, walk, climb: null, up: kind !== 'sky-ship' ? null : { x, y, z, t: 0, long: Math.max(2, Math.min(5.5, (now.y - y) / 28)) } }; this.mover.vx = this.mover.vz = 0; this.trace.reset(); return true;
  }
  /** Gets out of it again: with the door while it stands, otherwise at once. */
  private getDown(a: Mate) {
    const { host, now: p } = a, s = Math.sin(p.yaw), c = Math.cos(p.yaw), [u, l] = beside(host.kind, true), x = p.x + c * u + s * l, z = p.z - s * u + c * l; if (!host.sits || Math.abs(p.speed) > 3.5) { this.part(); return; }
    if (a.climb) { a.climb = { ...a.climb, out: true }; return; }
    if (isHull(host.kind)) { const from = this.exit(host.kind, p); if (from) a.climb = { k: 1, out: true, from, yaw: 0 }; else this.part(); return; }
    this.obstacles(); const at = standing(this.ground, x, z); if (!at || Math.hypot(at.x - x, at.z - z) > 0.05 || Math.abs(at.y - p.y) > 0.5) { this.part(); return; }
    a.climb = { k: 1, out: true, from: new Vector3(u, at.y - p.y - (isCar(host.kind) ? DRIVES[host.kind].float : 0), l), yaw: 0 };
  }
  /** One picture of the way up; true when they are there. */
  private floats(up: NonNullable<Mate['up']>, to: Pose, dt: number): boolean {
    up.t += dt; const k = Math.min(1, up.t / up.long), e = k * k * (3 - 2 * k), side = e * e; Object.assign(this.mover, { x: up.x + (to.x - up.x) * side, y: up.y + (to.y - up.y) * e, z: up.z + (to.z - up.z) * side, vx: 0, vy: 0, vz: 0, grounded: false }); this.trace.reset(); return k >= 1;
  }
  /** The ride is over: they stand beside the car, where there is room. */
  private part() {
    const { mate: a, mover: m, camera } = this; if (!a) return; const { host: { kind, sits }, now: p, climb } = a; this.mate = null; a.host.leave(); a.host.sits = false; if (a.up?.behind && camera.perspective === 'first') camera.swap(); m.vx = m.vz = 0; camera.rush = camera.away = 0; this.faced = null; this.trace.reset(); if (!sits && !a.up) return;
    if (isHull(kind)) { const { near, far } = this.landing(kind, climb), to = near ?? far(); if (to) this.stepOff(to, !!climb?.out); return; }
    const { x, y, z } = m, s = Math.sin(p.yaw), c = Math.cos(p.yaw), d = DRIVES[kind], [u, v] = beside(kind, true), w = d.wide + 0.55, l = d.long + d.wide + 0.6; this.obstacles();
    let to: { x: number; y: number; z: number } | null = null; for (const [e, f] of [[u, v], [-w, 0], [w, 0], [0, -l], [0, l]]) { const px = x + c * e + s * f, pz = z - s * e + c * f, at = standing(this.ground, px, pz); if (at && Math.hypot(at.x - px, at.z - pz) < 0.5 && Math.abs(at.y - y) < 0.8) { to = at; break; } }
    // high in the air they are set down as gently as whoever flies it
    to ??= isSky(kind) ? this.below(x, z) : standing(this.ground, x, z); if (to && isSky(kind) && y - to.y > 1.5) { this.lower(to); return; } if (to) { Object.assign(m, to, { vy: 0, grounded: true }); camera.glide(x - m.x, y - m.y, z - m.z); this.trace.reset(); }
  }
  /** One picture of it; false when nobody takes the player along. */
  private rides(dt: number, turned: boolean): boolean {
    const { mate: a, mover: m, camera } = this; if (!a) return false; const { host, at } = a, p = host.pose(dt), over = (why?: 'taken' | 'over') => { this.part(); if (why) this.onLift?.(why); return false; };
    if (this.cheats.fly || this.brawl?.holds) return over();
    if (!p || host.state === 'no' || host.state === 'gone' || calm(p.x, p.z)) return over(a.climb?.out ? undefined : host.state === 'no' ? 'taken' : 'over');
    this.idle = turned ? 0 : this.idle + dt;
    if (!host.sits) {
      // nobody runs after a car
      if (a.up ? !this.floats(a.up, p, dt) : Math.hypot(p.x - at.x, p.z - at.z) > GONE) return a.up ? true : over('over');
      if (a.walk && !this.strolls(a.walk, dt)) return true; m.vx = m.vz = 0;
      if (host.state === 'free') host.ask(); if (host.state !== 'ours') return true;
      if (isHull(host.kind)) { const from = (isBoat(host.kind) ? ashore : atDoor)(p, m), yaw = m.heading - p.yaw; a.climb = from && { k: 0, out: false, from, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) }; } else if (a.walk) a.climb = this.climber(host.kind, p); if (host.seat) a.held = held(host.kind, true, host.seat) ?? a.held; host.sits = true; this.enter(p); this.idle = 1; if (a.up) { a.up.behind = camera.perspective === 'third'; if (a.up.behind) camera.swap(); camera.yaw = p.yaw + a.held.turn; } else camera.yaw = p.yaw + Math.atan2(Math.sin(camera.yaw - p.yaw), Math.cos(camera.yaw - p.yaw));
    }
    a.now = p; if (p.out && !a.climb?.out) this.getDown(a); if (a.climb && climbOn(a.climb, host.kind, dt, a.held.post)) { if (a.climb.out) return over(); a.climb = null; }
    Object.assign(m, { x: p.x, y: p.y, z: p.z, vx: Math.sin(p.yaw) * p.speed, vy: 0, vz: Math.cos(p.yaw) * p.speed, heading: p.yaw, grounded: true }); this.trace.reset();
    const d = DRIVES[host.kind], first = camera.perspective === 'first'; camera.away = d.away; camera.hull = isSky(host.kind) ? null : { ...d, yaw: p.yaw }; camera.rush = Math.max(0, p.speed - 5) / Math.max(12, d.top);
    if (first && this.faced !== null) camera.turn(Math.atan2(Math.sin(p.yaw - this.faced), Math.cos(p.yaw - this.faced)), 0); this.faced = p.yaw; if (!first && p.speed > 0.8) this.gaze(dt, p.yaw); return true;
  }
  /** The player is just getting in or out: true for the way out, which the others have to hear of. */
  get leaving(): boolean { return !!(this.wheel ?? this.mate)?.climb?.out; }
  /** It is still coming. */
  get coming(): boolean { return !!this.wheel?.comes; }
  /** Somebody flies it: then up and down have keys. */
  get soars(): boolean { return isSky(this.seat?.kind); }
  /** Gets out of what flies. True when it stands on the ground, where it stays and one steps out beside it; everywhere else it goes back into the sky, and whoever has left it is set down gently. */
  private alight({ kind, comes }: Wheel): boolean {
    const { mover: m, ground, river, view } = this, h = ground.height(m.x, m.z), wet = h === null || h < (river.level(m.x, m.z) ?? -Infinity), stands = !comes && kind !== 'sky-ship' && !wet && m.y - h < 1.5 && !calm(m.x, m.z);
    if (stands) { m.y = h; view.sky?.taken.lead({ x: m.x, y: h, z: m.z, yaw: m.heading }); }
    view.sky?.taken.leave(stands, this.day); if (stands) return true;
    this.seat = this.wheel = null; this.camera.rush = 0; if (comes && kind !== 'sky-ship') return false;
    const to = this.below(m.x, m.z); if (to) this.lower(to); return false;
  }
  /** Where somebody comes down who leaves it up there: on the bank when there is water. */
  private below(x: number, z: number) { const { ground, river } = this, h = ground.height(x, z); return (h === null || h < (river.level(x, z) ?? -Infinity) ? river.shore(ground, x, z, 0.5, 120, 9) : null) ?? standing(ground, x, z); }
  private lower(to: { x: number; y: number; z: number }) { const { x, y, z } = this.mover; this.sinks = { x, y, z, to, t: 0, long: Math.max(0.6, Math.min(9, 1 + Math.sqrt(Math.max(0, y - to.y)) * 0.5)) }; }
  private sinks: { x: number; y: number; z: number; to: { x: number; y: number; z: number }; t: number; long: number } | null = null;
  /** One step of the way down: first over the place, then slower and slower. */
  private sink(s: NonNullable<WorldSession['sinks']>) {
    s.t += STEP_SECONDS; const k = Math.min(1, s.t / s.long), u = Math.min(1, k / 0.5), a = u * u * (3 - 2 * u), v = 1 - (1 - k) ** 2, { mover: m } = this;
    this.trace.by(() => { const y = s.y + (s.to.y - s.y) * v; Object.assign(m, { x: s.x + (s.to.x - s.x) * a, z: s.z + (s.to.z - s.z) * a, vx: 0, vz: 0, vy: Math.max(-6, (y - m.y) / STEP_SECONDS), y, grounded: k >= 1 }); }, this.ground);
    if (k >= 1) { m.vy = 0; this.sinks = null; this.view.fx?.land(m.x, m.y, m.z, 0.5, 2); }
  }
  /** The player now sits in it, and the picture glides there. */
  private enter(at: { x: number; y: number; z: number; yaw: number }) {
    const { mover: m } = this; this.camera.glide(m.x - at.x, m.y - at.y, m.z - at.z); Object.assign(m, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, heading: at.yaw, grounded: true }); this.trace.reset(); this.idle = SWINGS; // the bank is in the way of the camera: it swings behind at once, unless the player looks elsewhere
  }
  /** Somebody else has got into the same one a moment earlier. */
  lose() { if (isSky(this.wheel?.kind)) this.view.sky?.taken.lose(); else if (isHull(this.wheel?.kind)) this.view.rides?.lose(); else return; this.rise(true); }
  /** the timetable has taken over the tram: it has stood too long */
  get urged(): boolean { return !!this.wheel?.urged; }
  /** what the player drives just now, for the dials: metres a second, the tank of the turbo, whether it drifts */
  get dials(): { kind: Ride; speed: number; tank: number; burns: boolean; drifts: boolean; car: number; gear: number; revs: number } | null { const { wheel: w } = this; return w && !w.comes ? { kind: w.kind, speed: Math.abs(w.q.speed), tank: w.q.tank, burns: w.q.burns, drifts: this.mover.grounded && Math.abs(w.q.side) > 1.6, car: w.car, gear: w.q.gear, revs: w.q.revs } : null; }
  /** The player sits inside of something, where nobody sees them. */
  get inside(): boolean { return !!this.wheel && isShut(this.wheel.kind) && !this.wheel.comes; }
  /** Gets up or off; what was ridden stays there, unless it would stand at a place of silence. Out of a boat only where there is a bank, and otherwise only when it `must` be. */
  rise(must = false) {
    this.part();
    const { seat, wheel, mover: m } = this; if (!seat) return;
    if (wheel && isHull(wheel.kind)) { this.disembark(wheel, must); return; }
    if (wheel && isSky(wheel.kind) && !this.alight(wheel)) return;
    const { x: x0, y: y0, z: z0 } = m; this.seat = this.wheel = null; this.camera.rush = 0;
    if (wheel && isCar(wheel.kind)) { const { comes } = wheel; if (comes) this.view.cars?.lead({ ...comes.at, y: comes.at.y + DRIVES[wheel.kind].float, pitch: 0, bank: 0 }); this.view.cars?.leave(comes ? !calm(comes.at.x, comes.at.z) : !calm(m.x, m.z)); if (comes) return; m.vx = m.vz = 0; } else if (wheel && isSky(wheel.kind)) m.vx = m.vy = m.vz = 0; else if (wheel) { this.view.props?.leave(!calm(m.x, m.z)); m.vx = m.vz = 0; }
    // beside it, where there is room
    const s = Math.sin(m.heading), c = Math.cos(m.heading), d = wheel && (isCar(wheel.kind) || isSky(wheel.kind)) ? DRIVES[wheel.kind] : null, w = d ? d.wide + 0.55 : 0.7, door = wheel ? beside(wheel.kind) : [0.7, 0], l = d ? d.long + d.wide + 0.6 : 0.7, out = seat.kind === 'bench' ? [[s * 0.55, c * 0.55]] : [[c * door[0] + s * door[1], -s * door[0] + c * door[1]], [c * w, -s * w], [-c * w, s * w], [-s * l, -c * l], [s * l, c * l]];
    if (d) this.obstacles(); if (this.under.on) { m.x += out[0][0]; m.z += out[0][1]; } else for (const [dx, dz] of out) { const at = standing(this.ground, m.x + dx, m.z + dz); if (at && Math.hypot(at.x - m.x, at.z - m.z) < Math.max(w, l) + 0.5 && Math.abs(at.y - m.y) < 0.6) { Object.assign(m, at); break; } }
    this.camera.glide(x0 - m.x, y0 - m.y, z0 - m.z); this.trace.reset();
  }
  /** Where whoever is in a boat or a tram comes to stand: close by, or else `far`, where they are brought to. */
  private landing(kind: HullRide, climb: Climb | null | undefined): { near: { x: number; y: number; z: number } | null; far(): { x: number; y: number; z: number } | null } {
    const { mover: m, ground, river } = this, s = Math.sin(m.heading), c = Math.cos(m.heading); this.obstacles(); let to: { x: number; y: number; z: number } | null = null;
    if (kind === 'tram' && climb?.out) { const { x, z } = climb.from, y = ground.height(m.x + c * x + s * z, m.z - s * x + c * z); if (y !== null) to = { x: m.x + c * x + s * z, y, z: m.z - s * x + c * z }; }
    if (to) { /* where they have stepped down */ } else if (kind === 'tram') for (const [side, l] of [[2.3, 8], [-2.3, 8], [2.3, 5], [-2.3, 5], [2.3, 0], [-2.3, 0]]) { const x = m.x + c * side + s * l, z = m.z - s * side + c * l, at = standing(ground, x, z); if (at && Math.hypot(at.x - x, at.z - z) < 1.2) { to = at; break; } }
    else to = river.shore(ground, m.x, m.z, 1.8, LANDS);
    // whoever has to get out in the middle of the river is brought to its bank
    return { near: to, far: () => (kind === 'tram' ? standing(ground, m.x, m.z) : river.shore(ground, m.x, m.z, 1.8, 90, 9)) };
  }
  private stepOff(at: { x: number; y: number; z: number }, /** the way they have jumped */ leapt: boolean) {
    const { mover: m } = this; this.camera.glide(m.x - at.x, m.y - at.y, m.z - at.z); Object.assign(m, at, { vx: 0, vy: 0, vz: 0, grounded: true, ...(leapt && { heading: Math.atan2(at.x - m.x, at.z - m.z) }) }); this.trace.reset();
  }
  private disembark({ kind, comes, climb }: Wheel, must: boolean) {
    const { mover: m, view } = this, go = () => { this.seat = this.wheel = null; this.camera.rush = 0; };
    if (comes) { go(); view.rides?.leave(false, this.day); return; }
    const { near, far } = this.landing(kind as HullRide, climb); if (!near && !must) return;
    const to = near ?? far(); go(); view.rides?.leave(!!near && !calm(m.x, m.z), this.day); this.stepOff(to ?? { x: m.x, y: m.y, z: m.z }, !!climb?.out);
  }
  cover(finger: number) { this.input?.cover(finger); }
  climb(up: number, finger: number) { this.input?.climb(up, finger); }
  stats() { return this.gr.frameStats(); }
  hurry() { this.input?.toggleRun(); }
  tread(e: { pointerId: number; clientX: number; clientY: number }) { this.input?.tread(e); }
  get thumb(): WorldInput['thumb'] { return this.input?.thumb ?? { walk: null, hurry: false }; }
  give(c: Command) { this.input?.give(c); }
  quality(q: QualityProfile) { this.view.quality(q); this.range(q); }
  /** Whether another graphics level can be made ready behind something: not while a fight or a film has the picture, and without a graphics chip it would take minutes. */
  get shifts(): boolean { return !!this.input && !this.still && !this.gr.software && !!this.view.level; }
  /** Another graphics level, for all of which the city needs other shaders: the world stands still, `settle` makes it ready, and it goes on with `hold(false)`. */
  async level(q: QualityProfile): Promise<void> { this.hold(true); await this.view.level!(q); this.range(q); }
  private range(q: QualityProfile) { this.under.view?.quality(q); this.chunks.reach = this.view.sight[q.id]; this.sound.lean = q.id === 'LOW'; }

  /** The map over the city: told where the player is and whether they want to go somewhere, it says what is to be seen from above, and how many metres there are from the middle to the upper edge. Without one it is what lies around them. */
  chart: ((x: number, z: number, heading: number, goes: boolean) => { x: number; z: number; half: number } | null) | null = null;
  /** Metres from the player to the upper edge at which everything that is seen from above is there. */
  get around(): number { return (0.95 * this.view.sight[this.gr.quality.id]) / Math.max(1, this.camera.lens.aspect); }
  /** The camera rises over the city, or comes back to the player. Nobody fights from up there, and a film has its own pictures. `now`: without the flight. */
  overlook(on: boolean, now = false) {
    // nobody flies up through the ceiling of a station
    const { camera } = this; now ||= this.under.on; if (on === camera.up || (on && (this.brawl?.active || this.cab?.film))) return;
    if (on) { this.watch = null; this.scout?.recall(); } this.course = this.goes ? this.course ?? camera.facing : null; camera.overlook(on, now); this.input?.overlook(on); this.o.onAbove?.(on);
  }
  /** somebody wants to go somewhere; and the side that is ahead for whoever has not let go since the picture has begun to turn */
  private goes = false; private course: number | null = null;
  private survey(dt: number, x: number, z: number, heading: number) {
    const { sky, high } = this.camera, at = this.chart?.(x, z, heading, this.goes) ?? { x, z, half: this.around }, y = this.ground.top(at.x, at.z);
    sky.dx = at.x - x; sky.dz = at.z - z; sky.half = at.half; if (y !== null) sky.y += (y - sky.y) * (high ? 1 - Math.exp(-dt * 8) : 1);
  }

  private tap(at: number) {
    const { fly } = this.cheats;
    // in a car, a train or a fight the same key means something else
    if (!this.onFly || (!fly && (this.seat || this.aboard || this.cab?.film || this.brawl?.active))) { this.taps = 0; return; }
    this.taps = at - this.tapped < TAP ? this.taps + 1 : 1; this.tapped = at;
    if (this.taps >= (fly ? 2 : 3)) { this.taps = 0; this.onFly(!fly); }
  }
  private command(c: Exclude<Command, 'jump'>) {
    if (this.camera.up) { if (c === 'leave') { this.overlook(false); return; } if (c === 'view' || c === 'cheats' || c === 'strike' || c === 'lp' || c === 'hp' || c === 'lk' || c === 'hk') return; }
    // who steers a drone calls it back with Escape, and does not strike anybody meanwhile
    if (this.scout?.steers) { if (c === 'leave') { this.scout.recall(); return; } if (c !== 'use' && c !== 'map' && c !== 'plan' && c !== 'cheats') return; }
    if (c === 'view') this.camera.swap(); else if (c === 'map') this.overlook(!this.camera.up); else if (c === 'plan') this.o.onMap(); else if (c === 'figure') { if (!this.cheats.fly && !this.soars) this.o.onFigure(); /* whoever flies sinks with the same key */ } else if (c === 'leave') this.o.onLeave(); else if (c === 'cheats') this.onCheats?.(); else if (c === 'strike' || c === 'lp' || c === 'hp' || c === 'lk' || c === 'hk') { if (!this.cheats.fly && !this.seat && !this.aboard && !this.cab?.film && !this.under.on) this.brawl?.strike(c === 'strike' ? 'auto' : c, c !== 'strike' && !!this.input?.low); } else { const t = this.thing, does = t && 'use' in t ? t : null; if (does && !this.o.reads?.()) does.use(); else this.o.onUse(does ? null : (t as Thing | null)); }
  }

  /** whether the last step was one of somebody who wants to run */
  private hurries = false;
  /** light that somebody has gathered by running on the line in the kerb, 0 to 1: it makes them faster */
  light = 0;
  private step(input: WorldInput) {
    const { camera: { facing, high } } = this, asked = input.intent(), away = this.scout?.steers; if (away) this.scout!.reins = { gas: asked.ahead, right: asked.right, up: asked.up, turbo: asked.run }; const { right, ahead, up, run, jump } = this.brawl?.holds || away ? { ...asked, right: 0, ahead: 0, jump: false } : asked; this.goes = !!(right || ahead);
    if (this.course !== null) { const off = Math.atan2(Math.sin(facing - this.course), Math.cos(facing - this.course)); if (!this.goes || Math.abs(off) < 0.01) this.course = null; else if (!high) this.course += off * 0.1; }
    const yaw = this.course ?? facing, s = Math.sin(yaw), c = Math.cos(yaw), { cheats } = this;
    const wish = { x: s * ahead - c * right, z: c * ahead + s * right, run, jump, speed: cheats.speed * this.gait.speed, leap: (cheats.leap ? LEAP : 1) * this.gait.leap }, { mover: me } = this;
    // in a jump nothing is gathered, and nothing is lost
    if (!run || !this.goes || me.grounded || !this.light) this.light = glide(this.light, run && this.goes && me.grounded && !this.seat && !cheats.fly && !this.brawl?.active && onLine(this.ground.kerb(me.x, me.z)) && !calm(me.x, me.z) && (this.view.districts?.at(me.x, me.z, 'strom') ?? 1) > LIT);
    if (run && !this.seat) wish.speed *= lifted(this.light);
    if (this.seat && (cheats.fly || this.brawl?.holds)) this.rise(true); if (this.sinks) { if (cheats.fly || this.brawl?.holds) this.sinks = null; else { this.sink(this.sinks); return; } }
    if (this.seat) { this.sits(this.seat, wish, { right, ahead, up, run }); return; }
    // nobody climbs stairs in the air: the picture is always where the body is
    if (cheats.fly) { this.trace.reset(); fly(this.mover, { ...wish, up }, this.ground); this.flew = true; return; }
    if (this.flew) { this.flew = false; land(this.mover, this.ground); this.trace.reset(); }
    // a jump just before the ground or just after an edge counts as well
    const { mover: m } = this; this.early = jump ? EARLY : this.early - STEP_SECONDS; this.late = m.grounded ? LATE : this.late - STEP_SECONDS;
    if (this.early > 0 && !wish.jump && m.grounded) wish.jump = true; if (wish.jump && !m.grounded && this.late > 0 && m.vy <= 0) m.grounded = true; if (wish.jump && m.grounded) this.early = this.late = 0;
    if (this.under.on) this.trace.by((at) => { this.under.rider.step(this.moment, at, wish, this.under.ground, () => move(at, wish, this.ground)); }, this.ground); else this.trace.by((at) => { move(at, wish, this.ground); this.carries?.(at, this.moment); }, this.ground);
    this.hurries = run && Math.hypot(right, ahead) > 0.01;
  }

  private early = 0; private late = 0;
  /** what moves the player besides their own feet, after every step: where they are, and the time of the day at which it ends */ carries: ((m: Mover, time: number) => void) | null = null;
  /** the time of the day at which the step ends that is just made */
  private moment = 0;
  private sits(seat: { kind: Seat }, want: { x: number; z: number; run: boolean; jump: boolean }, hands: { right: number; ahead: number; up: number; run: boolean }) {
    const { mover: m, ground } = this;
    if (seat.kind === 'bench') {
      if (want.jump || Math.hypot(want.x, want.z) > 0.3) { this.rise(); return; }
      if ((this.rested += STEP_SECONDS) > 6) { this.rested = 0; this.onRest?.(); }
      this.trace.reset(); return;
    }
    const w = this.wheel!, { comes } = w; if (comes || (w.climb && w.kind === 'tram')) { this.trace.reset(); return; } if (w.climb) hands = { right: 0, ahead: 0, up: /* the handbrake; a hover car would take off */ isSky(w.kind) ? 0 : 1, run: false };
    const { q, kind } = w, quiet = calm(m.x, m.z); if (quiet && !isHull(kind) && !isSky(kind)) { this.rise(); this.onQuiet?.(); return; }
    const d = DRIVES[kind], vx = m.vx, vz = m.vz, y = m.y, steers = Math.abs(hands.right) > 0.08 ? hands.right : 0;
    const wants = { gas: hands.ahead, right: steers, hand: hands.up > 0.5, turbo: hands.run && !quiet }; this.hurries = false;
    if (isSky(kind)) {
      let pushed = false; this.trace.by((at) => { pushed = soar(kind, at, q, { ...wants, up: hands.up }, ground, (x, z) => this.river.level(x, z), calm); }, ground);
      if ((this.warned -= STEP_SECONDS) <= 0 && pushed) { this.warned = 8; this.onQuiet?.(true); }
    } else if (kind === 'tram') { if (wants.hand && !this.rang && !quiet) this.sound.ring(); this.rang = wants.hand; this.trace.by((at) => { const r = roll(services()[0].line, w.car, w.s, this.day, at, q, wants, ground); w.s = r.s; w.urged = r.urged; }, ground); }
    else if (isHull(kind)) { this.trace.by((at) => this.river.sail(kind, at, q, wants, ground), ground); if (q.hit > 1.2) this.camera.shake = Math.min(1, this.camera.shake + 0.3); }
    else this.trace.by((at) => drive(kind, at, q, wants, ground), ground);
    if (q.hit > 2.5) {
      const nx = m.vx - vx, nz = m.vz - vz, l = Math.hypot(nx, nz) || 1, r = d.long + d.wide * 0.5; this.camera.shake = Math.min(1.6, this.camera.shake + q.hit * 0.1);
      this.view.fx?.crash(m.x - (nx / l) * r, m.y + d.float + 0.5, m.z - (nz / l) * r, nx / l, nz / l, q.hit, y); if (this.bumped <= 0) { this.bumped = 0.25; audio.play(q.hit > 9 ? 'hitHeavy' : 'land', { gain: Math.min(1, 0.25 + q.hit * 0.05) }); }
    }
    if (q.down > 1.5) { this.view.fx?.land(m.x, m.y, m.z, d.wide, q.down); this.camera.shake = Math.min(1.2, this.camera.shake + q.down * 0.08); if (q.down > 3) audio.play('land', { gain: Math.min(1, q.down * 0.12) }); }
    this.bumped -= STEP_SECONDS;
    // whoever is in the way hears it coming and jumps aside: nobody gets hurt
    if ((this.honks -= STEP_SECONDS) <= 0 && (Math.abs(q.speed) > 3.5 || (kind === 'tram' && wants.hand)) && kind !== 'boat-taxi' && kind !== 'boat-police' && !isSky(kind)) {
      this.honks = 0.15; const crowd = this.view.people?.crowd, s = Math.sin(m.heading) * Math.sign(q.speed), c = Math.cos(m.heading) * Math.sign(q.speed), far = d.long + 2 + Math.abs(q.speed) * 0.75;
      if (crowd) for (const p of crowd.people) { const dx = p.x - m.x, dz = p.z - m.z, l = dx * s + dz * c; if (l > -d.long && l < far && Math.abs(dx * c - dz * s) < d.wide + 0.9) crowd.runOver(p, m.x, m.z); }
    }
  }
  private readonly kerb = new Kerb(); private bumped = 0; private honks = 0; private rang = false; private warned = 0;
  /** A car comes down to the player, who then sits in it. */
  private comes(dt: number) {
    const { wheel: w, mover: m, view } = this, a = w?.comes; if (w?.climb && climbOn(w.climb, w.kind, dt)) { const { out } = w.climb; w.climb = null; if (out) this.rise(); } if (!w || !a) return;
    a.t += dt; const k = Math.min(1, a.t / a.long);
    if (w.kind === 'tram' && a.walk) { view.rides?.lead({ x: a.x, z: a.z, yaw: a.yaw }); if (!this.strolls(a.walk, dt)) return; const from = atDoor(a.at, m), yaw = m.heading - a.at.yaw; w.comes = null; w.climb = from && { k: 0, out: false, from, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) }; this.enter(a.at); return; }
    if (isHull(w.kind)) { const e = k * k * (3 - 2 * k), mix = (p: number, q: number) => p + (q - p) * e; view.rides?.lead({ x: mix(a.x, a.at.x), z: mix(a.z, a.at.z), yaw: a.yaw + Math.atan2(Math.sin(a.at.yaw - a.yaw), Math.cos(a.at.yaw - a.yaw)) * e }); if (k >= 1) { const from = ashore(a.at, m), yaw = m.heading - a.at.yaw; w.comes = null; w.climb = from && { k: 0, out: false, from, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) }; this.enter(a.at); } return; }
    if (isSky(w.kind)) {
      const e = k * k * (3 - 2 * k), sky = view.sky?.taken, { at } = a, mix = (p: number, q: number) => p + (q - p) * e;
      // the airship stays where it is and takes the player up in its light; everything else comes down
      if (w.kind === 'sky-ship') { sky?.lead({ beam: k < 1 ? at : null }); Object.assign(m, { x: mix(at.x, a.x), y: mix(at.y, a.y), z: mix(at.z, a.z), vy: 0, grounded: false }); this.trace.reset(); } else sky?.lead({ x: mix(a.x, at.x), y: mix(a.y, at.y), z: mix(a.z, at.z), pitch: a.pitch * (1 - e), bank: a.bank * (1 - e), beam: k < 1 ? at : null });
      if (w.kind === 'sky-car' && a.walk && (a.t < a.long - 0.4 || !this.strolls(a.walk, dt))) return;
      if (k >= 1) { if (a.walk) w.climb = this.climber(w.kind, at); w.comes = null; this.enter(w.kind === 'sky-ship' ? { x: a.x, y: a.y, z: a.z, yaw: a.yaw } : at); view.fx?.land(at.x, at.y, at.z, 1, 4); } return;
    }
    const e = 1 - (1 - k) ** 3, { float } = DRIVES[w.kind], high = a.at.y + float, mix = (p: number, q: number) => p + (q - p) * e;
    view.cars?.lead({ x: mix(a.x, a.at.x), z: mix(a.z, a.at.z), y: mix(a.y, high), yaw: a.yaw, pitch: a.pitch * (1 - e) + Math.sin(k * Math.PI) * 0.09, bank: a.bank * (1 - e), brake: 1 });
    // the last steps go to its door while it settles
    if (a.t < a.long - 0.4 || (a.walk && !this.strolls(a.walk, dt)) || k < 1) return;
    if (a.walk) w.climb = this.climber(w.kind, a.at); w.comes = null; this.camera.glide(m.x - a.at.x, m.y - a.at.y, m.z - a.at.z); Object.assign(m, a.at, { vx: 0, vy: 0, vz: 0, heading: a.yaw, grounded: true }); this.trace.reset(); this.idle = 1; view.fx?.land(m.x, m.y, m.z, 1, 4);
  }
  /** Everything that moves or has been left somewhere, for whoever could run into it. */
  private obstacles() {
    const { x, z } = this.mover, door = this.wheel && doorNear(x, z, 24); if (this.under.on) { this.ground.moving = []; return; }
    // nobody drives down the stairs
    this.ground.moving = [...(door ? [STANDS[DOORS.indexOf(door)]] : []), ...(this.view.rides?.solids(this.day, x, z) ?? []), ...(this.view.cars?.solids(x, z) ?? []), ...(this.view.sky?.taken.solids(x, z) ?? []), ...(this.view.props?.solids(x, z) ?? []), ...(this.view.revival?.solids(x, z) ?? []), ...(this.view.life?.workers.solids(x, z) ?? []), ...(this.view.life?.drones.solids(x, z) ?? []), ...this.extras.flatMap((e) => e.solids?.(x, z) ?? [])];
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
    if (this.camera.up && (brawl?.active || this.cab?.film)) this.overlook(false);
    // from above nobody looks around: the mouse, the stick and the fingers move the map
    if (this.camera.up) turned.yaw = turned.pitch = 0;
    this.camera.turn(turned.yaw, turned.pitch);
    this.acc += dt / STEP_SECONDS;
    this.obstacles(); this.comes(dt); const { people, life } = this.view; people?.crowd.block([STANDS, this.kerb.clear(life ? [...(life.taxi.phase === 'none' ? [] : [life.taxi]), ...life.cabs] : [], people.crowd, (x, z) => this.ground.top(x, z)), ...[this.view.revival, ...this.extras].flatMap((e) => (e?.stands ? [e.stands] : []))]);
    // a device that is far too slow loses time instead of falling further and further behind
    for (let n = 0; this.acc >= 1; n++) { this.moment = this.day + dt - (this.acc - 1) * STEP_SECONDS; if (n < 6 && !this.aboard) this.step(input); this.acc--; }
    this.follow(dt, !!(turned.yaw || turned.pitch)); const { scout } = this; if (scout) { if (brawl?.active || this.seat || this.aboard || this.cheats.fly || this.under.on) scout.recall(); scout.update(dt, this.ground, (x, z) => this.river.level(x, z), calm); if (scout.phase === 'over') this.scout = null; }
    const { under } = this, way = under.update(dt, this.mover, !this.seat && !this.aboard && !this.cheats.fly && !this.brawl?.holds && !this.camera.up, this.camera.lens, [this.walker.view.group, ...(this.view.people?.drawn ?? [])]); if (way) this.pass(way); else if (under.on && this.cheats.fly) this.surface();
    this.clock += dt; this.day += dt;
    if (this.ahead !== null) { const off = (performance.now() / 1000 + this.ahead) % HOUR - this.day; this.day += Math.abs(off) > 0.4 ? off : off * Math.min(1, dt * 2); }
    const { mover: { x, z }, camera: { up, sky } } = this; const eye = scout?.steers ? scout.m : up ? { x: x + sky.dx, z: z + sky.dz } : { x, z }; this.chunks.update(eye.x, eye.z, this.clock * 1000, x, z);
    this.picture(dt, this.acc);
  }

  /** where the vehicle looked a step ago */
  private faced: number | null = null;
  private get cab(): Taxi | undefined { return this.view.life?.taxi; }
  /** The taxi before the camera. That one looks where the ride goes, unless somebody looks around. */
  private follow(dt: number, turned: boolean) {
    const { cab, camera, mover, wheel } = this;
    if (wheel) {
      // whoever looks out of it turns with it
      if (camera.perspective === 'first' && !wheel.comes && this.faced !== null) camera.turn(Math.atan2(Math.sin(mover.heading - this.faced), Math.cos(mover.heading - this.faced)), 0); this.faced = wheel.comes ? null : mover.heading;
      const d = DRIVES[wheel.kind], { q } = wheel, fast = Math.abs(q.speed); if (!wheel.comes) { camera.away = d.away; camera.hull = isSky(wheel.kind) ? null : { ...d, yaw: mover.heading }; } this.idle = turned ? 0 : this.idle + dt;
      camera.rush = wheel.comes ? 0 : Math.max(0, fast - 5) / Math.max(12, d.top);
      // behind it again after a look around, a little ahead into the bend, and the way it slides
      if (this.idle > 0.8 && (fast > 0.8 || this.idle >= SWINGS) && !wheel.comes) { const inner = camera.perspective === 'first', back = q.speed < -0.8 && !inner ? Math.PI : 0, by = mover.heading + back - q.turn * 0.16 - Math.atan2(q.side, Math.max(4, fast)) * 0.5 - camera.yaw, k = 1 - Math.exp(-dt * (2.2 + Math.min(3, fast * 0.14))); camera.turn(Math.atan2(Math.sin(by), Math.cos(by)) * k, ((inner ? (isShut(wheel.kind) ? -0.1 : -(LOOKS[wheel.kind as KerbRide] ?? 0.36) * (1 - 0.4 * Math.min(1, fast / DRIVES[wheel.kind].top))) : -0.16 - (isShut(wheel.kind) ? 0.05 : 0)) - camera.pitch) * k * 0.35); }
      return;
    }
    if (this.rides(dt, turned)) return;
    camera.rush = this.light * 0.4; this.faced = null;
    if (this.train(dt, turned)) return;
    if (!cab || cab.phase === 'none') { camera.away = 0; return; }
    const film = cab.film; cab.update(dt, this.ground, mover); camera.away = cab.aboard ? RIDE : 0; camera.hull = null;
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
    this.trace.reset(); this.idle = turned ? 0 : this.idle + dt; camera.away = RIDE; camera.hull = null; this.gaze(dt, mover.heading);
    if (off >= 0 && !this.leaves) { const { x, z } = STATIONS[off].door; this.leaves = true; this.jumpTo(x, z).then((there) => { if (there) this.onRail?.(false); }, () => undefined).finally(() => { this.leaves = false; }); }
    return true;
  }

  /** how the player is held by what they drive */
  private post: { kind: Ride; held: Held | null } | null = null;
  private picture(dt: number, alpha: number) {
    const { mover: m, camera, walker, ground } = this, { x, y, z, shown, heading } = this.trace.at(alpha, dt), speed = Math.hypot(m.vx, m.vz), w = this.wheel, flies = (isSky(w?.kind) && !w.comes) || (!!this.mate?.host.sits && isSky(this.mate.host.kind)), afloat = flies || (isBoat(w?.kind) && !w.comes) || (!!this.mate?.host.sits && isBoat(this.mate.host.kind)), lift = (w?.kind ?? this.mate?.host.kind) === 'sky-ship' && flies ? 21 : 0, below = afloat ? y : floor(ground, x, y, z) ?? y;
    if (this.mime && ((this.mime.t += dt) > this.mime.seconds || speed > 0.25 || !m.grounded || this.seat || this.brawl?.active)) this.mime = null;
    const on = w && !w.comes ? w : null; on?.b.update(dt, { x, y, z, heading }, ground); if (this.post?.kind !== on?.kind) this.post = on && { kind: on.kind, held: held(on.kind) };
    // first the vehicle, then whoever sits in it: they have their place from there, and so has the camera that looks through their eyes
    const mate = this.mate?.host.sits ? this.mate : null, sits = this.post?.held ?? mate?.held ?? null, car = on && isCar(on.kind) ? { x, y: shown + DRIVES[on.kind].float + on.b.rise + Math.sin(this.clock * 2.3) * 0.02, z, yaw: heading, pitch: 0, bank: 0, ...carried(on.b), held: sits, gear: on.q.gear, revs: on.q.revs, within: camera.perspective === 'first' } : null, lies = on && isHull(on.kind) ? this.view.rides?.lead({ x, z, yaw: heading, b: on.b, held: sits, gates: this.gates(), within: camera.perspective === 'first' }) ?? null : on && { x, y: shown, z, yaw: heading, pitch: on.b.pitch, bank: -on.b.roll }, frame = mate ? seatIn(mate.held, mate.now.lies, FRAME) : sits && lies ? seatIn(sits, car ?? lies, FRAME) : null;
    if (sits && on) { hold(sits, on.kind, on.b); during(sits, on.climb ?? null); } else if (sits && mate) { hold(sits, mate.host.kind, null); during(sits, mate.climb); Object.assign(mate.host, { door: isHull(mate.host.kind) ? sided(sits) : sits.door, within: camera.perspective === 'first' }); }
    const body = car ?? lies; this.pose = on && body && takesGuests(on.kind) ? { kind: on.kind, x, y: shown, z, yaw: heading, speed, b: on.b, lies: body, out: !!on.climb?.out } : null;
    if (camera.up) this.survey(dt, x, z, heading);
    const { rider } = this.under, when = this.under.on ? rider.shown(alpha, this.day) : this.day; this.under.when = when; if (this.under.on) camera.turn(rider.settle(when, m, this.under.ground), 0);
    camera.update(dt, x, y + lift, z, shown + lift, walker.view.eye, speed, flies ? this.wide : afloat ? this.bed : ground, sits && frame ? EYE.copy(sits.sat.eye).applyMatrix4(frame) : null);
    if (this.cab?.film) this.cab.look(camera.lens, ground);
    if (this.rail.aboard) camera.lens.position.y = Math.max(camera.lens.position.y, y + ROOF);
    if (this.watch && (speed > 0.5 || !m.grounded || !this.watch(camera.lens))) this.watch = null;
    const scout = this.scout?.look(camera.lens, camera, ground, dt) ? this.scout : null;
    // from their own eyes they see their arms and the wheel, as long as they do not look over the shoulder, where their own head would be
    const own = !!sits && camera.perspective === 'first' && Math.cos(camera.yaw - heading - (mate?.held.turn ?? 0)) > 0.25;
    walker.update(dt, this.time, { x, y: shown, z, floor: below, heading, speed: on ? speed : this.seat || mate ? 0 : speed, rise: m.vy, grounded: m.grounded || !!on, hurry: this.hurries, ...((on || mate) && { lean: on?.b ?? mate?.now.b }), held: sits, frame, within: own }, (camera.body || own || !!scout) && (!this.aboard || !!this.mate) && (!this.inside || !!sits), on && !isShut(on.kind) ? { clip: on.kind === 'sky-parcel' ? 'hover' : on.kind, frame: 10 + on.b.wheel * 10 } : car ? { clip: 'car', frame: 10 + on!.b.wheel * 10 } : mate || (on && sits) ? { clip: 'car', frame: 10 } : this.seat?.kind === 'bench' ? { clip: 'bench', frame: 0 } : this.brawl?.act(speed < 0.25) ?? this.gesture, !!this.seat || !!mate || !!this.mime || undefined);
    if (car) this.view.cars?.lead({ ...car, gate: this.gate() }); else if (on && isSky(on.kind)) this.view.sky?.taken.lead({ x, y: shown, z, yaw: heading, held: sits, gate: this.gate(), speed: on.q.speed, above: shown - (ground.height(x, z) ?? shown), within: camera.perspective === 'first', ...airLies(on.kind, on.b) }); else if (on && lies && !isHull(on.kind)) this.view.props?.lead(x, shown, z, heading, (o) => lay(lies, o), on.b);
    if (on && !isHull(on.kind) && !isSky(on.kind)) this.view.fx?.ride('me', on.kind, x, shown, z, heading, on.b, dt, m.grounded);
    this.steps.hear(walker.view);
    const { under: { on: deep } } = this; for (const e of this.extras) if (!deep || e.dive) e.update(dt, m.x, m.z);
    this.sound.update(dt, m.x, m.z, camera.yaw);
    // on the way down from the sky there is nothing to do yet
    const t = this.sinks ? null : deep ? (this.seat ? null : ground.thing(m.x, m.y, m.z, camera.perspective === 'first' ? camera.yaw : m.heading, REACH)) ?? this.o.deep?.() ?? null : this.o.near?.() ?? (this.aboard || this.cab?.film ? null : ground.thing(m.x, m.y, m.z, camera.perspective === 'first' ? camera.yaw : m.heading, REACH) ?? this.o.also?.() ?? null), other = t?.title !== this.thing?.title;
    this.thing = t; if (other) this.o.onThing(t);
    // the wet streets mirror at the height that is called the floor: far below somebody on a roof that is still the ground
    const low = afloat && !flies ? below : ground.height(x, z) ?? below;
    // whoever looks at something else from above sees what goes on there
    const { x: dx, z: dz } = scout ? { x: scout.m.x - x, z: scout.m.z - z } : camera.aside, far = Math.hypot(dx, dz) > 1, there = far ? ground.top(x + dx, z + dz) ?? camera.sky.y : 0, { light, view: under } = this.under, blink = light < 1 ? (own: PostParams): PostParams => ({ ...own, exposure: own.exposure * light * light }) : undefined;
    if (deep && under && !camera.up) { this.view.under?.(under.glow, dt); under.aboard = !!rider.aboard; this.view.people?.below(this.under.folk, { dt, time: when, x, y, z, floor: y, lens: camera.lens }, under.glow); this.under.sound.update(dt, when, m, camera.yaw, rider.aboard, this.under.folk.busy); under.draw(camera.lens, x, y, z, y, when, dt, blink); return; }
    if (far) this.view.draw(camera.lens, x + dx, there, z + dz, there, this.day, dt); else if (deep) { const top = ground.top(x, z) ?? 0; this.view.draw(camera.lens, x, top, z, top, this.day, dt); } else this.view.draw(camera.lens, x, y, z, below - low > OVER ? low : below, this.day, dt, blink);
  }

  dispose() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf); this.onFrame = null;
    this.input?.dispose(); this.input = null; this.chunks.dispose(); this.walker?.dispose(); this.sound.dispose(); this.view.dispose(); this.under.dispose();
  }
}
