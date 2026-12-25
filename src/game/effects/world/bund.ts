import { type Color, Vector3 } from 'three';
import { clamp, ease, type Moment, paint, type Painter, TAU, type WorldKit } from './WorldKit';

/** The German set of the effect lab: files, brake, traffic light, ballot paper, gate and eagle. */
const gold = paint('#ffbf3a'), white = paint('#fff3cd'), red = paint('#ff3627'), blue = paint('#54baff'), green = paint('#46ff85'), violet = paint('#b080ff'), ink = paint('#19212f'), sky = paint('#3f9bff');
const signals = [red, gold, green], flag = [gold, red, ink], stage = [gold, sky, ink];
const a = new Vector3(), b = new Vector3(), low = new Vector3();
/** Everything the moves of this set have in common: light at the hand, and rings and sparks where it meets. */
interface Beat extends Moment { pop: number; time: number }
const beat = { pop: 0, time: 0 } as Beat;
const bund = (tint: Color, big: boolean, form: (k: WorldKit, m: Beat) => void): Painter => (k, m) => {
  const { start, p, fade, t, at, size: s } = m, e = Object.assign(beat, m); e.time = t * m.motion; e.pop = start ? 0.18 + ease(p) * 0.43 : (1 - p) * fade;
  const { pop, time } = e, mark = a.copy(start ? m.hand : at); mark.z += 0.12;
  k.aura(mark, (start ? 0.73 : 1.3) * s, tint, pop * 0.92, time); k.lamp(mark, tint, pop * (start ? 9 : 25));
  if (start) k.orbit(m, m.hand, 47, 0.29, 0.5, tint, white, 5.3);
  else {
    k.burst(m, at, p, { count: big ? 260 : 117, col: tint, hot: white, rad: big ? 3.1 : 1.72, gravity: 1.75 });
    k.ring(low.set(at.x, 0.035, at.z), s * (0.46 + ease(p) * (big ? 3.1 : 1.92)), tint, pop * 0.71, time);
    if (big) {
      k.lamp(low.set(at.x, 0.51, at.z), red, 12 * pop);
      for (let i = 0; i < k.layers - 1; i++) { const u = clamp((p - 0.047 * i) * 1.45); if (u > 0) k.ring(low.set(at.x, 0.058 + i * 0.018, at.z), s * (0.57 + ease(u) * (3.41 - i * 0.39)), i % 2 ? red : gold, pop * 0.94, time); }
    }
  }
  form(k, e);
};

const aktenlawine = bund(blue, false, (k, { hand, target, start, p, size: s, time, at, pop, fade, dice }) => {
  const flow = ease((p - 0.45) / 0.55), c = a.copy(start ? hand : at); if (start) c.lerp(target, flow); else c.y += 0.18;
  const r0 = start ? 0.18 + 0.52 * Math.sin(p * 3.14) : 0.26 + ease(p) * 1.81;
  for (let i = 0, n = Math.min(64, Math.round((start ? 27 : 50) * k.density)); i < n; i++) {
    const [theta, l, j, w, , q] = dice[i], turn = theta + time * (start ? 6 : 2), rr = s * r0 * (0.33 + 0.85 * l), h = start ? (j - 0.5) * 1.66 * Math.sin(0.22 + p * 2.76) : s * (j - 0.47) * ease(p) * 2.65 + (p * 1.8 - p * p * 3.3) * s;
    const size = s * (0.165 + 0.18 * w) * (start ? 0.4 + 0.6 * ease(p) : 1);
    k.item('doc', c.x + Math.cos(turn) * rr, Math.max(0.06, c.y + h), c.z + Math.sin(turn) * rr * 0.7, size, size, size, 0.26 + Math.sin(time * 3 + q * 5), q * 4 + time * 2, theta + time * (w - 0.5) * 6, white, fade, 1.5, 0.45);
  }
  if (start) k.curl(c, 0.87 * s, 0.77 * s, 0, -time * 6, flow, blue, pop * 0.86, time); else k.ring(at, (0.44 + ease(p) * 1.21) * s, white, pop * 0.61, time, 'camera');
});

const schuldenbremse = bund(red, false, (k, e) => {
  const { start, hand, aim, p, size: s, time, at, pop, fade, motion } = e, c = b.copy(start ? hand : at); c.z += 0.23; c.y -= 0.13;
  const r = Math.min(1.35, s) * (start ? 0.11 + 0.32 * ease(p) : 0.43 + 0.035 * Math.sin(p * 8)), { x, y, z } = c, rot = start ? (1 - p) ** 2 * 5 * motion : 0;
  k.item('disc', x, y, z, r, r, 1, 0, 0.28, rot, white, fade * 0.86, 1.35, 0);
  for (const side of [-1, 1]) {
    const gap = start ? 0.54 * (1 - p) : 0;
    for (let i = -2; i <= 2; i++) {
      const turn = i * 0.275, xx = x + side * r * (1.09 * Math.cos(turn) + gap), yy = y + r * 1.09 * Math.sin(turn);
      k.item('block', xx, yy, z + 0.05, 0.2 * r, 0.33 * r, 0.18 * r, 0, 0, side * turn, red, fade, 1.5); k.item('block', xx, yy, z + 0.12, 0.048 * r, 0.23 * r, 0.12 * r, 0, 0, side * turn, gold, fade, 1.8, 0.4);
      if (!start && i % 2 === 0) k.rod('beam', xx, yy, z + 0.09, xx + side * (0.12 + p * 0.33) * s, yy + i * 0.18 * s, z + 0.15, 0.013 * s, white, fade);
    }
  }
  if (!start) { k.ring(c, (0.97 + ease(p) * 0.81) * s, red, pop * 0.95, time, 'camera'); k.burst(e, at, p, { count: 82, col: gold, hot: white, rad: 1.61, gravity: 1.21, sign: Math.sign(aim.x) || 1 }); }
});

const ampelkrise = bund(green, false, (k, { start, hand, target, aim, p, size: s, time, at, fade, pop }) => {
  // the lights hang behind the hand, on the side that is turned away from the opponent
  const x = hand.x - 0.18 * (Math.sign(aim.x) || 1), y = hand.y + 0.27 * s, z = hand.z + 0.26, dest = start ? target : at, n = k.layers * 4, out = start ? ease(p * 7) : 1;
  k.item('block', x, y, z, 0.4 * s * out, 1.14 * s * out, 0.134 * s, 0, 0, 0, ink, fade, 1.6);
  for (let i = 0; i < 3; i++) {
    const c = signals[i], yy = y + (0.344 - 0.344 * i) * s, on = !start || p > i * 0.19;
    k.item('ball', x, yy, z + 0.084 * s, 0.143 * s * out, 0.143 * s * out, 0.065 * s, 0, 0, 0, on ? c : ink, fade, on ? 1.75 : 1.2, on ? 0.15 : 1);
    if (on) k.aura(b.set(x, yy, z + 0.144 * s), 0.39 * s, c, fade * 0.89, time);
    const far = start ? clamp((p - 0.48 - i * 0.045) / (0.52 - i * 0.045)) : 1; if (far <= 0) continue;
    let X = x, Y = yy, Z = z + 0.155 * s;
    for (let j = 1; j <= n; j++) {
      const u = j / n, f = u * far, arc = Math.sin(Math.PI * u), wild = Math.sin(5.13 * j + time * 42 + i * 1.78);
      const xx = x + (dest.x - x) * f, ny = yy + (dest.y - yy) * f + arc * ((1 - i) * 0.275 + 0.123 * wild) * s, nz = z + (dest.z - z) * f + 0.16 + 0.1 * arc * Math.sin(2 * j + i);
      k.rod('beam', X, Y, Z, xx, ny, nz, 0.022 * s, c, fade); if (k.layers > 2) k.rod('beam', X, Y, Z, xx, ny, nz, 0.007 * s, white, fade);
      if (j % 4 === 2) k.rod('beam', xx, ny, nz, xx - 0.095 * s, ny + wild * 0.205 * s, nz + 0.06, 0.011 * s, c, fade);
      X = xx; Y = ny; Z = nz;
    }
    if (!start) k.ring(at, s * (0.36 + ease(p) * (1.3 + i * 0.52)), c, pop * 0.72, time, 'camera');
  }
});

const zweitstimme = bund(violet, false, (k, e) => {
  const { start, p, size: s, time, hand, target, aim, at, pop, fade } = e, c = b.copy(start ? hand : at); if (start) c.lerp(target, ease((p - 0.26) / 0.74));
  // where the two stand close together the paper goes up between their heads instead of hiding them
  c.y += 0.88 * (start ? ease(p) : 1) * clamp((1.9 - e.gap) / 0.8);
  c.z += 0.53; c.y -= 0.14 * s; c.x -= 0.29 * (start ? ease(p) : 1) * (Math.sign(aim.x) || 1);
  const w = Math.min(1.3, s) * (start ? 0.16 + 0.87 * ease(p) : 1.03 + 0.08 * Math.sin(p * 11));
  k.item('ballot', c.x, c.y, c.z, w, w, 1, 0, 0, start ? (1 - p) * -1.18 : 0, white, 0.92 * fade, 1.5, 0);
  if (start) return;
  const r = 0.158 * w, z = c.z + 0.06;
  for (let i = 0; i < 2; i++) {
    const d = i ? -1 : 1, u = clamp((p - i * 0.095) * 12); if (u <= 0) continue;
    k.rod('block', c.x - r, c.y + d * r, z, c.x - r + 2 * r * u, c.y + d * r - 2 * d * r * u, z, 0.051 * w, i ? red : ink, fade, 1.4, 0.3);
    k.ring(at, s * (0.74 + (1.2 + i * 0.56) * ease((p - i * 0.095) * 1.34)), i ? gold : violet, pop * 0.83, time, 'camera');
  }
  if (p > 0.21) k.burst(e, at, (p - 0.21) * 1.35, { count: 87, col: violet, hot: white, rad: 1.78, gravity: 1.48 });
});

const torDerEinheit = bund(gold, true, (k, { mid: c, p, size: s, time, start, fade, at, dice, style }) => {
  const scale = 0.72 + 0.28 * s, bands = style === 'stage' ? stage : flag;
  k.gate(c.x, c.z, scale, start ? ease(p) : 1, fade * 0.9, time, style);
  for (let i = 0; i < 3; i++) {
    const r = s * (start ? 0.3 + p * (1.1 + i * 0.36) : 0.6 + ease(p) * (2.35 + i * 0.48)), y = 0.06 + i * 0.055;
    for (let j = 0; j < 24; j++) { const u = (j / 24) * TAU + time * 0.64, v = u + (TAU / 24) * 0.94; k.rod('block', c.x + Math.cos(u) * r, y, c.z + Math.sin(u) * r * 0.7, c.x + Math.cos(v) * r, y, c.z + Math.sin(v) * r * 0.7, 0.03 * s, bands[i], fade, i === 2 ? 1 : 2.2, 0.3); }
  }
  for (let j = 0; j < 6; j++) {
    const xx = c.x + (j - 2.5) * 0.72 * scale, zz = c.z - 0.83, y = scale * (start ? 2.16 * ease(p) : 2.2);
    if (!start) k.rod('beam', xx, y, zz, at.x, at.y, at.z, 0.018 * s, j % 2 ? bands[1] : gold, fade);
    for (let i = 0; i < k.layers * 6 * k.density; i++) { const [ang, l, w] = dice[i + j * 21]; k.mote(xx + Math.sin(ang) * 0.18, y * ((w + time * 0.63) % 1), zz + l * 0.24, j % 2 ? gold : white, 0.12 * s, fade * 0.72, 1.57, 0); }
  }
});

const bundesadler = bund(gold, true, (k, e) => {
  const { start, p, size: s, time, source, aim, at, fade, pop, motion } = e, c = b.copy(start ? source : at), look = Math.sign(aim.x) || 1; c.z -= 0.55; c.y = 1.74 + (start ? 0.21 * ease(p) : 0.21 - 0.28 * p);
  const span = Math.min(1.22, s) * (start ? 0.14 + 0.72 * ease(p) : 0.86 + 0.11 * Math.sin(p * 5)), pulse = Math.sin(time * 6) * 0.09;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const u = i / 12, f = start ? 0 : ease((p - 0.12) * 1.45), d = f * motion * (0.2 + u * 0.95), x = c.x + side * span * (0.095 + 0.37 * u + d), y = c.y + span * (0.06 + 0.25 * u - 0.35 * d), z = c.z + 0.016 * i;
      const len = span * (2.08 - 0.69 * u + 0.09 * Math.sin(8 * u)), turn = 0.4 - u * 1.25 + pulse + f * 0.14, phi = side > 0 ? turn : Math.PI - turn;
      k.item('feather', x, y, z, len, span * 0.168, span * 0.23, 0, 0, phi, i % 4 === 2 ? red : i % 4 === 1 ? ink : gold, fade, 1.7, 0.55);
      k.rod('beam', x, y, z + 0.045, x + Math.cos(phi) * len * 0.94, y + Math.sin(phi) * len * 0.94, z + 0.04, 0.011 * span, i % 3 === 1 ? red : white, fade);
    }
    const x = c.x + side * 0.12 * span; k.rod('beam', x, c.y + 0.15, c.z, x + side * 0.81 * span, c.y + 0.56 * span, c.z, 0.039 * span, gold, fade);
  }
  // body, head and beak; the head looks at the opponent
  k.item('feather', c.x, c.y + 0.23 * span, c.z + 0.25, 1.05 * span, 0.48 * span, 0.38 * span, 0, 0, -Math.PI / 2, ink, fade, 1.6);
  k.item('feather', c.x - look * 0.18 * span, c.y + 0.21 * span, c.z + 0.3, look * 0.57 * span, 0.26 * span, 0.33 * span, 0, 0, look * 0.07, white, fade, 1.5);
  k.item('feather', c.x + look * 0.27 * span, c.y + 0.24 * span, c.z + 0.31, look * 0.29 * span, 0.137 * span, 0.16 * span, 0, 0, look * -0.37, gold, fade, 1.8);
  k.item('ball', c.x + look * 0.18 * span, c.y + 0.25 * span, c.z + 0.37, 0.038 * span, 0.038 * span, 0.036 * span, 0, 0, 0, ink, fade);
  if (!start) { k.ring(at, (0.35 + ease(p) * 2.09) * s, gold, 0.72 * pop, time, 'camera'); k.burst(e, at, p, { count: 95, col: red, hot: gold, rad: 2.16, gravity: 2.3 }); }
});

export const BUND = { aktenlawine, schuldenbremse, ampelkrise, zweitstimme, torDerEinheit, bundesadler } satisfies Record<string, Painter>;
