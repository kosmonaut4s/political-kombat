import { type Bench, type Path, type Room, sweep } from '../synth';

export interface Recipe {
  seconds: number;
  variants: number;
  /** peak level after normalisation */
  level: number;
  /** lower is rendered earlier: 0 and 1 interface, 2 fight, 3 and more occasional */
  priority: number;
  room?: Room;
  mono?: boolean;
  /** see `RenderOptions` */
  press?: number;
  build(b: Bench): void;
}

/** What all sounds of the game are put together from: the weight below, the material in the middle, the current above. Times and pitches in seconds and hertz. */

/** A sine that falls: the weight of a blow. */
export function sub(b: Bench, o: { at?: number; from: number; to: number; dur: number; gain: number; drive?: number; fall?: number }) {
  b.tone({ at: o.at, f: [[0, o.from], [o.fall ?? 0.045, o.to * 1.35], [o.dur, o.to]], dur: o.dur, gain: o.gain * 0.72, attack: 0.0015, drive: o.drive ?? 1.8 });
}

/** Something soft is hit: skin, cloth and what is below them, each with a resonance of its own. */
export function flesh(b: Bench, o: { at?: number; size: number; gain: number; wet?: number }) {
  const r = b.rng, k = r.range(0.9, 1.12), { at = 0, size: s, gain, wet = 0.08 } = o;
  b.noise({ at, dur: 0.05 + 0.03 * s, gain: 1.1 * gain, bp: sweep((1750 - 600 * s) * k, (760 - 260 * s) * k, 0.03), q: 0.75, attack: 0.0004, drive: 2.2, wet });
  b.noise({ colour: 'pink', at: at + 0.003, dur: 0.12 + 0.14 * s, gain: 0.95 * gain, bp: sweep((430 - 150 * s) * k, (210 - 60 * s) * k, 0.09), q: 1.1, attack: 0.002, drive: 1.7, wet });
  for (const [f, g, d] of [[196 - 62 * s, 0.6, 0.13], [318 - 90 * s, 0.34, 0.08], [540 - 130 * s, 0.16, 0.045]] as const) b.tone({ type: 'triangle', at, f: sweep(f * k * 1.5, f * k, 0.018), dur: d * (1 + 0.8 * s), gain: g * gain, attack: 0.0008, drive: 1.3 });
  // the sleeve that comes after the fist
  b.noise({ at: at + 0.018, dur: 0.05, gain: 0.2 * gain, bp: 3300 * k, q: 0.8, shape: 'swell', attack: 0.012, pan: r.range(-0.3, 0.3) });
}

/** The edge of current that runs over whatever is hit. */
export function edge(b: Bench, o: { at?: number; f: number; gain: number; dur?: number; ratio?: number; wet?: number }) {
  const k = b.rng.range(0.94, 1.07), dur = o.dur ?? 0.09;
  b.noise({ at: o.at, dur: 0.008, gain: 0.55 * o.gain, hp: 3600, attack: 0.0002 });
  for (const side of [-1, 1]) b.tone({ at: (o.at ?? 0) + (side > 0 ? 0.004 : 0), f: sweep(o.f * k * (1 + side * 0.013), o.f * 0.32 * k, dur * 0.7), dur, gain: 0.34 * o.gain, fm: [o.ratio ?? 1.73, 3.4, dur * 0.5], attack: 0.0004, pan: side * 0.35, wet: o.wet ?? 0.12 });
}

/** Struck metal: a few bent partials that beat against each other, and the scratch at their beginning. */
export function steel(b: Bench, o: { at?: number; f: number; dur: number; gain: number; wet?: number; bend?: number }) {
  const r = b.rng, at = o.at ?? 0;
  for (const [i, q] of [1, 1.593, 2.136, 2.653, 3.598, 4.73].entries()) {
    const f = o.f * q * r.range(0.985, 1.015), d = o.dur / (1 + i * 0.42);
    for (const beat of [0, r.range(1.5, 4.5)]) b.tone({ at, f: o.bend ? sweep((f + beat) * o.bend, f + beat, 0.06) : f + beat, dur: d, gain: (0.3 * o.gain) / (1 + i * 0.5), attack: 0.0008, pan: (i % 2 ? 0.4 : -0.4) * (beat ? 1 : 0.5), wet: o.wet ?? 0.2 });
  }
  b.noise({ at, dur: 0.028, gain: 0.5 * o.gain, bp: o.f * 5.2, q: 0.8, attack: 0.0003, drive: 1.6, wet: o.wet });
}

/** A signal that is torn into slices: the same sound again and again, each time a little wrong. */
export function glitch(b: Bench, o: { at?: number; dur: number; slices: number; f: number; gain: number; wet?: number }) {
  const r = b.rng, left = b.bus(-0.55, o.wet ?? 0.1), right = b.bus(0.55, o.wet ?? 0.1), step = o.dur / o.slices, steps = [0.5, 0.75, 1, 1.5, 2, 3];
  for (let i = 0; i < o.slices; i++) {
    if (r.chance(0.18)) continue;
    const at = (o.at ?? 0) + i * step, dur = step * r.range(0.35, 0.9), f = o.f * r.pick(steps), to = i % 2 ? right : left, gain = o.gain * r.range(0.45, 1);
    if (r.chance(0.6)) b.tone({ at, f, dur, gain: gain * 0.5, shape: 'hold', attack: 0.0008, release: 0.0015, fm: [r.pick([0.5, 1.41, 2.76, 5.1]), r.range(1, 4), dur], lp: 7000, to });
    else b.noise({ at, dur, gain: gain * 0.7, shape: 'hold', attack: 0.0008, release: 0.0015, bp: f * r.range(2, 5), q: 3.5, to });
  }
}

/** An electric arc: it hums at the pitch of the grid, jumps away and comes back. */
export function arc(b: Bench, o: { at?: number; dur: number; gain: number; f?: number; wet?: number }) {
  const r = b.rng, at = o.at ?? 0, end = at + o.dur, f = o.f ?? 100;
  b.tone({ type: 'sawtooth', at, f: sweep(f * r.range(1.1, 1.3), f, o.dur), dur: o.dur, gain: 0.5 * o.gain, hp: 900, lp: sweep(7200, 2600, o.dur), drive: 3, am: [r.range(37, 61), 0.95], wet: o.wet ?? 0.12 });
  for (let t = at; t < end - 0.02; t += r.range(0.012, 0.055)) b.noise({ at: t, dur: r.range(0.004, 0.02), gain: o.gain * r.range(0.25, 0.8) * (1 - ((t - at) / o.dur) * 0.6), bp: r.range(1900, 5600), q: 1.4, attack: 0.0003, pan: r.range(-0.8, 0.8), wet: o.wet ?? 0.12 });
}

/** Energy that gathers: voices that climb together, and their trembling gets faster. */
export function charge(b: Bench, o: { at?: number; dur: number; from: number; to: number; gain: number; notes?: readonly number[]; wet?: number; shape?: OscillatorType }) {
  const at = o.at ?? 0;
  for (const [i, n] of (o.notes ?? [1, 1.5, 2.01]).entries()) b.ensemble(2, 14, { type: o.shape ?? 'sawtooth', at, f: sweep(o.from * n, o.to * n, o.dur), dur: o.dur, shape: 'rise', gain: (0.42 * o.gain) / (1 + i * 0.35), lp: sweep(o.from * 3, Math.min(9000, o.to * 14), o.dur), q: 7, drive: 1.5, wet: o.wet ?? 0.2 });
  b.noise({ at, dur: o.dur, shape: 'rise', gain: 0.3 * o.gain, bp: sweep(500, 6500, o.dur), q: 2.4, wet: o.wet ?? 0.2 });
}

/** Something bursts: a wall of noise that closes, and the floor below it. */
export function blast(b: Bench, o: { at?: number; dur: number; gain: number; bright?: number; low?: number; wet?: number }) {
  const at = o.at ?? 0;
  for (const pan of [-0.5, 0.5]) b.noise({ at: at + (pan > 0 ? 0.004 : 0), dur: o.dur, gain: 0.75 * o.gain, lp: [[0, o.bright ?? 7000], [o.dur * 0.25, (o.bright ?? 7000) * 0.22], [o.dur, 140]], hp: 80, attack: 0.001, drive: 2.4, pan, wet: o.wet ?? 0.25 });
  b.tone({ at, f: [[0, (o.low ?? 44) * 3.4], [0.07, (o.low ?? 44) * 1.5], [o.dur, o.low ?? 44]], dur: o.dur, gain: 0.7 * o.gain, drive: 2.6 });
}

/** Light that answers: glass with a breath of air in it, the voice of every surface in the game. */
export function holo(b: Bench, notes: readonly (readonly [f: number, at: number])[], o: { dur: number; gain: number; wet?: number; air?: number; ratio?: number }) {
  for (const [i, [f, at]] of notes.entries()) {
    const pan = i % 2 ? 0.28 : -0.28;
    b.tone({ at, f: sweep(f * 0.985, f, 0.03), dur: o.dur, gain: 0.62 * o.gain, attack: 0.002, fm: [o.ratio ?? 3.53, 0.9, o.dur * 0.3], pan, wet: o.wet ?? 0.25 });
    b.tone({ type: 'triangle', at, f: f / 2, dur: o.dur * 0.7, gain: 0.3 * o.gain, attack: 0.003, pan: -pan });
    if (o.air !== 0) b.noise({ at, dur: o.dur * 0.6, gain: 0.12 * o.gain * (o.air ?? 1), shape: 'swell', attack: 0.012, bp: f * 4, q: 3, pan, wet: o.wet ?? 0.25 });
  }
}

/** Something moves through the air from one side to the other. */
export function air(b: Bench, o: { at?: number; dur: number; gain: number; low: number; high: number; turn?: number; q?: number; wet?: number; from?: number }) {
  const turn = (o.turn ?? 0.45) * o.dur, side = o.from ?? -0.6;
  for (const [pan, late] of [[side, 0], [-side, 0.12]] as const) {
    const f: Path = [[0, o.low], [turn, o.high * b.rng.range(0.92, 1.08)], [o.dur, o.low * 1.15]];
    b.noise({ colour: 'pink', at: (o.at ?? 0) + late * o.dur, dur: o.dur, gain: o.gain * (late ? 0.75 : 1), shape: 'swell', attack: turn, bp: f, q: o.q ?? 1.7, pan, wet: o.wet ?? 0.08 });
  }
}

/** Broad synthesisers that hold a chord and close. */
export function wall(b: Bench, notes: readonly number[], o: { at?: number; dur: number; gain: number; bright?: number; attack?: number; wet?: number; swell?: boolean }) {
  for (const f of notes) b.ensemble(4, 16, { type: 'sawtooth', at: o.at, f, dur: o.dur, gain: o.gain / Math.sqrt(notes.length), attack: o.attack ?? 0.006, shape: o.swell ? 'swell' : 'perc', lp: o.swell ? [[0, 300], [o.dur * 0.5, o.bright ?? 4000], [o.dur, 300]] : [[0, o.bright ?? 6000], [o.dur * 0.2, (o.bright ?? 6000) * 0.3], [o.dur, 220]], q: 3, drive: 1.6, wet: o.wet ?? 0.25 });
}

/** Tiny pieces that fly about after a blow. */
export function shards(b: Bench, o: { at?: number; dur: number; count: number; gain: number; low: number; high: number; wet?: number; ring?: number }) {
  const r = b.rng, places = [-0.8, -0.3, 0.3, 0.8].map((p) => b.bus(p, o.wet ?? 0.25));
  for (let i = 0; i < o.count; i++) {
    const t = r.next() ** 1.6, at = (o.at ?? 0) + t * o.dur, f = Math.exp(r.range(Math.log(o.low), Math.log(o.high))), gain = o.gain * (1 - t * 0.75) * r.range(0.35, 1), to = places[i % 4];
    if (o.ring) b.tone({ at, f, dur: o.ring * r.range(0.5, 1), gain: gain * 0.4, attack: 0.0006, to }); else b.noise({ at, dur: r.range(0.006, 0.022), gain, bp: f, q: 2.6, attack: 0.0004, to });
  }
}
