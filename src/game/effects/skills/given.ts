import { Vector3 } from 'three';
import { type Brush, mix, smooth, tint } from './brush';
import { FLOOR } from './kit';
import type { Cast, Look } from './look';

/**
 * The supplied skills. How they look comes from the effect lab (see ../world); here they are tied to attacks and finishers, together with
 * what only a real fight has: the way a fist has really taken, wind behind something that flies, light round somebody who waits for a blow.
 */
const p = new Vector3(), middle = new Vector3();
export const AZURE = tint('#3f9fff', '#bbf4ff', '#ffb52e'), GREEN = tint('#2fe08a', '#d4ffe0', '#a7ff6c'), LAVA = tint('#ff5b29', '#ffd07a', '#943b31'), GOLD = tint('#ffb52e', '#fff3cb', '#ff8a1c');

export const block: Look = { tint: AZURE, shake: 0.4, world: { id: 'kanzlerblock' } };

export const spiral: Look = {
  tint: GREEN, shake: 0.42, bare: true, twist: 1, world: { id: 'gruenerWirbel' },
  cast(b, c) { b.trail(c.trail, 'streak', 0.09, c.c.main, c.k * 0.8, 0.22); },
  // wind that it drags along
  flight(b, f) {
    for (let i = 0; i < 4; i++) { const u = (f.t * 2.2 + i * 0.25) % 1, y = 0.25 + ((i * 0.618) % 1) * 1.4, x = f.x - f.dir * (0.4 + u * 1.3); b.kit.open('wind', f.c.hot, i * 0.3); for (let j = 0; j < 5; j++) b.kit.point(x - f.dir * j * 0.2, y + Math.sin(j + f.t * 9 + i) * 0.05, ((i * 0.37) % 1 - 0.5) * 0.8, 0.07, Math.sin(u * Math.PI) * (1 - j / 5) * 0.8 * f.k); b.kit.close(); }
  },
};

export const rock: Look = {
  tint: LAVA, shake: 0.85, punch: 0.8, dim: [0.22, 0.2], world: { id: 'schwarzfelsSchlag', tip: true },
  cast(b, c) { b.trail(c.trail, 'dark', 0.17 + 0.07 * c.p, c.c.main, c.k * smooth(0.12, 0.6, c.p) * (1 - smooth(0.1, 0.35, c.s)), 0.36); },
  act(b, c) {
    const { a, foe } = c, { kit } = b, v = c.c;
    // the comet tail of the flying fist
    const swing = smooth(-12, -4, c.since) * (1 - smooth(3, 12, c.since)); if (swing > 0) { b.trail(c.trail, 'dark', 0.2, v.main, swing, 0.3); kit.comet(p.set(a.hand.x + c.dir * 0.1, a.hand.y, a.hand.z - 0.12), c.dir, 0, 0, 1.15, 0.46, v.main, swing * 0.9, 0.3, 0.2); }
    // slapstick: when everything is over, one more pebble comes down
    const t = (c.since - 100) / 60; if (t > 0 && t < 1.6) { const s = Math.max(0, t - 0.28), h = foe.head, x = s * 0.9, y = s > 0 ? Math.max(-h.y + 0.06, 1.7 * s - 4.9 * s * s) : 3.2 * (1 - (t / 0.28) ** 2); kit.rock(p.set(h.x + c.dir * x, h.y + 0.14 + y, h.z + 0.1 * x), 0.1 * (1 - smooth(1.2, 1.6, t)), t * 9, v.main, 0.4, 3); }
  },
};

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
  tint: GOLD, shake: 1, punch: 1, dim: parry.dim, world: { id: 'kanzlerKonter' },
  cast(b, c) { if (!c.m.counterWindow) { b.trail(c.trail, 'streak', 0.13, c.c.main, c.k, 0.26); b.kit.glow(c.a.tip, 0.36 + 0.16 * c.p, c.c.main, c.k * (1 - smooth(0.1, 0.6, c.s)) * c.p * 0.8, 0.5); } },
};
export { halo };
