import { type Color, Quaternion, Vector3 } from 'three';
import type { SpriteId } from '../Particles';
import { type Brush, clamp, ease, mix, pick, smooth, TAU, type Tint, tint } from './brush';
import { FLOOR, jag, type P3 } from './kit';
import type { Anchors, Burst, Cast, Flight } from './look';

/**
 * What lightning, fire, ice, wind, water, stone, gold and sound have in common, whoever uses them. The looks of the figures are put
 * together from these parts. Nothing here keeps a state of its own: bones, clock and colours come in with every picture.
 */
export const VOLT = tint('#3f8cff', '#cfe6ff', '#8fb8ff'), FIRE = tint('#ff6a1f', '#ffe0a0', '#ff2e12'), ICE = tint('#6fc8ff', '#f0fbff', '#3a86ff'), COIN = tint('#ffb81f', '#fff1c0', '#ff7d12');

const at = new Vector3(), p = new Vector3(), o = new Vector3(), o2 = new Vector3(), turn = new Quaternion();
/** Comes with the wind-up, stays for the blow, goes during the recovery. */
export const swell = (c: Cast, from = 0, to = 0.35): number => smooth(from, to, c.p) * (1 - smooth(0.08, 0.5, c.s)) * c.k;
export const COINS = ['#ffd45a', '#ffb52e', '#fff0b0'] as const, PAPERS = ['#f4f1e8', '#e6e2d4', '#ffffff'] as const;

// ---------------------------------------------------------------- before the blow
/** Light that is drawn together in a hand. */
export function charge(b: Brush, c: Cast, hand: P3, w: number, size = 1) {
  if (w < 0.01) return;
  const { kit } = b, v = c.c;
  b.gather(hand, 22, 0.8 * size, v, w * (1 - smooth(0.7, 1, c.p)), 1, c.who * 50); b.orbit(hand, 18, 0.2 * size, 0.3 * size, v, w, 7);
  kit.glow(hand, (0.18 + 0.16 * c.p) * size, v.main, w * (0.45 + 0.4 * c.p), 0.3 * c.p, 0.06); b.lamp(v.main, hand, w * (1 + 4 * c.p));
}
/** Light along the forearms. */
export function sleeves(b: Brush, a: Anchors, c: Color, w: number, half = 0.07) {
  for (const [from, to, seed] of [[a.elbow, a.hand, 0.1], [a.offElbow, a.off, 0.6]] as const) {
    b.kit.open('streak', c, seed);
    for (let i = 0; i < 4; i++) b.kit.point(mix(from.x, to.x, i / 3), mix(from.y, to.y, i / 3), mix(from.z, to.z, i / 3) + 0.05, half, w * (0.25 + 0.3 * i));
    b.kit.close();
  }
}
/** Bands that the striking limb pulls through the air. */
export function swoosh(b: Brush, c: Cast, half: number, alpha: number, long = 0.24, second = true) {
  const w = alpha * c.k * (1 - smooth(0.5, 0.85, c.s)); if (w < 0.01) return;
  b.trail(c.trail, 'sweep', half * 1.25, c.c.main, w, long, 0.2); if (second) b.trail(c.trail, 'wind', half * 2.1, c.c.hot, w * 0.55, long * 1.2, 0.7);
}
/** Flames that lick upwards from a point. */
export function torch(b: Brush, from: P3, w: number, c: Tint, size = 1, seed = 0) {
  if (w < 0.02) return;
  b.kit.comet(o.set(from.x, from.y + 0.34 * size, from.z), jag(Math.floor(b.now * 7), seed) * 0.2, 1, 0, 0.62 * size, 0.3 * size, c.main, w, 0, seed + 0.13); b.kit.glow(from, 0.3 * size, c.main, w * 0.6, 0, 0.05);
  b.embers(from, b.rate(16 * w), c, { r: 0.12 * size, up: 1.5, life: 0.5 }); b.lamp(c.main, from, 4 * w * size);
}
/** Air that is thrown up along a body: bands, leaves or sparks, a ring on the ground. */
export function column(b: Brush, floor: P3, w: number, c: Tint, r: number, high: number, spin: number, seed = 0) {
  if (w < 0.01) return;
  const { kit } = b; o.set(floor.x, floor.y, floor.z);
  b.coil(o, kit.layers * 3, r * 0.6, r * 1.25, high, c.main, w * 0.8, spin, 'wind', 0.07, 0.7, seed); b.coil(o, kit.layers + 1, r * 0.55, r, high, c.hot, w * 0.8, spin * 1.2, 'streak', 0.03, 0.5, seed + 60);
  o.y += high * 0.5; for (let i = 0; i < kit.layers - 1; i++) kit.helix(o, spin * b.now * (1.3 - i * 0.2) + i * 2, r * (1.05 + i * 0.16), high * 0.55, i % 2 ? c.deep : c.main, w * (0.62 - i * 0.15), i * 0.31 + seed * 0.01);
}
/** Whoever leaves a place in a hurry: bands of light between there and here. `u` 0..1 */
export function passage(b: Brush, from: P3, to: P3, tall: number, u: number, c: Tint, dark = false) {
  if (u >= 1) return;
  const a = 1 - u, d = to.x - from.x;
  for (let i = 0; i < 5 + b.kit.layers; i++) {
    const y = tall * (0.12 + 0.8 * pick(i, 1)), head = clamp(ease(u * 1.6) + 0.15 * pick(i, 2)), tail = clamp(u * 1.5 - 0.2 + 0.2 * pick(i, 3)); if (tail >= head) continue;
    b.kit.open(dark && i % 2 ? 'dark' : 'streak', i % 3 ? c.main : c.hot, pick(i, 4));
    for (let k = 0; k < 6; k++) { const x = mix(tail, head, k / 5); b.kit.point(from.x + d * x, y + 0.05 * Math.sin(x * 5 + i), (pick(i, 5) - 0.5) * 0.5, (0.03 + 0.05 * pick(i, 2)) * Math.sin((0.04 + 0.92 * k / 5) * Math.PI), a * Math.sin((k / 5) * Math.PI) ** 0.6); }
    b.kit.close();
  }
}

// ---------------------------------------------------------------- on the way
/** Where a thing in flight is now. */
export const spot = (f: Flight): Vector3 => at.set(f.x, f.y, f.z);
export function tail(b: Brush, f: Flight, half: number, long = 0.3, second = true) { b.trail(f.trail, 'streak', half, f.c.main, f.k, long, 0.3); if (second) b.trail(f.trail, 'wind', half * 1.9, f.c.hot, f.k * 0.5, long * 1.3, 0.6); }
/** Rings that stand across the way and spread: sound that one can see. None of them is behind `from`, where they come from. */
export function waves(b: Brush, x: number, y: number, dir: 1 | -1, n: number, r: number, gap: number, c: Tint, alpha: number, travel = 6, from = x - dir * 99) {
  const face = b.kit.gate(dir, 34, turn), shift = (b.now * travel) % gap;
  for (let i = 0; i < n; i++) { const d = i * gap + gap - shift, u = clamp(d / (n * gap)), born = smooth(-0.1, 0.35, (x - dir * d - from) * dir); if (born > 0) b.kit.oval(p.set(x - dir * d, y, 0.05), r * (0.4 + 0.28 * u), r * (1.12 - 0.35 * u), i % 2 ? c.deep : c.main, alpha * born * Math.sin(Math.min(1, u * 1.5 + 0.12) * Math.PI * 0.9), face, 0.35, i * 0.21); }
}
/** Where something from above will come down: a ring that closes in on the ground, light above it. */
export function target(b: Brush, f: Flight, r: number) {
  const u = clamp(1 - f.y / 4.4), a = f.k * (f.down < 0 ? smooth(0, 0.12, f.t) : 0); if (a < 0.02) return;
  b.kit.ring(p.set(f.x, 0.03, 0), r * (1.7 - 0.7 * u), f.c.main, a * (0.4 + 0.5 * u), FLOOR, 1, 0.4); b.kit.glow(p, r * 1.5, f.c.main, a * 0.5 * u, 0, 0, FLOOR);
  for (let i = 0; i < 7; i++) { const x = f.x + (pick(i, 1) - 0.5) * r * 1.7, y = f.y + 0.3 + pick(i, 2) * 0.5, l = Math.min(1.9, f.t * 7) * (0.5 + 0.5 * pick(i, 3)); b.kit.open(i % 2 ? 'streak' : 'wind', i % 3 ? f.c.main : f.c.hot, pick(i, 4)); for (let k = 0; k < 4; k++) b.kit.point(x, y + (l * k) / 3, (pick(i, 5) - 0.5) * r, 0.05 * Math.sin((0.15 + 0.7 * k / 3) * Math.PI), a * (1 - k / 3.4)); b.kit.close(); }
}

// ---------------------------------------------------------------- contact
export interface Blast {
  /** size of everything, rings in the air and on the ground, how ragged and how ticked they are */
  size?: number; rings?: number; floor?: number; rough?: number; ticks?: number;
  /** radius of the explosion, 0 = thin spikes, 1 = cloud of flames, seconds it lasts */
  burst?: number; cloud?: number; flash?: number;
  rays?: number; wide?: number; sparks?: number; lamp?: number;
  /** height at which it is centred instead of the place of the blow */
  y?: number;
}
/** Shock wave, flash, rays and sparks. Returns the middle of it. */
export function blast(b: Brush, h: Burst, i: Blast = {}): Vector3 {
  const { kit } = b, v = h.c, s = h.k * (i.size ?? 1), a = (1 - h.u) ** 1.4, m = at.set(h.x, i.y ?? h.y, 0.14), rough = i.rough ?? 1;
  for (let k = 0, n = Math.min(kit.layers, i.rings ?? 2); k < n; k++) kit.ring(m, s * (0.2 + (1 + k * 0.36) * ease(h.u - k * 0.08)), k % 2 ? v.deep : v.main, a * (1 - k * 0.24), kit.face, i.ticks ?? 0, rough, h.seed + k * 0.3);
  for (let k = 0, n = Math.min(kit.layers, i.floor ?? 1); k < n; k++) kit.ring(p.set(h.x, 0.035 + k * 0.012, 0), s * (0.35 + (1.6 + k * 0.5) * ease(h.u - k * 0.06)), k % 2 ? v.deep : v.main, a * (0.9 - k * 0.2), FLOOR, 0, rough * 1.2, h.seed + k * 0.23);
  kit.burst(m, s * (i.burst ?? 1.1), v.main, 0.9, h.t / (i.flash ?? 0.36), i.cloud ?? 0.12, h.seed); kit.glow(m, s * (0.42 + 0.35 * h.u), v.main, a * a * 0.7, 0.32 * clamp(1 - h.real / 0.07));
  b.rays(m, i.rays ?? 14, 1.7 * s, v, h.t / 0.42, 0.02, Math.floor(h.seed * 90), h.dir, i.wide ?? 1.6); b.lamp(v.main, m, (i.lamp ?? 11) * s * (1 - h.u) ** 3);
  if (h.fresh) b.sparks(m, (i.sparks ?? 24) * s, v, { dir: h.dir, wide: 2, speed: 6.5 * s, life: 0.6 });
  return m;
}
/** Current that runs over whoever was hit. */
export function electrify(b: Brush, h: Burst, long = 0.55, power = 1) {
  const a = (1 - smooth(long * 0.5, long, h.t)) * power; if (a <= 0) return;
  b.arcs(h.foe.all, 2 + b.kit.layers, h.c.main, a, 0.038, h.seed * 40);
  if (h.t < long * 0.5) b.crown(o2.set(h.x, h.y, 0.12), 2 + b.kit.layers, 0.95 * h.k, h.c.main, (1 - h.t / (long * 0.5)) * power, 0.05, h.seed * 30);
}
/** Flames that go on burning on whoever was hit, and smoke. Nobody is harmed: it goes out by itself. */
export function burn(b: Brush, h: Burst, long = 0.6) {
  const a = (1 - smooth(long * 0.4, long, h.t)) * Math.min(1, h.k); if (a <= 0) return;
  for (const [i, j] of [h.foe.chest, h.foe.off, h.foe.hips].entries()) if (i < b.kit.layers) b.kit.comet(o.set(j.x, j.y + 0.34, j.z + 0.08), jag(Math.floor(b.now * 6), i) * 0.3 - h.dir * 0.25, 1, 0, 0.72 - i * 0.12, 0.36, h.c.main, a * 0.8, 0, i * 0.31 + h.seed);
  b.embers(h.foe.chest, b.rate(46 * a), h.c, { r: 0.32, up: 1.8, life: 0.7 });
  if (h.fresh) b.smoke(o.set(h.x, h.y, 0), 6 * h.k, '#4a3b36', { r: 0.3, out: 1.2, up: 1.5, alpha: 0.32, size: 1.1, life: 1.1 });
}
/** Ice that shoots up round the feet, snow and cold breath. */
export function freeze(b: Brush, h: Burst, high = 0.85, n = 24, long = 1) {
  const u = clamp(h.t / 0.16), melt = smooth(long * 0.6, long, h.t);
  b.spikes(h.foot, 0, n, 0.7 * h.k, high * h.k, h.c.main, u, melt, Math.floor(h.seed * 60), h.dir * 0.4); b.kit.glow(p.set(h.foot, 0.03, 0), 1.5 * h.k, h.c.main, (1 - melt) * 0.6, 0, 0, FLOOR);
  if (h.fresh) { b.confetti(o.set(h.x, h.y, 0), 24 * h.k, 'flake', ['#ffffff', '#cfeaff', '#9fd8ff'], { speed: 3.4, size: 0.1, life: 1.6, gravity: 1.1, up: 1.4, glow: 1.6, drag: 1.7, bounce: 0 }); b.smoke(p, 7 * h.k, '#cfe6f5', { r: 0.5, out: 2.2, up: 0.3, alpha: 0.22, size: 1.1, life: 1 }); }
}
/** Broken ground with stones and dust. */
export function shatter(b: Brush, h: Burst, size = 1, heat = 0.4, stones = 26, color = '#6b655e') {
  const s = h.k * size, x = h.foe.floor.x * 0.4 + h.x * 0.6;
  b.kit.crack(x, 0.05, 1.25 * s, h.c.main, 1, h.u, heat, h.seed); b.debris(p.set(x, 0.03, 0), stones, 3.6 * Math.sqrt(s), 0.09 * s, h.c.main, heat, h.t, smooth(0.7, 1, h.u), h.seed * 100, h.dir * 0.5);
  if (h.fresh) b.smoke(p, 9 * s, color, { r: 0.6, out: 2.8, up: 0.8, size: 1.2, alpha: 0.32, life: 1.1 });
}
/** Water: drops that fall, foam, a flat wave. */
export function splash(b: Brush, h: Burst, foam = '#eafcff') {
  if (h.fresh) { b.sparks(o.set(h.x, h.y, 0.05), 46 * h.k, h.c, { speed: 5.4, up: 3, gravity: 11, life: 0.9, size: 1.5, bounce: 0.1 }); b.confetti(o, 22 * h.k, 'bubble', [foam, h.c.css], { speed: 2.6, size: 0.12, life: 0.9, gravity: 5, up: 2.8, glow: 1.4 }); b.smoke(o, 5 * h.k, '#cfe9ee', { r: 0.4, out: 1.6, alpha: 0.2 }); }
}
/** Things that fly off a contact. */
export function throwing(b: Brush, h: Burst, sprite: SpriteId, colors: readonly string[], n: number, size: number, glow = 0, gravity = 5, speed = 3.6) {
  if (h.fresh) b.confetti(o.set(h.x, h.y, 0), n * h.k, sprite, colors, { speed, size, life: 1.5, gravity, up: 2.8, glow, dir: h.dir * 0.5 });
}
/** Energy that is taken from the opponent and drawn into the chest of whoever has hit. */
export function drain(b: Brush, h: Burst, to: Anchors, n = 34) {
  const u = h.u; if (u >= 1) return;
  for (let i = 0, k = b.kit.count(n); i < k; i++) {
    const s = clamp((u * 1.35 - pick(i, 1) * 0.35) / 0.9); if (s <= 0 || s >= 1) continue;
    const e = s * s * (3 - 2 * s), w = Math.sin(s * Math.PI), a = pick(i, 0);
    b.fx.particles.put('spark', mix(h.foe.chest.x, to.chest.x, e) + Math.cos(a) * 0.12 * (1 - e), mix(h.foe.chest.y + (pick(i, 2) - 0.5) * 0.9, to.chest.y, e) + w * (0.15 + 0.35 * pick(i, 3)), mix(h.foe.chest.z, to.chest.z, e) + w * (pick(i, 4) - 0.3) * 0.6, 0.035 + 0.035 * pick(i, 5), pick(i, 5) > 0.6 ? h.c.hot : h.c.main, 3, w, true, 0, 1, (to.chest.x - h.foe.chest.x) * 1.6, w * 0.4, 0);
  }
}
/** Upright bars that grow, higher from one to the next. */
export function bars(b: Brush, a: Anchors, n: number, grow: number, w: number, c: Tint) {
  for (let i = 0; i < n; i++) {
    const x = a.floor.x + (i - (n - 1) / 2) * 0.24, high = (0.35 + 1.75 * ((i + 1) / n) ** 1.3) * ease(grow * 1.6 - i * 0.09); if (high < 0.03) continue;
    b.kit.open('streak', i % 2 ? c.hot : c.main, i * 0.17);
    for (let k = 0; k < 5; k++) b.kit.point(x, a.floor.y + (high * k) / 4, a.floor.z - 0.42, 0.085, w * (0.35 + 0.65 * k / 4)); b.kit.close();
  }
  // an arrow that points upwards above them
  const top = a.floor.y + 0.5 + 1.9 * ease(grow * 1.2) + 0.12 * ((b.now * 1.4) % 1);
  for (const s of [-1, 1]) { b.kit.open('streak', c.main, 0.4); for (let k = 0; k < 4; k++) b.kit.point(a.floor.x + 0.62 + s * 0.17 * (k / 3), top - 0.2 * (k / 3), a.floor.z - 0.4, 0.045, w); b.kit.close(); }
}
/** Ribbons that a dancer pulls round the body, two colours. */
export function ribbons(b: Brush, a: Anchors, w: number, one: Color, two: Color, spin: number, r = 0.75) {
  if (w < 0.01) return;
  for (let i = 0; i < 4; i++) {
    b.kit.open('streak', i % 2 ? two : one, i * 0.23);
    for (let k = 0; k <= 14; k++) { const u = k / 14, g = b.now * spin + (i / 4) * TAU - u * 3.4 * Math.sign(spin); b.kit.point(a.hips.x + Math.cos(g) * r * (1 - 0.25 * u), a.floor.y + 0.35 + i * 0.36 + 0.16 * Math.sin(g * 2 + i), a.hips.z * 0.5 + Math.sin(g) * r * (1 - 0.25 * u), 0.07 * Math.sin((0.06 + 0.92 * u) * Math.PI), w * (1 - u * 0.8)); }
    b.kit.close();
  }
}
