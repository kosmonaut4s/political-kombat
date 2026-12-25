import { Vector3 } from 'three';
import { clamp, ease, type Moment, paint, type Painter, smooth, TAU, type WorldKit } from './WorldKit';

/** Kanzlerblock, Grüner Wirbel, Schwarzfels-Schlag and Kanzler-Konter as they were choreographed in the effect lab. */
const C = {
  blue: paint('#69caff'), cyan: paint('#bbf4ff'), green: paint('#42eea9'), leaf: paint('#a7ff6c'), mint: paint('#d4ffe0'), orange: paint('#ff5b29'), amber: paint('#ffd07a'), gold: paint('#ffd870'), pale: paint('#fff3cb'), rust: paint('#943b31'), smoke: paint('#565165'),
};
const tmp = new Vector3(), low = new Vector3();
const ground = (v: Vector3, h = 0.035): Vector3 => low.set(v.x, h, v.z);

const kanzlerblock: Painter = (k, m) => {
  const { hand, off, source, aim, size: s, fade, p, t } = m, yaw = Math.atan2(aim.x * 0.72, Math.abs(aim.x) * 0.55 + aim.z * 0.6);
  // half a metre in front of the chest, but never on the far side of somebody who stands close
  const ahead = Math.min(0.49, Math.abs(m.target.x - source.x) * 0.5);
  tmp.set(source.x + aim.x * ahead, clamp((hand.y + off.y) * 0.5, 0.77, 1.97), source.z + aim.z * ahead + 0.1);
  if (m.start) {
    k.orbit(m, hand, 44, 0.27, 0.38, C.blue, C.cyan, 7); k.orbit(m, off, 32, 0.22, 0.27, C.blue, C.gold, -7);
    k.aura(hand, 0.48 * s, C.blue, 0.89 * p * fade, t); k.aura(off, 0.37 * s, C.blue, 0.68 * p * fade, t);
    k.barrier(tmp, s * (0.27 + 0.46 * ease(p)), s * (0.35 + 0.62 * ease(p)), yaw, -aim.x * 0.075, C.blue, smooth(0.13, 0.64, p) * fade * (k.layers === 2 ? 0.78 : 1.04), t);
    k.ring(tmp, s * (0.42 + 0.6 * p), C.blue, smooth(0.42, 0.88, p) * fade * 0.43, t, yaw);
    k.lamp(tmp, C.blue, (0.7 + p * 6) * fade);
    return;
  }
  // whoever goes on through the blow takes the shield along: nothing stays hanging in the air behind them
  const a = fade * (1 - p), at = low.copy(m.at); if ((tmp.x - at.x) * aim.x > 0) at.x = tmp.x;
  k.barrier(at, s * (0.71 + 0.22 * p), s * (0.95 + 0.3 * p), yaw, -aim.x * 0.08, C.blue, a * 0.79, t);
  for (let i = 0; i < k.layers - 1; i++) k.ring(at, s * (0.38 + (1.23 + i * 0.32) * ease(p)), i % 2 ? C.gold : C.cyan, a * (0.89 - i * 0.21), t, yaw);
  k.burst(m, at, p, { count: 146, col: C.blue, hot: C.cyan, rad: 1.64, gravity: 1.63, sign: Math.sign(aim.x) || 1 });
  k.burst(m, at, p * 0.95, { count: 49, col: C.blue, hot: C.gold, rad: 0.93, gravity: 0.55 });
  k.aura(at, s * (0.68 + p * 0.57), C.blue, a * 0.6, t); k.lamp(at, C.cyan, (1 - p) ** 3 * 22 * fade);
};

const gruenerWirbel: Painter = (k, m) => {
  const { source, target, aim, at, size: s, fade, p, t, motion } = m;
  if (m.start) {
    const go = ease((p - 0.47) / 0.53), r = 0.27 + 0.77 * ease(p), c = tmp.copy(source).lerp(target, go).addScaledVector(aim, 0.15 * (1 - go)); c.y = Math.max(1, c.y) - 0.19;
    for (let i = 0; i < k.layers; i++) k.curl(c, s * r * (1 + i * 0.19), s * r * (1 + i * 0.06), -aim.x * 0.22 * go, i * 1.7 - t * 9 * motion, aim.x * 0.55 * go, i % 2 ? C.leaf : C.green, fade * (0.72 - i * 0.1), t);
    k.ring(ground(c), s * (0.92 + r * 0.7), C.green, fade * 0.48, t);
    k.orbit(m, c, 150, 0.77 * r, 1.95 * r, C.green, C.mint, -8);
    for (let i = 0; i < Math.min(38, 18 * k.layers) * k.density; i++) { const [a, l, j, w] = m.dice[i], turn = a + t * (3 + l * 4) * motion, rr = (0.3 + l * 0.63) * r * s; k.leaf(c.x + Math.cos(turn) * rr, c.y + (j - 0.5) * 1.95 * r * s, c.z + Math.sin(turn) * rr, (0.055 + w * 0.075) * s, turn * 1.45, C.leaf); }
    k.aura(c, s * (1.38 + r * 0.48), C.green, fade * 0.49, t); k.lamp(c, C.green, (3 + p * 12) * fade);
    return;
  }
  const a = (1 - p) * fade;
  for (let i = 0; i < k.layers; i++) k.ring(i ? ground(at, 0.036 + i * 0.012) : at, s * (0.58 + (1.48 + i * 0.39) * ease(p)), i % 2 ? C.leaf : C.green, a * (0.91 - i * 0.16), t, i ? 'ground' : 'camera');
  k.curl(at, s * (0.72 + p * 0.6), s * (1 - 0.5 * p), 0, -t * 8 * motion, 0.65, C.green, a * 0.48, t);
  k.burst(m, at, p, { count: 195, col: C.green, hot: C.mint, rad: 2.55, gravity: 1.08 });
  for (let i = 0; i < 35 * k.density; i++) { const [ang, l, j, w] = m.dice[i], d = s * (0.15 + j * 1.98) * ease(p) * motion; k.leaf(at.x + Math.cos(ang) * d, Math.max(0.07, at.y + (l * p * 2 - p * p * 1.95) * s), at.z + Math.sin(ang) * d, s * (0.052 + w * 0.07) * a, ang + t * 12 * motion, C.leaf); }
  k.aura(at, s * (0.93 + p * 0.65), C.mint, a * 0.94, t); k.lamp(at, C.green, (1 - p) ** 3 * 32 * fade);
};

const schwarzfelsSchlag: Painter = (k, m) => {
  const { hand, source, aim, at, size: s, fade, p, t, motion } = m;
  if (m.start) {
    for (let i = 0; i < 46 * k.density; i++) {
      const [a, l, j, w, q] = m.dice[i], ang = a + t * (3 + l * 4) * motion, r = s * (0.11 + l * 0.7) * (1 - 0.66 * ease(p));
      k.rock(hand.x + Math.cos(ang) * r, hand.y + (j - 0.5) * r * 1.8, hand.z + Math.sin(ang) * r, s * (0.045 + w * 0.11) * (0.48 + 0.52 * p) * fade, q * TAU + t * 6 * motion, C.orange, 0.6 + 2.2 * p);
    }
    k.orbit(m, hand, 78, 0.34, 0.69, C.rust, C.amber, 6); k.aura(hand, 0.57 * s, C.orange, (0.24 + 0.6 * p) * fade, t);
    tmp.copy(source).addScaledVector(aim, -0.46); tmp.y = hand.y - 0.25; tmp.z -= 0.09;
    k.trail(tmp, hand, (0.083 + p * 0.13) * s, 0.14 * motion, C.orange, fade * smooth(0.15, 0.72, p));
    k.lamp(hand, C.orange, fade * (2 + p * 9));
    return;
  }
  const a = (1 - p) * fade;
  for (let i = 0; i < k.layers; i++) k.ring(ground(at, 0.043 + i * 0.009), s * (0.52 + (1.76 + i * 0.58) * ease(p)), i % 2 ? C.amber : C.orange, a * (0.91 - i * 0.17), t);
  if (k.layers > 2) k.ring(at, s * (0.65 + 1.34 * ease(p)), C.orange, a * 0.47, t, 'camera');
  for (let i = 0; i < 56 * k.density; i++) {
    const [ang, l, j, w, q] = m.dice[i], r = s * (0.23 + j * 2.35) * ease(p) * motion, y = Math.max(0.14, at.y + (p * (0.58 + l * 4.3) - p * p * 4.6) * s * motion);
    k.rock(at.x + Math.cos(ang) * r, y, at.z + Math.sin(ang) * r * 0.65, s * (0.036 + w * 0.095) * Math.min(1, a * 2), ang + t * q * 15 * motion, C.orange, 3 * a);
  }
  k.burst(m, at, p, { count: 178, col: C.orange, hot: C.amber, rad: 2.19, gravity: 2.37 });
  k.burst(m, ground(at, 0.32), p, { count: 79, col: C.rust, hot: C.smoke, rad: 1.95, drag: 1.34, gravity: 0.35, dust: true });
  tmp.copy(at).addScaledVector(aim, -1.12 * fade); tmp.y -= 0.09; k.trail(tmp, at, 0.22 * s, 0.18 * motion, C.orange, a * 0.62);
  k.aura(at, s * (0.76 + p * 0.78), C.orange, a * 1.15, t); k.lamp(at, C.orange, (1 - p) ** 3 * 47 * fade); k.lamp(ground(at, 0.51), C.amber, a * 8);
};

const kanzlerKonter: Painter = (k, m) => {
  const { hand, off, source, at, size: s, fade, p, t } = m;
  if (m.start) {
    k.orbit(m, source, 157, 1.02, 2.08, C.gold, C.pale, -3.4); k.orbit(m, hand, 41, 0.34, 0.43, C.gold, C.pale, 6);
    for (let i = 0; i < k.layers - 1; i++) k.ring(ground(source, 0.04 + i * 0.012), s * (0.64 + i * 0.33 + p * 0.72), i % 2 ? C.amber : C.gold, fade * (0.35 + p * 0.28 - i * 0.1), t);
    k.aura(hand, (0.42 + p * 0.25) * s, C.gold, fade * (0.39 + p * 0.43), t); k.aura(off, 0.37 * s, C.amber, fade * 0.45 * p, t); k.lamp(source, C.gold, fade * (2 + p * 13));
    return;
  }
  const a = fade * (1 - p), pulse = (1 - p) ** 3 * fade, rr = 1.33 + ease(p) * 2.63;
  for (let i = 0; i < k.layers; i++) { const delay = i * 0.07; if (p >= delay) k.ring(ground(at, 0.043 + i * 0.016), s * (0.58 + ease((p - delay) / (1 - delay)) * (3.64 - i * 0.35)), i % 2 ? C.amber : C.gold, a * (1.19 - i * 0.19), t); }
  k.ring(at, s * (0.48 + 1.31 * ease(p)), C.pale, a * 0.88, t, 'camera');
  if (k.layers > 2) k.ring(at, s * (0.55 + 1.82 * ease(p)), C.gold, a * 0.53, t, 'camera');
  k.aura(at, s * (0.69 + 1.13 * p), C.pale, pulse * 1.28, t); k.aura(ground(at, 0.061), rr * s, C.gold, a * 0.54, t, 'ground');
  k.burst(m, at, p, { count: 320, col: C.gold, hot: C.pale, rad: 3.33, gravity: 1.65 });
  k.burst(m, at, p * 0.85, { count: 88, col: C.amber, hot: C.gold, rad: 2.84, drag: 1.36, gravity: 0.5, dust: true });
  k.lamp(at, C.gold, pulse * 71 + a * 5); k.lamp(ground(at, 0.63), C.amber, pulse * 32);
};

export const CLASSICS = { kanzlerblock, gruenerWirbel, schwarzfelsSchlag, kanzlerKonter } satisfies Record<string, Painter>;
export type { Moment, WorldKit };
