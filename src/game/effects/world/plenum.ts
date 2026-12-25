import { type Color, Euler, Quaternion, Vector3 } from 'three';
import { clamp, ease, mix, type Moment, paint, type Painter, TAU, type WorldKit } from './WorldKit';

/** The parliament set of the effect lab: board, seats, coins, pillars, ballot box and Basic Law. */
const white = paint('#ffffff'), hot = paint('#fff4d6'), gold = paint('#ffc340'), corn = paint('#ffee93'), mint = paint('#78ffc4'), blue = paint('#60c9ff'), ice = paint('#afeaff'), steel = paint('#536888'), deep = paint('#131e36'), chair = paint('#3247c9'), trim = paint('#859aff'), coal = paint('#161724'), red = paint('#ff294a'), lime = paint('#2dff8d'), yellow = paint('#ffdf29');
const coalition = [red, yellow, lime];
const frac = (x: number) => x - Math.floor(x), soft = (v: number) => { const p = clamp(v); return p * p * (3 - 2 * p); };
const floor = new Vector3(), focus = new Vector3(), tmp = new Vector3(), shift = new Vector3(), turn = new Quaternion(), tilt = new Euler(0, 0, 0, 'YXZ');

/** `s` is the size of the large props, `focus` the hand or the place where it met, `mid` the middle between the two on the ground. */
interface Beat extends Moment { s: number; time: number; energy: number; focus: Vector3 }
const beat = { s: 1, time: 0, energy: 0, focus } as Beat;
const finale = (primary: Color, secondary: Color, form: (k: WorldKit, m: Beat) => void): Painter => (k, m) => {
  const { start, p, t, fade, at, size } = m, e = Object.assign(beat, m), time = t * m.motion, energy = fade * (start ? ease(p) : 1 - p);
  e.s = Math.min(1.34, size); e.time = time; e.energy = energy; focus.copy(start ? m.hand : at); floor.set(focus.x, 0.048, focus.z);
  k.aura(focus, size * (start ? 0.71 : 1.23), primary, energy * 0.72, time); k.lamp(focus, primary, (start ? 5 : 19) * energy);
  if (start) k.orbit(m, m.source, 75, 0.76, 1.54, primary, hot, 3.9);
  else {
    k.burst(m, at, p, { count: 158, col: primary, hot: secondary, rad: 2.44, gravity: 1.69 }); k.ring(floor, size * (0.6 + 2.62 * ease(p)), primary, energy * 0.84, time);
    if (k.layers > 2) k.ring(floor, size * (0.35 + 2.04 * ease(p)), secondary, energy * 0.65, time);
  }
  form(k, e);
};

const misstrauensvotum = finale(red, hot, (k, { p, start, s, mid: c, at, time, energy, fade, dice, style }) => {
  const u = start ? ease(p * 1.9) : 1, z = c.z - 1.25, w = (0.84 + 0.16 * s) * u, y = 2.24 + 0.1 * u, x = c.x, lit = Math.floor(96 * (start ? soft((p - 0.12) / 0.85) : 1));
  k.item('solid', x, y, z, 3.98 * w, 1.125 * w, 0.109, 0, 0, 0, deep, fade); k.item('board', x, y, z + 0.06, 3.91 * w, 1.1 * w, 1, 0, 0, 0, white, fade, 1.7, 0);
  for (let i = 0; i < 32; i++) for (let j = 0; j < 3; j++) {
    const n = i * 3 + j, on = n < lit; k.item('dot', x + (0.15 + (i - 15.5) * 0.066) * w, y - (0.012 + j * 0.1) * w, z + 0.096, 0.025 * w, 0.029 * w, 0.019, 0, 0, 0, on ? (n > 62 && style !== 'landslide' ? mint : red) : steel, fade, on ? 2.8 : 1, 0);
  }
  const from = start ? p - 0.87 : 0.13 + p * 1.5;
  for (let i = 0, n = Math.min(24, Math.ceil(17 * k.density)); i < n; i++) {
    const [a, l, j, h, q] = dice[i], f = clamp((from - (i === 0 ? 0 : 0.58 * j)) / 0.31); if (f <= 0 || f >= 1) continue;
    const tx = (start ? c.x : at.x) + Math.sin(a) * 1.39 * s, ty = 0.05 + (i === 0 ? 0.89 : 0.22 * h), tz = c.z + (q - 0.45) * 1.66, xx = x + (l - 0.5) * 3.35, yy = y - 0.18, zz = z + 0.15;
    const px = mix(xx, tx, f), py = mix(yy, ty, f * f), pz = mix(zz, tz, f), tail = Math.max(0, f - 0.4), qx = mix(xx, tx, tail), qy = mix(yy, ty, tail * tail), qz = mix(zz, tz, tail);
    k.rod('glint', px, py, pz, qx, qy, qz, 0.036 * s, red, fade); k.rod('glint', px, py, pz, qx, qy, qz, 0.011 * s, hot, fade);
    const r = (0.071 + 0.068 * h) * s; for (const side of [-1, 1]) k.rod('solid', px - r, py - r * side, pz, px + r, py + r * side, pz, 0.053 * s, red, fade, 3, 0.2);
    k.item('mist', px, py, pz, 0.52 * s, 0.59 * s, 1, 0, 0, 0, red, fade, 1.8, 0.1);
  }
  if (start) return;
  const r = (0.38 + ease(p) * 0.56) * s; for (const side of [-1, 1]) k.rod('glint', focus.x - r, focus.y - r * side, focus.z + 0.2, focus.x + r, focus.y + r * side, focus.z + 0.2, 0.044 * s, red, fade);
  k.ring(focus, s * (0.42 + ease(p) * 1.4), red, 0.67 * energy, time, 'camera');
});

/** Seat of the plenary hall, made of eleven boxes. */
function seat(k: WorldKit, x: number, y: number, z: number, s: number, yaw: number, lean: number, a: number) {
  turn.setFromEuler(tilt.set(lean, yaw, 0, 'YXZ'));
  const part = (xx: number, yy: number, zz: number, w: number, h: number, d: number, c: Color, glow = 1.35) => { shift.set(xx, yy, zz).multiplyScalar(s).applyQuaternion(turn); k.place('solid', x + shift.x, y + shift.y, z + shift.z, turn, w * s, h * s, d * s, c, a, glow, 1); };
  part(0, 0.15, -0.18, 0.49, 0.47, 0.08, chair, 1.9); part(0, 0.166, -0.133, 0.42, 0.35, 0.018, trim); part(0, 0.152, -0.121, 0.393, 0.3, 0.022, chair, 1.9); part(0, -0.085, 0, 0.48, 0.094, 0.4, chair, 1.9);
  for (const side of [-1, 1]) { part(0.24 * side, 0.04, 0, 0.039, 0.058, 0.395, steel); part(0.229 * side, -0.095, 0.08, 0.038, 0.26, 0.035, deep); }
  part(0, -0.175, 0, 0.085, 0.18, 0.085, steel); part(0, -0.27, 0, 0.34, 0.038, 0.24, deep); part(0, 0.29, -0.121, 0.116, 0.031, 0.01, hot);
}
const bundestagsbeben = finale(blue, corn, (k, { mid: c, p, start, s, energy, time, fade, motion, dice }) => {
  const open = start ? 0.69 * ease(p) : 0.69 + 0.31 * ease(p * 2), lift = start ? 0.24 * soft((p - 0.49) * 2) : 0.24 + 0.76 * Math.sin(p * Math.PI), cracks = k.layers * 3;
  for (let j = 0; j < cracks; j++) {
    const ang = (j * TAU) / cracks + 0.15, len = s * (1.48 + dice[j][2] * 1.45) * open; let { x, z } = c;
    for (let i = 1; i <= 6; i++) {
      const w = (1.14 - i * 0.122) * open, rad = (len * i) / 6, bend = (dice[j * 8 + i][2] - 0.5) * 0.43, xx = c.x + Math.cos(ang + bend) * rad, zz = c.z + Math.sin(ang + bend) * rad * 0.64;
      k.rod('solid', x, 0.02, z, xx, 0.02, zz, 0.107 * w, coal, fade, 0.6, 0, 0.012); k.rod('glint', x, 0.035, z, xx, 0.035, zz, 0.028 * w, blue, fade, 2.4);
      if (i === 3 || i === 5) k.rod('glint', xx, 0.04, zz, xx + Math.sin(ang) * 0.19, 0.04, zz - Math.cos(ang) * 0.21, 0.021 * w, corn, fade);
      x = xx; z = zz;
    }
  }
  for (let row = 0; row < 2; row++) for (let i = 0, n = row ? 9 : 7; i < n; i++) {
    const ang = (i / (n - 1) - 0.5) * 2.26, rr = (2.09 + row * 0.7) * (0.86 + 0.14 * s), x = c.x + Math.sin(ang) * rr, z = c.z - Math.cos(ang) * rr * 0.8, y = 0.08 + (row * 0.45 + 0.39) * open + lift * (1.61 + Math.cos(i * 1.9) * 0.43) * motion;
    seat(k, x, y, z, open * (row ? 0.96 : 0.93) * s, -ang * 0.83 + Math.sin(i * 1.18) * lift * 0.34, -lift * 0.5 * Math.sin(ang * 3 + time * 1.77), fade);
    if (!start) k.item('mist', x, y * 0.52, z, 0.32 * s, y, 1, 0, 0, 0, blue, fade, 1.6, 0.15);
  }
  if (start) return;
  for (let i = 0, n = Math.min(50, Math.round(34 * k.density)); i < n; i++) { const [a, l, j, h, q] = dice[i], d = s * (0.18 + ease(p) * (1.02 + j * 1.91)), r = s * (0.04 + 0.095 * h) * (1 - p); k.item('crystal', c.x + Math.cos(a) * d, 0.04 + Math.max(0, p * (3.4 + 4 * l) - 8 * p * p) * motion, c.z + Math.sin(a) * d * 0.66, r * 1.3, r, r * 0.73, a, time * 6, j, q > 0.7 ? steel : deep, fade); }
  k.lamp(tmp.set(c.x, 0.42, c.z), blue, energy * 17);
});

const vermoegen = (rich: Color): Painter => finale(gold, rich, (k, { p, start, s, mid: c, at, source, target, energy, time, fade, motion, dice }) => {
  const m = tmp.copy(start ? source : at); if (start) m.lerp(target, soft((p - 0.32) / 0.68));
  const { x: mx, z: mz } = m, spread = start ? 0.18 + 0.82 * ease(p) : 1 + 0.72 * ease(p), grown = start ? spread : 1;
  for (let i = 0, n = Math.min(146, Math.round(103 * k.density)); i < n; i++) {
    const [a, l, j, g, q, r] = dice[i], h = frac(j + time * 0.53), theta = h * TAU * 1.85 + time * 5.1 + (l - 0.5) * 2.46, dist = s * (0.23 + 0.96 * h) * spread * (0.68 + 0.61 * q) + (start ? 0 : ease(p) * 0.76 * motion);
    const x = mx + Math.cos(theta) * dist, y = 0.18 + h * 2.43 * grown, z = mz + Math.sin(theta) * dist * 0.69, size = s * (0.08 + 0.064 * g) * grown;
    if (i % 3 === 0) { k.item('note', x, y, z, size * 3.06, size * 3.06, size, Math.sin(a + time * 4) * 0.83, theta * 0.62, Math.cos(a + time) * 0.92, white, fade, 1.4, 0.6); continue; }
    k.item('coin', x, y, z, size, size, size, Math.sin(time * 4 + a) * 0.72, Math.cos(time * 7 + a) * 1.27, r * 1.27 - 0.6, white, fade, 1.9, 0.6); if (i % 2 === 0) k.rod('glint', x, y, z, x + Math.sin(theta) * 0.26 * s, y - 0.065, z - Math.cos(theta) * 0.17, 0.012 * s, corn, fade);
  }
  for (let i = 0; i < k.layers - 1; i++) k.curl(m, 1.26 * s * spread, 1.27 * s, 0, i * 2.12 - time * 6, 0, i % 2 ? rich : gold, 0.48 * energy, time);
  k.lamp(tmp.set(c.x, 1.94, c.z - 0.63), rich, energy * 10);
});
const sondervermoegen: Painter = (() => { const usual = vermoegen(mint), deal = vermoegen(hot); return (k, m) => (m.style === 'deal' ? deal : usual)(k, m); })();

const koalitionsbruch = finale(yellow, red, (k, { p, start, at, mid: c, time, energy, s, fade, motion, dice }) => {
  const r = start ? 1.72 * (1 - 0.94 * soft((p - 0.5) / 0.5)) : 0.12 + ease(p) * 1.32, level = start ? ease(p * 2.1) : 1 - soft(p * 1.88);
  for (let i = 0; i < 3; i++) {
    const col = coalition[i], xx = (start ? c.x : at.x) + (i - 1) * r * s, z = c.z - 0.48 - (i === 1 ? 0.39 : 0), h = level * (2.68 + (i === 1 ? 0.36 : 0));
    if (h > 0.005) {
      k.item('mist', xx, h * 0.5, z, 1.16 * s, h * 1.24, 1, 0, 0, 0, col, fade, 2.2, 0.35); k.item('mist', xx, h * 0.52, z + 0.09, 0.37 * s, h, 1, 0, 0, 0, white, fade, 2.4, 0.4);
      for (let n = 0; n < k.layers; n++) { let x = xx, zz = z; for (let j = 1; j <= 15; j++) { const a = time * 6 + (n * TAU) / k.layers + j * 0.57, w = (0.15 + 0.034 * Math.sin(j * 7 + time)) * s, X = xx + w * Math.cos(a), Z = z + w * Math.sin(a); k.rod('glint', x, (h * (j - 1)) / 15, zz, X, (h * j) / 15, Z, 0.019 * s, col, fade); x = X; zz = Z; } }
      k.ring(tmp.set(xx, 0.045, z), s * 0.82, col, 0.87 * level * fade, time);
    }
    if (start) continue;
    for (let j = 0, n = Math.min(48, Math.round(33 * k.density)); j < n; j++) {
      const [a, l, f, g, q] = dice[i * 52 + j], d = (0.42 + 2.36 * l) * s * ease(p) * motion, x = at.x + Math.cos(a) * d, y = Math.max(0.08, at.y + Math.sin(a) * d * 0.85 + p * (1.6 * g - p * 2.6)), zz = at.z + (q - 0.5) * d, w = (0.027 + f * 0.067) * s * (1 - p);
      k.item('crystal', x, y, zz, w, w * (2.37 + g), w * 0.84, a, time * 3, a - Math.PI * 0.5, col, fade, 2.2, 0.6); k.rod('glint', x, y, zz, x - 0.32 * s * Math.cos(a), y - 0.32 * s * Math.sin(a), zz - 0.09, 0.013 * s, col, fade);
    }
    k.ring(at, (0.47 + ease(p) * (0.95 + i * 0.69)) * s, col, 0.71 * energy, time, 'camera');
  }
});

const neuwahlen = finale(blue, mint, (k, { s, p, start, mid: c, gap, time, energy, fade, dice }) => {
  const lift = start ? ease(p * 1.7) : 1, open = start ? soft((p - 0.35) / 0.56) : 1 - soft((p - 0.67) * 3.4), size = Math.min(1.21, 0.72 + 0.28 * s);
  // in front of the two when there is room between them, otherwise behind them, where it does not hide their legs
  const x = c.x, y = 0.56 * size + (lift - 1) * 0.82, z = c.z + mix(-1.05, 0.39, soft((gap - 1.5) / 0.7)), top = y + 0.43 * size;
  k.urn(tmp.set(x, y, z), size, open, fade * lift, time);
  if (open <= 0.005) return;
  const r = s * (1.13 + open * 0.27);
  for (let i = 0, n = Math.min(90, Math.round(57 * k.density)); i < n; i++) {
    const [a, l, j, g, q] = dice[i], u = 1 - frac(l + time * (0.27 + q * 0.21)), ang = a + time * 4.81 + u * 5.21, rad = (0.1 + u * r * (0.51 + g * 0.99)) * open, w = s * (0.136 + j * 0.14) * soft(u * 4.3) * open;
    k.item('slip', x + Math.cos(ang) * rad, top + u * (1.61 + 0.29 * j) * open, z + Math.sin(ang) * rad * 0.59, w * 1.34, w * 1.34, 1, Math.cos(a + time), Math.sin(a * 1.7 + time), Math.sin(a + time * 2) * 1.1, white, fade, 1.5, 0.45);
  }
  k.curl(tmp.set(x, top + 0.67, z), 1.55 * r * open, 0.91, 0, time * 5, 0, blue, fade * 0.73 * open, time);
  k.lamp(tmp.set(x, top + 0.13, z), ice, energy * 11 * open); k.aura(tmp, s * 0.96, blue, fade * open, time);
  for (let i = 0; i < k.layers; i++) { const v = 1 - frac(time * 0.97 + i / k.layers); k.ring(tmp.set(x, top + v * 1.24, z), s * (0.33 + v * 1.16), i % 2 ? mint : blue, open * fade * (1 - v) * 0.83, time); }
});

const artikelEins = finale(gold, hot, (k, e) => {
  const { source, aim, p, start, mid: c, time, fade, energy, s, at } = e, open = start ? soft((p - 0.16) / 0.76) : 1 - 0.59 * soft((p - 0.71) / 0.29), rise = start ? ease(p * 2.7) : 1;
  const r = (start ? soft((p - 0.33) / 0.67) : 1 + 0.043 * Math.sin(21 * p)) * (1.33 + 0.55 * s), { x, z } = source, ribs = k.layers + 2;
  k.book(tmp.set(c.x + 0.04, 1.82 + 0.61 * rise + 0.045 * Math.sin(time * 2.9), c.z - 0.95), (0.8 + 0.15 * s) * rise, open, fade * rise, time);
  if (r <= 0.01) return;
  k.item('dome', x, 0.04, z, r, r * 1.08, r, 0, time * 0.42, 0, gold, 0.44 * fade, 1.9, 0.3);
  for (let i = 0; i < ribs; i++) k.item('arc', x, 0.05, z, r, r * 1.08, r, 0, (i * Math.PI) / ribs + time * 0.3, 0, i % 2 ? gold : corn, 0.5 * fade, 2.2, 0.2);
  k.ring(tmp.set(x, 0.066, z), r * 1.41, gold, fade * 0.79, time); if (k.layers > 2) k.ring(tmp, r * 1.31, hot, fade * 0.35, time);
  if (!start) {
    for (let i = 0; i < k.layers - 1; i++) { const u = clamp(p * 1.63 - i * 0.14); if (u > 0) k.ring(tmp.set(x, 0.08 + i * 0.02, z), s * (1.69 + 2.46 * ease(u)), i === 0 ? white : gold, fade * (1 - u) * 0.66, time); }
    k.burst(e, at, p, { count: 127, col: gold, hot: white, rad: 2.62, gravity: 0.53, sign: Math.sign(aim.x) || 1 });
  }
  k.lamp(tmp.set(x, 1.9, z + 0.12), gold, energy * 9);
});

export const PLENUM = { misstrauensvotum, bundestagsbeben, sondervermoegen, koalitionsbruch, neuwahlen, artikelEins } satisfies Record<string, Painter>;
