import type { Desk } from '@/game/audio/AudioManager';
import { DECK, type Roof, ROOFS } from '../city/roofs';

/** Beats a minute and in the loop; the lights of the parties count the same way (RoofParties.ts). */
export const BPM = 120, BEATS = 16;
const RATE = 22050, BEAT = 60 / BPM;
/** The loop of the parties, worked out and not loaded: a drum, a bass, two chords and what hisses between them. From -1 to 1. */
export function groove(rate = RATE): Float32Array<ArrayBuffer> {
  const n = Math.round(BEATS * BEAT * rate), out = new Float32Array(n), TAU = Math.PI * 2; let seed = 1;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741824 - 1; };
  /** Adds a sound at a beat. What does not end before the loop does goes on at its start. */
  const at = (beat: number, seconds: number, f: (t: number) => number) => { const from = Math.round(beat * BEAT * rate), l = Math.round(seconds * rate); for (let i = 0; i < l; i++) out[(from + i) % n] += f(i / rate) * Math.min(1, (l - i) / (0.01 * rate)); };
  const tone = (note: number) => 55 * 2 ** (note / 12), saw = (p: number) => 2 * (p - Math.floor(p + 0.5));
  for (let b = 0; b < BEATS; b++) {
    at(b, 0.3, (t) => 0.62 * Math.exp(-t * 11) * Math.sin(TAU * (48 * t + 5.2 * (1 - Math.exp(-t * 34)))));
    at(b + 0.5, 0.09, (t) => 0.13 * Math.exp(-t * 45) * noise());
    if (b % 2) at(b, 0.18, (t) => 0.2 * Math.exp(-t * 24) * noise());
    // the bass keeps out of the way of the drum
    const root = [0, 0, -4, -2][b >> 2];
    for (const [off, up] of [[0.25, 0], [0.5, 0], [0.75, b % 4 === 3 ? 7 : 12]]) at(b + off, 0.13, (t) => { const f = tone(root + up); return 0.2 * Math.exp(-t * 9) * (Math.sin(TAU * f * t) + 0.35 * saw(f * t)); });
    // chords on the offbeat, and a small tune in the second half
    if (b % 4 === 1 || b % 4 === 3) for (const up of [24, 27, 31]) at(b + 0.5, 0.32, (t) => { const f = tone(root + up); return 0.05 * Math.exp(-t * 8) * (saw(f * t) + saw(f * 1.006 * t)); });
    if (b >= 8) at(b + (b % 2 ? 0.25 : 0.75), 0.25, (t) => 0.07 * Math.exp(-t * 10) * Math.sin(TAU * tone(root + [36, 39, 43, 46][b % 4]) * t + 1.4 * Math.sin(TAU * tone(root + 36) * 2 * t)));
  }
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * 1.15);
  return out;
}

/** Metres up to which a party is heard in full, and at all. */
const FULL = 9, FAR = 95;
/** How loud the nearest party is, from 0 to 1, how much of its high notes is left, and which one it is. From the street one only hears the bass over the edge. */
export function heard(x: number, y: number, z: number): { roof: Roof; level: number; open: number; there: boolean } | null {
  let best: Roof | null = null, least = FAR; for (const r of ROOFS) { const d = Math.hypot(r.x - x, r.z - z, r.y - y); if (d < least) { least = d; best = r; } }
  if (!best) return null;
  const there = y > best.y - 1 && Math.hypot(best.x - x, best.z - z) < DECK.half + 2, fade = 1 - Math.max(0, least - FULL) / (FAR - FULL);
  return { roof: best, level: fade * fade, open: y > best.y - 1 ? Math.max(0.15, 1 - Math.max(0, least - FULL) / 60) : 0.06, there };
}

/** Plays it. It hangs on the switch of the city's sounds, which falls when the world stands still. */
export class RoofMusic {
  private on: { src: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode } | null = null;
  private loop: AudioBuffer | null = null;
  /** `loud`: how much of it may be heard here. `time` is that of the city: everybody hears the same beat. */
  update({ ctx }: Desk, out: AudioNode, time: number, loud: number, open: number, side: number): void {
    const t = ctx.currentTime;
    if (loud < 0.02) { if (this.on) { const { src, gain } = this.on; gain.gain.setTargetAtTime(0, t, 0.15); src.stop(t + 1); this.on = null; } return; }
    if (!this.on) {
      if (!this.loop) { const wave = groove(); this.loop = ctx.createBuffer(1, wave.length, RATE); this.loop.copyToChannel(wave, 0); }
      const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      src.buffer = this.loop; src.loop = true; tone.type = 'lowpass'; tone.frequency.value = 200; gain.gain.value = 0; src.connect(tone).connect(gain).connect(pan).connect(out);
      src.onended = () => pan.disconnect(); src.start(t, time % this.loop.duration); this.on = { src, gain, tone, pan };
    }
    const { gain, tone, pan } = this.on; gain.gain.setTargetAtTime(loud, t, 0.2); tone.frequency.setTargetAtTime(180 * 60 ** Math.min(1, open), t, 0.2); pan.pan.setTargetAtTime(side, t, 0.12);
  }
  dispose(): void { this.on?.src.stop(); this.on = null; }
}
