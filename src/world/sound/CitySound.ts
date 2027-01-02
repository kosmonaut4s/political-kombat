import { audio, type Desk, type MusicId, type SfxId } from '@/game/audio/AudioManager';
import { CITY, type CityId, PASS } from '@/game/audio/city';
import { type Cut, whole } from '@/game/audio/Stock';
import type { Chunk } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { CAST } from '../people/cast';
import { DRIVES } from '../play/drive';
import { type Cab, isCar, isHull, isSky, type KerbRide, type Ride, type SkyRide } from '../play/seat';
import { drift, type Mood, moodAt } from './quarters';
import { type Hum, REACH, SNAPS } from './machines';
import { heard, LoopMusic } from './roofMusic';
import { type Body, near, Surroundings } from './Surroundings';
import { underfoot } from './underfoot';

/** Voices at once, all together: usually, and on a weak device. So many of them are kept for what comes and goes. */
const MOST = 14, LEAN = 9, SPARE = 5;
/** Layers that a weak device does without. */
const FINE: ReadonlySet<Bed> = new Set(['draught', 'vent', 'roof', 'tyres', 'crickets', 'grid']);
/** Seconds: from one look around to the next, until it fades when nobody calls any more, how quickly it comes and goes, and how long a loop lasts that nobody asks for. */
const LOOK = 0.1, HOLD = 0.4, RISE = 0.5, FALL = 0.12, LAST = 3;
/** Quieter than this is not worth a voice. */
const FAINT = 0.02;
/** Metres a second, the longest wait for a thud, the radius in metres of a large burst, and the length of a step of somebody else. */
const SOUND = 340, LATEST = 1.2, LARGE = 50, STRIDE = 0.74;
/** Metres up to which a car is heard when it passes, and seconds before and after in which it changes sides. */
const PASSES = 20, SWING = 0.6;
/** Metres up to which the plates of a taxi are heard as they lock, the speed at which a drone sings highest, and how high the ears are. */
const LOCKS = 40, RUSH = 18, EARS = 1.6;
/** Seconds a flight over the city takes. */
const FLIGHT = 18;
/** Seconds in which one quarter turns into the next. */
const DRIFT = 2.5;
/** Heard from all sides. The others come from where they are. */
const AROUND: readonly CityId[] = ['wind', 'draught', 'rain', 'leaves', 'roof', 'traffic', 'crowd', 'crickets', 'factory', 'throng', 'grid'];
/** What comes again and again, with the seconds in between: at least and at most. */
const GAPS = { car: [2.2, 5.5], siren: [100, 260], tram: [50, 120], station: [30, 65], rotor: [70, 160], pigeons: [14, 40], shout: [4, 9], sbahn: [45, 120], clock: [45, 90], flyer: [7, 20], say: [1.4, 4], beep: [5, 14], advert: [9, 24], clank: [14, 40] } as const;
type Rare = keyof typeof GAPS;
/** A loop that plays; in a fight there is a crowd of its own. */
type Bed = CityId | 'fans';
const OF: Partial<Record<Bed, CityId>> = { fans: 'crowd' };

/** Something that drives or floats on rails or water. */
export interface Vehicle { readonly kind: 'tram' | 'watertaxi' | 'policeboat'; readonly x: number; readonly y: number; readonly z: number; /** metres a second */ readonly speed: number }
/** For each of them its loop, metres up to which it is as loud as it gets and from which on nothing is heard, and its usual speed. */
const MOTORS: Readonly<Record<Vehicle['kind'], readonly [bed: CityId, full: number, most: number, speed: number]>> = { tram: ['rails', 8, 85, 11], watertaxi: ['boat', 7, 75, 6], policeboat: ['patrol', 9, 100, 9] };
/** Metres up to which a flying taxi is heard, and the speed at which its turbines sing highest; metres at which a tram rings, and seconds until it does so again; metres a second squared from which on brakes are heard. */
const CAB = [7, 80, 40] as const, RINGS = 26, AGAIN = 14, HARD = 5.5;

interface Loop { src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode | null; level: number; side: number; rate: number }
/** A loop that should be heard now; `first`: before all others. */
interface Want { name: Bed; level: number; from?: { dx: number; dz: number }; rate: number; first: boolean }
interface Shot { src: AudioBufferSourceNode; gain: GainNode; first?: boolean }
interface Way { gain: number; pan?: number; /** where it has got to when it ends */ to?: number; rate?: number; /** seconds until it begins, and after which it is faded out */ wait?: number; short?: number; /** if there is no voice left it takes one of those that are less important */ first?: boolean }
/** Everything that drives through the city: where number `c` is, or false. */
export interface Fleet { readonly count: number; /** as in CarsTraffic.ts */ readonly kind?: ArrayLike<number>; spot(c: number, out: [number, number]): boolean }
/** Seconds until something that could not be played is tried again. */
const SOON = 1;
/** Number of the buses among the kinds of cars. */
const BUS = 6;

const between = (a: number, b: number): number => a + Math.random() * (b - a);
/** Two sides out of one: for the other ear the same loop is half a round further on. */
function widen({ buffer, from, seconds }: Cut): Cut {
  const rate = buffer.sampleRate, at = Math.round(from * rate), n = Math.round(seconds * rate), all = buffer.getChannelData(0).slice(at, at + n), half = n >> 1, out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate });
  out.copyToChannel(all, 0); out.copyToChannel(all.subarray(half), 1); out.copyToChannel(all.subarray(0, half), 1, n - half);
  return whole(out);
}

export interface CitySoundOptions {
  ground: Ground;
  /** who else is in the streets */
  people?(): readonly Body[];
  /** The cars, null until they are there. Without this some are made up where there is a road. */
  cars?(): Fleet | null;
  /** the flying taxis, the own one first */
  cabs?(): readonly Cab[];
  /** what the player rides, and how fast */
  ride?(): { kind: Ride; speed: number; /** the turbo */ burn?: boolean; /** metres a second sideways */ slide?: number; /** how high it turns within its gear, 0 to 1; none without gears */ revs?: number } | null;
  /** the little helpers that can be seen */
  robots?(): readonly Body[];
  /** drones, swarms and working robots, see machines.ts */
  machines?(): readonly Hum[];
  /** Trams and boats. Without it there are none. */
  vehicles?(): readonly Vehicle[];
  /** how much of the city sounds there, from 0 to 1: a district that sleeps has wind and rain only */
  lively?(x: number, z: number): number;
  /** whether water runs in the fountain of Alexanderplatz; without it it does */
  fountain?(): boolean;
  /** something goes on that has music of its own, wherever that is */
  song?(): MusicId | null;
  /** the light that the player has gathered on the line in the kerb, 0 to 1 */
  light?(): number;
  /** how high up the listener is, and the time of the city: for the parties on the roofs */
  at?(): { y: number; time: number };
  /** where somebody plays the same music down in the street */
  show?(): { x: number; z: number } | null;
  /** where it is mixed: in the game, unless somebody wants to measure it */
  desk?(): Desk | null;
}
/** Metres up to which music in the street is heard in full, up to which the city keeps its own for itself, and up to which it is heard at all. */
const PLAYS = { full: 14, there: 45, far: 110 } as const;
const NOBODY: readonly Body[] = [];
const nearest = (all: readonly Body[], x: number, z: number, r: number): Body | null => { let best: Body | null = null, least = r; for (const b of all) { const d = Math.hypot(b.x - x, b.z - z); if (d < least) { least = d; best = b; } } return best; };

/**
 * The sounds of Berlin around the player: wind, rain and far traffic, and on top of them whatever is near. It looks around ten times a second. The
 * clock of the sound card holds a switch that has to be pressed again and again: when the world stands still nobody does, and all of it fades by itself.
 */
export class CitySound {
  private readonly around: Surroundings;
  private readonly disco = new LoopMusic();
  private readonly loops = new Map<Bed, Loop>();
  private readonly shots: Shot[] = [];
  /** what has been asked for; the lists are empty while it is on its way */
  private readonly cuts = new Map<CityId, Cut[]>();
  /** seconds until it is heard again */
  private readonly wait: Record<Rare, number> = { car: 1.5, siren: 20, tram: 9, station: 3, rotor: 40, pigeons: 6, shout: 1, sbahn: 12, clock: 5, flyer: 4, say: 1, beep: 3, advert: 4, clank: 9 };
  /** a weak device: fewer layers and voices */
  lean = false;
  private readonly wants: Want[] = [];
  /** what is ridden, how fast that was, and seconds in which its start may still be heard and until the brakes are heard again */
  private riding: Ride | null = null; private speed = 0; private starting = 0; private brakes = 0;
  private cab: Cab | null = null; private cx = 0; private cy = 0; private cz = 0;
  /** metres to each kind of vehicle at the last look, and seconds until a tram rings again */
  private readonly far = new Map<CityId, number>(); private bell = 0;
  /** of each kind of machine the one that was heard last, and how far away it was; and how far each taxi had changed, and up to where its plates have been heard */
  private readonly last = new Map<Hum['bed'], { h: Hum; d: number }>(); private readonly folds = new WeakMap<Cab, { at: number; till: number }>();
  /** for everything in the streets, and for the audience of a fight, which goes on while the world stands still */
  private street: GainNode | null = null; private stand: GainNode | null = null;
  private fans: ReturnType<typeof setInterval> | undefined;
  private passed = 0; private flight = FLIGHT; private course = 1;
  /** 0 where nothing but wind and rain is to be heard */
  private busy = 1; private hushed = false; private gone = false;
  /** the quarter, as it is here and as it is heard */
  private readonly mood = moodAt(0, 0, {} as Mood); private readonly goal = {} as Mood; private fresh = true;
  private sin = 0; private cos = 0; private x = 0; private z = 0;
  private walker: Body | null = null; private wx = 0; private wz = 0; private pace = 0;
  /** where the cars were at the last look, as seen from the listener, and when each of them was heard last */
  private seen = new Float32Array(0); private heard = new Float32Array(0); private readonly spot: [number, number] = [0, 0];

  constructor(private readonly o: CitySoundOptions) { this.around = new Surroundings(o.ground); }

  add(c: Chunk): void { this.around.add(c); }
  remove(key: string): void { this.around.remove(key); }

  /** To be called in every picture. `heading`: where somebody looks, 0 is south and a quarter turn east; without it everything is in the middle. */
  update(dt: number, x: number, z: number, heading?: number): void {
    this.passed += dt;
    if (this.passed < LOOK) return;
    const s = this.passed, { around } = this; this.passed = 0;
    const desk = this.open(); if (!desk || around.empty) return;
    if (!this.cuts.has('plate')) for (const id of ['plate', 'cobble', 'turf', 'snap'] as const) this.cut(desk, id); // a step and a lock cannot wait for their sound
    around.listen(x, z, this.o.people?.() ?? NOBODY);
    this.sin = heading === undefined ? 0 : Math.sin(heading); this.cos = heading === undefined ? 0 : Math.cos(heading); this.busy = this.hushed ? 0 : (1 - around.calm) * (this.o.lively?.(x, z) ?? 1);
    const { mood } = this; moodAt(x, z, this.goal); drift(mood, this.goal, this.fresh ? Infinity : s, DRIFT); this.fresh = false; if (!this.o.desk) audio.setIntensity(mood.music * this.busy);
    // there is no music at a memorial
    const at = this.o.at?.(), roof = at ? heard(x, at.y, z) : null, show = this.o.show?.(), far = show ? Math.hypot(show.x - x, show.z - z) : Infinity, near = Math.max(0, 1 - Math.max(0, far - PLAYS.full) / (PLAYS.far - PLAYS.full)) ** 2, there = !!roof?.there || far < PLAYS.there;
    const song = this.o.song?.() ?? null; if (!this.o.desk) audio.music(song ?? (this.busy > 0.5 && !there ? 'berlin' : null), song || there ? 0.8 : 3);
    if (at) { const down = near > (roof?.level ?? 0) * (roof?.open ?? 0), from = down ? show : roof?.roof; this.disco.update(desk, this.street!, at.time, 0.6 * this.busy * (down ? near : roof?.level ?? 0), down ? Math.max(0.2, 1 - Math.max(0, far - PLAYS.full) / 70) : roof?.open ?? 0, from ? this.side(from.x - x, from.z - z) : 0); }
    const { street, busy } = this, { leaves, road, crowd, neon, screen, water, stall, vent, green, roof: cover } = around, t = desk.ctx.currentTime, free = 1 - 0.65 * cover, g = street!.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(1, t, RISE); g.setTargetAtTime(0, t + HOLD, FALL);
    // nothing stays as it is: each of them swells and sinks in its own time
    const sway = (k: number) => 1 + 0.16 * Math.sin(t * 0.13 + k * 2.1) + 0.1 * Math.sin(t * 0.047 * k + k);
    this.want('wind', 0.5 * free * sway(1)); this.want('rain', 0.55 * free * (1 - 0.6 * leaves)); this.want('leaves', 0.7 * free * leaves * sway(4)); this.want('roof', 0.7 * cover);
    this.want('draught', busy * 0.5 * around.walls * free * sway(2)); this.want('crickets', busy * 0.75 * around.wood * green.level * (1 - 0.7 * road.level) * sway(3));
    this.want('traffic', busy * mood.traffic * (0.45 + 0.45 * road.level) * sway(5)); this.want('crowd', busy * 0.9 * crowd.level);
    this.want('throng', busy * 0.8 * mood.throng * (1 - 0.7 * crowd.level) * sway(6)); this.want('factory', busy * 0.75 * mood.factory * sway(7)); this.want('grid', busy * 0.6 * mood.grid * sway(8));
    this.want('neon', busy * 0.6 * mood.light * neon.level, neon); this.want('holo', busy * 0.6 * mood.light * screen.level, screen); this.want('water', busy * water.level, water); if (around.fountain.level > 0 && (this.o.fountain?.() ?? true)) this.want('fountain', busy * around.fountain.level, around.fountain); this.want('stall', busy * 0.9 * stall.level, stall); this.want('vent', busy * 0.6 * vent.level, vent);
    const light = this.o.light?.() ?? 0; this.want('glide', busy * 0.6 * light, undefined, 0.65 + 0.55 * light, true);
    const moved = Math.hypot(x - this.x, z - this.z) / s; this.x = x; this.z = z;
    this.ride(desk, s); this.motors(desk, s); this.machines(s, at ? at.y + EARS : null); this.others(desk, s); this.fly(desk, s); this.settle(desk);
    // nobody drives past, rings or calls at a memorial
    if (busy > 0.5) { this.fold(desk, s); this.drive(desk, s); this.rare(desk, s, moved); this.people(desk, s); }
  }

  /** A foot of the player comes down at a height of `y`. false where the ground has no sound of its own, or that is still on its way. */
  tread(x: number, y: number, z: number, gain: number, pan: number, rate: number): boolean {
    const desk = this.open(), { ground } = this.o, on = desk && Math.abs(y - (ground.height(x, z) ?? Infinity)) < 0.4 ? underfoot(ground, x, z, !this.lean) : null;
    return !!on && !(on === 'plate' && this.around.calm > 0.5) && this.shot(desk!, on, { gain, pan, rate, first: true });
  }

  /** The bell of the tram that the player drives. */
  ring() { const desk = this.open(); if (desk) this.shot(desk, 'tram', { gain: this.busy * 0.55, first: true }); }

  private want(name: Bed, level: number, from?: { dx: number; dz: number }, rate = 1, first = false) { if (level >= FAINT && !(this.thin && FINE.has(name))) this.wants.push({ name, level, from, rate, first }); }
  /** Only the loudest are heard. The others fade, so that there is always a voice left for what comes and goes. */
  private settle(desk: Desk) {
    const { wants, loops } = this;
    wants.sort((a, b) => Number(b.first) - Number(a.first) || b.level - a.level); wants.length = Math.min(wants.length, this.most - SPARE);
    for (const name of loops.keys()) if (name !== 'fans' && !wants.some((w) => w.name === name)) this.loop(desk, name, 0);
    for (const w of wants) this.loop(desk, w.name, w.level, w.from, w.rate, w.first);
    wants.length = 0;
  }

  /** The own machine: it sings higher the faster it is, and works harder while it gains speed. At a memorial it is silent like everything else. */
  private ride(desk: Desk, s: number) {
    const r = this.o.ride?.() ?? null, { busy } = this; this.starting -= s; this.brakes -= s;
    if (r?.kind !== this.riding) { this.riding = r?.kind ?? null; this.speed = 0; this.starting = 0.8; if (r) this.cut(desk, 'brake'); }
    if (!r) return;
    if (isHull(r.kind)) { const [bed] = MOTORS[r.kind === 'tram' ? 'tram' : r.kind === 'boat-police' ? 'policeboat' : 'watertaxi'], k = Math.min(1, r.speed / DRIVES[r.kind].turbo); this.want(bed, busy * (0.4 + 0.4 * k), undefined, 0.75 + 0.5 * k, true); this.speed = r.speed; return; }
    if (this.starting > 0 && this.shot(desk, 'start', { gain: busy * 0.5, rate: r.kind === 'moto' ? 0.75 : 1.1, first: true })) this.starting = 0;
    const k = Math.min(1, Math.max(0, r.speed / DRIVES[r.kind].turbo)), before = this.speed / DRIVES[r.kind].turbo, push = (r.speed - this.speed) / s; this.speed = r.speed;
    // it flies like a taxi, only smaller
    const hover = r.kind === 'hover' || isCar(r.kind) || isSky(r.kind), deep = r.kind === 'sky-ship' ? 0.35 : r.kind === 'sky-parcel' ? 1.25 : r.kind === 'car-bus' ? 0.45 : r.kind === 'car-racer' ? 0.95 : r.kind === 'car-retro' ? 1.05 : isCar(r.kind) && DRIVES[r.kind].high > 2 ? 0.55 : hover ? 0.75 : 0.55; this.want(hover ? 'taxi' : r.kind as Exclude<KerbRide, 'hover' | SkyRide>, busy * (0.35 + 0.4 * k + (push > 1 ? 0.15 : 0) + (r.burn ? 0.2 : 0)), undefined, deep + (r.revs === undefined ? 0.95 * k : 0.55 * k + 0.5 * r.revs) + (r.burn ? 0.25 : 0), true);
    if ((r.slide ?? 0) > 3 && this.brakes <= 0 && this.shot(desk, 'brake', { gain: busy * Math.min(0.6, (r.slide ?? 0) * 0.07), rate: between(0.8, 0.95) })) this.brakes = 0.9;
    if (!hover) this.want('tyres', busy * 0.7 * k, undefined, 0.8 + 0.4 * k, true);
    if (push < -HARD && before > 0.12 && this.brakes <= 0 && this.shot(desk, 'brake', { gain: busy * (0.25 + 0.4 * before), rate: between(0.95, 1.06) })) this.brakes = 1.6;
  }

  /** The nearest flying taxi, and the nearest of each kind of vehicle. */
  private motors(desk: Desk, s: number) {
    const { x, z, busy } = this; let cab: Cab | null = null, least: number = CAB[1];
    for (const c of this.o.cabs?.() ?? []) { const d = Math.hypot(c.x - x, c.z - z); if (c.solid > 0.3 && d < least) { least = d; cab = c; } }
    if (cab) {
      const v = cab === this.cab ? Math.hypot(cab.x - this.cx, cab.y - this.cy, cab.z - this.cz) / s : 0; this.cx = cab.x; this.cy = cab.y; this.cz = cab.z;
      this.want('taxi', busy * cab.solid * 0.7 * near(least, CAB[0], CAB[1]), { dx: cab.x - x, dz: cab.z - z }, 0.75 + 0.6 * Math.min(1, v / CAB[2]), least < 3);
    }
    this.cab = cab; this.bell -= s;
    const next = new Map<CityId, { v: Vehicle; d: number }>();
    for (const v of this.o.vehicles?.() ?? []) { const [bed, , most] = MOTORS[v.kind], d = Math.hypot(v.x - x, v.z - z); if (d < Math.min(most, next.get(bed)?.d ?? Infinity)) next.set(bed, { v, d }); }
    for (const bed of this.far.keys()) if (!next.has(bed)) this.far.delete(bed);
    for (const [bed, { v, d }] of next) {
      const [, full, most, usual] = MOTORS[v.kind], was = this.far.get(bed) ?? d, comes = (was - d) / s, from = { dx: v.x - x, dz: v.z - z }; this.far.set(bed, d);
      // one that is suddenly nearer is another one
      this.want(bed, busy * (0.45 + 0.55 * Math.min(1, v.speed / usual)) * near(d, full, most), from, (0.7 + 0.35 * Math.min(1.3, v.speed / usual)) * (Math.abs(comes) < 40 ? 340 / (340 - comes) : 1));
      if (v.kind === 'tram' && busy > 0.5 && d < RINGS && comes > 2 && comes < 40 && this.bell <= 0 && this.shot(desk, 'tram', { gain: 0.5 * near(d, 8, 60), pan: this.side(from.dx, from.dz) })) this.bell = AGAIN;
    }
  }

  /** What flies and works by itself: of each kind the nearest, so that a swarm is one sound however many there are. `ears`: how high the listener is. */
  private machines(s: number, ears: number | null) {
    const { x, z, busy, last } = this, next = new Map<Hum['bed'], { h: Hum; d: number }>();
    for (const h of this.o.machines?.() ?? []) { const d = h.own ? 0 : Math.hypot(h.x - x, h.z - z, ears === null ? 0 : h.y - ears); if (d < (next.get(h.bed)?.d ?? REACH[h.bed]![1])) next.set(h.bed, { h, d }); }
    for (const [bed, { h, d }] of next) {
      const [full, most] = REACH[bed]!, was = last.get(bed), same = was?.h.id === h.id ? was : null, comes = same ? (same.d - d) / s : 0, v = same ? Math.hypot(h.x - same.h.x, h.y - same.h.y, h.z - same.h.z) / s : 0;
      this.want(bed, busy * h.level * near(d, full, most), h.own ? undefined : { dx: h.x - x, dz: h.z - z }, h.rate * (bed === 'drone' ? 1 + 0.16 * Math.min(1, v / RUSH) : 1) * (Math.abs(comes) < 40 ? 340 / (340 - comes) : 1), h.own);
    }
    last.clear(); for (const [bed, e] of next) last.set(bed, e);
  }

  /** The plates of a taxi lock one after the other, each in the moment in which it is seen to do so; on the way back they let go. */
  private fold(desk: Desk, s: number) {
    for (const c of this.o.cabs?.() ?? []) {
      const f = this.folds.get(c) ?? { at: c.morph, till: c.morph }, go = (c.morph - f.at) / s, to = c.morph + go * s, d = Math.hypot(c.x - this.x, c.z - this.z); this.folds.set(c, { at: c.morph, till: go ? to : c.morph });
      if (go && d < LOCKS) for (const h of SNAPS) if ((h > f.till && h <= to) || (h < f.till && h >= to)) this.shot(desk, 'snap', { gain: this.busy * (go > 0 ? 0.6 : 0.4) * near(d, 5, LOCKS) * between(0.75, 1), pan: this.side(c.x - this.x, c.z - this.z), rate: between(0.9, 1.1) * (go > 0 ? 0.92 + 0.16 * h : 0.85), wait: Math.max(0, (h - c.morph) / go) });
    }
  }

  /** Scraps of what is said next to somebody, and the little helpers. */
  private people(desk: Desk, s: number) {
    const { speaker, apart } = this.around, { busy } = this;
    if (speaker && this.due('say', s)) {
      const woman = CAST[speaker.avatar ?? 0]?.sex === 'f', laughs = speaker.clip === 'laugh', dx = speaker.x - this.x, dz = speaker.z - this.z;
      if (!this.shot(desk, laughs ? (woman ? 'laughF' : 'laughM') : woman ? 'sayF' : 'sayM', { gain: busy * 0.8 * (1 - apart / 10), pan: this.side(dx, dz), rate: 0.9 + 0.2 * (((speaker.own ?? 0.5) * 7.3) % 1) })) this.wait.say = SOON;
    }
    const robot = nearest(this.o.robots?.() ?? NOBODY, this.x, this.z, 9);
    if (robot && this.due('beep', s)) this.shot(desk, 'beep', { gain: busy * 0.5 * (1 - Math.hypot(robot.x - this.x, robot.z - this.z) / 10), pan: this.side(robot.x - this.x, robot.z - this.z), rate: between(0.94, 1.08) });
  }

  /** Whatever drives past. A car is loudest beside the listener, so its sound has to begin some time before that. */
  private drive(desk: Desk, s: number) {
    const { x, z, busy, spot } = this, { road } = this.around, now = desk.ctx.currentTime;
    if (!this.o.cars) {
      if (!this.due('car', s * road.level)) return;
      const pan = Math.random() < 0.5 ? -0.8 : 0.8; this.pass(desk, 'car', busy * road.level, pan, -pan, 0); return;
    }
    const cars = this.o.cars(); if (!cars) return;
    if (this.heard.length !== cars.count) { this.seen = new Float32Array(cars.count * 2).fill(NaN); this.heard = new Float32Array(cars.count).fill(-LAST); }
    const { seen, heard } = this;
    for (let c = 0, k = 0; c < cars.count; c++, k += 2) {
      const there = cars.spot(c, spot), dx = there ? spot[0] - x : NaN, dz = there ? spot[1] - z : NaN, vx = (dx - seen[k]) / s, vz = (dz - seen[k + 1]) / s, v = vx * vx + vz * vz;
      seen[k] = dx; seen[k + 1] = dz;
      // seconds until it is nearest; whoever stands or was not there before never is
      const t = -(dx * vx + dz * vz) / v; if (!(v > 6 && t > PASS && t <= PASS + s) || now - heard[c] < LAST) continue;
      const away = Math.hypot(dx + vx * t, dz + vz * t); if (away > PASSES) continue;
      heard[c] = now; this.pass(desk, cars.kind?.[c] === BUS ? 'bus' : 'car', busy * (1 - away / PASSES), this.side(dx + vx * (t - SWING), dz + vz * (t - SWING)), this.side(dx + vx * (t + SWING), dz + vz * (t + SWING)), t - PASS);
    }
  }
  private pass(desk: Desk, what: 'car' | 'bus', level: number, pan: number, to: number, wait: number) { this.shot(desk, what, { gain: level * between(0.4, 0.6), pan, to, rate: between(0.95, 1.06), wait }); }

  /** What comes and goes. */
  private rare(desk: Desk, s: number, moved: number) {
    const { station, roof, arches, clock, screen } = this.around, { busy, mood } = this;
    if (this.due('sbahn', s)) this.shot(desk, 'sbahn', { gain: busy * (0.09 + 0.5 * arches.level), pan: this.side(arches.dx, arches.dz) - 0.25, to: this.side(arches.dx, arches.dz) + 0.25, rate: between(0.96, 1.04) });
    if (clock.level > 0.05 && this.due('clock', s)) this.shot(desk, 'clock', { gain: busy * 0.55 * clock.level, pan: this.side(clock.dx, clock.dz) });
    if (this.due('flyer', s)) { const pan = Math.random() < 0.5 ? -0.75 : 0.75; this.shot(desk, 'flyer', { gain: busy * between(0.14, 0.38), pan, to: -pan * between(0.4, 1), rate: between(0.88, 1.12) }); }
    // walls of light call for whoever stands before them, and from the yards behind the houses comes steel
    if (screen.level > 0.12 && this.due('advert', s * mood.advert)) { const pan = this.side(screen.dx, screen.dz); this.shot(desk, 'advert', { gain: busy * 0.5 * screen.level, pan, rate: between(0.97, 1.03) }); }
    if (this.due('clank', s * mood.factory)) { const pan = between(-0.8, 0.8); this.shot(desk, 'clank', { gain: busy * between(0.12, 0.3), pan, rate: between(0.9, 1.1) }); }
    if (this.due('siren', s * mood.siren)) { const pan = between(-0.8, 0.8); this.shot(desk, 'siren', { gain: busy * between(0.08, 0.16), pan, to: -pan * 0.4, rate: between(0.97, 1.02) }); }
    // a real one rings by itself
    if (!this.far.has('rails') && this.due('tram', s)) this.shot(desk, 'tram', { gain: busy * between(0.12, 0.24), pan: between(-0.8, 0.8) });
    if (station.level > 0.05 && this.due('station', s)) this.shot(desk, 'station', { gain: busy * station.level * 0.5, pan: this.side(station.dx, station.dz) });
    if (moved > 1.2 && moved < 12 && !roof && this.due('pigeons', s)) { const pan = between(-0.7, 0.7); this.shot(desk, 'pigeons', { gain: busy * between(0.3, 0.6), pan, to: Math.sign(pan), rate: between(0.92, 1.1) }); }
  }

  /** Something with rotors, far above the haze, from one side of the city to the other. */
  private fly(desk: Desk, s: number) {
    if (this.due('rotor', s)) { this.flight = 0; this.course = Math.random() < 0.5 ? -1 : 1; }
    if (this.flight >= FLIGHT) return;
    this.flight += s; const t = Math.min(1, this.flight / FLIGHT);
    this.want('rotor', this.busy * 0.5 * Math.sin(Math.PI * t) ** 2, undefined, 1.06 - 0.12 * t); this.turn(desk, 'rotor', this.course * (1.4 * t - 0.7));
  }

  /** The steps of whoever is nearest, as fast as they walk. */
  private others(desk: Desk, s: number) {
    const { walker, away } = this.around;
    if (walker && walker === this.walker) {
      const v = Math.hypot(walker.x - this.wx, walker.z - this.wz) / s;
      this.pace = v > 0.4 && v < 8 ? this.pace + (v * s) / STRIDE : 0;
      if (this.pace >= 1) { this.pace %= 1; this.shot(desk, 'stepWet', { gain: this.busy * 0.8 * Math.max(0, 1 - away / 10), pan: this.side(walker.x - this.x, walker.z - this.z), rate: between(0.9, 1.08), wait: Math.max(0, LOOK - (this.pace * STRIDE) / v) }); }
    } else this.pace = 0;
    this.walker = walker; if (walker) { this.wx = walker.x; this.wz = walker.z; }
  }

  /** A shell of the fireworks has burst, so many metres away; `size` is its radius in metres. It is heard later than seen, and once more from the houses on the other side. */
  burst(metres: number, size: number): void {
    const desk = this.open(), { busy } = this; if (!desk || busy < 0.05) return;
    const much = Math.min(1.4, Math.max(0.2, size / LARGE)), gain = busy * Math.min(1, (1.6 * much) / (1 + metres / 110)), wait = Math.min(LATEST, metres / SOUND), pan = between(-0.6, 0.6);
    this.shot(desk, 'boom', { gain, pan, wait, rate: 1.2 - 0.25 * much + between(-0.06, 0.06), first: true });
    this.shot(desk, 'boom', { gain: gain * 0.3, pan: -pan, wait: wait + between(0.25, 0.6), rate: 0.8 });
    if (Math.random() < 0.3 + 0.4 * much) this.shot(desk, 'crackle', { gain: gain * 0.6, pan, wait: wait + between(0.3, 0.6), rate: between(0.9, 1.1) });
  }

  /** The audience of a street fight: it murmurs, and now and then it shouts, but not for long. */
  cheer(on: boolean): void {
    clearInterval(this.fans); this.fans = undefined;
    if (on && !this.gone) { this.fans = setInterval(() => { const desk = this.open(); if (!desk || this.hushed) return; this.loop(desk, 'fans', 0.5); if (this.due('shout', LOOK * 5)) this.shot(desk, Math.random() < 0.6 ? 'cheer' : 'ooh', { gain: between(0.12, 0.22), pan: between(-0.6, 0.6), short: 1.4 }); }, LOOK * 5000); return; }
    const desk = this.open(); if (desk) this.loop(desk, 'fans', 0);
  }

  /** Nothing but wind and rain, wherever it is. */
  hush(on: boolean): void { this.hushed = on; }

  dispose(): void {
    this.gone = true; this.cheer(false); if (!this.o.desk) audio.setIntensity(0); this.disco.dispose();
    for (const v of [...this.loops.values(), ...this.shots]) v.src.stop();
    this.street?.disconnect(); this.stand?.disconnect(); this.street = this.stand = null;
    this.loops.clear(); this.shots.length = 0; this.cuts.clear();
  }

  /** The way into the mixer, as soon as there is one. */
  private open(): Desk | null {
    const desk = this.gone ? null : this.o.desk ? this.o.desk() : audio.desk;
    if (desk && !this.street) {
      this.street = desk.ctx.createGain(); this.street.gain.value = 0; this.street.connect(desk.out); this.stand = desk.ctx.createGain(); this.stand.connect(desk.out);
      // neither a rocket nor a car waits until its sound has been fetched
      for (const id of ['boom', 'crackle', 'car'] as const) this.cut(desk, id);
    }
    return desk;
  }

  /** One of the variants of a sound, never the same twice in a row; null while it is on its way. Who comes for the first time hears it the next time. */
  private cut(desk: Desk, id: CityId): Cut | null {
    let list = this.cuts.get(id);
    if (!list) { const all: Cut[] = []; this.cuts.set(id, list = all); void desk.city(id).then((l) => { for (const c of l) all.push(AROUND.includes(id) ? widen(c) : c); }); }
    if (list.length > 1) list.push(list.splice(Math.floor(Math.random() * (list.length - 1)), 1)[0]);
    return list.at(-1) ?? null;
  }

  private get voices(): number { return this.loops.size + this.shots.length; }
  private get most(): number { return this.thin ? LEAN : MOST; }
  private get thin(): boolean { return this.lean || (!this.o.desk && audio.lean); }
  /** Whether one more may play. One place is kept for what comes `first`, and that makes room for itself, because whoever has to go for it needs a moment. */
  private room({ ctx: { currentTime: t } }: Desk, first?: boolean): boolean {
    if (this.voices < this.most - 1) return true;
    const old = first && this.voices < this.most ? (this.shots.find((v) => !v.first) ?? this.shots[0]) : undefined; if (!old) return false;
    old.gain.gain.cancelScheduledValues(t); old.gain.gain.setTargetAtTime(0, t, 0.01); old.src.stop(t + 0.06); return true;
  }

  private due(id: Rare, passed: number): boolean {
    if ((this.wait[id] -= passed) > 0) return false;
    const [least, most] = GAPS[id]; this.wait[id] = between(least, most); return true;
  }

  /** From -1, left, to 1, right. What is very near is heard on both sides. */
  private side(dx: number, dz: number): number { return (0.9 * (dz * this.sin - dx * this.cos)) / Math.max(4, Math.hypot(dx, dz)); }

  private loop(desk: Desk, name: Bed, level: number, from?: { dx: number; dz: number }, rate = 1, first = false) {
    const { ctx } = desk, t = ctx.currentTime, known = this.loops.get(name);
    if (!known && level < FAINT) return;
    const v = known ?? this.begin(desk, name, rate, first); if (!v) return;
    if (level >= FAINT) v.src.stop(t + LAST);
    const want = level < FAINT ? 0 : level; if (Math.abs(want - v.level) > 0.015 || (!want && v.level)) { v.level = want; v.gain.gain.setTargetAtTime(want, t, first ? 0.12 : 0.35); }
    if (Math.abs(rate - v.rate) > 0.004) { v.rate = rate; v.src.playbackRate.setTargetAtTime(rate, t, 0.1); }
    if (from) this.turn(desk, name, this.side(from.dx, from.dz));
  }
  private begin(desk: Desk, name: Bed, rate: number, first: boolean): Loop | null {
    const cut = this.cut(desk, OF[name] ?? (name as CityId)), { ctx } = desk; if (!cut || !this.room(desk, first)) return null;
    const src = ctx.createBufferSource(), gain = ctx.createGain(), pan = cut.buffer.numberOfChannels < 2 ? ctx.createStereoPanner() : null, v: Loop = { src, gain, pan, level: 0, side: 0, rate };
    src.buffer = cut.buffer; src.loop = true; src.loopStart = cut.from; src.loopEnd = cut.from + cut.seconds; src.playbackRate.value = rate;
    gain.gain.value = 0; src.connect(gain); if (pan) gain.connect(pan); (pan ?? gain).connect(name === 'fans' ? this.stand! : this.street!);
    src.onended = () => { (pan ?? gain).disconnect(); if (this.loops.get(name) === v) this.loops.delete(name); };
    src.start(ctx.currentTime, cut.from + Math.random() * cut.seconds); this.loops.set(name, v);
    return v;
  }
  private turn({ ctx }: Desk, name: Bed, side: number) { const v = this.loops.get(name); if (v?.pan && Math.abs(side - v.side) > 0.02) { v.side = side; v.pan.pan.setTargetAtTime(side, ctx.currentTime, 0.12); } }

  private shot(desk: Desk, id: CityId | SfxId, { gain: level, pan: from = 0, to: goal = from, rate = 1, wait = 0, short, first }: Way): boolean {
    const pan = Math.max(-1, Math.min(1, from)), to = Math.max(-1, Math.min(1, goal));
    if (level < FAINT) return false;
    const own = id in CITY, list = own ? null : desk.sfx(id as SfxId), cut = own ? this.cut(desk, id as CityId) : list![Math.floor(Math.random() * list!.length)]; 
    // on its way, or no voice is free: what comes rarely does not wait for its whole turn again
    if (!cut || !this.room(desk, first)) { if (id in this.wait) this.wait[id as Rare] = SOON; return false; }
    const { ctx } = desk, t = ctx.currentTime, begin = t + wait, seconds = Math.min(short ?? Infinity, cut.seconds / rate);
    const src = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner(), shot: Shot = { src, gain, first };
    src.buffer = cut.buffer; src.playbackRate.value = rate; gain.gain.value = level; side.pan.value = pan;
    if (to !== pan) { const car = id === 'car' || id === 'bus', by = begin + (car ? PASS / rate : seconds / 2), half = car ? SWING : seconds / 2; side.pan.setValueAtTime(pan, Math.max(t, by - half)); side.pan.linearRampToValueAtTime(to, by + half); }
    if (short) gain.gain.setTargetAtTime(0, begin + seconds - 0.5, 0.14);
    src.connect(gain).connect(side).connect(own || id === 'stepWet' ? this.street! : this.stand!);
    src.onended = () => { side.disconnect(); const i = this.shots.indexOf(shot); if (i >= 0) this.shots.splice(i, 1); };
    src.start(begin, cut.from, short ? short * rate : cut.seconds); this.shots.push(shot);
    return true;
  }
}
