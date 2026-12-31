/**
 * Offline sound workshop. Every sound of the game is computed here from oscillators and noise;
 * no recordings or sample packs are involved.
 */
import { Rng } from '@/utils/random';

export const RATE = 44100;

/** Constant value or break points `[time, value]`, connected exponentially. */
export type Path = number | readonly (readonly [number, number])[];
export const sweep = (from: number, to: number, time: number): Path => [[0, from], [time, to]];

type Colour = 'white' | 'pink' | 'brown';
export type Room = 'room' | 'hall' | 'space';
export type Vowel = readonly [number, number, number];
export const VOWELS = {
  a: [730, 1090, 2440], o: [520, 840, 2410], u: [320, 800, 2240], e: [530, 1780, 2480], uh: [640, 1190, 2390],
} as const satisfies Record<string, Vowel>;

const noises = new Map<Colour, AudioBuffer>();
const curves = new Map<number, Float32Array<ArrayBuffer>>();
const NOISE_RMS = 0.5;

export function noiseBuffer(colour: Colour): AudioBuffer {
  let buf = noises.get(colour);
  if (buf) return buf;
  const n = RATE * 1.5, d = new Float32Array(n), rng = new Rng(colour.length * 977);
  let b0 = 0, b1 = 0, b2 = 0, brown = 0, power = 0;
  for (let i = 0; i < n; i++) {
    const w = rng.next() * 2 - 1;
    if (colour === 'white') d[i] = w;
    else if (colour === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = b0 + b1 + b2 + w * 0.1848;
    } else { brown = (brown + 0.02 * w) / 1.02; d[i] = brown; }
    power += d[i] * d[i];
  }
  const k = NOISE_RMS / Math.sqrt(power / n);
  for (let i = 0; i < n; i++) d[i] *= k;
  buf = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 });
  buf.copyToChannel(d, 0);
  noises.set(colour, buf);
  return buf;
}

/** Corner frequency of the leaky integrator behind the brown noise. */
const BROWN_CORNER = 139;
const typical = (p: Path): number => (typeof p === 'number' ? p : Math.exp(p.reduce((s, [, v]) => s + Math.log(v), 0) / p.length));

/** Filters remove most of a noise; this brings the rest back so that `gain` means the same for every layer. */
function makeUp(o: Noise): number {
  const nyquist = RATE / 2;
  let lo = 20, hi = nyquist;
  if (o.hp !== undefined) lo = typical(o.hp);
  if (o.lp !== undefined) hi = typical(o.lp);
  if (o.bp !== undefined) { const f = typical(o.bp), half = Math.min(0.75, Math.PI / 4 / (o.q ?? 1)) * f; lo = Math.max(lo, f - half); hi = Math.min(hi, f + half); }
  const share = o.colour === 'pink' ? Math.log(hi / lo) / Math.log(nyquist / 20)
    : o.colour === 'brown' ? (Math.atan(hi / BROWN_CORNER) - Math.atan(lo / BROWN_CORNER)) / (Math.PI / 2) : (hi - lo) / nyquist;
  return Math.min(8, 1 / Math.sqrt(Math.max(share, 1e-3)));
}

interface Acoustics { decay: number; /** decay of the treble */ bright: number; pre: number; /** samples at 44.1 kHz, chosen for the flattest tail */ lines: readonly number[] }
const ROOMS: Record<Room, Acoustics> = {
  room: { decay: 0.45, bright: 0.24, pre: 0.002, lines: [293, 353, 431, 571, 647, 853, 971, 1277] },
  hall: { decay: 1.7, bright: 0.8, pre: 0.012, lines: [1303, 1571, 1759, 2063, 2129, 2683, 3037, 3191] },
  space: { decay: 2.9, bright: 1.1, pre: 0.022, lines: [1931, 2203, 2689, 2819, 3541, 3877, 4391, 5023] },
};
/** Browsers add one block of delay where a loop closes. */
const BLOCK = 128;
/** Two rows of early reflections in samples, negative = inverted. Together they thicken the tail 36-fold. */
const EARLY = [[0, 45, -77, 179, -213, 232], [0, -219, -458, -574, -801, 1039]] as const;

/**
 * Feedback delay network with eight lines and a Householder matrix. Unlike a convolver it costs
 * next to nothing to set up, which matters because every rendered sound has its own room.
 * All loops close in one splitter: the extra block is then the same for every line, the matrix
 * stays lossless and the network is stable for any delay times.
 */
export function reverb(ctx: BaseAudioContext, room: Room): { input: GainNode; output: AudioNode } {
  const { decay, bright, pre, lines } = ROOMS[room], n = lines.length, rate = ctx.sampleRate;
  const input = ctx.createGain(), mix = ctx.createGain(), output = ctx.createChannelMerger(2);
  const join = ctx.createChannelMerger(n), split = ctx.createChannelSplitter(n);
  const line = (seconds: number) => { const d = ctx.createDelay(0.2); d.delayTime.value = Math.round(seconds * rate) / rate; return d; };
  input.channelCount = 1;
  input.channelCountMode = 'explicit';
  let feed: AudioNode = input.connect(line(pre));
  for (const row of EARLY) {
    const sum = ctx.createGain(), last = Math.abs(row[row.length - 1]);
    for (const samples of row) {
      const g = ctx.createGain();
      g.gain.value = (samples < 0 ? -0.53 : 0.53) * (1 - Math.abs(samples) / last / 2);
      feed.connect(line(Math.abs(samples) / RATE)).connect(g).connect(sum);
    }
    feed = sum;
  }
  mix.gain.value = -2 / n;
  join.connect(split);
  lines.forEach((samples, i) => {
    const delay = line(samples / RATE), time = delay.delayTime.value + BLOCK / rate, damp = ctx.createBiquadFilter(), loss = ctx.createGain(), side = ctx.createGain();
    damp.type = 'highshelf';
    damp.frequency.value = 2600;
    damp.gain.value = -60 * time * (1 / bright - 1 / decay);
    loss.gain.value = 10 ** (-3 * time / decay);
    side.gain.value = (i % 4 < 2 ? 1 : -1) * 0.42;
    feed.connect(delay);
    split.connect(delay, i);
    split.connect(mix, i);
    mix.connect(delay);
    delay.connect(damp).connect(loss).connect(join, 0, i);
    split.connect(side, i);
    side.connect(output, 0, i % 2);
  });
  return { input, output };
}

export function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  let c = curves.get(amount);
  if (!c) {
    c = new Float32Array(1025);
    const norm = Math.tanh(amount);
    for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * amount) / norm;
    curves.set(amount, c);
  }
  return c;
}

export interface Shape {
  at?: number;
  dur: number;
  gain: number;
  attack?: number;
  /** perc = hit with exponential decay, swell = rise and fall, hold = organ-like, rise = crescendo that is cut off */
  shape?: 'perc' | 'swell' | 'hold' | 'rise';
  release?: number;
  lp?: Path;
  hp?: Path;
  bp?: Path;
  /** bandpass: centre / width; lowpass: resonance in dB */
  q?: number;
  drive?: number;
  wet?: number;
  pan?: number;
  /** tremolo: rate in Hz, depth 0..1 */
  am?: readonly [number, number];
  /** bus from `Bench.bus` instead of `pan` and `wet` */
  to?: AudioNode;
}
export interface Tone extends Shape {
  type?: OscillatorType;
  f: Path;
  detune?: number;
  /** vibrato: rate in Hz, depth in cents, delay in seconds */
  vib?: readonly [number, number, number?];
  /** frequency modulation: ratio, index, decay time of the index */
  fm?: readonly [number, number, number];
}
export interface Noise extends Shape { colour?: Colour }
export interface Vocal extends Tone {
  from: Vowel;
  into?: Vowel;
  /** scales the formants: 1 = long, 1.17 = short vocal tract */
  tract?: number;
  /** narrowness of the formants */
  focus?: number;
}

const FLOOR = 0.0006;

/** Thin layer over an offline context that keeps the sound recipes short. */
export class Bench {
  readonly rng: Rng;
  readonly ctx: OfflineAudioContext;
  private readonly room: Room;
  private readonly out: AudioNode;
  private send: AudioNode | null = null;

  constructor(ctx: OfflineAudioContext, room: Room, seed: number) {
    this.ctx = ctx;
    this.room = room;
    this.rng = new Rng(seed);
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 26;
    rumble.Q.value = -3;
    rumble.connect(ctx.destination);
    this.out = rumble;
  }

  path(param: AudioParam, p: Path, at: number, scale = 1) {
    if (typeof p === 'number') { param.setValueAtTime(p * scale, at); return; }
    p.forEach(([t, v], i) => {
      if (i === 0) param.setValueAtTime(v * scale, at + t);
      else param.exponentialRampToValueAtTime(Math.max(v * scale, 1e-3), at + t);
    });
  }

  private envelope(g: AudioParam, o: Shape, at: number) {
    const a = o.attack ?? 0.001, end = at + o.dur;
    if (o.shape === 'swell') {
      const c = new Float32Array(33);
      const peak = Math.min(0.9, Math.max(0.1, a > 0.001 ? a / o.dur : 0.45));
      for (let i = 0; i < 33; i++) { const t = i / 32; c[i] = o.gain * Math.sin((t < peak ? t / peak : 1 - (t - peak) / (1 - peak)) * Math.PI / 2) ** 2; }
      g.setValueCurveAtTime(c, at, o.dur);
      return;
    }
    if (o.shape === 'rise') {
      g.setValueAtTime(o.gain * 0.004, at);
      g.exponentialRampToValueAtTime(o.gain, end - 0.02);
      g.linearRampToValueAtTime(0, end);
      return;
    }
    g.setValueAtTime(0, at);
    g.linearRampToValueAtTime(o.gain, at + a);
    if (o.shape === 'hold') {
      g.setValueAtTime(o.gain, Math.max(at + a, end - (o.release ?? 0.05)));
      g.linearRampToValueAtTime(0, end);
    } else {
      g.exponentialRampToValueAtTime(o.gain * FLOOR, end);
      g.linearRampToValueAtTime(0, end + 0.004);
    }
  }

  private filter(src: AudioNode, type: BiquadFilterType, p: Path, q: number, at: number): AudioNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    this.path(f.frequency, p, at);
    return src.connect(f);
  }

  private route(src: AudioNode, o: Shape, at: number, gain = o.gain) {
    let n = src;
    if (o.hp !== undefined) n = this.filter(n, 'highpass', o.hp, 0, at);
    if (o.bp !== undefined) n = this.filter(n, 'bandpass', o.bp, o.q ?? 1, at);
    if (o.lp !== undefined) n = this.filter(n, 'lowpass', o.lp, o.bp === undefined ? o.q ?? 0 : 0, at);
    const env = this.ctx.createGain();
    env.gain.value = 0;
    this.envelope(env.gain, { ...o, gain }, at);
    n = n.connect(env);
    if (o.am) {
      const trem = this.ctx.createGain(), lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
      trem.gain.value = 1 - o.am[1] / 2;
      depth.gain.value = o.am[1] / 2;
      lfo.frequency.value = o.am[0];
      lfo.connect(depth).connect(trem.gain);
      lfo.start(at); lfo.stop(at + o.dur + 0.02);
      n = n.connect(trem);
    }
    if (o.drive) {
      const sh = this.ctx.createWaveShaper();
      sh.curve = driveCurve(o.drive);
      n = n.connect(sh);
    }
    if (o.to) n.connect(o.to); else this.mix(n, o.pan, o.wet);
  }

  /** Places a finished layer in the stereo field and in the room. */
  mix(n: AudioNode, pan = 0, wet = 0) {
    if (pan && this.ctx.destination.channelCount > 1) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      n = n.connect(p);
    }
    n.connect(this.out);
    if (!wet) return;
    if (!this.send) {
      const { input, output } = reverb(this.ctx, this.room);
      output.connect(this.out);
      this.send = input;
    }
    const w = this.ctx.createGain();
    w.gain.value = wet;
    n.connect(w).connect(this.send);
  }

  /** Shared place for many tiny sounds. */
  bus(pan: number, wet: number): AudioNode {
    const g = this.ctx.createGain();
    this.mix(g, pan, wet);
    return g;
  }

  private oscillator(o: Tone, at: number): OscillatorNode {
    const osc = this.ctx.createOscillator(), end = at + o.dur + 0.02;
    osc.type = o.type ?? 'sine';
    this.path(osc.frequency, o.f, at);
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) {
      const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
      lfo.frequency.value = o.vib[0];
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(o.vib[1], at + (o.vib[2] ?? 0) + 0.01);
      lfo.connect(depth).connect(osc.detune);
      lfo.start(at); lfo.stop(end);
    }
    if (o.fm) {
      const [ratio, index, decay] = o.fm, f0 = typeof o.f === 'number' ? o.f : o.f[0][1];
      const mod = this.ctx.createOscillator(), depth = this.ctx.createGain();
      this.path(mod.frequency, o.f, at, ratio);
      depth.gain.setValueAtTime(index * f0 * ratio, at);
      depth.gain.exponentialRampToValueAtTime(Math.max(index * f0 * ratio * 0.01, 0.01), at + decay);
      mod.connect(depth).connect(osc.frequency);
      mod.start(at); mod.stop(end);
    }
    osc.start(at);
    osc.stop(end);
    return osc;
  }

  tone(o: Tone) { const at = o.at ?? 0; this.route(this.oscillator(o, at), o, at); }

  noise(o: Noise) {
    const at = o.at ?? 0, src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(o.colour ?? 'white');
    src.loop = true;
    src.start(at, this.rng.range(0, 1.4));
    src.stop(at + o.dur + 0.02);
    this.route(src, o, at, o.gain * makeUp(o));
  }

  /** Sawtooth through three moving formants: something voice-like, never a real voice. */
  vocal(o: Vocal) {
    const at = o.at ?? 0, osc = this.oscillator({ ...o, type: 'sawtooth' }, at), sum = this.ctx.createGain(), tract = o.tract ?? 1;
    o.from.forEach((from, i) => {
      const p: Path = o.into ? [[0, from * tract], [o.dur, o.into[i] * tract]] : from * tract, g = this.ctx.createGain();
      g.gain.value = [2.6, 1.9, 1.1][i];
      this.filter(osc, 'bandpass', p, (o.focus ?? 1) * [5, 8, 10][i], at).connect(g).connect(sum);
    });
    this.route(sum, o, at);
  }

  /** Inharmonic partials, the higher ones decay faster. */
  metal(o: { f: number; ratios: readonly number[]; at?: number; dur: number; gain: number; wet?: number; attack?: number }) {
    o.ratios.forEach((r, i) => this.tone({
      f: o.f * r * this.rng.range(0.995, 1.005), at: o.at, dur: o.dur / (1 + i * 0.34), gain: o.gain / (1 + i * 0.55), wet: o.wet, attack: o.attack, pan: i % 2 ? 0.25 : -0.25,
    }));
  }

  /** `n` slightly detuned copies spread over the stereo field. */
  ensemble<T extends Tone>(n: number, spread: number, o: T, play: (o: T) => void = (t) => this.tone(t)) {
    for (let i = 0; i < n; i++) {
      const side = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
      play({ ...o, gain: o.gain / Math.sqrt(n), detune: (o.detune ?? 0) + side * spread + this.rng.range(-2, 2), pan: (o.pan ?? 0) + side * 0.6,
        vib: o.vib ? [o.vib[0] * this.rng.range(0.9, 1.12), o.vib[1] * this.rng.range(0.7, 1.2), o.vib[2]] : undefined });
    }
  }
}

export interface RenderOptions {
  channels?: 1 | 2;
  room?: Room;
  seed?: number;
  /** peak normalisation target */
  peak?: number;
  /** normalise to this RMS (measured between 15 % and 60 % of the sound) instead of the peak */
  rms?: number;
  /** how hard the whole sound is pressed against its ceiling: louder and denser at the same peak, 1 hardly, 4 very much */
  press?: number;
  /** no louder than this RMS in its loudest fifth of a second, whatever the peak allows */
  most?: number;
  /** cut trailing silence */
  trim?: boolean;
  /** dark sounds need only half the sample rate, which halves their memory and render time */
  rate?: number;
}

function finish(raw: AudioBuffer, o: RenderOptions): AudioBuffer {
  const ch = Array.from({ length: raw.numberOfChannels }, (_, c) => raw.getChannelData(c));
  let peak = 0;
  for (const d of ch) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
  if (!(peak > 0)) return raw;
  if (o.press) { for (const d of ch) for (let i = 0; i < d.length; i++) d[i] = Math.tanh((d[i] / peak) * o.press); peak = Math.tanh(o.press); }
  let k = (o.peak ?? 0.9) / peak;
  if (o.rms) {
    const a = Math.floor(raw.length * 0.15), b = Math.floor(raw.length * 0.6);
    let sum = 0;
    for (const d of ch) for (let i = a; i < b; i++) sum += d[i] * d[i];
    k = Math.min(o.rms / Math.sqrt(sum / ((b - a) * ch.length)), 0.98 / peak);
  }
  if (o.most) {
    const n = Math.min(raw.length, Math.round(0.2 * raw.sampleRate));
    let sum = 0, top = 0;
    for (let i = 0; i < raw.length; i++) { for (const d of ch) sum += d[i] * d[i] - (i >= n ? d[i - n] * d[i - n] : 0); top = Math.max(top, sum); }
    k = Math.min(k, o.most / Math.sqrt(top / (n * ch.length)));
  }
  let end = raw.length;
  if (o.trim !== false) {
    const quiet = peak * (o.press ? 0.005 : 0.002);
    outer: for (; end > 256; end--) for (const d of ch) if (Math.abs(d[end - 1]) > quiet) break outer;
  }
  const out = new AudioBuffer({ length: end, sampleRate: raw.sampleRate, numberOfChannels: ch.length });
  const fade = Math.min(end, 800);
  ch.forEach((d, c) => {
    const t = out.getChannelData(c);
    for (let i = 0; i < end; i++) t[i] = d[i] * k;
    for (let i = 0; i < fade; i++) t[end - 1 - i] *= i / fade;
  });
  return out;
}

export async function render(seconds: number, build: (b: Bench) => void, o: RenderOptions = {}): Promise<AudioBuffer> {
  const context = (rate: number) => new OfflineAudioContext(o.channels ?? 1, Math.ceil(seconds * rate), rate);
  let ctx: OfflineAudioContext;
  try { ctx = context(o.rate ?? RATE); } catch { ctx = context(RATE); }
  build(new Bench(ctx, o.room ?? 'room', o.seed ?? 1));
  return finish(await ctx.startRendering(), o);
}

/** Overlaps the end with the beginning so that the buffer loops without a seam. */
export function seamless(buf: AudioBuffer, overlap: number): AudioBuffer {
  const n = Math.floor(overlap * buf.sampleRate), len = buf.length - n;
  const out = new AudioBuffer({ length: len, sampleRate: buf.sampleRate, numberOfChannels: buf.numberOfChannels });
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const s = buf.getChannelData(c), d = out.getChannelData(c);
    d.set(s.subarray(0, len));
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI / 2; d[i] = s[i] * Math.sin(t) + s[len + i] * Math.cos(t); }
  }
  return out;
}

interface Job { rank: () => number; run: () => Promise<void> }

/** Ranks from here on are preparation for later and share one lane, so that a running fight keeps its processor. */
export const BACKGROUND = 5;
const LANES = [Infinity, BACKGROUND];

/**
 * Renders one small job after the other and yields in between, so the game never waits for audio.
 * The rank is asked again before every job (lower is earlier, Infinity stays parked), because what
 * is urgent changes with every screen.
 */
export class RenderQueue {
  private jobs: Job[] = [];
  private readonly busy = LANES.map(() => false);

  /** Always resolves: a sound that cannot be rendered is missing, but it never holds up the others. */
  add(rank: () => number, work: () => Promise<void>): Promise<void> {
    return new Promise((resolve) => {
      this.jobs.push({ rank, run: () => work().catch(() => undefined).then(resolve) });
      this.kick();
    });
  }

  /** To be called whenever parked jobs may have become relevant. */
  kick() {
    LANES.forEach((limit, i) => { if (!this.busy[i]) { this.busy[i] = true; void this.lane(i, limit); } });
  }

  private next(limit: number): Job | undefined {
    let best = -1, bestRank = limit;
    this.jobs.forEach((j, i) => { const r = j.rank(); if (r < bestRank) { best = i; bestRank = r; } });
    return best < 0 ? undefined : this.jobs.splice(best, 1)[0];
  }

  private async lane(index: number, limit: number) {
    const pause = () => new Promise((r) => setTimeout(r, 0));
    // the caller may still be adding jobs or changing ranks in this turn
    await pause();
    for (let job = this.next(limit); job; job = this.next(limit)) { await job.run(); await pause(); }
    this.busy[index] = false;
  }
}
