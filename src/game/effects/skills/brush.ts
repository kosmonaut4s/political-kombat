import { Color, Vector3 } from 'three';
import type { Fx } from '../Fx';
import type { SpriteId } from '../Particles';
import { jag, type Kit, type P3 } from './kit';
import { rng } from './noise';

export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (v: number): number => 1 - (1 - clamp(v)) ** 3;
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Colours of an effect: body of the light, its hottest part, its shadow. */
export interface Tint { main: Color; hot: Color; deep: Color; css: string; cssHot: string }
export function tint(main: string, hot = '#ffffff', deep = main): Tint { return { main: new Color(main), hot: new Color(hot), deep: new Color(deep), css: main, cssHot: hot }; }

/** Fixed scatter: angle and five numbers from 0 to 1 per part, so that a part is the same one in every picture. */
const SCATTER = 420, scatter = (() => { const r = rng(4711), a = new Float32Array(SCATTER * 6); for (let i = 0; i < SCATTER; i++) { a[i * 6] = r() * TAU; for (let k = 1; k < 6; k++) a[i * 6 + k] = r(); } return a; })();
/** Random number `k` of thing number `i`. The numbers often come out of a seed and are not whole ones. */
export const pick = (i: number, k: number): number => scatter[(Math.floor(i) % SCATTER) * 6 + k];

/** Places a point has been at, newest first. */
export class Track {
  private p = new Float32Array(16 * 4);
  n = 0;
  push(x: number, y: number, z: number, now: number) {
    const { p } = this;
    // the newest place is moved along until it is worth one of its own: on fast displays, and when a hand only trembles after a blow
    if (this.n < 2 || (now - p[7] > 0.012 && Math.hypot(p[4] - x, p[5] - y, p[6] - z) > 0.03)) { p.copyWithin(4, 0, 60); this.n = Math.min(16, this.n + 1); }
    p[0] = x; p[1] = y; p[2] = z; p[3] = now;
  }
  at(i: number, k: number): number { return this.p[clamp(i, 0, this.n - 1) * 4 + k]; }
  clear() { this.n = 0; }
}

const a0 = new Vector3(), a1 = new Vector3();
/** length of a trail up to each of its places, and how wide it may be there */
const way = new Float32Array(16), wide = new Float32Array(16);

/** Strokes the looks are painted with. Those that take an `alpha` are drawn for one picture, those that take a number `n` throw particles that live on by themselves. */
export class Brush {
  readonly kit: Kit;
  readonly fx: Fx;
  dt = 0;
  /** softer flashes on request */
  soft = 1;
  constructor(kit: Kit, fx: Fx) { this.kit = kit; this.fx = fx; }
  get now(): number { return this.kit.now; }

  /** How many of `perSecond` things fall into this picture. */
  rate(perSecond: number): number { return Math.floor(perSecond * this.kit.density * this.dt + Math.random()); }

  // ---------------------------------------------------------------- drawn for one picture
  /** Motes that circle round a point. */
  orbit(at: P3, n: number, r: number, h: number, c: Tint, alpha: number, spin = 3.5, size = 1, sprite: SpriteId = 'dot', seed = 0) {
    const p = this.fx.particles, t = this.now;
    for (let i = 0, k = this.kit.count(n); i < k; i++) {
      const j = i + seed, a = pick(j, 0) + t * spin * (0.7 + 0.6 * pick(j, 1)), q = r * (0.35 + 0.65 * pick(j, 2)), y = ((pick(j, 3) + t * 0.22 * (pick(j, 4) + 0.3)) % 1) - 0.5, hot = pick(j, 5) > 0.62;
      const s = sprite === 'dot' ? (0.015 + 0.03 * pick(j, 4)) * size : (0.07 + 0.07 * pick(j, 4)) * size, v = q * spin * 0.045;
      // fast motes are drawn as short strokes along their way
      p.put(sprite, at.x + Math.cos(a) * q, at.y + y * h, at.z + Math.sin(a) * q, s, hot ? c.hot : c.main, hot ? 3.4 : 2.6, alpha * (0.3 + 0.7 * pick(j, 1)) * Math.min(1, (0.5 - Math.abs(y)) * 6), true, a, 1, sprite === 'dot' ? -Math.sin(a) * v * 9 : 0, 0, sprite === 'dot' ? Math.cos(a) * v * 9 : 0);
    }
  }
  /** Motes that are drawn in towards a point while `p` runs from 0 to 1. */
  gather(at: P3, n: number, r: number, c: Tint, alpha: number, size = 1, seed = 40) {
    const f = this.fx.particles, t = this.now;
    for (let i = 0, k = this.kit.count(n); i < k; i++) {
      const j = i + seed, u = (t * (1.5 + pick(j, 1)) + pick(j, 2)) % 1, a = pick(j, 0) + u * 1.4, b = (pick(j, 3) - 0.5) * 2.6, q = r * (1 - u) ** 1.4, x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b);
      f.put('spark', at.x + x * q, Math.max(0.03, at.y + y * q), at.z + z * q, (0.03 + 0.03 * pick(j, 4)) * size, pick(j, 5) > 0.6 ? c.hot : c.main, 3, alpha * Math.sin(u * Math.PI), true, 0, 1, x * q * 1.4 + 0.02, y * q * 1.4, z * q * 1.4);
    }
  }
  /** Small lightning that crawls over a body: between points of it, bulging away from the middle. */
  arcs(points: readonly Vector3[], n: number, c: Color, alpha: number, half = 0.035, seed = 0) {
    const s = Math.floor(this.now * 13 + seed * 3.1), k = this.kit;
    for (let i = 0; i < n; i++) {
      const g = s * 7.13 + i * 3.7 + seed, a = points[Math.floor((jag(g, 1) * 0.5 + 0.5) * points.length) % points.length], b = points[Math.floor((jag(g, 2) * 0.5 + 0.5) * points.length) % points.length];
      if (jag(g, 3) < -0.35) continue;
      const r = 0.09 + 0.05 * jag(g, 4), an = jag(g, 5) * Math.PI;
      a0.set(a.x + Math.cos(an) * r, a.y + jag(g, 6) * 0.1, a.z + Math.sin(an) * r + 0.08); a1.set(b.x + Math.cos(an + 0.8) * r, b.y + jag(g, 7) * 0.1, b.z + Math.sin(an + 0.8) * r + 0.08);
      if (a === b) a1.y += 0.3 * jag(g, 8);
      k.bolt(a0, a1, half, c, alpha, i + seed, 1.2, 1);
    }
  }
  /** Lightning that shoots out of a point to all sides. */
  crown(at: P3, n: number, r: number, c: Color, alpha: number, half = 0.05, seed = 0, dir = 0) {
    for (let i = 0; i < n; i++) {
      const g = i * 5.3 + seed, a = dir ? (dir > 0 ? 0 : Math.PI) + jag(g, 1) * 1.7 : (i / n) * TAU + jag(g, 1) * 0.5, l = r * (0.65 + 0.35 * jag(g, 2));
      a0.set(at.x + Math.cos(a) * l, Math.max(0.03, at.y + Math.sin(a) * l), at.z + jag(g, 3) * 0.35);
      this.kit.bolt(at, a0, half, c, alpha * (0.7 + 0.3 * jag(g, 4)), i + seed, 1.1, 2);
    }
  }
  /** Straight streaks that fly away from a point; `u` 0..1 is how far they have come. */
  rays(at: P3, n: number, r: number, c: Tint, u: number, half = 0.018, seed = 0, dir = 0, wide = 1.3) {
    if (u >= 1) return;
    const k = this.kit, e = 1 - (1 - u) ** 2.4;
    for (let i = 0, m = k.count(n); i < m; i++) {
      const j = i * 3 + seed, a = dir ? (dir > 0 ? 0 : Math.PI) + (pick(j, 1) - 0.5) * 2 * wide : pick(j, 0), b = (pick(j, 2) - 0.5) * 0.9, l = r * (0.35 + 0.65 * pick(j, 3)), far = l * e, near = Math.max(0, far - l * (0.5 - 0.42 * u)), cx = Math.cos(a) * Math.cos(b), cy = Math.sin(a) * Math.cos(b), cz = Math.sin(b);
      const hot = pick(j, 4) > 0.7, w = half * (hot ? 0.75 : 0.45 + 0.4 * pick(j, 5)); k.open('streak', hot ? c.hot : c.main, pick(j, 5));
      // a needle: sharp at both ends, its bright part near the front
      for (let q = 0; q < 5; q++) { const e2 = q / 4, d = mix(near, far, e2); k.point(at.x + cx * d, Math.max(0.02, at.y + cy * d - 0.5 * u * u * d), at.z + cz * d, w * Math.sin(Math.PI * Math.min(1, 0.04 + 0.96 * e2 ** 1.5)) ** 0.7, (1 - u) ** 1.5 * (0.5 + e2)); }
      k.close();
    }
  }
  /** Band along the way a point has come. */
  trail(t: Track, kind: 'dark' | 'streak' | 'wind' | 'sweep', half: number, c: Color, alpha: number, long = 0.3, seed = 0) {
    if (t.n < 3) return;
    const k = this.kit, CUT = 3;
    // where the limb stands still nothing is drawn: a trail comes from the way, not from the time
    way[0] = 0;
    for (let i = 1; i < t.n; i++) way[i] = way[i - 1] + (k.clock - t.at(i, 3) < long ? Math.hypot(t.at(i, 0) - t.at(i - 1, 0), t.at(i, 1) - t.at(i - 1, 1), t.at(i, 2) - t.at(i - 1, 2)) : 0);
    alpha *= smooth(0.06, 0.32, way[t.n - 1]);
    if (alpha < 0.01) return;
    // a band that is wider than the way it follows folds up like crumpled foil: it gets narrow where the limb is slow or turns back
    for (let i = 0; i < t.n; i++) { const a = Math.max(0, i - 2), b = Math.min(t.n - 1, i + 2), span = Math.hypot(t.at(a, 0) - t.at(b, 0), t.at(a, 1) - t.at(b, 1), t.at(a, 2) - t.at(b, 2)); wide[i] = smooth(0.4, 0.85, span / Math.max(0.001, way[b] - way[a])) * clamp(span / (1.4 * half)); }
    k.open(kind, c, seed);
    for (let q = 0, m = (t.n - 1) * CUT; q <= m; q++) {
      const i = Math.min(t.n - 2, Math.floor(q / CUT)), f = q / CUT - i, u = clamp((this.kit.clock - mix(t.at(i, 3), t.at(i + 1, 3), f)) / long); if (u >= 1 && q > 2) break;
      // a curve through the places, not a line from one to the next
      const at = (o: number) => { const a = t.at(i - 1, o), b = t.at(i, o), d = t.at(i + 1, o), e = t.at(i + 2, o); return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))); };
      const w = mix(wide[i], wide[i + 1], f); k.point(at(0), at(1), at(2), half * (0.5 + 0.5 * Math.min(1, q / 4)) * (1 - u * 0.6) * w, alpha * (1 - u) * w * smooth(-0.02, 0.14, mix(way[i], way[i + 1], f)));
    }
    k.close();
  }
  /** Bands of wind or light that wind round a vertical axis. `high` is where they end, `turns` how often they go round. */
  coil(at: P3, n: number, r0: number, r1: number, high: number, c: Color, alpha: number, spin: number, kind: 'streak' | 'wind' = 'wind', half = 0.05, turns = 0.6, seed = 0) {
    const k = this.kit;
    for (let i = 0; i < n; i++) {
      const g = i + seed, h = (pick(g, 1) + this.now * 0.6 * (0.4 + pick(g, 2))) % 1, a = pick(g, 0) + this.now * spin * (0.8 + 0.4 * pick(g, 3)), fade = Math.sin(h * Math.PI) * alpha;
      k.open(kind, c, pick(g, 4));
      for (let q = 0, m = k.layers > 2 ? 15 : 9; q <= m; q++) { const u = q / m, y = h * high + u * 0.16 * high, r = mix(r0, r1, y / high), b = a - u * turns * TAU * Math.sign(spin); k.point(at.x + Math.cos(b) * r, at.y + y, at.z + Math.sin(b) * r, half * Math.sin((0.08 + 0.9 * u) * Math.PI), fade * (1 - u * 0.6)); }
      k.close();
    }
  }
  /** Stones that rise from the ground and gather round a point; `p` 0..1. */
  collect(at: P3, floor: number, n: number, r: number, c: Color, heat: number, p: number, seed = 0) {
    for (let i = 0, m = this.kit.count(n); i < m; i++) {
      const j = i + seed, u = ease((p * 1.7 - pick(j, 1) * 0.7) / 0.9), a = pick(j, 0) + this.now * (3 + pick(j, 2) * 4), q = r * (0.45 + 0.55 * pick(j, 3)) * (1.15 - 0.45 * p), g = pick(j, 0) * 1.7;
      if (u <= 0) continue;
      a0.set(mix(at.x + Math.cos(g) * (0.5 + pick(j, 4) * 0.7), at.x + Math.cos(a) * q, u), mix(floor + 0.03, at.y + (pick(j, 5) - 0.5) * q * 1.9, u), mix(Math.sin(g) * (0.4 + pick(j, 4) * 0.5), at.z + Math.sin(a) * q, u));
      this.kit.rock(a0, (0.028 + 0.06 * pick(j, 4) ** 2) * (0.4 + 0.6 * u), this.now * (4 + 5 * pick(j, 2)), c, heat * (0.4 + 0.6 * p), j);
    }
  }
  /** Stones thrown out of the ground: ballistic, they bounce once and stay. `t` seconds, they sink back while `gone` runs to 1. */
  debris(at: P3, n: number, power: number, size: number, c: Color, heat: number, t: number, gone: number, seed = 0, dir = 0) {
    const G = 9.5;
    for (let i = 0, m = this.kit.count(n); i < m; i++) {
      const j = i + seed, a = pick(j, 0), v = power * (0.35 + 0.65 * pick(j, 1)), vx = Math.cos(a) * v * 0.62 + dir * power * 0.35 * pick(j, 2), vz = Math.sin(a) * v * 0.42, vy = power * (0.5 + 0.85 * pick(j, 3)), y0 = at.y + 0.04, s = size * (0.3 + 0.7 * pick(j, 4) ** 2);
      const t1 = (vy + Math.sqrt(vy * vy + 2 * G * y0)) / G, v2 = (G * t1 - vy) * 0.3, t2 = (2 * v2) / G;
      let y, w = t; const slow = 0.45;
      if (t < t1) y = y0 + vy * t - 0.5 * G * t * t; else if (t < t1 + t2) { const q = t - t1; y = v2 * q - 0.5 * G * q * q; w = t1 + q * slow; } else { y = 0; w = t1 + t2 * slow; }
      a0.set(at.x + vx * w, Math.max(s * 0.55, y) - gone * s * 2.4, at.z + vz * w);
      this.kit.rock(a0, s, w * (6 + 7 * pick(j, 5)), c, heat * Math.max(0, 1 - t * 0.9), j);
    }
  }
  /** Leaves that circle. */
  leaves(at: P3, n: number, r: number, h: number, c: Tint, size: number, spin: number, seed = 0) {
    for (let i = 0, m = this.kit.count(n); i < m; i++) {
      const j = i + seed, a = pick(j, 0) + this.now * spin * (0.6 + 0.7 * pick(j, 1)), y = ((pick(j, 2) + this.now * 0.35 * (0.3 + pick(j, 3))) % 1), q = r * (0.5 + 0.35 * pick(j, 4) + 0.3 * y);
      a0.set(at.x + Math.cos(a) * q, at.y + (y - 0.5) * h, at.z + Math.sin(a) * q);
      this.kit.leaf(a0, size * (0.6 + 0.6 * pick(j, 5)) * Math.min(1, (0.5 - Math.abs(y - 0.5)) * 9), a * 1.6 + this.now * 3, pick(j, 1) > 0.5 ? c.main : c.deep, j);
    }
  }
  /** Crystals that shoot out of the ground along a line. `u` 0..1 growth, `melt` 0..1. */
  spikes(x: number, z: number, n: number, wide: number, high: number, c: Color, u: number, melt: number, seed = 0, dir = 0) {
    for (let i = 0, m = this.kit.count(n); i < m; i++) {
      // one in three is a long point, the others stand small between them
      const j = i + seed, tall = i % 3 === 0, s = pick(j, 1), a = (i * 2.4) % TAU + (pick(j, 0) / TAU - 0.5) * 0.9, d = wide * (0.12 + 0.88 * Math.sqrt(s)), g = ease((u * 1.5 - s * 0.5) / 0.9); if (g <= 0) continue;
      const px = x + Math.cos(a) * d + dir * wide * 0.3 * s, pz = z + Math.sin(a) * d * 0.6, h = high * (tall ? 0.72 + 0.45 * pick(j, 2) : 0.2 + 0.28 * pick(j, 2)) * (1 - 0.3 * s) * g, turn = Math.atan2(Math.cos(a), -Math.sin(a) * 0.6) + (pick(j, 3) - 0.5) * 0.5;
      this.kit.crystal(px, -0.04 - melt * h * 0.3, pz, (tall ? 0.05 + 0.035 * pick(j, 4) : 0.045 + 0.03 * pick(j, 4)) * (0.4 + 0.6 * g) * (0.55 + 0.6 * high), h, (0.1 + 0.62 * Math.sqrt(s)) * (0.75 + 0.5 * pick(j, 5)), turn, c, 1, melt, pick(j, 5));
    }
  }

  // ---------------------------------------------------------------- thrown, live on by themselves
  sparks(at: P3, n: number, c: Tint, o: { dir?: number; speed?: number; size?: number; life?: number; wide?: number; up?: number; gravity?: number; bounce?: number } = {}) {
    const { dir = 0, speed = 5, size = 1, life = 0.5, wide = 1.4, up = 0.8, gravity = 9, bounce = 0.35 } = o;
    this.fx.particles.burst(n, () => {
      const a = dir ? (dir > 0 ? 0 : Math.PI) + rnd(-wide, wide) : rnd(0, TAU), v = speed * rnd(0.25, 1);
      return { sprite: 'spark', x: at.x, y: at.y, z: at.z + 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v + up * speed * 0.25, vz: rnd(-0.3, 0.5) * speed, size: rnd(0.028, 0.065) * size, life: life * rnd(0.45, 1.15), color: Math.random() < 0.4 ? c.cssHot : c.css, power: 4, gravity, drag: 1.6, stretch: 0.3, bounce };
    });
  }
  embers(at: P3, n: number, c: Tint, o: { r?: number; up?: number; life?: number; size?: number; out?: number; sprite?: SpriteId } = {}) {
    const { r = 0.3, up = 1.2, life = 0.9, size = 1, out = 0.6, sprite = 'ember' } = o;
    this.fx.particles.burst(n, () => { const a = rnd(0, TAU), q = r * Math.sqrt(Math.random()); return { sprite, x: at.x + Math.cos(a) * q, y: Math.max(0.03, at.y + rnd(-r, r) * 0.8), z: at.z + Math.sin(a) * q, vx: Math.cos(a) * out * rnd(0.3, 1), vy: up * rnd(0.3, 1), vz: Math.sin(a) * out * rnd(0.3, 1), size: rnd(0.02, 0.05) * size, grow: 0.3, life: life * rnd(0.5, 1.2), color: Math.random() < 0.35 ? c.cssHot : c.css, power: 3.4, gravity: -0.4, drag: 1.3, spin: rnd(-5, 5) }; });
  }
  smoke(at: P3, n: number, color: string, o: { r?: number; up?: number; size?: number; life?: number; alpha?: number; out?: number; dir?: number } = {}) {
    const { r = 0.3, up = 0.6, size = 1, life = 0.9, alpha = 0.3, out = 1, dir = 0 } = o;
    this.fx.particles.burst(n, () => { const a = rnd(0, TAU); return { sprite: 'smoke', additive: false, x: at.x + Math.cos(a) * r * Math.random(), y: Math.max(0.08, at.y + rnd(-r, r) * 0.6), z: at.z + Math.sin(a) * r * Math.random() - 0.05, vx: Math.cos(a) * out * rnd(0.2, 1) + dir * rnd(0.3, 1.4), vy: up * rnd(0.2, 1), vz: Math.sin(a) * out * rnd(0.1, 0.6), size: rnd(0.28, 0.5) * size, grow: 2.6, life: life * rnd(0.6, 1.2), color, alpha, drag: 2.2, spin: rnd(-1.2, 1.2) }; });
  }
  /** Small things with a shape: stars, coins, leaves, paper, snow. */
  confetti(at: P3, n: number, sprite: SpriteId, colors: readonly string[], o: { speed?: number; size?: number; life?: number; gravity?: number; up?: number; dir?: number; glow?: number; r?: number; bounce?: number; drag?: number } = {}) {
    const { speed = 3, size = 0.09, life = 1.1, gravity = 5, up = 2.2, dir = 0, glow = 0, r = 0.12, bounce = 0.3, drag = 1.1 } = o;
    this.fx.particles.burst(n, (i) => { const a = rnd(0, TAU), v = speed * rnd(0.3, 1); return { sprite, additive: glow > 0, x: at.x + rnd(-r, r), y: Math.max(0.04, at.y + rnd(-r, r)), z: at.z + rnd(-r, r) + 0.1, vx: Math.cos(a) * v + dir * speed * 0.5, vy: Math.sin(a) * v * 0.6 + up * rnd(0.4, 1.1), vz: rnd(-0.35, 0.45) * speed, size: size * rnd(0.6, 1.3), life: life * rnd(0.6, 1.2), color: colors[i % colors.length], power: glow || 1, gravity, drag, spin: rnd(-9, 9), bounce }; });
  }
  /** The lamp hangs well in front of the figures, close to a white thing it would burn it out. */
  lamp(c: Color, at: P3, power: number) { this.fx.lamp(c, at.x, at.y, at.z + 1.1, power * 1.3 * this.kit.gain); }
}
