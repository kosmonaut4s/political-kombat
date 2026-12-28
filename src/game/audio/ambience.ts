import type { SfxId } from './sfx';
import { type Bench, render, type Room, seamless } from './synth';

export type Place = 'storm' | 'night' | 'hall' | 'plaza' | 'studio' | 'press';
export type AmbienceId = Place | 'none';

export interface Scene {
  /** loop length; the overlap for the seam is added on top */
  seconds: number;
  rms: number;
  room?: Room;
  build(b: Bench, dur: number): void;
  /** single sounds scattered over the loop so that it does not repeat audibly */
  sprinkle?: { id: SfxId; gap: readonly [number, number]; gain: number };
}

const OVERLAP = 1.5;

/** Steady noise bed; the filter wanders slowly so that wind and rain breathe. */
export function bed(b: Bench, dur: number, o: { colour: 'white' | 'pink' | 'brown'; gain: number; low: number; high: number; q?: number; hp?: number; step?: number }) {
  for (const pan of [-0.75, 0.75]) {
    const f: [number, number][] = [];
    for (let t = 0; t < dur; t += o.step ?? 1.4) f.push([t, b.rng.range(o.low, o.high)]);
    if (o.hp) b.noise({ colour: o.colour, dur, gain: o.gain, shape: 'hold', attack: 0.01, hp: o.hp, lp: f, pan });
    else b.noise({ colour: o.colour, dur, gain: o.gain, shape: 'hold', attack: 0.01, bp: f, q: o.q ?? 0.8, pan });
  }
}

/** Unintelligible crowd: random syllables of artificial voices, no words and no recordings. */
export function murmur(b: Bench, dur: number, o: { voices: number; gain: number; wet: number; top?: number }) {
  const { ctx, rng: r } = b;
  for (let v = 0; v < o.voices; v++) {
    const osc = ctx.createOscillator(), formant = ctx.createBiquadFilter(), lid = ctx.createBiquadFilter(), env = ctx.createGain();
    const f0 = r.range(92, 225), level = (o.gain / Math.sqrt(o.voices)) * r.range(0.5, 1.2);
    osc.type = 'sawtooth';
    formant.type = 'bandpass'; formant.Q.value = 3.5;
    lid.type = 'lowpass'; lid.frequency.value = o.top ?? 1900;
    env.gain.value = 0;
    for (let t = r.range(0, 1.2); t < dur - 0.4;) {
      for (let n = 3 + r.int(8); n > 0 && t < dur - 0.4; n--) {
        const len = r.range(0.1, 0.24);
        osc.frequency.setTargetAtTime(f0 * r.range(0.86, 1.22), t, 0.03);
        formant.frequency.setTargetAtTime(r.range(330, 850), t, 0.025);
        env.gain.setTargetAtTime(level * r.range(0.5, 1), t, 0.022);
        env.gain.setTargetAtTime(level * 0.08, t + len * 0.62, 0.03);
        t += len;
      }
      env.gain.setTargetAtTime(0, t, 0.05);
      t += r.range(0.3, 2.2);
    }
    osc.start(); osc.stop(dur);
    b.mix(osc.connect(formant).connect(lid).connect(env), r.range(-0.95, 0.95), o.wet);
  }
}

/** Single drops in front of the steady rain, on a few shared stereo positions to keep the graph small. */
function drops(b: Bench, dur: number, count: number, gain: number) {
  const r = b.rng, spots = [-0.9, -0.45, 0, 0.45, 0.9].map((pan) => b.bus(pan, 0));
  for (let i = 0; i < count; i++) b.noise({ at: r.range(0, dur - 0.05), dur: r.range(0.006, 0.022), gain: gain * r.range(0.3, 1), bp: r.range(1500, 6200), q: 2.5, to: spots[i % spots.length] });
}

function chirps(b: Bench, dur: number, count: number, gain: number) {
  const r = b.rng;
  for (let i = 0; i < count; i++) {
    const at = r.range(0.2, dur - 1), f = r.range(2600, 4300), pan = r.range(-0.9, 0.9);
    for (let k = 0, n = 2 + r.int(4); k < n; k++) b.tone({ at: at + k * r.range(0.09, 0.15), f: [[0, f * r.range(0.9, 1.1)], [0.03, f * 1.25], [0.07, f * 0.85]], dur: 0.075, gain, shape: 'swell', pan, wet: 0.5 });
  }
}

export const SCENES: Record<Place, Scene> = {
  storm: {
    seconds: 9, rms: 0.05, build(b, dur) {
      bed(b, dur, { colour: 'white', gain: 0.26, low: 5200, high: 9000, hp: 1100 });
      bed(b, dur, { colour: 'pink', gain: 0.7, low: 260, high: 760, q: 1.6, step: 1.1 });
      bed(b, dur, { colour: 'brown', gain: 0.5, low: 60, high: 130, q: 0.7 });
      drops(b, dur, 70, 0.6);
    },
  },
  night: {
    seconds: 10, rms: 0.018, room: 'space', build(b, dur) {
      bed(b, dur, { colour: 'brown', gain: 0.8, low: 90, high: 170, q: 0.6 });
      bed(b, dur, { colour: 'pink', gain: 0.3, low: 320, high: 720, q: 1.2, step: 2 });
      for (const [f, g] of [[50, 0.05], [100, 0.045], [200, 0.012]] as const) b.tone({ f, dur, gain: g, shape: 'hold', attack: 0.01 });
      for (let i = 0; i < 3; i++) b.noise({ colour: 'pink', at: b.rng.range(0.3, dur - 4.5), dur: b.rng.range(3, 4.2), gain: 0.3, shape: 'swell', bp: b.rng.range(240, 480), q: 0.9, pan: b.rng.range(-0.9, 0.9), wet: 0.3 });
    },
  },
  hall: {
    seconds: 10, rms: 0.03, room: 'hall', build(b, dur) {
      murmur(b, dur, { voices: 18, gain: 1.4, wet: 0.55 });
      bed(b, dur, { colour: 'pink', gain: 0.09, low: 200, high: 330, q: 0.6 });
    },
  },
  plaza: {
    seconds: 10, rms: 0.026, room: 'space', build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.42, low: 260, high: 620, q: 1.1, step: 1.8 });
      bed(b, dur, { colour: 'brown', gain: 0.7, low: 80, high: 150, q: 0.6 });
      murmur(b, dur, { voices: 11, gain: 0.75, wet: 0.4, top: 1500 });
      chirps(b, dur, 5, 0.035);
    },
  },
  studio: {
    seconds: 9, rms: 0.018, room: 'room', build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.32, low: 170, high: 260, q: 0.5 });
      murmur(b, dur, { voices: 9, gain: 0.8, wet: 0.25, top: 1400 });
      for (const [f, g] of [[100, 0.05], [200, 0.018], [300, 0.01]] as const) b.tone({ f, dur, gain: g, shape: 'hold', attack: 0.01 });
    },
  },
  press: {
    seconds: 9, rms: 0.028, room: 'room', sprinkle: { id: 'cameraFlash', gap: [0.25, 1.9], gain: 0.4 }, build(b, dur) {
      murmur(b, dur, { voices: 14, gain: 1.2, wet: 0.3, top: 2300 });
      bed(b, dur, { colour: 'pink', gain: 0.1, low: 220, high: 420, q: 0.6 });
      for (let i = 0; i < 7; i++) b.noise({ at: b.rng.range(0, dur - 0.4), dur: b.rng.range(0.12, 0.3), gain: 0.09, shape: 'swell', bp: b.rng.range(3200, 5600), q: 0.9, am: [b.rng.range(24, 42), 0.9], pan: b.rng.range(-0.8, 0.8) });
    },
  },
};

export async function renderAmbience(id: Place): Promise<AudioBuffer> {
  const s = SCENES[id], dur = s.seconds + OVERLAP;
  const raw = await render(dur, (b) => s.build(b, dur), { channels: 2, room: s.room, rms: s.rms, trim: false, seed: s.seconds * 3 + id.length * 11 });
  return seamless(raw, OVERLAP);
}
