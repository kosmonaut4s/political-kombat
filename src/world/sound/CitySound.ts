import { audio, type Desk, type SfxId } from '@/game/audio/AudioManager';
import { CITY, type CityId, PASS } from '@/game/audio/city';
import { type Cut, whole } from '@/game/audio/Stock';
import type { Chunk } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { type Body, type Heard, Surroundings } from './Surroundings';

/** Voices at once, all together. */
const MOST = 14;
/** Seconds: from one look around to the next, until it fades when nobody calls any more, how quickly it comes and goes, and how long a loop lasts that nobody asks for. */
const LOOK = 0.1, HOLD = 0.4, RISE = 0.5, FALL = 0.12, LAST = 3;
/** Quieter than this is not worth a voice. */
const FAINT = 0.02;
/** Metres a second, the longest wait for a thud, the radius in metres of a large burst, and the length of a step of somebody else. */
const SOUND = 340, LATEST = 1.2, LARGE = 50, STRIDE = 0.74;
/** Metres up to which a car is heard when it passes, and seconds before and after in which it changes sides. */
const PASSES = 20, SWING = 0.6;
/** Seconds a flight over the city takes. */
const FLIGHT = 18;
/** Heard from all sides. The others come from where they are. */
const AROUND: readonly CityId[] = ['wind', 'rain', 'leaves', 'traffic', 'crowd'];
/** What comes again and again, with the seconds in between: at least and at most. */
const GAPS = { car: [2.2, 5.5], siren: [55, 130], tram: [35, 90], station: [24, 50], rotor: [80, 170], pigeons: [14, 40], shout: [4, 9] } as const;
type Rare = keyof typeof GAPS;
/** A loop that plays; a wall of lamps hums like neon, an octave lower, and in a fight there is a crowd of its own. */
type Bed = CityId | 'screen' | 'fans';
const OF: Partial<Record<Bed, CityId>> = { screen: 'neon', fans: 'crowd' };

interface Loop { src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode | null; level: number; side: number }
interface Shot { src: AudioBufferSourceNode; gain: GainNode; first?: boolean }
interface Way { gain: number; pan?: number; /** where it has got to when it ends */ to?: number; rate?: number; /** seconds until it begins, and after which it is faded out */ wait?: number; short?: number; /** if there is no voice left it takes one of those that are less important */ first?: boolean }
/** Everything that drives through the city: where number `c` is, or false. */
export interface Fleet { readonly count: number; spot(c: number, out: [number, number]): boolean }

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
  /** where it is mixed: in the game, unless somebody wants to measure it */
  desk?(): Desk | null;
}
const NOBODY: readonly Body[] = [];

/**
 * The sounds of Berlin around the player: wind, rain and far traffic, and on top of them whatever is near. It looks around ten times a second. The
 * clock of the sound card holds a switch that has to be pressed again and again: when the world stands still nobody does, and all of it fades by itself.
 */
export class CitySound {
  private readonly around: Surroundings;
  private readonly loops = new Map<Bed, Loop>();
  private readonly shots: Shot[] = [];
  /** what has been asked for; the lists are empty while it is on its way */
  private readonly cuts = new Map<CityId, Cut[]>();
  /** seconds until it is heard again */
  private readonly wait: Record<Rare, number> = { car: 1.5, siren: 20, tram: 9, station: 3, rotor: 40, pigeons: 6, shout: 1 };
  /** for everything in the streets, and for the audience of a fight, which goes on while the world stands still */
  private street: GainNode | null = null; private stand: GainNode | null = null;
  private fans: ReturnType<typeof setInterval> | undefined;
  private passed = 0; private flight = FLIGHT; private course = 1;
  /** 0 where nothing but wind and rain is to be heard */
  private busy = 1; private hushed = false; private gone = false;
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
    around.listen(x, z, this.o.people?.() ?? NOBODY);
    this.sin = heading === undefined ? 0 : Math.sin(heading); this.cos = heading === undefined ? 0 : Math.cos(heading); this.busy = this.hushed ? 0 : 1 - around.calm;
    // there is no music at a memorial
    if (!this.o.desk) audio.music(this.busy > 0.5 ? 'berlin' : null, 3);
    const { street, busy } = this, { leaves, road, crowd, neon, screen, water, stall } = around, t = desk.ctx.currentTime, free = 1 - 0.65 * around.roof, g = street!.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(1, t, RISE); g.setTargetAtTime(0, t + HOLD, FALL);
    this.loop(desk, 'wind', 0.5 * free); this.loop(desk, 'rain', 0.85 * free * (1 - 0.5 * leaves)); this.loop(desk, 'leaves', 0.9 * free * leaves);
    this.loop(desk, 'traffic', busy * (0.4 + 0.6 * road.level)); this.loop(desk, 'crowd', busy * crowd.level);
    this.loop(desk, 'neon', busy * 0.8 * neon.level, neon); this.loop(desk, 'screen', busy * 0.8 * screen.level, screen); this.loop(desk, 'water', busy * water.level, water); this.loop(desk, 'stall', busy * stall.level, stall);
    const moved = Math.hypot(x - this.x, z - this.z) / s; this.x = x; this.z = z;
    this.others(desk, s); this.fly(desk, s);
    // nobody drives past, rings or calls at a memorial
    if (busy > 0.5) { this.drive(desk, s); this.rare(desk, s, moved); }
  }

  /** Whatever drives past. A car is loudest beside the listener, so its sound has to begin some time before that. */
  private drive(desk: Desk, s: number) {
    const { x, z, busy, spot } = this, { road } = this.around, now = desk.ctx.currentTime;
    if (!this.o.cars) {
      if (!this.due('car', s * road.level)) return;
      const pan = Math.random() < 0.5 ? -0.8 : 0.8; this.pass(desk, busy * road.level, pan, -pan, 0); return;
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
      heard[c] = now; this.pass(desk, busy * (1 - away / PASSES), this.side(dx + vx * (t - SWING), dz + vz * (t - SWING)), this.side(dx + vx * (t + SWING), dz + vz * (t + SWING)), t - PASS);
    }
  }
  private pass(desk: Desk, level: number, pan: number, to: number, wait: number) { this.shot(desk, 'car', { gain: level * between(0.4, 0.6), pan, to, rate: between(0.95, 1.06), wait }); }

  /** What comes and goes. */
  private rare(desk: Desk, s: number, moved: number) {
    const { station, roof } = this.around, { busy } = this;
    if (this.due('siren', s)) { const pan = between(-0.8, 0.8); this.shot(desk, 'siren', { gain: busy * between(0.1, 0.18), pan, to: -pan * 0.4 }); }
    if (this.due('tram', s)) this.shot(desk, 'tram', { gain: busy * between(0.12, 0.24), pan: between(-0.8, 0.8) });
    if (station.level > 0.05 && this.due('station', s)) this.shot(desk, 'station', { gain: busy * station.level * 0.5, pan: this.side(station.dx, station.dz) });
    if (moved > 1.2 && moved < 12 && !roof && this.due('pigeons', s)) { const pan = between(-0.7, 0.7); this.shot(desk, 'pigeons', { gain: busy * between(0.3, 0.6), pan, to: Math.sign(pan), rate: between(0.92, 1.1) }); }
  }

  /** Something with rotors, far above the haze, from one side of the city to the other. */
  private fly(desk: Desk, s: number) {
    if (this.due('rotor', s)) { this.flight = 0; this.course = Math.random() < 0.5 ? -1 : 1; }
    if (this.flight >= FLIGHT) return;
    this.flight += s; const t = Math.min(1, this.flight / FLIGHT);
    this.loop(desk, 'rotor', this.busy * 0.6 * Math.sin(Math.PI * t) ** 2); this.turn(desk, 'rotor', this.course * (1.4 * t - 0.7));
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
    this.gone = true; this.cheer(false);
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

  /** One of the variants of a sound; null while it is on its way. Who comes for the first time hears it the next time. */
  private cut(desk: Desk, id: CityId): Cut | null {
    let list = this.cuts.get(id);
    if (!list) { const all: Cut[] = []; this.cuts.set(id, list = all); void desk.city(id).then((l) => { for (const c of l) all.push(AROUND.includes(id) ? widen(c) : c); }); }
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  }

  private get voices(): number { return this.loops.size + this.shots.length; }

  private due(id: Rare, passed: number): boolean {
    if ((this.wait[id] -= passed) > 0) return false;
    const [least, most] = GAPS[id]; this.wait[id] = between(least, most); return true;
  }

  /** From -1, left, to 1, right. What is very near is heard on both sides. */
  private side(dx: number, dz: number): number { return (0.9 * (dz * this.sin - dx * this.cos)) / Math.max(4, Math.hypot(dx, dz)); }

  private loop(desk: Desk, name: Bed, level: number, from?: Heard) {
    const { ctx } = desk, t = ctx.currentTime, known = this.loops.get(name);
    if (!known && (level < FAINT || this.voices >= MOST - 1)) return;
    const v = known ?? this.begin(desk, name); if (!v) return;
    if (level >= FAINT) v.src.stop(t + LAST);
    const want = level < FAINT ? 0 : level; if (Math.abs(want - v.level) > 0.01 || (!want && v.level)) { v.level = want; v.gain.gain.setTargetAtTime(want, t, 0.3); }
    if (from) this.turn(desk, name, this.side(from.dx, from.dz));
  }
  private begin(desk: Desk, name: Bed): Loop | null {
    const cut = this.cut(desk, OF[name] ?? (name as CityId)), { ctx } = desk; if (!cut) return null;
    const src = ctx.createBufferSource(), gain = ctx.createGain(), pan = cut.buffer.numberOfChannels < 2 ? ctx.createStereoPanner() : null, v: Loop = { src, gain, pan, level: 0, side: 0 };
    src.buffer = cut.buffer; src.loop = true; src.loopStart = cut.from; src.loopEnd = cut.from + cut.seconds; if (name === 'screen') src.playbackRate.value = 0.5;
    gain.gain.value = 0; src.connect(gain); if (pan) gain.connect(pan); (pan ?? gain).connect(name === 'fans' ? this.stand! : this.street!);
    src.onended = () => { (pan ?? gain).disconnect(); if (this.loops.get(name) === v) this.loops.delete(name); };
    src.start(ctx.currentTime, cut.from + Math.random() * cut.seconds); this.loops.set(name, v);
    return v;
  }
  private turn({ ctx }: Desk, name: Bed, side: number) { const v = this.loops.get(name); if (v?.pan && Math.abs(side - v.side) > 0.02) { v.side = side; v.pan.pan.setTargetAtTime(side, ctx.currentTime, 0.12); } }

  private shot(desk: Desk, id: CityId | SfxId, { gain: level, pan = 0, to = pan, rate = 1, wait = 0, short, first }: Way): void {
    if (level < FAINT) return;
    const own = id in CITY, list = own ? null : desk.sfx(id as SfxId), cut = own ? this.cut(desk, id as CityId) : list![Math.floor(Math.random() * list!.length)]; if (!cut) return;
    const { ctx } = desk, t = ctx.currentTime, begin = t + wait, seconds = Math.min(short ?? Infinity, cut.seconds / rate);
    if (this.voices >= MOST - 1) {
      // one place is kept for the thuds, because whoever has to go for them needs a moment
      const old = first && this.voices < MOST ? (this.shots.find((v) => !v.first) ?? this.shots[0]) : undefined; if (!old) return;
      old.gain.gain.cancelScheduledValues(t); old.gain.gain.setTargetAtTime(0, t, 0.01); old.src.stop(t + 0.05);
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner(), shot: Shot = { src, gain, first };
    src.buffer = cut.buffer; src.playbackRate.value = rate; gain.gain.value = level; side.pan.value = pan;
    if (to !== pan) { const car = id === 'car', by = begin + (car ? PASS / rate : seconds / 2), half = car ? SWING : seconds / 2; side.pan.setValueAtTime(pan, Math.max(t, by - half)); side.pan.linearRampToValueAtTime(to, by + half); }
    if (short) gain.gain.setTargetAtTime(0, begin + seconds - 0.5, 0.14);
    src.connect(gain).connect(side).connect(own || id === 'stepWet' ? this.street! : this.stand!);
    src.onended = () => { side.disconnect(); const i = this.shots.indexOf(shot); if (i >= 0) this.shots.splice(i, 1); };
    src.start(begin, cut.from, short ? short * rate : cut.seconds); this.shots.push(shot);
  }
}
