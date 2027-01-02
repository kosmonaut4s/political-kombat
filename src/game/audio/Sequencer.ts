import { INSTRUMENTS, type InstrumentId, instrumentKey, variantsOf, zoneOf } from './instruments';
import { type Chord, chord, hz, ladder, midi, voicing } from './theory';
import type { Cut } from './Stock';
import type { Part, Track } from './tracks';

export interface NoteEvent { t: number; part: number; note: number; dur: number; vel: number }
export interface SampleNeed { key: string; inst: InstrumentId; zone: number; variant: number; layer: number; /** time of the first use */ first: number }
/** A track unrolled into a time-sorted event list. */
export interface Score { track: Track; events: NoteEvent[]; loopStart: number; loopEnd: number; samples: SampleNeed[] }
export type Bank = ReadonlyMap<string, Cut>;
/** Seconds of a track whose samples have to be there before it starts. The others come while it plays. */
export const OPENING = 5;

const STEPS = 16;
const HITS: Record<string, number> = { X: 1, x: 0.74, o: 0.4 };

export function compile(track: Track): Score {
  const step = 60 / track.bpm / 4, events: NoteEvent[] = [];
  const lead = track.parts.map((): number[] | null => null);
  let bar = 0, loopBar = 0;
  const time = (b: number, s: number) => (b * STEPS + s + (s % 2 ? track.swing ?? 0 : 0)) * step;
  for (const [k, name] of [...track.form].entries()) {
    if (k === (track.loopFrom ?? 0)) loopBar = bar;
    const bars = track.chords[name].split('|').map((c) => c.split(',').map(chord));
    track.parts.forEach((p, part) => {
      const patterns = p.play[name]?.split('|');
      if (!patterns) return;
      bars.forEach((chords, b) => {
        const at = (s: number): Chord => chords[Math.floor((s / STEPS) * chords.length)];
        const push = (s: number, len: number, note: number, vel: number) => events.push({ t: time(bar + b, s), part, note, dur: len * step, vel });
        writeBar(p, patterns[b % patterns.length], at, push, (c) => (lead[part] = voicing(c, 3, midi(p.at!), lead[part])));
      });
    });
    bar += bars.length;
  }
  events.sort((a, b) => a.t - b.t);
  const seen = new Map<string, SampleNeed>();
  for (const e of events) {
    const { inst, layer = 0 } = track.parts[e.part], zone = zoneOf(inst, e.note);
    for (let variant = 0; variant < variantsOf(inst); variant++) {
      const key = instrumentKey(inst, zone, variant), old = seen.get(key);
      if (!old) seen.set(key, { key, inst, zone, variant, layer, first: e.t });
      else if (layer < old.layer) { old.layer = layer; old.first = e.t; }
    }
  }
  return { track, events, loopStart: loopBar * STEPS * step, loopEnd: bar * STEPS * step, samples: [...seen.values()] };
}

function writeBar(p: Part, pattern: string, at: (step: number) => Chord, push: (step: number, len: number, note: number, vel: number) => void, voice: (c: Chord) => number[]) {
  if (p.kind === 'line') {
    let s = 0;
    for (const token of pattern.trim().split(/\s+/)) {
      const [note, len] = token.split(':');
      if (note !== '_') push(s, Number(len) * 0.96, midi(note), 0.85);
      s += Number(len);
    }
    if (s !== STEPS) throw new Error(`Bar with ${s} instead of ${STEPS} steps: ${pattern}`);
    return;
  }
  if (pattern.length > STEPS) throw new Error(`Bar too long: ${pattern}`);
  let current: Chord | null = null, tones: number[] = [];
  const accent = (s: number, c: string) => (p.vel ? Number(p.vel[s % p.vel.length]) / 9 : HITS[c] ?? 0.8);
  for (let s = 0; s < pattern.length; s++) {
    const c = pattern[s], now = at(s);
    if (now !== current) { current = now; if (p.kind === 'chord' || p.near) tones = voice(now); }
    if (c === '.' || c === '-') {
      // a held chord moves on when the harmony changes inside the bar
      if (!(c === '-' && p.kind === 'chord' && s > 0 && at(s - 1) !== now)) continue;
    }
    let len = 1;
    while (s + len < pattern.length && pattern[s + len] === '-' && (p.kind !== 'chord' || at(s + len) === now)) len++;
    if (p.kind === 'hit') push(s, len, 0, accent(s, c));
    else if (p.kind === 'chord') for (const n of tones) push(s, len, n, accent(s, c));
    else if (c === 'l') push(s, len, ladder(now, midi(p.at!), 0) - 1, accent(s, c));
    else push(s, len, p.near ? tones[Number(c) % tones.length] + 12 * Math.floor(Number(c) / tones.length) : ladder(now, midi(p.at!), Number(c)), accent(s, c));
  }
}

const THRESHOLD = [-1, 0.35, 0.7];
/** Notes at once: usually, and where sound has to be cheap. */
export const MUSIC_VOICES = 28, LEAN_VOICES = 16;

interface Voice { src: AudioBufferSourceNode; gain: GainNode; end: number }

/** Plays one score with a look-ahead scheduler. Notes start sample-accurately on the audio clock. */
export class TrackPlayer {
  private readonly ctx: BaseAudioContext;
  private readonly score: Score;
  private readonly bank: Bank;
  private readonly outs: GainNode[];
  /** per intensity layer: dry and reverb path */
  private readonly layers: GainNode[][];
  private readonly inputs: GainNode[];
  private open = [true, false, false];
  private origin = 0;
  private cursor = 0;
  private rounds = 0;
  private round = 0;
  private voices: Voice[] = [];
  private stopped = false;
  /** a weak device: fewer notes, and the third layer is left out */
  lean = false;

  constructor(ctx: BaseAudioContext, score: Score, bank: Bank, dry: AudioNode, wet: AudioNode) {
    const bus = (gain: number, ...to: AudioNode[]) => { const g = ctx.createGain(); g.gain.value = gain; for (const n of to) g.connect(n); return g; };
    this.ctx = ctx;
    this.score = score;
    this.bank = bank;
    this.outs = [bus(score.track.gain, dry), bus(score.track.gain, wet)];
    this.layers = THRESHOLD.map((_, i) => this.outs.map((o) => bus(i ? 0 : 1, o)));
    this.inputs = score.track.parts.map((p) => {
      const input = bus(p.gain), [toDry, toWet] = this.layers[p.layer ?? 0];
      let n: AudioNode = input;
      if (p.pan) { const s = ctx.createStereoPanner(); s.pan.value = p.pan; n = input.connect(s); }
      n.connect(toDry);
      if (p.send) n.connect(bus(p.send, toWet));
      return input;
    });
  }

  /** `from`: seconds into the track, to go on where it was left. */
  start(at: number, from = 0) { this.origin = at - from; this.cursor = Math.max(0, this.score.events.findIndex((e) => e.t >= from - 1e-6)); }

  /** Seconds into the track, moved back to the last bar line, because long notes only begin there. */
  get bar(): number {
    const { loopStart, loopEnd } = this.score, bar = this.barLength, t = this.ctx.currentTime - this.origin;
    // the look-ahead may already be in the next round
    const at = t < loopStart && this.rounds ? t + loopEnd - loopStart : Math.max(0, t);
    return Math.floor(at / bar + 1e-6) * bar;
  }
  /** Where the next bar begins on the audio clock. */
  get nextBar(): number { const { currentTime: t } = this.ctx, bar = this.barLength; return this.origin + Math.max(0, Math.ceil((t + 0.06 - this.origin) / bar)) * bar; }
  get bpm(): number { return this.score.track.bpm; }
  /** Seconds until the next bar is heard: the loudspeakers are a little behind the audio clock. */
  get toBar(): number { const bar = this.barLength, t = this.ctx.currentTime - this.origin - ((this.ctx as Partial<AudioContext>).outputLatency || 0); return bar - (((t % bar) + bar) % bar); }
  private get barLength(): number { return 240 / this.score.track.bpm; }

  /** 0..1; the layers fade over a band around their threshold. */
  setIntensity(v: number, glide = 0.2) {
    const t = this.ctx.currentTime;
    THRESHOLD.forEach((threshold, i) => {
      if (!i) return;
      const target = this.lean && i > 1 ? 0 : Math.min(1, Math.max(0, (v - threshold + 0.12) / 0.24));
      this.open[i] = target > 0.01;
      for (const { gain } of this.layers[i]) {
        gain.cancelScheduledValues(t);
        if (glide) gain.setTargetAtTime(target, t, glide); else gain.setValueAtTime(target, t);
      }
    });
  }

  /** Schedules everything that begins before `until` (audio clock). */
  pump(until: number) {
    if (this.stopped) return;
    const { events, loopStart, loopEnd, track } = this.score, now = this.ctx.currentTime;
    for (;;) {
      if (this.cursor >= events.length) {
        this.origin += loopEnd - loopStart; this.rounds++;
        this.cursor = events.findIndex((e) => e.t >= loopStart - 1e-6);
      }
      const e = events[this.cursor], t = this.origin + e.t;
      if (t >= until) return;
      this.cursor++;
      // after a long main-thread stall it is better to drop notes than to play them all at once
      if (t < now - 0.03 || !this.open[track.parts[e.part].layer ?? 0]) continue;
      this.note(e, Math.max(t, now));
    }
  }

  private note(e: NoteEvent, t: number) {
    const { inst } = this.score.track.parts[e.part], d = INSTRUMENTS[inst], zone = zoneOf(inst, e.note);
    const cut = this.bank.get(instrumentKey(inst, zone, this.round++ % variantsOf(inst)));
    if (!cut) return;
    this.voices = this.voices.filter((v) => v.end > t);
    if (this.voices.length >= (this.lean ? LEAN_VOICES : MUSIC_VOICES)) this.steal(t);
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    const rate = d.stretch ? cut.seconds / e.dur : d.pitched ? hz(e.note) / hz(zone) : 1 + (Math.random() - 0.5) * 0.03;
    src.buffer = cut.buffer;
    src.playbackRate.value = rate;
    gain.gain.setValueAtTime(e.vel ** 1.5 * (0.94 + Math.random() * 0.12), t);
    src.connect(gain).connect(this.inputs[e.part]);
    src.start(t, cut.from, cut.seconds);
    let end = t + cut.seconds / rate;
    if (d.release !== undefined && t + e.dur < end) {
      gain.gain.setTargetAtTime(0, t + e.dur, d.release / 4);
      end = Math.min(end, t + e.dur + d.release * 1.15);
      src.stop(end);
    }
    src.onended = () => gain.disconnect();
    this.voices.push({ src, gain, end });
  }

  /** Gives up the voice that is closest to its end, because its tail is the quietest. */
  private steal(t: number) {
    const old = this.voices.reduce((a, b) => (b.end < a.end ? b : a));
    this.voices.splice(this.voices.indexOf(old), 1);
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setTargetAtTime(0, t, 0.006);
    old.src.stop(t + 0.04);
  }

  /** `from`: on the audio clock, when the fade begins; until then it goes on. */
  stop(fade: number, from = this.ctx.currentTime) {
    if (this.stopped) return;
    this.pump(from + fade);
    this.stopped = true;
    const t = Math.max(from, this.ctx.currentTime), end = t + Math.max(fade, 0.02) * 1.3;
    for (const { gain } of this.outs) gain.setTargetAtTime(0, t, Math.max(fade, 0.02) / 4);
    for (const v of this.voices) if (v.end > end) v.src.stop(end);
    setTimeout(() => { for (const o of this.outs) o.disconnect(); }, (end - this.ctx.currentTime) * 1000 + 400);
  }
}
