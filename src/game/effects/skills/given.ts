import { Quaternion, Vector3 } from 'three';
import { type Brush, clamp, ease, mix, pick, smooth, tint } from './brush';
import { FLOOR, jag } from './kit';
import type { Burst, Cast, Flight, Look } from './look';

/**
 * The four supplied skills: Kanzlerblock, Grüner Wirbel, Schwarzfels-Schlag, Kanzler-Konter. Colours, order of events and proportions
 * follow the modules that came with the order (`political-skills-world-vfx.mjs`), bound to the skeleton and the clock of the fight.
 */
const p = new Vector3(), q = new Vector3(), turn = new Quaternion();
export const AZURE = tint('#3f9fff', '#bbf4ff', '#ffb52e'), GREEN = tint('#2fe08a', '#d4ffe0', '#a7ff6c'), LAVA = tint('#ff5b29', '#ffd07a', '#943b31'), GOLD = tint('#ffb52e', '#fff3cb', '#ff8a1c');

// ---------------------------------------------------------------- Kanzlerblock
/** Where the shield stands: in front of the hands, turned a little towards the camera. */
function shieldAt(b: Brush, c: Cast, open: number): Quaternion {
  const { a } = c, y = clamp((a.hand.y + a.off.y + a.chest.y) / 3, 0.8, 1.6);
  // once it has met the opponent it stays between the two
  const x = a.chest.x + a.dir * (0.4 + 0.12 * open), most = c.foe.chest.x - a.dir * 0.16;
  p.set(c.met >= 0 && (x - most) * a.dir > 0 ? most : x, mix(y, a.floor.y + a.tall * 0.58, 0.6), a.chest.z * 0.4 + 0.14);
  return b.kit.gate(a.dir, 38, turn);
}
export const block: Look = {
  tint: AZURE, life: 0.7, shake: 0.4,
  cast(b, c) {
    const { a, k } = c, { kit } = b, v = c.c, run = k * (1 - smooth(0.35, 0.75, c.s)) * (c.met < 0 ? 1 : 1 - smooth(0, 0.25, c.met)), up = smooth(0, 0.35, c.p) * run;
    // energy gathers at hands and forearms
    b.orbit(a.hand, 24, 0.2, 0.34, v, up, 7); b.orbit(a.off, 18, 0.17, 0.28, v, up, -7, 1, 'dot', 60);
    kit.glow(a.hand, 0.2, v.main, up * 0.55, 0.1, 0.05); kit.glow(a.off, 0.17, v.main, up * 0.4, 0.08, 0.05);
    for (const [from, to, seed] of [[a.elbow, a.hand, 0.1], [a.offElbow, a.off, 0.6]] as const) { kit.open('streak', v.main, seed); for (let i = 0; i < 4; i++) kit.point(mix(from.x, to.x, i / 3), mix(from.y, to.y, i / 3), mix(from.z, to.z, i / 3) + 0.05, 0.07, up * (0.25 + 0.3 * i)); kit.close(); }
    // the shield goes with the body; after the contact it falls to pieces
    const open = ease(c.p * 1.5), gone = clamp((c.met < 0 ? smooth(0.3, 1, c.s) : smooth(0.05, 0.32, c.met)) + (1 - k) * 0.9), face = shieldAt(b, c, open), swell = c.met < 0 ? 0 : ease(c.met * 3);
    const w = 0.22 + 0.36 * open + 0.06 * swell, h = 0.3 + 0.48 * open + 0.08 * swell;
    kit.shield(p, face, w, h, v.main, smooth(0.05, 0.4, c.p) * Math.max(k, 0.4), gone, c.blow);
    kit.ring(p, 0.4 + 0.4 * c.p, v.main, smooth(0.35, 0.8, c.p) * run * 0.4, face, 1, 0.2);
    if (gone > 0.04 && gone < 0.9) shed(b, face, w, h, 170, v);
    b.lamp(v.main, p, (1 + 3 * open) * run);
  },
  hit(b, h) {
    const { kit } = b, v = h.c, s = h.k, a = (1 - h.u) ** 1.4, face = kit.gate(h.dir, 38, turn);
    // the pressure wave starts where the shield and the opponent meet, not at the fists behind it
    if (h.fresh) h.x = mix(h.x, h.foe.chest.x - h.dir * 0.2, 0.75);
    q.set(h.x, h.y, 0.14);
    for (let i = 0; i < kit.layers; i++) kit.ring(q, s * (0.25 + (0.95 + i * 0.3) * ease(h.u - i * 0.07)), i % 2 ? v.deep : v.main, a * (1 - i * 0.22), i % 2 ? kit.face : face, 0.8, 0.5, i * 0.3);
    kit.glow(q, s * (0.36 + 0.3 * h.u), v.main, a * 0.8, 0.5 * clamp(1 - h.real / 0.07)); kit.burst(q, 0.95 * s, v.main, 0.8, h.t / 0.3, 0.1, h.seed); b.rays(q, 16, 1.5 * s, v, h.u * 1.7, 0.02, 3, h.dir, 1.2);
    b.lamp(v.main, q, 12 * s * (1 - h.u) ** 3);
    if (h.fresh) { b.sparks(q, 34 * s, v, { dir: h.dir, speed: 7 * s, size: 1.1, life: 0.55 }); b.sparks(q, 16 * s, GOLD, { dir: h.dir, speed: 5 * s, life: 0.7 }); b.embers(q, 16, { ...v, css: v.css, cssHot: '#ffd870' }, { r: 0.4, sprite: 'dot', size: 1.3 }); }
  },
};
/** The shield breaks up: cells turn into sparks that drift off. */
function shed(b: Brush, face: Quaternion, w: number, h: number, perSecond: number, v: typeof AZURE) {
  const at = p.clone();
  for (let i = b.rate(perSecond); i > 0; i--) {
    const an = Math.random() * 6.28, r = Math.sqrt(Math.random()); q.set(Math.cos(an) * r * w, Math.sin(an) * r * h, 0.1).applyQuaternion(face).add(at);
    b.fx.particles.emit({ sprite: Math.random() < 0.4 ? 'raute' : 'dot', x: q.x, y: q.y, z: q.z, vx: (Math.random() - 0.5) * 0.9, vy: 0.3 + Math.random() * 1.1, vz: (Math.random() - 0.3) * 0.7, size: 0.03 + Math.random() * 0.045, grow: 0.3, life: 0.35 + Math.random() * 0.5, color: Math.random() < 0.35 ? '#ffc24a' : Math.random() < 0.5 ? v.cssHot : v.css, power: 3.2, gravity: -0.6, drag: 1.5, spin: 3 });
  }
}

// ---------------------------------------------------------------- Grüner Wirbel
/** The whirl itself, round a body or on its way. `lean` tilts it in the direction of flight. */
function whirl(b: Brush, at: Vector3, r: number, high: number, a: number, v: typeof GREEN, lean: number, floor: number) {
  const { kit } = b, t = b.now;
  for (let i = 0; i < kit.layers + 1; i++) kit.helix(at, -t * (11 - i * 1.4) + i * 1.7, r * (1 + i * 0.15), high * (0.98 + i * 0.05), i % 3 === 1 ? v.deep : v.main, a * (0.95 - i * 0.13), i * 0.23, lean * (1 + i * 0.2));
  b.orbit(at, 62, r * 0.98, high * 1.9, v, a, -8, 0.9);
  b.leaves(at, 24, r * 1.05, high * 1.8, v, 0.062, -6.5);
  p.set(at.x, floor + 0.035, at.z);
  kit.ring(p, r * 1.05, v.main, a * 0.5, FLOOR, 0, 1.6); kit.glow(p, r * 1.7, v.main, a * 0.5, 0, 0, FLOOR);
  b.lamp(v.main, at, 11 * a);
  for (let i = b.rate(16 * a); i > 0; i--) { const an = Math.random() * 6.28; b.fx.particles.emit({ sprite: 'wisp', additive: false, x: at.x + Math.cos(an) * r, y: floor + 0.12, z: at.z + Math.sin(an) * r, vx: -Math.sin(an) * 2.2, vy: 0.5, vz: Math.cos(an) * 2.2, size: 0.4, grow: 1.8, life: 0.5, color: '#9fc4ab', alpha: 0.22, drag: 1.5, spin: -4 }); }
}
const middle = new Vector3();
export const spiral: Look = {
  tint: GREEN, life: 0.8, shake: 0.42, bare: true, twist: 1,
  cast(b, c) {
    const { a } = c, left = smooth(0.0, 0.3, c.s), w = smooth(0, 0.3, c.p) * (1 - left) * c.k, r = 0.34 + 0.5 * ease(c.p);
    middle.set(mix(a.floor.x, a.chest.x, 0.5) + a.dir * 0.3 * left, a.floor.y + 0.94, a.chest.z * 0.5);
    if (w > 0.01) whirl(b, middle, r * (1 - 0.35 * left), 0.55 + 0.5 * ease(c.p), w, c.c, 0, a.floor.y);
    b.kit.glow(a.hand, 0.24, c.c.main, w, 0.35, 0.05); b.kit.glow(a.off, 0.2, c.c.main, w * 0.8, 0.25, 0.05); b.trail(c.trail, 'streak', 0.09, c.c.main, c.k * 0.8, 0.22);
  },
  flight(b, f) {
    // it comes from the body it was wound round and leans into its flight
    const on = ease(f.t / 0.2), grow = 0.6 + 0.16 * Math.sin(f.t * 7);
    middle.set(mix(f.a.chest.x + f.dir * 0.3, f.x, on), 0.92, 0);
    whirl(b, middle, grow, 0.86, smooth(0, 0.1, f.t) * 0.85 * f.k, f.c, -f.dir * 0.2 * on, 0);
    b.kit.glow(q.set(f.x, f.y, 0), 0.7, f.c.main, 0.4 * f.k, 0);
    // wind that it drags along
    for (let i = 0; i < 4; i++) { const u = (f.t * 2.2 + i * 0.25) % 1, y = 0.25 + pick(i, 1) * 1.4, x = middle.x - f.dir * (0.4 + u * 1.3); b.kit.open('wind', f.c.hot, i * 0.3); for (let j = 0; j < 5; j++) b.kit.point(x - f.dir * j * 0.2, y + Math.sin(j + f.t * 9 + i) * 0.05, jag(i, 4) * 0.4, 0.07, Math.sin(u * Math.PI) * (1 - j / 5) * 0.8 * f.k); b.kit.close(); }
  },
  hit(b, h) {
    const { kit } = b, v = h.c, s = h.k, a = (1 - h.u) ** 1.2; q.set(h.x, h.y, 0.1);
    kit.ring(q, s * (0.3 + 1.35 * ease(h.u)), v.main, a, kit.face, 0, 1.1); kit.ring(q, s * (0.2 + 0.95 * ease(h.u - 0.08)), v.deep, a * 0.8, kit.face, 0, 1.6, 0.4);
    for (let i = 1; i < kit.layers; i++) kit.ring(p.set(h.x, 0.03 + i * 0.012, 0), s * (0.5 + (1.5 + i * 0.4) * ease(h.u)), i % 2 ? v.deep : v.main, a * (1 - i * 0.18), FLOOR, 0, 1.4, i * 0.2);
    middle.set(h.foe.floor.x, h.foe.floor.y + 0.85, 0);
    for (let i = 0; i < 2; i++) kit.helix(middle, -b.now * 13 + i * 2.6, s * (0.62 + 0.6 * ease(h.u)), s * (0.85 - 0.25 * h.u), i ? v.deep : v.main, a * 0.9, i * 0.4);
    kit.burst(q, 1.15 * s, v.main, 0.75, h.t / 0.42, 0.25, h.seed); kit.glow(q, s * (0.5 + 0.4 * h.u), v.main, a * a * 0.6, 0.5 * clamp(1 - h.real / 0.08)); b.rays(q, 18, 1.7 * s, v, h.u * 1.5, 0.02, 9); b.lamp(v.main, q, 15 * s * (1 - h.u) ** 3);
    if (h.fresh) { b.sparks(q, 30 * s, v, { speed: 6.5 * s, life: 0.6 }); b.confetti(q, 20 * s, 'leaf', ['#42eea9', '#a7ff6c', '#2f9a55'], { speed: 4.2, size: 0.13, life: 1.5, gravity: 2.2, drag: 1.4, dir: h.dir * 0.5 }); b.smoke(p.set(h.x, 0.3, 0), 6, '#a9cdb5', { r: 0.5, out: 2, alpha: 0.2 }); }
  },
};

// ---------------------------------------------------------------- Schwarzfels-Schlag
export const rock: Look = {
  tint: LAVA, life: 1.35, shake: 0.85, punch: 0.8, dim: [0.22, 0.2],
  act(b, c) {
    const { a, foe } = c, { kit } = b, v = c.c, w = smooth(0.05, 0.35, c.p) * (1 - smooth(0, 12, c.since));
    if (w > 0.01) {
      b.collect(a.hand, 0, 54, 0.62, v.main, 2.8 * w, c.p * (1 - smooth(0, 8, c.since)), 7); b.orbit(a.hand, 44, 0.5, 0.8, v, w, 7, 1.2); kit.glow(a.hand, 0.4 + 0.2 * c.p, v.main, w * 0.8, 0.2 * c.p, 0);
      kit.crack(a.floor.x, 0, 1.3, v.main, w, 0.1 + 0.25 * c.p, 1.6 * c.p, 0.31); b.embers(p.set(a.floor.x, 0.1, 0), b.rate(60 * w), v, { r: 0.9, up: 1.8, life: 1 }); b.lamp(v.main, a.hand, w * (3 + 12 * c.p));
      for (let i = 0; i < kit.layers - 1; i++) kit.ring(p.set(a.floor.x, 0.03 + i * 0.012, 0), 0.6 + i * 0.3 + 0.4 * c.p, i % 2 ? v.hot : v.main, w * (0.7 - i * 0.15), FLOOR, 0, 1.8, i * 0.2);
    }
    // the comet tail of the flying fist
    const swing = smooth(-12, -4, c.since) * (1 - smooth(3, 12, c.since)); if (swing > 0) { b.trail(c.trail, 'dark', 0.2, v.main, swing, 0.3); kit.comet(p.set(a.hand.x + c.dir * 0.1, a.hand.y, a.hand.z - 0.12), c.dir, 0, 0, 1.15, 0.46, v.main, swing * 0.9, 0.3, 0.2); }
    // slapstick: when everything is over, one more pebble comes down
    const t = (c.since - 100) / 60; if (t > 0 && t < 1.6) { const s = Math.max(0, t - 0.28), h = foe.head, x = s * 0.9, y = s > 0 ? Math.max(-h.y + 0.06, 1.7 * s - 4.9 * s * s) : 3.2 * (1 - (t / 0.28) ** 2); kit.rock(p.set(h.x + c.dir * x, h.y + 0.14 + y, h.z + 0.1 * x), 0.1 * (1 - smooth(1.2, 1.6, t)), t * 9, v.main, 0.4, 3); }
  },
  cast(b, c) {
    const { a, k } = c, { kit } = b, v = c.c, w = smooth(0, 0.3, c.p) * (1 - smooth(0.05, 0.4, c.s)) * k;
    if (c.met < 0 || c.met < 0.05) b.collect(a.tip, a.floor.y, 30, 0.42, v.main, 2.6 * w, c.p * (1 - smooth(0.1, 0.35, c.s)), 7);
    b.orbit(a.tip, 30, 0.36, 0.6, v, w * 0.9, 6); kit.glow(a.tip, 0.44 + 0.16 * c.p, v.main, w * (0.3 + 0.7 * c.p), 0.35 * c.p, 0.2);
    b.trail(c.trail, 'dark', 0.17 + 0.07 * c.p, v.main, k * smooth(0.12, 0.6, c.p) * (1 - smooth(0.1, 0.35, c.s)), 0.36); b.lamp(v.main, a.tip, w * (2 + 9 * c.p));
    if (c.p < 0.8) kit.crack(a.floor.x, 0, 0.7, v.main, w * 0.8, 0.12 + 0.2 * c.p, 1.2 * c.p, 0.31);
    b.embers(a.tip, b.rate(34 * w), v, { r: 0.3, up: 0.8, life: 0.6 });
  },
  hit(b, h) {
    const { kit } = b, v = h.c, s = h.k, a = (1 - h.u) ** 1.4, x = h.x + h.dir * 0.1; q.set(h.x, h.y, 0.12); p.set(x, 0.03, 0);
    kit.crack(x, 0.05, 1.5 * s, v.main, 1, h.u, 1.6, h.seed);
    b.debris(p, 46, 4.4 * Math.sqrt(s), 0.115 * s, v.main, 4.5, h.t, smooth(0.72, 1, h.u), h.seed * 100, h.dir);
    for (let i = 0; i < kit.layers; i++) kit.ring(p.set(x, 0.035 + i * 0.012, 0), s * (0.4 + (1.7 + i * 0.5) * ease(h.t / 0.75 - i * 0.05)), i % 2 ? v.hot : v.main, clamp(1 - h.t / 0.75) ** 1.3 * (1.1 - i * 0.2), FLOOR, 0, 1.8, i * 0.27);
    kit.burst(q, 1.35 * s, v.main, 1, h.t / 0.5, 0.75, h.seed); kit.ring(q, s * (0.4 + 1.2 * ease(h.t / 0.6)), v.main, clamp(1 - h.t / 0.5) * 0.7, kit.face, 0, 1.2);
    kit.glow(q, 0.62 * s, v.main, clamp(1 - h.t / 0.45) * 0.8, 0.8 * clamp(1 - h.real / 0.09)); b.rays(q, 22, 2 * s, v, h.t / 0.55, 0.024, 21);
    b.lamp(v.main, q, 20 * s * clamp(1 - h.t / 0.7) ** 3 + 4 * a);
    if (h.fresh) { b.sparks(q, 40 * s, v, { speed: 8 * s, life: 0.7, up: 1.6 }); b.smoke(p, 12 * s, '#565165', { r: 0.6, out: 3 * s, up: 0.9, size: 1.3, alpha: 0.34, life: 1.1 }); b.smoke(q, 5 * s, '#7a4a3c', { r: 0.3, out: 1.4, up: 1.4, alpha: 0.3 }); }
    b.embers(p.set(x, 0.1, 0), b.rate(46 * a), v, { r: 0.8 * s, up: 1.5, life: 0.9 });
  },
};

// ---------------------------------------------------------------- Kanzler-Konter
/** Gold that surrounds a whole body: rising motes, rings on the ground, light at hands and chest. */
function halo(b: Brush, c: Pick<Cast, 'a' | 'c'>, a: number, power: number) {
  const { kit } = b, v = c.c, f = c.a.floor; middle.set(mix(f.x, c.a.chest.x, 0.5), f.y + 0.95, c.a.chest.z * 0.5);
  b.orbit(middle, 70, 0.62 + 0.16 * power, 1.95, v, a * 0.9, -3.4); b.orbit(c.a.hand, 20, 0.2, 0.3, v, a, 6, 1, 'dot', 90);
  for (let i = 0; i < kit.layers - 1; i++) kit.ring(p.set(f.x, f.y + 0.03 + i * 0.012, 0), 0.52 + i * 0.27 + power * 0.24 + 0.03 * Math.sin(b.now * 8 + i), i % 2 ? v.deep : v.main, a * (0.75 - i * 0.16), FLOOR, 1, 0.5, i * 0.2);
  kit.glow(c.a.hand, 0.26 + 0.1 * power, v.main, a * (0.6 + 0.4 * power), 0.4, 0.05); kit.glow(c.a.off, 0.22, v.deep, a * 0.6, 0.2, 0.05); kit.glow(p.set(f.x, f.y + 0.02, 0), 1.25, v.main, a * 0.45, 0, 0, FLOOR);
  for (let i = 0; i < 2; i++) kit.helix(middle, b.now * (2.4 + i) + i * 3, 0.78, 1.02, i ? v.deep : v.main, a * 0.5, i * 0.5);
  b.lamp(v.main, middle, a * (1.5 + 4 * power));
}
/** Waiting for a blow and answering it, in the colours of whoever does it. */
export const parry: Pick<Look, 'cast' | 'dim'> = {
  dim: [0.3, 0.5],
  cast(b, c) {
    const { a, m, k } = c;
    if (m.counterWindow) {
      // the stance: it glows as long as it catches blows and goes out when it was in vain
      const w = smooth(m.counterWindow[0], m.counterWindow[0] + 7, c.mf) * (1 - smooth(m.counterWindow[1] - 3, m.counterWindow[1] + 8, c.mf)) * k;
      halo(b, c, w, 0.35 + 0.3 * Math.sin(c.t * 9) ** 2); b.gather(a.off, 16, 0.6, c.c, w);
      return;
    }
    const w = k * (1 - smooth(0.1, 0.6, c.s)); halo(b, c, w, c.p);
    b.trail(c.trail, 'streak', 0.13, c.c.main, k, 0.26); b.kit.glow(a.tip, 0.36 + 0.16 * c.p, c.c.main, w * c.p * 0.8, 0.5);
  },
};
export const riposte: Look = {
  ...parry, tint: GOLD, life: 1.0, shake: 1, punch: 1,
  hit(b, h) {
    const { kit } = b, v = h.c, s = h.k, a = 1 - h.u, pulse = (1 - h.u) ** 3; q.set(h.x, h.y, 0.14);
    for (let i = 0; i < kit.layers; i++) { const e = ease((h.u - i * 0.07) / (1 - i * 0.07)); if (e > 0) kit.ring(p.set(h.x, 0.035 + i * 0.014, 0), s * (0.4 + e * (2.7 - i * 0.3)), i % 2 ? v.deep : v.main, a * (1.25 - i * 0.2), FLOOR, 0.6, 1, i * 0.21); }
    kit.ring(q, s * (0.35 + 1.0 * ease(h.u)), v.main, a, kit.face, 0.5, 0.6); kit.ring(q, s * (0.4 + 1.5 * ease(h.u)), v.main, a * 0.6, kit.face, 1, 0.6, 0.5); kit.ring(q, s * (0.2 + 1.9 * ease(h.u * 0.8)), v.main, a * 0.5, kit.gate(h.dir, 30, turn), 0, 0.8, 0.8);
    kit.burst(q, 1.75 * s, v.main, 0.9, h.t / 0.55, 0.12, h.seed); kit.glow(q, s * (0.6 + 0.7 * h.u), v.main, pulse * 0.8, 0.8 * clamp(1 - h.real / 0.1)); kit.glow(p.set(h.x, 0.05, 0), 2.5 * s, v.main, a * 0.5, 0, 0, FLOOR);
    b.rays(q, 34, 2.7 * s, v, h.t / 0.6, 0.026, 55); b.lamp(v.main, q, 26 * s * pulse + 4 * a);
    if (h.fresh) { b.sparks(q, 60 * s, v, { speed: 9.5 * s, life: 0.8, size: 1.15 }); b.embers(q, 34 * s, v, { r: 0.6, out: 2.4, up: 1.6, life: 1.2 }); b.smoke(p.set(h.x, 0.2, 0), 8 * s, '#8a6a3a', { r: 0.6, out: 3, alpha: 0.22, size: 1.2 }); }
    if (h.t < 0.75) b.embers(h.foe.chest, b.rate(40 * a), v, { r: 0.35, up: 1.1, life: 0.6 });
  },
};
export { halo };
export type { Burst, Flight };
