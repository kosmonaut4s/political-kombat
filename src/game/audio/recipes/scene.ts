import { anybody, call } from '../speech';
import { type Bench, sweep, type Vowel, VOWELS } from '../synth';
import { arc, type Recipe } from './layers';

export type SceneId = 'thunder' | 'cheer' | 'ooh' | 'cameraFlash' | 'stepStone' | 'stepWet' | 'stepHall';

/** People who shout together, near and far: those at the back are darker and later. */
function crowd(b: Bench, o: { voices: number; dur: number; rise: number; fall: number; vowel: Vowel; into?: Vowel; gain: number; attack: number; late?: number }) {
  const r = b.rng;
  for (let i = 0; i < o.voices; i++) {
    const { hz, who } = anybody(b), back = i / o.voices, at = (o.late ?? 0) + r.range(0, 0.12) + back * 0.16, dur = o.dur - at - r.range(0, 0.35);
    call(b, { f: [[0, hz], [dur * r.range(0.2, 0.42), hz * o.rise * r.range(0.95, 1.08)], [dur, hz * o.fall]], at, dur, gain: (o.gain * (1.15 - back * 0.7)) / Math.sqrt(o.voices), attack: dur * o.attack, who, from: o.vowel, into: o.into, breath: 0.35 + back * 0.3, pan: r.range(-0.9, 0.9), wet: 0.18 + back * 0.4 });
  }
}
/** Hands: each has a tone of its own and claps at a pace of its own. */
function hands(b: Bench, people: number, from: number, to: number, gain: number) {
  const r = b.rng, seats = [-0.85, -0.4, 0, 0.4, 0.85].map((p) => b.bus(p, 0.25));
  for (let i = 0; i < people; i++) { const f = r.range(780, 2100), pace = r.range(0.17, 0.27), g = gain * r.range(0.35, 1); for (let t = from + r.range(0, pace); t < to; t += pace * r.range(0.92, 1.08)) b.noise({ at: t, dur: r.range(0.014, 0.03), gain: g * Math.min(1, (t - from) * 3 + 0.3) * Math.min(1, (to - t) * 1.8), bp: f, q: 1.9, attack: 0.0006, to: seats[i % 5] }); }
}
/** A leather sole: heel, tread, and what lies on the ground. */
function sole(b: Bench, o: { grit: number; water?: number; wet: number }) {
  const k = b.rng.range(0.9, 1.12), late = b.rng.range(0.05, 0.075), { wet } = o;
  b.tone({ type: 'triangle', f: sweep(265 * k, 128 * k, 0.018), dur: 0.05, gain: 0.85, attack: 0.0008, wet: wet * 0.6 }); b.noise({ dur: 0.022, gain: 0.9, bp: sweep(1650 * k, 900 * k, 0.014), q: 1.5, attack: 0.0004, wet });
  b.noise({ colour: 'pink', at: late, dur: 0.045, gain: 0.55, bp: 640 * k, q: 1.1, attack: 0.003, wet });
  for (let i = 0; i < o.grit * 14; i++) b.noise({ at: late + b.rng.range(-0.02, 0.05), dur: 0.006, gain: b.rng.range(0.1, 0.4), bp: b.rng.range(2600, 6800), q: 2, attack: 0.0004, wet });
  if (o.water) { b.noise({ at: 0.004, dur: 0.12, gain: o.water, bp: sweep(2100 * k, 4300, 0.08), q: 0.8, attack: 0.006 }); for (let i = 0; i < 5; i++) { const f = b.rng.range(1100, 2600); b.tone({ at: b.rng.range(0.03, 0.14), f: sweep(f, f * 1.5, 0.02), dur: 0.03, gain: o.water * 0.5, attack: 0.001 }); } }
}

/** What happens around the fight and not in it. Follows the slider of the surroundings. */
export const SCENE: Record<SceneId, Recipe> = {
  thunder: {
    seconds: 4.6, variants: 2, level: 0.78, priority: 3, room: 'space', build(b) {
      const r = b.rng; arc(b, { dur: 0.16, gain: 0.7, wet: 0.35 });
      for (let i = 0, t = 0.03; i < 9; i++, t += r.range(0.05, 0.42)) b.noise({ colour: 'brown', at: t, dur: r.range(0.7, 1.7), gain: (1.3 * r.range(0.4, 1)) / (1 + t * 0.8), lp: sweep(r.range(700, 1900) / (1 + t), 90, 0.9), attack: 0.004 + t * 0.05, drive: 2, pan: r.range(-0.7, 0.7), wet: 0.4 });
      b.tone({ f: sweep(70, 28, 0.6), dur: 2.4, gain: 0.75, drive: 2.4, am: [r.range(5, 8), 0.4] });
    },
  },
  cheer: { seconds: 3.1, variants: 3, level: 0.58, priority: 3, room: 'hall', build(b) { crowd(b, { voices: 24, dur: 2.8, rise: 1.5, fall: 1.05, vowel: VOWELS.e, into: VOWELS.a, gain: 0.95, attack: 0.1 }); hands(b, 22, 0.25, 3, 0.5); } },
  ooh: { seconds: 2.1, variants: 3, level: 0.52, priority: 3, room: 'hall', build(b) { crowd(b, { voices: 22, dur: 1.9, rise: 1.22, fall: 0.78, vowel: VOWELS.o, into: VOWELS.u, gain: 1, attack: 0.16 }); } },
  cameraFlash: { seconds: 0.4, variants: 5, level: 0.36, priority: 3, build(b) { const k = b.rng.range(0.92, 1.1); for (const [at, f, g] of [[0, 3900, 1], [0.052 * k, 2700, 0.7]] as const) { b.noise({ at, dur: 0.01, gain: g, bp: f * k, q: 1.6, attack: 0.0002 }); b.tone({ type: 'triangle', at, f: 760 * k, dur: 0.018, gain: 0.3 * g }); } b.tone({ at: 0.02, f: sweep(7600, 9800, 0.24), dur: 0.26, gain: 0.05, shape: 'swell', attack: 0.05 }); b.noise({ at: 0.004, dur: 0.05, gain: 0.3, hp: 5200, attack: 0.0005 }); } },
  stepStone: { seconds: 0.24, variants: 6, level: 0.2, priority: 2, mono: true, build(b) { sole(b, { grit: 0.6, wet: 0.04 }); } },
  stepWet: { seconds: 0.32, variants: 6, level: 0.2, priority: 2, mono: true, build(b) { sole(b, { grit: 0.15, water: 0.5, wet: 0.04 }); } },
  stepHall: { seconds: 0.6, variants: 5, level: 0.19, priority: 2, mono: true, room: 'room', build(b) { sole(b, { grit: 0, wet: 0.32 }); } },
};
