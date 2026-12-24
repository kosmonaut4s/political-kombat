import { Vector3 } from 'three';
import { type Brush, clamp, ease, mix, pick, smooth, TAU, type Tint, tint } from './brush';
import {
  bars, type Blast, blast, burn, charge, COIN, COINS, column, drain, electrify, FIRE, freeze, ICE, PAPERS, passage, ribbons, shatter, sleeves, splash, spot, swell, swoosh, tail, target, throwing, torch, VOLT, waves,
} from './elements';
import { GREEN, halo, LAVA, parry } from './given';
import { FLOOR, jag } from './kit';
import type { Act, Anchors, Burst, Cast, Flight, Look } from './look';

/**
 * How the attacks of the figures look. Every figure has colours and an element of its own; the motif comes from the name of the
 * attack. The four supplied skills are in given.ts, the parts all of them are made of in elements.ts.
 */
const CRIMSON = tint('#ff2a36', '#ffd0c8', '#8c0f1c'), SPEED = tint('#ffd400', '#fffbe0', '#ff9d00'), SAND = tint('#ffb055', '#ffeccb', '#b98a3e'), POP = tint('#ff2f7a', '#ffd6e6', '#ff8a3d'), AQUA = tint('#35d3e6', '#e6feff', '#2a8cff'), STAGE = tint('#ffc82a', '#fff6cf', '#2f7dff');
const BAVARIA = tint('#4fb4ff', '#ffffff', '#cfe8ff'), COOL = tint('#2f9dff', '#dff1ff', '#8fd0ff'), STARS = tint('#ffcf3a', '#fff6cf', '#2f7dff'), JADE = tint('#1fd08c', '#d8ffe9', '#8dffd0'), WINE = tint('#e0243f', '#ffd6cf', '#ffb04a'), BEER = tint('#ffb32e', '#fff4d6', '#ff8412'), SALT = tint('#a9e8f2', '#ffffff', '#5de0e6');

const p = new Vector3(), q = new Vector3(), mid = new Vector3();
type Hit = NonNullable<Look['hit']>;
const both = (...all: Hit[]): Hit => (b, h) => { for (const f of all) f(b, h); };
const boom = (i: Blast = {}): Hit => (b, h) => { blast(b, h, i); };
const body = (a: Anchors): Vector3 => mid.set(mix(a.floor.x, a.chest.x, 0.5), a.floor.y + a.tall * 0.52, a.chest.z * 0.5);

// ---------------------------------------------------------------- parts that several figures share
/** The striking hand or foot carries light with it: endings of combos. */
const strike = (hit: Hit, o: Partial<Look> = {}, more?: (b: Brush, c: Cast, w: number) => void): Look => ({
  life: 0.55, shake: 0.35, ...o,
  cast(b, c) { const w = swell(c, 0.1, 0.7); swoosh(b, c, 0.1, 0.9); b.kit.glow(c.a.tip, 0.24, c.c.main, w * 0.7, 0.25, 0.08); b.orbit(c.a.tip, 12, 0.2, 0.3, c.c, w, 8); more?.(b, c, w); },
  hit,
});
/** A voice that can be seen. */
const voice = (hit: Hit, o: Partial<Look> = {}): Look => ({
  life: 0.7, shake: 0.4, ...o,
  cast(b, c) { const { a } = c, w = swell(c, 0.1, 0.6); charge(b, c, q.set(a.head.x + a.dir * 0.24, a.head.y - 0.1, a.head.z + 0.08), w, 0.8); for (let i = 0; i < 3; i++) { const u = (c.p * 1.6 + i * 0.3) % 1; b.kit.oval(p.set(a.head.x + a.dir * (0.2 + u * 0.55), a.head.y - 0.1, 0.1), 0.1 + 0.16 * u, 0.16 + 0.4 * u, c.c.main, w * Math.sin(u * Math.PI) * 0.8, b.kit.gate(a.dir, 34), 0.3, i * 0.2); } },
  flight(b, f) { const s = spot(f); waves(b, f.x + f.dir * 0.2, f.y, f.dir, 3 + b.kit.layers, 0.72, 0.24, f.c, f.k * 0.85, 6, f.x0); b.kit.glow(s, 0.65, f.c.main, 0.5 * f.k, 0.1); b.lamp(f.c.main, s, 6 * f.k); tail(b, f, 0.07, 0.3); },
  hit,
});
/** Into a cloud, out of it behind the opponent. */
const vanish = (hit: Hit, smoke: string, dark: boolean, o: Partial<Look> = {}, drop?: (b: Brush, at: Vector3) => void): Look => ({
  life: 0.7, shake: 0.4, ghosts: 'leave', ...o,
  cast(b, c) {
    const { a, m, mf } = c, away = m.teleport!.at, u = clamp(mf / away), gone = (mf - away) / 16;
    if (mf < away) {
      body(a); for (let i = 0; i < 2; i++) b.kit.helix(mid, -b.now * 10 + i * 3, 0.95 - 0.55 * u, 1.05, i ? c.c.deep : c.c.main, u * c.k, i * 0.4);
      b.gather(mid, 34, 1.1, c.c, u * c.k, 1.2); b.smoke(mid, b.rate(70 * u), smoke, { r: 0.4, out: 0.6, up: 0.7, alpha: 0.4, size: 1.1, life: 0.6 }); return;
    }
    passage(b, c.from, a.floor, a.tall, clamp(gone), c.c, dark); swoosh(b, c, 0.12, 1, 0.26, !dark); if (dark) b.trail(c.trail, 'dark', 0.16, c.c.main, c.k, 0.3);
    const w = swell(c, 0.6, 0.9); b.kit.glow(a.tip, 0.28, c.c.main, w * 0.8, 0.3, 0.08); b.lamp(c.c.main, a.chest, 5 * (1 - clamp(gone)));
    if (gone < 0.1) { b.smoke(body(a), b.rate(160), smoke, { r: 0.4, out: 1.8, up: 0.6, alpha: 0.28, size: 1.2, life: 0.6 }); drop?.(b, p.set(c.from.x, 1.1, 0)); }
  },
  hit,
});
const counter = (c: Tint, hit: Hit, o: Partial<Look> = {}): Look => ({ ...parry, tint: c, life: 0.95, shake: 0.9, punch: 1, hit, ...o });
/** Something that falls from the sky. */
const drop = (hit: Hit, o: Partial<Look> = {}, more?: (b: Brush, f: Flight) => void): Look => ({
  life: 1.1, shake: 0.8, punch: 0.6, ...o,
  cast(b, c) { const { a } = c, w = swell(c, 0, 0.5); charge(b, c, a.hand, w); sleeves(b, a, c.c.main, w); b.kit.ring(p.set(a.floor.x, a.floor.y + 0.03, a.floor.z), 0.45 + 0.3 * c.p, c.c.main, w * 0.6, FLOOR, 1, 0.6); },
  flight(b, f) { target(b, f, 0.62); if (f.down < 0) b.lamp(f.c.main, spot(f), 5 * f.k); more?.(b, f); },
  hit,
});
/** Partners made of light attack together with the figure. */
const pact = (hit: Hit, o: Partial<Look> = {}, more?: (b: Brush, c: Cast, w: number) => void): Look => ({
  life: 0.5, shake: 0.3, ghosts: 'partner', ...o,
  cast(b, c) { const { a } = c, w = swell(c, 0, 0.3); swoosh(b, c, 0.1, 0.9); sleeves(b, a, c.c.main, w); charge(b, c, a.hand, w * 0.7, 0.8); for (const s of [-1, 1]) b.kit.ring(p.set(a.floor.x - a.dir * 0.35, 0.03, s * 0.42), 0.36 + 0.2 * ease(c.p), c.c.main, w * 0.6, FLOOR, 1, 0.5); more?.(b, c, w); },
  hit,
});

// ---------------------------------------------------------------- finishers
/** Default for the wind-up of a finisher: light round the winner, motes, a lamp that swells. */
export function rise(b: Brush, c: Act) { if (c.since > 6) return; const w = smooth(0, 0.25, c.p) * (1 - smooth(-2, 6, c.since)); halo(b, c, w * 0.8, c.p); b.gather(c.a.chest, 40, 1.5, c.c, w, 1.3); }
const act = (more: (b: Brush, c: Act, w: number) => void): NonNullable<Look['act']> => (b, c) => { rise(b, c); more(b, c, smooth(0.05, 0.4, c.p) * (1 - smooth(0, 10, c.since))); };
const volts = act((b, c, w) => { b.arcs(c.a.all, 2 + b.kit.layers, c.c.main, w, 0.036); b.crown(c.a.chest, 3, 1.1 * c.p, c.c.main, w * c.p, 0.04, 4); });
const blaze = act((b, c, w) => { torch(b, c.a.hand, w, c.c, 0.6 + 0.5 * c.p, 1); torch(b, c.a.off, w, c.c, 0.6 + 0.5 * c.p, 2); });
/** The ground opens under the loser: as long as the hole is there, light and whatever belongs to the figure come up out of it. */
const pit = (before: NonNullable<Look['act']>, more: (b: Brush, c: Act, w: number) => void): NonNullable<Look['act']> => (b, c) => {
  before(b, c);
  const t = c.since, w = smooth(-6, 8, t) * (1 - smooth(118, 132, t)), gulp = smooth(100, 106, t) * (1 - smooth(108, 130, t)), v = c.c;
  if (w < 0.01) return;
  b.kit.ring(p.set(c.x, 0.03, 0), 0.8, v.main, w * (0.9 + gulp), FLOOR, 0, 1.4); b.kit.ring(p.set(c.x, 0.045, 0), 0.94 + 0.04 * Math.sin(b.now * 5) + 0.5 * gulp, v.deep, w * 0.7, FLOOR, 0, 2, 0.4);
  column(b, p.set(c.x, -0.25, 0), w * (0.6 + 0.6 * gulp), v, 0.66, 1.5 + 1.6 * gulp, 5, 40); b.lamp(v.main, p.set(c.x, 0.5, 0.2), (6 + 10 * gulp) * w);
  b.embers(p.set(c.x, 0.05, 0), b.rate((36 + 320 * gulp) * w), v, { r: 0.62, up: 1.7 + 3 * gulp, life: 1 }); more(b, c, w);
};
/** Tilted rings and floating stones round whoever is lifted off the ground. */
function vortex(b: Brush, a: Anchors, w: number, c: Tint, stones: boolean) {
  body(a); mid.y = a.hips.y;
  for (let i = 0; i < 1 + b.kit.layers; i++) { turnTo(0.35 + 0.2 * Math.sin(b.now * 1.3 + i), i * 0.9 + b.now * 0.8); b.kit.oval(p.set(mid.x, mid.y - 0.5 + i * 0.32, mid.z), 0.95 + 0.16 * i, 0.95 + 0.16 * i, i % 2 ? c.deep : c.main, w * (0.95 - i * 0.12), tilt, 1.4, i * 0.27); }
  for (let i = 0; i < 2; i++) b.kit.helix(mid, -b.now * (7 + i * 2) + i * 2, 1.15, 1.15, i ? c.deep : c.main, w * 0.7, i * 0.4); b.kit.glow(p.set(mid.x, 0.03, mid.z), 2, c.main, w * 0.7, 0, 0, FLOOR);
  if (stones) for (let i = 0, n = b.kit.count(18); i < n; i++) { const g = pick(i, 0) + b.now * (1.2 + pick(i, 1)), r = 0.8 + 0.7 * pick(i, 2); b.kit.rock(p.set(mid.x + Math.cos(g) * r, 0.2 + 1.9 * pick(i, 3) + 0.12 * Math.sin(b.now * 2 + i), mid.z + Math.sin(g) * r), 0.09 * (0.4 + pick(i, 4)) * w, g * 1.5, c.main, 0.9, i); }
  b.orbit(mid, 60, 1.25, 2.1, c, w, -5, 1.2); b.lamp(c.main, mid, 9 * w);
}
const tilt = b0(), ax = new Vector3(), qf = b0();
function b0() { return FLOOR.clone(); }
function turnTo(lean: number, round: number) { tilt.copy(FLOOR).premultiply(qf.setFromAxisAngle(ax.set(Math.cos(round), 0, Math.sin(round)), lean)); }

// ---------------------------------------------------------------- the figures
export const FIGURES = {
  // --- Merkel: blue lightning, both hands form a lozenge
  raute: {
    tint: VOLT, life: 0.75, shake: 0.45, dim: [0.12, 0.2],
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.4); charge(b, c, p.copy(a.hand).lerp(a.off, 0.5), w, 1.15); sleeves(b, a, c.c.main, w); b.arcs([a.hand, a.off, a.elbow, a.offElbow, a.chest], b.kit.layers, c.c.main, w * c.p, 0.03, c.who * 9); },
    flight(b, f) {
      const { kit } = b, s = spot(f), v = f.c.main, link = f.k * (1 - smooth(0.16, 0.46, f.t));
      for (let i = 0; i < kit.layers - 1; i++) kit.bolt(f.a.hand, s, 0.085, v, link, i * 3 + f.id, 1.1, 2);
      b.crown(s, 3 + kit.layers, 0.7, v, f.k * 0.9, 0.042, f.id); kit.ring(s, 0.5 + 0.03 * Math.sin(b.now * 20), v, f.k * 0.5, kit.gate(f.dir, 42), 0, 1.4); tail(b, f, 0.17, 0.32); kit.glow(s, 0.62, v, f.k * 0.6, 0.15); b.lamp(v, s, 7 * f.k);
    },
    hit: both(boom({ rings: 3, ticks: 0.4, rough: 1.6, cloud: 0.05, size: 1.1 }), (b, h) => { electrify(b, h, 0.6); throwing(b, h, 'raute', ['#7fb4ff', '#d8e8ff'], 10, 0.09, 2, 1.5, 3); }),
  },
  koalition: pact(both(boom({ size: 0.95, ticks: 0.4, rings: 2 }), (b, h) => electrify(b, h, 0.32)), { tint: VOLT }),
  zap: strike(both(boom({ rings: 2, rough: 1.5 }), (b, h) => electrify(b, h, 0.4)), { tint: VOLT }, (b, c, w) => b.arcs([c.a.hand, c.a.elbow, c.a.chest], 2, c.c.main, w, 0.028)),
  urknall: {
    tint: LAVA, life: 1.5, shake: 1, punch: 1, dim: [0.35, 0.45],
    act: act((b, c, w) => { b.collect(c.a.hand, 0, 18, 0.5, c.c.main, 2.4 * w, c.p, 3); b.collect(c.a.off, 0, 18, 0.5, c.c.main, 2.4 * w, c.p, 60); if (c.since < 0) b.kit.crack(c.a.floor.x, 0, 1.2, c.c.main, w, 0.1 + 0.2 * c.p, 1.4 * c.p, 0.4); }),
    hit: both(boom({ size: 1.5, cloud: 0.95, flash: 0.6, rings: 3, floor: 4, rough: 1.8, rays: 26, lamp: 14 }), (b, h) => shatter(b, h, 1.5, 1.7, 46)),
  },
  phoenix: { tint: tint('#ff8a1f', '#fff0c0', '#ffc94a'), life: 1.2, shake: 1, punch: 1, dim: [0.3, 0.35], act: blaze, hit: both(boom({ size: 1.3, cloud: 0.9, flash: 0.6, rings: 3, floor: 3, rough: 1.4 }), (b, h) => { burn(b, h, 0.9); column(b, p.set(h.x, 0, 0), (1 - h.u) ** 1.2, h.c, 0.7, 2.6, 9, 20); }) },

  // --- Scholz: red, dark, silent
  luecke: vanish(both(boom({ rings: 2, cloud: 0.35, floor: 2 }), (b, h) => drain(b, h, h.by)), '#3a1a1f', true, { tint: CRIMSON, dim: [0.2, 0.15] }, (b, at) => b.confetti(at, b.rate(260), 'paper', PAPERS, { speed: 1.4, size: 0.18, life: 1.7, gravity: 1.8, up: 0.8, drag: 1.8 })),
  still: counter(CRIMSON, both(boom({ size: 1.25, rings: 4, floor: 3, rough: 0.6, cloud: 0.3, rays: 26, lamp: 14 }), (b, h) => { if (h.fresh) b.smoke(q.set(h.x, 0.5, 0), 10 * h.k, '#3a1a1f', { r: 0.6, out: 2.4, alpha: 0.35, size: 1.2 }); })),
  wumms: strike(both(boom({ size: 1.1, rings: 3, floor: 2, rough: 0.5, burst: 1.2, cloud: 0.25 }), (b, h) => { if (h.fresh) b.smoke(q.set(h.x, h.y, 0), 6 * h.k, '#3a1a1f', { out: 1.8, alpha: 0.3 }); }), { tint: CRIMSON }),
  schock: { tint: CRIMSON, life: 1.3, shake: 1, punch: 1, dim: [0.35, 0.45], act: volts, hit: both(boom({ size: 1.6, rings: 4, floor: 4, rough: 0.8, cloud: 0.45, flash: 0.6, rays: 34, lamp: 14 }), (b, h) => { electrify(b, h, 0.7); shatter(b, h, 1.2, 0.8, 24); }) },
  ampel: {
    tint: SPEED, life: 1.3, shake: 1,
    hit(b, h) { for (const [i, c] of LIGHTS.entries()) { const u = clamp((h.t - i * 0.14) / 0.8); if (u > 0 && u < 1) { b.kit.ring(p.set(h.x, 0.04 + i * 0.014, 0), 0.4 + 2.6 * ease(u), c.main, (1 - u) * 1.1, FLOOR, 0.4, 0.8, i * 0.3); b.kit.ring(q.set(h.x, 1.5 - i * 0.42, 0.16), 0.2 + 1.3 * ease(u), c.main, (1 - u) * 0.8, b.kit.face, 0, 0.5, i * 0.2); if (h.fresh || (h.t - i * 0.14 < b.dt)) b.sparks(q, 14, c, { speed: 6 }); } } blast(b, h, { rings: 0, floor: 0, cloud: 0.4 }); shatter(b, h, 1.1, 0.4, 24); },
  },

  // --- Merz: cold blue light, black splinters
  ansage: voice(both(boom({ rings: 4, rough: 0.3, ticks: 0.9, rays: 18, wide: 0.8, cloud: 0, floor: 1 }))),
  wechsel: vanish(both(boom({ rings: 2, burst: 1.3, rays: 18 }), (b, h) => throwing(b, h, 'shard', ['#141a28', '#34435f'], 18, 0.055, 0, 9, 5.5)), '#8d9bb0', false),
  splitter: strike(both(boom({ rings: 2, burst: 1.35, rays: 20 }), (b, h) => throwing(b, h, 'shard', ['#141a28', '#2b3750', '#4a5b7c'], 20, 0.06, 0, 9, 6))),
  lichtschlag: { life: 1.35, shake: 1, punch: 1, dim: [0.35, 0.45], act: volts, hit: both(boom({ size: 1.6, burst: 1.4, rings: 3, floor: 4, cloud: 0.3, flash: 0.6, rays: 34, lamp: 14 }), (b, h) => { b.debris(p.set(h.x, 0.5, 0), 40, 5, 0.11, h.c.main, 1.6, h.t, smooth(0.7, 1, h.u), 50, h.dir); electrify(b, h, 0.4); if (h.fresh) b.smoke(p, 12, '#39414f', { r: 0.6, out: 3, alpha: 0.35, size: 1.3 }); }) },

  // --- Habeck: green wind, and heat
  windstoss: {
    tint: GREEN, life: 0.7, shake: 0.45, twist: 0.6,
    cast(b, c) { const { a } = c, w = smooth(0, 0.5, c.p) * (1 - smooth(0.25, 0.8, c.s)) * c.k; column(b, p.set(a.floor.x, Math.max(0, a.floor.y - 0.5), a.floor.z), w, c.c, 0.55, 2.3, -9); b.leaves(body(a), 22, 0.75, 2.2, c.c, 0.06, -7); b.kit.ring(p.set(c.from.x, 0.03, 0), 0.6 + 0.9 * ease(c.s * 2), c.c.main, w, FLOOR, 0, 1.6); swoosh(b, c, 0.13, 1); b.lamp(c.c.main, a.chest, 6 * w); },
    hit: both(boom({ rings: 2, floor: 2, rough: 1.6 }), (b, h) => { column(b, p.set(h.foe.floor.x, 0, 0), (1 - h.u) ** 1.3 * h.k, h.c, 0.6, 2.4, -10, 30); throwing(b, h, 'leaf', ['#42eea9', '#a7ff6c', '#2f9a55'], 18, 0.12, 0, 2.2, 3.4); }),
  },
  heiz: {
    tint: FIRE, life: 1.15, shake: 0.9, punch: 0.8, dim: [0.18, 0.25],
    cast(b, c) {
      const { a } = c, w = smooth(0, 0.3, c.p) * (1 - smooth(0.1, 0.5, c.s)) * c.k, still = c.p < 0.75 ? 1 : 0.4;
      torch(b, a.tip, w * still, c.c, 1.5, 1); torch(b, p.copy(a.tip).lerp(a.hand, 0.3), w * still, c.c, 1.1, 2);
      b.trail(c.trail, 'dark', 0.15, c.c.main, w, 0.2, 0.4); b.trail(c.trail, 'sweep', 0.34, c.c.main, w, 0.27); b.kit.glow(a.tip, 0.55, c.c.main, w * 0.7, 0.2, 0.2); b.embers(a.tip, b.rate(80 * w), c.c, { r: 0.25, up: 1.4, life: 0.7 }); b.lamp(c.c.main, a.tip, 9 * w);
    },
    hit: both(boom({ size: 1.25, cloud: 1, burst: 1.3, flash: 0.6, rings: 2, floor: 3, rough: 1.9, lamp: 13 }), (b, h) => { shatter(b, h, 1.05, 1.5, 22, '#4a3b36'); burn(b, h, 0.8); }),
  },
  boe: strike(both(boom({ rings: 2, rough: 1.6 }), (b, h) => { column(b, p.set(h.foe.floor.x, 0, 0), (1 - h.u) ** 1.4 * 0.8, h.c, 0.5, 2, -9, 12); throwing(b, h, 'leaf', ['#42eea9', '#a7ff6c', '#2f9a55'], 16, 0.12, 0, 2.2, 3.6); }), { tint: GREEN }),
  klima: {
    tint: tint('#ff7a1f', '#fff0c0', '#a7ff6c'), life: 1.1, shake: 0.9, dim: [0.2, 0.25],
    act(b, c) { rise(b, c); const w = smooth(-40, 0, c.since) * (1 - smooth(122, 140, c.since)); if (w > 0.01) { vortex(b, c.foe, w * 0.8, c.c, true); b.leaves(mid, 26, 1.2, 2.4, GREEN, 0.075, -6); for (let i = 0; i < 3; i++) { const g = b.now * 6 + i * 2.1; torch(b, p.set(c.foe.floor.x + Math.cos(g) * 0.95, 0.35 + i * 0.4, Math.sin(g) * 0.7), w, FIRE, 1.1, i + 5); } } },
    hit: both(boom({ size: 1.2, cloud: 0.9, rings: 2, floor: 3, rough: 1.8 }), (b, h) => shatter(b, h, 1.1, 1.2, 24)),
  },

  pumpe: { tint: GREEN, life: 1.2, shake: 1, act: rise, hit: both(boom({ size: 1.15, cloud: 0.3, floor: 3, rough: 1.4 }), (b, h) => { column(b, p.set(h.x, 0, 0), (1 - h.u) ** 1.3, h.c, 0.8, 2.4, -9, 25); shatter(b, h, 1.1, 0.4, 24); throwing(b, h, 'leaf', ['#42eea9', '#a7ff6c', '#2f9a55'], 24, 0.12, 0, 2.2, 4.4); }) },

  // --- Söder: golden beer, blue and white lozenges
  bier: {
    tint: BEER, life: 1.2, shake: 0.8,
    cast(b, c) {
      const { a } = c, w = smooth(0.1, 0.4, c.p) * (1 - smooth(0.55, 1, c.s)) * c.k, f = a.floor;
      b.orbit(a.hand, 14, 0.2, 0.42, c.c, w, 2, 1, 'bubble'); b.kit.glow(a.hand, 0.3, c.c.main, w * 0.5, 0, 0.1);
      for (let i = 0; i < 3; i++) { const u = clamp((c.mf - c.m.startup + 4) / 24 - i * 0.16); if (u > 0 && u < 1) b.kit.ring(p.set(f.x, f.y + 0.05 + u * a.tall, f.z), 0.62 - 0.2 * u, i % 2 ? c.c.hot : c.c.main, Math.sin(u * Math.PI) * c.k, FLOOR, 0.3, 0.6, i * 0.2); }
      if (c.p >= 1 && c.s < 0.6) { b.embers(p.set(f.x, f.y + 0.4, f.z), b.rate(70), c.c, { r: 0.4, up: 2.2, life: 0.9, sprite: 'bubble', size: 1.8 }); b.kit.glow(body(a), 0.95, c.c.main, w * 0.45, 0, 0.3); } b.lamp(c.c.main, a.chest, w * (2 + 5 * smooth(0.9, 1, c.p)));
    },
    hit: both(boom({ size: 1.2, cloud: 0.4, rings: 2, floor: 3, rough: 1.8 }), (b, h) => { splash(b, h, '#fff6df'); shatter(b, h, 1, 0.3, 18); }),
  },
  brezn: {
    tint: BEER, life: 0.7, shake: 0.55, punch: 0.4,
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.4); b.trail(c.trail, 'sweep', 0.2, c.c.main, w * 0.6, 0.1); b.trail(c.trail, 'wind', 0.34, c.c.deep, w * 0.4, 0.13, 0.6); b.orbit(p.copy(a.tip).lerp(a.hand, 0.4), 26, 0.45, 0.8, c.c, w, 6); if (c.p > 0.6) b.sparks(a.tip, b.rate(90 * w), WHITE, { speed: 1.6, life: 0.5, size: 0.7 }); b.lamp(c.c.main, a.tip, 4 * w); },
    hit: both(boom({ rings: 3, rough: 0.5, floor: 2, burst: 1.2 }), (b, h) => { throwing(b, h, 'shard', ['#ffffff', '#f4ead8'], 26, 0.032, 0.6, 9, 5); throwing(b, h, 'shard', ['#7a3408', '#b5651d', '#f3d7a0'], 14, 0.06, 0, 9, 4); }),
  },
  freistaat: {
    tint: BAVARIA, life: 0.8, shake: 0.5,
    cast(b, c) { const { a } = c, w = smooth(0, 0.3, c.p) * (1 - smooth(0.5, 1, c.s) * 0.4) * c.k, e = ease(c.p), f = a.floor; body(a); if (c.mf < 19) b.kit.bubble(mid, 0.3 + 0.55 * e, a.tall * (0.25 + 0.37 * e), c.c.main, w * 0.62, 0.5 - 0.5 * e, [0, -1, 0, 0.02 + c.p * 0.4]); b.orbit(mid, 26, 0.95, a.tall * 1.05, c.c, w * (1 - 0.6 * smooth(0.2, 0.9, c.s)), 2.6, 1.1, 'raute'); b.kit.ring(p.set(f.x, f.y + 0.03, f.z), 0.4 + 0.75 * e + 1.2 * ease(c.s * 1.5), c.c.main, w * (1 - smooth(0.3, 0.9, c.s)), FLOOR, 1, 0.4); b.lamp(c.c.main, mid, 5 * w * e); },
    hit: both(boom({ rings: 3, floor: 3, rough: 0.35, ticks: 0.8 }), lozenges),
  },
  watschn: strike(both(boom({ rings: 2, ticks: 0.8, rough: 0.6 }), lozenges), { tint: BAVARIA }),
  donner: { tint: BAVARIA, life: 1.3, shake: 1, punch: 1, dim: [0.35, 0.45], act: volts, hit: both(boom({ size: 1.6, rings: 4, floor: 4, rough: 1.4, rays: 30, flash: 0.5, lamp: 14 }), (b, h) => { electrify(b, h, 0.9, 1.2); lozenges(b, h); shatter(b, h, 1.1, 0.6, 20); }) },

  // --- Weidel: cool blue light, golden stars
  freiheit: {
    tint: COOL, life: 0.7, shake: 0.5, punch: 0.4, ghosts: 'echo',
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.4); charge(b, c, a.hand, w); swoosh(b, c, 0.13, 1, 0.3); passage(b, c.from, a.floor, a.tall, clamp(c.s * 1.6), c.c); b.arcs(a.all, 2, c.c.main, w * c.p, 0.03, 5); for (let i = 0; i < b.kit.layers - 1; i++) b.kit.bolt(a.hand, p.set(a.floor.x - a.dir * (0.5 + 0.35 * i), 0.4 + i * 0.5, jag(i, 2) * 0.3), 0.05, c.c.main, w * smooth(0.6, 1, c.p), i + 3, 1, 1); },
    hit: both(boom({ rings: 3, burst: 1.4, rays: 22, wide: 0.8, rough: 1.3 }), (b, h) => electrify(b, h, 0.4)),
  },
  sterne: {
    tint: STARS, life: 0.8, shake: 0.4,
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.5); charge(b, c, a.hand, w); circle(b, p.copy(a.hand).lerp(a.off, 0.5).setX(a.hand.x + a.dir * 0.14), 0.16 + 0.26 * ease(c.p), w * (1 - smooth(0.95, 1, c.p)), a.dir, c.c); },
    flight(b, f) { const s = spot(f); circle(b, s, 0.46, f.k, f.dir, f.c); tail(b, f, 0.18, 0.34); b.kit.glow(s, 0.6, f.c.main, 0.5 * f.k, 0.1); b.embers(s, b.rate(38 * f.k), f.c, { r: 0.35, up: 0.3, life: 0.7, sprite: 'star', size: 1.6 }); b.lamp(f.c.main, s, 6 * f.k); },
    hit: both(boom({ rings: 2, ticks: 1, rough: 0.5 }), stars),
  },
  markt: {
    tint: COOL, life: 0.6, shake: 0.4,
    cast(b, c) { const { a } = c, w = smooth(0.1, 0.4, c.p) * (1 - smooth(0.4, 1, c.s)) * c.k; bars(b, a, 7, c.p + 0.4 * c.s, w, c.c); charge(b, c, a.hand, w * 0.8); charge(b, c, a.off, w * 0.6, 0.8); b.kit.ring(p.set(a.floor.x, a.floor.y + 0.03, a.floor.z), 0.5 + 1.1 * ease(c.p), c.c.main, w, FLOOR, 1, 0.4); if (c.p >= 1) b.embers(body(a), b.rate(60 * w), c.c, { r: 0.5, up: 2.4, life: 0.7 }); },
    hit: boom({ rings: 2, size: 0.9 }),
  },
  kalkuel: strike(both(boom({ rings: 2, ticks: 1, rough: 0.7, burst: 1.2 }), (b, h) => throwing(b, h, 'flake', ['#ffffff', '#bfe2ff'], 12, 0.08, 1.4, 2, 3)), { tint: COOL }),
  licht: { tint: STARS, life: 1.2, shake: 1, punch: 1, dim: [0.3, 0.35], act: act((b, c, w) => { circle(b, p.set(c.a.chest.x, c.a.head.y + 0.3, -0.1), 0.6 + 0.3 * c.p, w, c.dir, c.c); }), hit: both(boom({ size: 1.3, rings: 3, floor: 3, rough: 0.5, rays: 34, burst: 1.4 }), (b, h) => { stars(b, h); column(b, p.set(h.x, 0, 0), (1 - h.u) ** 1.2, h.c, 0.6, 2.8, 8, 9); }) },
  kurs: { tint: tint('#ff3b3b', '#ffd7c8', '#7a0a18'), life: 1.2, shake: 1, act: act((b, c, w) => { if (c.since < 0) b.gather(c.foe.head, 20, 0.8, c.c, w); }), hit: both(boom({ size: 1.1, rings: 2, floor: 3, cloud: 0.4 }), (b, h) => { shatter(b, h, 1.1, 0.7, 24); throwing(b, h, 'paper', PAPERS, 26, 0.2, 0, 2.4, 4); }) },

  // --- Baerbock: jade whirl, ice
  pass: {
    tint: JADE, life: 0.6, shake: 0.3,
    cast(b, c) { const w = swell(c, 0.1, 0.6); charge(b, c, c.a.hand, w, 0.8); swoosh(b, c, 0.07, 0.8); },
    flight(b, f) { const s = spot(f); tail(b, f, 0.13, 0.34); for (let i = 0; i < 2; i++) { b.kit.open('streak', i ? f.c.deep : f.c.main, i * 0.4); for (let k = 0; k < 9; k++) b.kit.point(f.x - f.dir * k * Math.min(0.13, f.t * 0.5), f.y + Math.sin(b.now * 14 - k * 0.9 + i * Math.PI) * 0.16, Math.cos(b.now * 14 - k * 0.9 + i * Math.PI) * 0.16, 0.03 * (1 - k / 9), f.k); b.kit.close(); } b.kit.glow(s, 0.4, f.c.main, 0.5 * f.k, 0.1); b.lamp(f.c.main, s, 4 * f.k); },
    hit: both(boom({ size: 0.85, rings: 2, ticks: 1, rough: 0.25 }), (b, h) => throwing(b, h, 'paper', PAPERS, 9, 0.16, 0, 2.6, 3)),
  },
  wende: {
    tint: JADE, life: 0.6, shake: 0.3, twist: 0.7,
    cast(b, c) { const { a } = c, w = smooth(0, 0.6, c.p) * (1 - smooth(0.62, 0.95, c.s)) * c.k; column(b, a.floor, w * 0.9, c.c, 0.6, a.tall * 1.05, 10); ribbons(b, a, w, c.c.main, c.c.deep, 11, 0.82); b.kit.ring(p.set(a.floor.x, a.floor.y + 0.03, a.floor.z), 0.9 + 0.06 * Math.sin(b.now * 20), c.c.main, w * 0.8, FLOOR, 0, 1.6); b.lamp(c.c.main, a.chest, 5 * w); },
    act(b, c) { rise(b, c); const w = smooth(-40, 0, c.since) * (1 - smooth(122, 140, c.since)); if (w > 0.01) { vortex(b, c.foe, w, c.c, true); } },
    hit: both(boom({ size: 0.95, rings: 2, rough: 1.7 })),
  },
  trampolin: {
    tint: JADE, life: 0.9, shake: 0.6, punch: 0.4,
    cast(b, c) {
      const { a } = c, up = c.m.leap!.at, t = (c.mf - up) / 20, w = c.k;
      for (let i = 0; i < b.kit.layers; i++) { const u = clamp(t * 1.4 - i * 0.12); if (c.mf < up) b.kit.ring(p.set(c.from.x, 0.03 + i * 0.01, 0), 0.75 - 0.12 * i - 0.1 * (c.mf / up), c.c.main, w * smooth(0, 0.6, c.mf / up) * 0.7, FLOOR, 1, 0.4, i * 0.2); else if (u > 0 && u < 1) b.kit.ring(p.set(c.from.x, 0.03 + i * 0.01, 0), 0.5 + 1.1 * ease(u), i % 2 ? c.c.deep : c.c.main, w * (1 - u), FLOOR, 0, 0.9, i * 0.2); }
      if (c.mf > up && c.s < 0.7) for (const [i, f] of [a.foot, a.offFoot].entries()) { b.kit.open('streak', c.c.main, i * 0.4); for (let k = 0; k < 5; k++) b.kit.point(f.x - a.dir * k * 0.09, f.y - 0.05 - k * 0.1 * (c.p < 0.8 ? 1 : -1), f.z, 0.09 * (1 - k / 5.5), w * 0.8); b.kit.close(); } b.orbit(a.hips, 16, 0.5, 0.9, c.c, w * smooth(0, 0.4, c.p) * (1 - smooth(0.5, 1, c.s)), 6, 1, 'star');
    },
    hit: both(boom({ rings: 1, floor: 4, rough: 1.1, size: 1.1 }), (b, h) => { shatter(b, h, 0.75, 0.25, 12); throwing(b, h, 'star', ['#8dffd0', '#ffffff', '#ffe27a'], 14, 0.11, 1.6, 3, 3.4); }),
  },
  pendel: strike(both(boom({ rings: 2, rough: 1.6 }), (b, h) => { for (let i = 0; i < 2; i++) b.kit.helix(q.set(h.foe.chest.x, h.foe.hips.y, 0), b.now * 12 + i * 2.6, 0.7 + 0.5 * ease(h.u), 0.8, i ? h.c.deep : h.c.main, (1 - h.u) * 0.8, i * 0.3); }), { tint: JADE, twist: 0.6 }),
  eis: {
    tint: ICE, life: 1.5, shake: 1, punch: 1, dim: [0.3, 0.3],
    act: act((b, c, w) => { b.spikes(c.a.floor.x, 0, 14, 0.95, 0.4, c.c.main, c.p, smooth(0, 16, c.since), 90); b.orbit(c.a.chest, 40, 1.1, 2.2, c.c, w, -3, 1.2, 'flake'); if (c.since < 20) b.kit.comet(p.set(mix(c.a.hand.x, c.x, clamp(c.since / 6)), 1.15, 0), c.dir, 0, 0, 2.4 * smooth(-10, 4, c.since), 0.9, c.c.main, smooth(-14, -2, c.since) * (1 - smooth(6, 20, c.since)), 0.8, 0.3); }),
    hit: both(boom({ size: 1.4, rings: 2, floor: 3, rough: 0.8, burst: 1.3, rays: 26 }), (b, h) => { freeze(b, h, 1.5, 44, 1.45); }),
  },

  // --- Lindner: yellow, fast
  bremse: {
    tint: SPEED, life: 0.65, shake: 0.4,
    cast(b, c) { const w = swell(c, 0, 0.5); charge(b, c, c.a.hand, w); swoosh(b, c, 0.09, 0.9); },
    flight(b, f) { const s = spot(f); b.sparks(p.set(f.x - f.dir * 0.2, 0.05, 0.05), b.rate(150 * f.k), f.c, { dir: -f.dir, wide: 0.5, speed: 5.5, up: 1.3, life: 0.4 }); tail(b, f, 0.13, 0.34); for (const z of [-0.12, 0.16]) { b.kit.open('streak', f.c.deep, z); for (let k = 0; k < 7; k++) b.kit.point(f.x - f.dir * k * Math.min(0.26, f.t), 0.035, z, 0.035, f.k * (1 - k / 7)); b.kit.close(); } b.kit.glow(s, 0.45, f.c.main, 0.5 * f.k, 0.1); b.smoke(p, b.rate(14 * f.k), '#8a8578', { r: 0.1, out: 0.5, alpha: 0.2, size: 0.7 }); b.lamp(f.c.main, s, 5 * f.k); },
    hit: both(boom({ rings: 1, floor: 3, rough: 0.8, burst: 1.2 }), (b, h) => { if (h.fresh) b.sparks(q.set(h.x, 0.15, 0), 34 * h.k, h.c, { speed: 7, up: 3, life: 0.8 }); }),
  },
  spur: {
    tint: SPEED, life: 0.5, shake: 0.3, ghosts: 'echo',
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.3); passage(b, c.from, a.floor, a.tall, clamp(c.s * 1.3), c.c); swoosh(b, c, 0.09, 1); for (let i = 0; i < 5; i++) { const y = 0.2 + pick(i, 1) * 1.5, l = 0.5 + pick(i, 2) * 0.7; b.kit.open('wind', c.c.main, i * 0.2); for (let k = 0; k < 4; k++) b.kit.point(a.floor.x - a.dir * (0.25 + ((b.now * 3 + pick(i, 3)) % 1) * 0.6 + l * k / 3), y, jag(i, 4) * 0.35, 0.05, w * smooth(0.4, 1, c.p) * (1 - k / 3.5)); b.kit.close(); } b.kit.glow(a.tip, 0.22, c.c.main, w * 0.7, 0.2, 0.06); },
    act: act((b, c, w) => { for (let i = 0; i < 6; i++) { b.kit.open('streak', i % 2 ? c.c.hot : c.c.main, i * 0.2); for (let k = 0; k < 5; k++) b.kit.point(c.a.floor.x - c.dir * (0.3 + k * 0.25), 0.3 + i * 0.24, jag(i, 1) * 0.4, 0.05, w * (1 - k / 5)); b.kit.close(); } }),
    hit: both(boom({ size: 0.9, rings: 2, rough: 0.5, rays: 18, wide: 0.7 })),
  },
  flucht: vanish(both(boom({ rings: 2, rough: 0.7, rays: 18 })), '#9b958c', false, { tint: SPEED }, (b, at) => b.confetti(at, b.rate(150), 'coin', COINS, { speed: 1.6, size: 0.09, life: 1.4, gravity: 7, up: 1.6, glow: 1.2 })),
  digital: strike(both(boom({ rings: 2, rough: 0.2, ticks: 1, burst: 1.2 }), (b, h) => throwing(b, h, 'shard', ['#ffd400', '#fff6b0', '#ff9d00'], 22, 0.05, 1.7, 6, 5)), { tint: SPEED }),

  nullnummer: { tint: SPEED, life: 1.2, shake: 1, act: rise, hit: both(boom({ size: 1.2, rings: 3, floor: 4, rough: 0.2, ticks: 1, cloud: 0.3 }), (b, h) => { shatter(b, h, 1.1, 0.5, 26, '#3a3a3a'); throwing(b, h, 'shard', ['#0c0c0c', '#ffd400', '#262626'], 30, 0.07, 0, 8, 5); }) },

  // --- Pistorius: sand and steel
  marsch: {
    tint: SAND, life: 0.75, shake: 0.6, punch: 0.4,
    cast(b, c) { const { a } = c, w = smooth(0.2, 0.7, c.p) * (1 - smooth(0.05, 0.4, c.s)) * c.k; b.kit.comet(p.set(a.chest.x + a.dir * 0.62, a.chest.y - 0.2, 0.12), a.dir, 0, 0, 1.45, 1.15, c.c.main, w * 0.42, 0.4, 0.4); b.kit.oval(p, 0.36, 0.72, c.c.main, w * 0.8, b.kit.gate(a.dir, 36), 0.5, 0.2); b.orbit(a.chest, 20, 0.5, 0.9, c.c, w, 5); b.smoke(p.set(a.floor.x - a.dir * 0.2, 0.08, 0), b.rate(46 * w), '#a59788', { r: 0.2, out: 1, dir: -a.dir, alpha: 0.32, size: 0.9 }); b.lamp(c.c.main, a.chest, 4 * w); },
    hit: both(boom({ rings: 2, floor: 2, cloud: 0.45, burst: 1.2, rough: 0.9 }), (b, h) => shatter(b, h, 0.7, 0.2, 14, '#a59788')),
  },
  appell: voice(both(boom({ rings: 4, rough: 0.3, ticks: 1, rays: 16, wide: 0.8, cloud: 0 }), (b, h) => { if (h.fresh) b.smoke(q.set(h.x, 0.2, 0), 6 * h.k, '#a59788', { out: 2, alpha: 0.28 }); }), { tint: SAND }),
  lieferung: drop(both(boom({ size: 1.1, cloud: 0.55, floor: 3, flash: 0.5 }), (b, h) => { shatter(b, h, 1.1, 0.5, 26, '#a59788'); throwing(b, h, 'shard', ['#6b6a45', '#8a7f55', '#c9ccd2'], 22, 0.07, 0, 9, 5); }), { tint: SAND, act: rise }),
  drill: strike(both(boom({ rings: 2, rough: 0.7, rays: 18 }), (b, h) => { throwing(b, h, 'shard', ['#c9ccd2', '#8f949c'], 12, 0.045, 0.5, 9, 5); if (h.fresh) b.smoke(q.set(h.x, h.y, 0), 4, '#a59788', { alpha: 0.28 }); }), { tint: SAND }),
  zeiten: { tint: SAND, life: 1.3, shake: 1, punch: 1, dim: [0.3, 0.4], act: act((b, c, w) => waves(b, c.a.chest.x + c.dir * (0.6 + c.p), c.a.chest.y, c.dir, 4, 0.9, 0.3, c.c, w * c.p * 0.7)), hit: both(boom({ size: 1.6, rings: 4, floor: 4, rough: 0.6, ticks: 1, cloud: 0.6, flash: 0.6, lamp: 14 }), (b, h) => shatter(b, h, 1.3, 0.9, 34, '#a59788')) },

  // --- Wagenknecht: fire
  monolog: {
    tint: FIRE, life: 0.7, shake: 0.35, dim: [0.1, 0.12],
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.5); charge(b, c, a.hand, w); torch(b, a.hand, w * c.p, c.c, 0.9, 1); torch(b, a.off, w * c.p * 0.8, c.c, 0.7, 2); },
    flight(b, f) { const s = spot(f), on = smooth(0, 0.15, f.t) * f.k; b.kit.comet(p.set(f.x + f.dir * 0.34, f.y, 0.06), f.dir, 0, 0, 1.9 * (0.4 + 0.6 * smooth(0, 0.3, f.t)), 1.05, f.c.main, on, 0.55, f.id * 0.3); b.kit.comet(p.set(f.x + f.dir * 0.2, f.y - 0.05, 0.1), f.dir, 0, 0, 1.2, 0.6, f.c.deep, on * 0.8, 0, f.id * 0.3 + 0.4); b.embers(s, b.rate(70 * on), f.c, { r: 0.3, up: 1, life: 0.8 }); b.smoke(p.set(f.x - f.dir * 0.7, f.y + 0.1, 0), b.rate(12 * on), '#4a3b36', { r: 0.2, out: 0.3, up: 0.8, alpha: 0.24 }); b.kit.glow(q.set(f.x, 0.03, 0), 1.1, f.c.main, on * 0.5, 0, 0, FLOOR); b.lamp(f.c.main, s, 9 * on); },
    act: pit(blaze, (b, c, w) => { for (let i = 0, n = b.kit.count(7); i < n; i++) { const g = (i / n) * TAU + 0.3; torch(b, p.set(c.x + Math.cos(g) * 0.84, 0, Math.sin(g) * 0.84), w, FIRE, 0.55 + 0.2 * Math.sin(b.now * 3 + i * 2), i + 11); } }),
    hit: both(boom({ size: 0.95, cloud: 0.9, rings: 1, rough: 1.8, flash: 0.45 }), (b, h) => burn(b, h, 0.55)),
  },
  abspaltung: pact(both(boom({ size: 0.9, cloud: 0.7, rings: 1, rough: 1.7 }), (b, h) => burn(b, h, 0.35)), { tint: FIRE }, (b, c, w) => torch(b, c.a.hand, w, c.c, 0.8, 3)),
  widerspruch: counter(FIRE, both(boom({ size: 1.25, cloud: 0.95, rings: 3, floor: 3, rough: 1.7, flash: 0.55, lamp: 13 }), (b, h) => burn(b, h, 0.8))),
  zunder: strike(both(boom({ cloud: 0.75, rings: 1, rough: 1.7 }), (b, h) => burn(b, h, 0.4)), { tint: FIRE }, (b, c, w) => torch(b, c.a.tip, w, c.c, 0.8, 4)),
  bruch: { tint: FIRE, life: 1.35, shake: 1, punch: 1, dim: [0.35, 0.45], act: blaze, hit: both(boom({ size: 1.6, cloud: 1, rings: 3, floor: 4, rough: 1.9, flash: 0.65, rays: 28, lamp: 14 }), (b, h) => { burn(b, h, 1); shatter(b, h, 1.3, 1.5, 32, '#4a3b36'); }) },

  // --- Gysi: magenta, quick, paper
  pointe: {
    tint: POP, life: 0.65, shake: 0.35,
    cast(b, c) { const w = swell(c, 0, 0.5); charge(b, c, c.a.hand, w, 0.9); swoosh(b, c, 0.08, 1); },
    flight(b, f) { const s = spot(f); tail(b, f, 0.17, 0.4); waves(b, f.x + f.dir * 0.1, f.y, f.dir, 3, 0.4, 0.22, f.c, f.k * 0.6, 9, f.x0); b.embers(s, b.rate(40 * f.k), f.c, { r: 0.2, up: 0.3, life: 0.5, sprite: 'star', size: 1.4 }); b.kit.glow(s, 0.5, f.c.main, 0.5 * f.k, 0.1); b.lamp(f.c.main, s, 5 * f.k); },
    act: act((b, c, w) => b.orbit(c.a.hand, 20, 0.4, 0.6, c.c, w, 6, 1.4, 'star')),
    hit: both(boom({ rings: 2, burst: 1.45, rays: 26, rough: 0.5 }), (b, h) => { throwing(b, h, 'star', ['#ff7ab0', '#ffe1ec', '#ffc24a'], 12, 0.11, 1.8, 3, 3.6); throwing(b, h, 'paper', PAPERS, 6, 0.16, 0, 2.4, 3); }),
  },
  zwischenruf: {
    tint: POP, life: 0.7, shake: 0.45,
    cast(b, c) { const { a } = c, w = smooth(0, 0.5, c.p) * (1 - smooth(0.25, 0.8, c.s)) * c.k; column(b, p.set(a.floor.x, Math.max(0, a.floor.y - 0.5), a.floor.z), w * 0.8, c.c, 0.5, 2.1, 9, 40); for (let i = 0; i < 3; i++) { const u = (c.s * 2.4 + i * 0.33) % 1; b.kit.ring(p.set(a.floor.x, a.floor.y + 0.2 + u * 1.9, a.floor.z), 0.75 - 0.3 * u, i % 2 ? c.c.deep : c.c.main, w * Math.sin(u * Math.PI), FLOOR, 0.8, 0.4, i * 0.3); } swoosh(b, c, 0.13, 1); b.lamp(c.c.main, a.chest, 5 * w); },
    hit: both(boom({ rings: 3, ticks: 0.9, rough: 0.4, floor: 2 }), (b, h) => throwing(b, h, 'star', ['#ff7ab0', '#ffe1ec'], 10, 0.1, 1.8, 3, 3.4)),
  },
  akten: drop(both(boom({ size: 0.95, cloud: 0.35, floor: 3 }), (b, h) => { throwing(b, h, 'paper', PAPERS, 40, 0.21, 0, 2.2, 4.6); shatter(b, h, 0.9, 0.15, 12, '#b8b0a0'); }), { tint: POP }, (b, f) => { if (f.down < 0) b.confetti(spot(f), b.rate(40 * f.k), 'paper', PAPERS, { speed: 1, size: 0.18, life: 1.4, gravity: 1.6, up: 0.4, r: 0.3, drag: 1.6 }); }),
  kreuz: strike(both(boom({ rings: 2, burst: 1.3, rough: 0.5, ticks: 0.6 }), (b, h) => throwing(b, h, 'star', ['#ff7ab0', '#ffe1ec', '#ffc24a'], 9, 0.1, 1.8, 3, 3.4)), {
    // the time to speak runs out: a dial round the hole, its hand goes round once
    tint: POP, act: pit(rise, (b, c, w) => { const g = -Math.PI / 2 + TAU * clamp(c.since / 62), { kit } = b; kit.ring(p.set(c.x, 0.03, 0), 1.24, c.c.main, w * 0.8, FLOOR, 1.6, 0.1, 0.7); kit.open('streak', c.c.hot, 0.2); for (let k = 0; k <= 5; k++) { const r = 0.82 + 0.4 * (k / 5); kit.point(c.x + Math.cos(g) * r, 0.05, Math.sin(g) * r, 0.05 * (1.2 - k / 5), w * 1.2); } kit.close(); }),
  }),

  // --- Lauterbach: water, salt, paper
  studien: {
    tint: AQUA, life: 0.65, shake: 0.35,
    cast(b, c) { const w = swell(c, 0, 0.5); charge(b, c, c.a.hand, w, 0.9); swoosh(b, c, 0.08, 0.9); },
    flight(b, f) { const s = spot(f); target(b, { ...f, k: 0 }, 0.5); tail(b, f, 0.14, 0.36); b.confetti(s, b.rate(22 * f.k), 'paper', PAPERS, { speed: 0.8, size: 0.15, life: 1.2, gravity: 1.6, up: 0.3, drag: 1.6 }); b.orbit(s, 14, 0.4, 0.6, f.c, f.k, 6); b.kit.glow(s, 0.5, f.c.main, 0.45 * f.k, 0.05); b.lamp(f.c.main, s, 4 * f.k); },
    act: rise,
    hit: both(boom({ rings: 2, rough: 0.6, floor: 2 }), (b, h) => throwing(b, h, 'paper', PAPERS, 26, 0.19, 0, 2.2, 4)),
  },
  welle: {
    tint: AQUA, life: 0.85, shake: 0.4,
    cast(b, c) { const w = swell(c, 0, 0.5); charge(b, c, c.a.hand, w); swoosh(b, c, 0.1, 0.9); b.orbit(c.a.hand, 12, 0.3, 0.4, c.c, w, 5, 1, 'bubble'); b.kit.ring(p.set(c.a.floor.x + c.a.dir * 0.4, 0.03, 0), 0.3 + 0.4 * c.p, c.c.main, w * 0.8, FLOOR, 0, 2); },
    flight(b, f) {
      // crests one behind the other, each curls over to the front
      const on = f.k * smooth(0, 0.12, f.t);
      for (let i = 0; i < 2 + b.kit.layers; i++) {
        const z = (i - 2) * 0.15, back = 0.16 * i * (i % 2 ? 1 : 0.6), high = 0.95 - 0.09 * i + 0.05 * Math.sin(b.now * 9 + i); b.kit.open(i % 3 === 2 ? 'wind' : 'streak', i % 2 ? f.c.deep : f.c.main, i * 0.19);
        for (let k = 0; k <= 9; k++) { const u = k / 9; b.kit.point(f.x + f.dir * (-0.75 - back + 0.9 * u + 0.34 * Math.sin(u * Math.PI * 0.95) * u), 0.05 + high * Math.sin(Math.min(1, u * 1.18) * Math.PI * 0.56) - 0.2 * u ** 6, z, 0.13 * Math.sin((0.08 + 0.88 * u) * Math.PI), on * (0.4 + 0.7 * u)); } b.kit.close();
      }
      p.set(f.x + f.dir * 0.25, 0.75, 0.05); b.orbit(p, 34, 0.42, 0.5, f.c, on, 5, 1.1, 'bubble'); b.sparks(p, b.rate(80 * on), f.c, { dir: f.dir, speed: 2.4, up: 2, gravity: 9, life: 0.6, size: 1.2 }); b.kit.ring(q.set(f.x - f.dir * 0.2, 0.03, 0), 0.75, f.c.main, on * 0.6, FLOOR, 0, 2.2); b.kit.glow(p, 0.7, f.c.main, 0.4 * on, 0); b.lamp(f.c.main, p, 6 * on);
    },
    hit: both(boom({ rings: 2, rough: 2, floor: 3, cloud: 0.2 }), splash),
  },
  salz: drop(both(boom({ size: 0.95, rings: 2, floor: 3, rough: 0.5 }), (b, h) => { b.spikes(h.foot, 0, 20, 0.6, 0.45, h.c.main, clamp(h.t / 0.14), smooth(0.6, 1, h.u), 30); throwing(b, h, 'shard', ['#ffffff', '#dff7fb'], 54, 0.03, 0.8, 9, 5); shatter(b, h, 0.7, 0.2, 8, '#d8e4e6'); }), { tint: SALT }, (b, f) => { if (f.down < 0) b.confetti(spot(f), b.rate(120 * f.k), 'shard', ['#ffffff', '#dff7fb'], { speed: 0.7, size: 0.024, life: 0.8, gravity: 8, up: 0.2, r: 0.25, glow: 0.8 }); }),
  labor: strike(both(boom({ rings: 2, rough: 0.8 }), (b, h) => throwing(b, h, 'bubble', ['#5de0e6', '#eafcff', '#7ff5d0'], 16, 0.1, 1.6, -0.6, 2.4)), { tint: AQUA, act: act((b, c, w) => b.orbit(c.a.hand, 24, 0.5, 0.9, c.c, w, 4, 1.2, 'bubble')) }),

  // --- Selenskyj: stage light in yellow and blue
  scheinwerfer: drop(both(boom({ size: 1.05, rings: 3, floor: 4, rough: 0.4, rays: 24 }), (b, h) => { b.kit.cone(p.set(h.foe.floor.x, 4.8, 0), 2.4, 4.8, h.c.main, (1 - h.u) * 0.9 * h.k); throwing(b, h, 'star', ['#ffe27a', '#ffffff', '#6fb0ff'], 16, 0.12, 1.8, 3, 4); throwing(b, h, 'shard', ['#e8f2ff', '#9fb4c8'], 16, 0.05, 0.7, 9, 5); shatter(b, h, 0.8, 0.5, 12); }), {
    tint: STAGE, dim: [0.2, 0.1], act: act((b, c, w) => { for (const s of [-1, 1]) b.kit.cone(p.set(c.a.floor.x + s * 0.5, 4.8, -0.2), 1.7, 4.8, s < 0 ? c.c.main : c.c.deep, w * 0.8); }),
  }, (b, f) => { b.kit.cone(p.set(f.x, 4.9, 0), 1.9, 4.9, f.c.main, f.k * smooth(0, 0.2, f.t) * (f.down < 0 ? 0.9 : 0)); b.orbit(q.set(f.x, 1.4, 0), 24, 0.6, 2.4, f.c, f.k * smooth(0, 0.2, f.t), 1.4); }),
  tanz: {
    tint: STAGE, life: 0.6, shake: 0.3, twist: 0.6,
    cast(b, c) { const { a } = c, w = smooth(0, 0.6, c.p) * (1 - smooth(0.62, 0.95, c.s)) * c.k; ribbons(b, a, w, c.c.main, c.c.deep, 10, 0.85); ribbons(b, a, w * 0.7, c.c.hot, c.c.main, 12.5, 0.62); b.kit.ring(p.set(a.floor.x, a.floor.y + 0.03, a.floor.z), 0.95, c.c.main, w * 0.7, FLOOR, 1, 0.4); b.kit.ring(p, 0.72, c.c.deep, w * 0.7, FLOOR, 1, 0.4, 0.4); b.orbit(body(a), 24, 0.9, 1.9, c.c, w, 6, 1, 'star'); b.kit.cone(p.set(a.floor.x, 4.8, 0), 1.9, 4.8, c.c.main, w * 0.35); b.lamp(c.c.main, a.chest, 5 * w); },
    hit: both(boom({ size: 0.95, rings: 2, rough: 0.5, ticks: 0.7 }), (b, h) => throwing(b, h, 'star', ['#ffe27a', '#6fb0ff', '#ffffff'], 7, 0.1, 1.8, 3, 3.2)),
  },
  mikro: {
    tint: STAGE, life: 0.75, shake: 0.4,
    cast(b, c) { const w = swell(c, 0, 0.5); charge(b, c, c.a.hand, w, 0.9); swoosh(b, c, 0.08, 0.9); },
    flight(b, f) { const s = spot(f); tail(b, f, 0.12, 0.36); for (let i = 0; i < 3; i++) { const u = (b.now * 2.6 + i / 3) % 1; b.kit.ring(s, 0.14 + 0.62 * u, i % 2 ? f.c.deep : f.c.main, f.k * (1 - u) * 0.9, b.kit.face, 0, 0.3, i * 0.2); } b.kit.glow(s, 0.4, f.c.main, 0.5 * f.k, 0.1); b.lamp(f.c.main, s, 4 * f.k); },
    hit: both(boom({ rings: 4, ticks: 0.8, rough: 0.3, rays: 16 }), (b, h) => electrify(b, h, 0.35, 0.8)),
  },
  takt: strike(both(boom({ rings: 3, ticks: 0.7, rough: 0.4 }), (b, h) => throwing(b, h, 'star', ['#ffe27a', '#6fb0ff', '#ffffff'], 12, 0.11, 1.8, 3, 3.6)), { tint: STAGE, act: rise }, (b, c, w) => ribbons(b, c.a, w * 0.7, c.c.main, c.c.deep, 9, 0.7)),

  fluegel: { tint: STAGE, life: 1.3, shake: 1, act: act((b, c, w) => ribbons(b, c.a, w * 0.8, c.c.main, c.c.deep, 7, 0.8)), hit: both(boom({ size: 1.2, rings: 4, floor: 4, rough: 0.4, ticks: 0.6, cloud: 0.35 }), (b, h) => { shatter(b, h, 1.1, 0.4, 24, '#4a4650'); throwing(b, h, 'shard', ['#0d0d10', '#f6f2e6', '#c9a24a'], 34, 0.075, 0, 8, 5); throwing(b, h, 'star', ['#ffe27a', '#6fb0ff', '#ffffff'], 16, 0.12, 1.8, 3, 4); }) },

  // --- Putin: dark red, gold trim, ice
  tisch: {
    tint: WINE, life: 0.8, shake: 0.6, punch: 0.3,
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.5); charge(b, c, a.hand, w); charge(b, c, a.off, w * 0.7, 0.8); sleeves(b, a, c.c.main, w); b.kit.ring(p.set(a.floor.x + a.dir * 0.8, 0.03, 0), 0.5 + 0.3 * c.p, c.c.main, w * 0.7, FLOOR, 1, 0.5); },
    flight(b, f) { const on = f.k; for (const z of [-0.2, 0.22]) b.sparks(p.set(f.x - f.dir * 0.75, 0.05, z), b.rate(70 * on), BEER, { dir: -f.dir, wide: 0.45, speed: 5, up: 1.4, life: 0.45 }); for (let i = 0; i < 3; i++) { b.kit.open('streak', i === 1 ? f.c.deep : f.c.main, i * 0.3); for (let k = 0; k < 6; k++) b.kit.point(f.x - f.dir * (0.6 + k * Math.min(0.3, f.t)), 0.4 + i * 0.16, 0.1, 0.07 * (1 - k / 7), on * (1 - k / 6)); b.kit.close(); } b.kit.comet(p.set(f.x + f.dir * 0.95, 0.52, 0.05), f.dir, 0, 0, 1.3, 1.1, f.c.main, on * 0.4, 0.4, 0.3); b.smoke(p.set(f.x - f.dir * 0.6, 0.06, 0), b.rate(22 * on), '#8a8078', { r: 0.2, out: 0.8, dir: -f.dir, alpha: 0.26, size: 0.8 }); b.lamp(f.c.main, p, 4 * on); },
    hit: both(boom({ rings: 2, floor: 3, cloud: 0.35 }), (b, h) => { throwing(b, h, 'shard', ['#f3f1ea', '#e2b13c', '#9a1f2a'], 22, 0.06, 0.2, 9, 5); shatter(b, h, 0.8, 0.35, 12); }),
  },
  puck: {
    tint: ICE, life: 0.95, shake: 0.4,
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.5); swoosh(b, c, 0.14, 1, 0.3); b.orbit(a.tip, 16, 0.25, 0.3, c.c, w, 5, 1, 'flake'); b.kit.glow(p.set(a.floor.x + a.dir * 0.7, 0.03, 0), 0.8 * c.p, c.c.main, w, 0, 0, FLOOR); },
    flight(b, f) {
      const s = spot(f), v = Math.max(1, Math.abs(f.vx)), n = Math.min(14, Math.floor(Math.abs(f.x - f.x0) / 0.24));
      // ice grows where it has slid along and melts again
      for (let i = 0; i < n; i++) { const x = f.x0 + f.dir * 0.24 * (i + 0.5), ago = Math.abs(f.x - x) / v, g = ease(ago / 0.12), melt = smooth(0.3, 0.6, ago); for (let j = 0; j < 2; j++) { const r = i * 2 + j; b.kit.crystal(x + jag(r, 1) * 0.08, -0.02, (j - 0.5) * 0.24 + jag(r, 2) * 0.06, 0.05 + 0.03 * pick(r, 1), (0.16 + 0.22 * pick(r, 2)) * g, 0.5, -f.dir * 1.2 + jag(r, 3), f.c.main, f.k, Math.max(melt, 1 - f.k), pick(r, 4)); } }
      tail(b, f, 0.11, 0.4); b.kit.glow(p.set(f.x - f.dir * 0.4, 0.03, 0), 0.9, f.c.main, f.k * 0.6, 0, 0, FLOOR); b.kit.glow(s, 0.35, f.c.main, 0.6 * f.k, 0.2); b.embers(s, b.rate(46 * f.k), f.c, { r: 0.15, up: 0.7, life: 0.6, sprite: 'flake', size: 1.6 }); b.lamp(f.c.main, s, 4 * f.k);
    },
    hit: both(boom({ rings: 1, floor: 3, rough: 0.7, rays: 16 }), (b, h) => freeze(b, h, 0.7, 22, 0.9)),
  },
  gurt: counter(WINE, both(boom({ size: 1.2, rings: 3, floor: 4, rough: 0.7, cloud: 0.2, rays: 24 }), (b, h) => { for (let i = 0; i < 2; i++) b.kit.helix(q.set(h.foe.chest.x, h.foe.hips.y, 0), b.now * 12 + i * 2.6, 0.8 + 0.5 * ease(h.u), 0.9, i ? h.c.deep : h.c.main, (1 - h.u) * 0.9, i * 0.3); shatter(b, h, 0.8, 0.3, 12); })),
  judo: strike(both(boom({ rings: 2, floor: 2, rough: 0.7 }), (b, h) => { if (h.fresh) b.smoke(q.set(h.x, 0.2, 0), 5, '#5a4a4c', { out: 1.8, alpha: 0.28 }); }), { tint: WINE }),

  // --- Trump: gold
  zoll: {
    tint: COIN, life: 0.75, shake: 0.6, punch: 0.4,
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.4); b.trail(c.trail, 'sweep', 0.17, c.c.main, w * 0.8, 0.14); b.trail(c.trail, 'streak', 0.05, RED.main, w, 0.17, 0.5); b.trail(c.trail, 'wind', 0.25, c.c.deep, w * 0.45, 0.16, 0.7); b.orbit(p.copy(a.tip).lerp(a.hand, 0.5), 22, 0.5, 0.5, c.c, w, 5); b.lamp(c.c.main, a.tip, 4 * w); },
    hit: both(boom({ rings: 3, ticks: 0.9, rough: 0.4, floor: 2 }), coins(18)),
  },
  abschlag: {
    tint: COIN, life: 0.85, shake: 0.6, punch: 0.5,
    cast(b, c) { const { a } = c, w = swell(c, 0, 0.4); b.trail(c.trail, 'sweep', 0.26, c.c.main, w * 1.1, 0.36); b.kit.glow(a.tip, 0.26, c.c.main, w * 0.8, 0.3, 0.1); b.orbit(a.tip, 14, 0.2, 0.3, c.c, w, 6); b.lamp(c.c.main, a.tip, 4 * w); },
    hit: both(boom({ rings: 2, floor: 2, burst: 1.4, rays: 28, rough: 0.5 }), (b, h) => { column(b, p.set(h.foe.floor.x, 0, 0), (1 - h.u) ** 1.3 * h.k, h.c, 0.5, 2.8, 9, 15); if (h.fresh) b.confetti(q.set(h.x, 0.12, 0), 26 * h.k, 'leaf', ['#3f8a2c', '#69b33e', '#2c5e1f'], { speed: 3, size: 0.055, life: 1.2, gravity: 7, up: 3.4, dir: h.dir }); coins(8)(b, h); }),
  },
  gold: drop(both(boom({ size: 1.15, cloud: 0.35, rings: 3, floor: 4, rough: 0.6, lamp: 13 }), (b, h) => { shatter(b, h, 1.05, 1.1, 24, '#8a7440'); coins(44)(b, h); }), { tint: COIN, act: act((b, c, w) => { if (c.since < 0) b.confetti(p.set(c.a.chest.x, 2.6, 0.2), b.rate(26 * w), 'coin', COINS, { speed: 0.5, size: 0.09, life: 1.6, gravity: 5, up: 0, r: 0.7, glow: 1.3 }); }) }, (b, f) => { if (f.down < 0) { b.confetti(spot(f), b.rate(70 * f.k), 'coin', COINS, { speed: 1.2, size: 0.09, life: 1.2, gravity: 7, up: 0.4, r: 0.4, glow: 1.4 }); b.orbit(at(f), 26, 0.6, 0.9, f.c, f.k, 4); } }),
  deal: strike(both(boom({ rings: 2, rough: 0.5, burst: 1.2 }), coins(12)), { tint: COIN, act: pit(rise, (b, c, w) => { const at = p.set(c.x, 0.1, 0); b.confetti(at, b.rate(26 * w), 'coin', COINS, { speed: 0.7, size: 0.08, life: 1.3, gravity: 6, up: 4.2, r: 0.5, glow: 1.3 }); b.confetti(at, b.rate(9 * w), 'paper', PAPERS, { speed: 1, size: 0.16, life: 1.8, gravity: 1.6, up: 2.4, r: 0.4, drag: 1.5 }); }) }),
} satisfies Record<string, Look>;

const WHITE = tint('#ffffff'), RED = tint('#ff2a1c'), LIGHTS = [tint('#ff2a1c'), tint('#ffc21a'), tint('#2fe06a')];
function at(f: Flight) { return q.set(f.x, f.y, 0); }
function coins(n: number): Hit { return (b, h) => throwing(b, h, 'coin', COINS, n, 0.1, 1.4, 8, 4.4); }
function lozenges(b: Brush, h: Burst) { throwing(b, h, 'raute', ['#4fb4ff', '#ffffff', '#9fd6ff'], 20, 0.11, 1.8, 2.4, 4); }
function stars(b: Brush, h: Burst) { throwing(b, h, 'star', ['#ffcf3a', '#fff6cf', '#6fb0ff'], 22, 0.13, 1.9, 2.6, 4.4); }
/** Twelve stars in a ring that turns slowly and faces the way it goes. */
function circle(b: Brush, m: Vector3, r: number, w: number, dir: 1 | -1, c: Tint) {
  if (w < 0.01) return;
  for (let i = 0; i < 12; i++) { const g = (i / 12) * TAU + b.now * 2.2, x = Math.cos(g) * r; b.fx.particles.put('star', m.x - dir * x * 0.42, m.y + Math.sin(g) * r, m.z + x * 0.85, 0.11, i % 4 ? c.main : c.hot, 2.4, w, true, 0.2 * Math.sin(b.now * 3 + i)); }
  b.kit.ring(m, r * 1.22, c.main, w * 0.5, b.kit.gate(dir, 26), 1, 0.3);
}
