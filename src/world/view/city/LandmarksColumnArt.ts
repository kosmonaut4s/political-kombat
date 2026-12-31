import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace } from 'three';
import { Rng } from '@/utils/random';

/** Metres of the pictures: the procession in bronze runs once along two sides of the base, a piece of the capital goes eight times around it, the mosaic once around the wall of the hall. */
export const FRIEZE = { long: 24.4, high: 2.44 }, CROWN = { long: 2.3, high: 2.4, times: 8 }, GLASS = { long: 29.53, high: 4.85 };
type Hue = readonly [number, number, number];
const [SKIN, WHITE, RED, BLUE, GREEN, OCHRE, PLUM, DARK, BROWN, LEAF, SAND, SKY]: Hue[] = [[214, 158, 118], [226, 214, 190], [176, 30, 34], [32, 66, 150], [30, 104, 74], [204, 134, 36], [104, 36, 98], [40, 32, 44], [104, 66, 40], [62, 120, 50], [132, 104, 66], [92, 150, 186]];

/**
 * A picture made of limbs: each of them is a round bar between two points that gets thicker or thinner, and where two meet the one that stands out further wins.
 * So one procession is both a relief with true roundness and a coloured picture. Goes on without a seam from its right to its left edge; y counts up from the ground.
 */
export class Easel {
  readonly high: Float32Array;
  readonly ink: Uint8Array<ArrayBuffer>;
  constructor(readonly w: number, readonly h: number, readonly per: number) { this.high = new Float32Array(w * h); this.ink = new Uint8Array(w * h * 4); }

  /** From one point to the other, thick at both ends as given, `out` as far as its edge stands out (0 to 1), with folds of cloth along it. */
  limb(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, out: number, hue: Hue, folds = 0) {
    const { w, h, per, high, ink } = this, r = Math.max(r0, r1), dx = x1 - x0, dy = y1 - y0, long = dx * dx + dy * dy || 1e-9, l = Math.sqrt(long), swell = Math.min(0.42, 0.1 + r * 1.9);
    const top = Math.min(h - 1, Math.ceil((Math.max(y0, y1) + r) * per)), right = Math.ceil((Math.max(x0, x1) + r) * per);
    for (let j = Math.max(0, Math.floor((Math.min(y0, y1) - r) * per)); j <= top; j++) for (let i = Math.floor((Math.min(x0, x1) - r) * per); i <= right; i++) {
      const px = i / per - x0, py = j / per - y0, way = (px * dx + py * dy) / long, t = Math.min(1, Math.max(0, way)), at = r0 + (r1 - r0) * t, ex = px - dx * t, ey = py - dy * t, d = (ex * ex + ey * ey) / (at * at);
      if (d >= 1 || (folds && way > 1)) continue; // cloth ends in a hem, not in a ball
      const round = Math.sqrt(1 - d), side = folds ? Math.sin(((dx * py - dy * px) / (l * at)) * folds + t * 2.2) : 0, v = Math.min(1, out + swell * round + side * 0.05 * Math.min(1, round * 2)), k = j * w + ((i % w) + w) % w;
      if (v <= high[k]) continue;
      // glass has a dark line around everything, or gold would eat the colours
      high[k] = v; const light = round < 0.36 ? 0.3 : 0.62 + 0.38 * round + side * 0.2; for (let c = 0; c < 3; c++) ink[k * 4 + c] = Math.min(255, hue[c] * light); ink[k * 4 + 3] = 255;
    }
  }
  /** Through several points, each with its own thickness. */
  chain(list: readonly (readonly [x: number, y: number, r: number])[], out: number, hue: Hue, folds = 0) { for (let i = 1; i < list.length; i++) this.limb(...list[i - 1], ...list[i], out, hue, folds); }
}

/** Somebody who walks to the side `to`: a robe or legs, a cloak, and arms that hang, point ahead or hold something up. */
function person(e: Easel, r: Rng, x: number, y: number, h: number, to: number, out: number, up = r.chance(0.3)) {
  const at = (a: number, b: number, thick: number) => [x + to * a * h, y + b * h, thick * h] as const, robe = r.chance(0.5), coat = r.pick([RED, BLUE, GREEN, OCHRE, WHITE, PLUM, SKY]), other = r.pick([WHITE, OCHRE, RED, BROWN, BLUE]), lean = r.range(-0.02, 0.05), step = r.range(0.06, 0.12);
  if (r.chance(0.5)) e.chain([at(lean - 0.03, 0.8, 0.09), at(-0.12, 0.45, 0.12), at(-0.2, 0.1, 0.13)], out - 0.16, other, 7);
  if (robe) e.chain([at(0, 0.56, 0.085), at(-0.01, 0.3, 0.12), at(-0.05, 0.05, 0.155)], out, coat, 8);
  else for (const [a, k] of [[1, 0.02], [-1.15, -0.05]]) e.chain([at(0.02 * a, 0.52, 0.066), at(step * a + 0.03, 0.28, 0.05), at(step * a * (a > 0 ? 0.9 : 1.6), 0.05, 0.034), at(step * a * (a > 0 ? 0.9 : 1.6) + 0.07, 0.02, 0.026)], out + k, other);
  e.chain([at(0, 0.5, 0.082), at(lean * 0.6, 0.63, 0.082), at(lean, 0.755, 0.1)], out + 0.06, coat, robe ? 5 : 0);
  if (!robe && r.chance(0.6)) e.limb(...at(-0.07, 0.56, 0.02), ...at(0.08, 0.55, 0.02), out + 0.3, OCHRE);
  e.limb(...at(lean, 0.8, 0.034), ...at(lean + 0.015, 0.88, 0.034), out + 0.06, SKIN);
  e.limb(...at(lean + 0.018, 0.895, 0.042), ...at(lean + 0.022, 0.93, 0.05), out + 0.16, SKIN); e.limb(...at(lean + 0.062, 0.915, 0.013), ...at(lean + 0.072, 0.9, 0.014), out + 0.26, SKIN);
  const hair = r.pick([BROWN, DARK, OCHRE, SAND]); e.chain([at(lean - 0.028, 0.9, 0.034), at(lean - 0.012, 0.955, 0.04), at(lean + 0.034, 0.968, 0.026)], out + 0.2, r.chance(0.35) ? LEAF : hair, 5);
  // the arm behind, then the one in front
  const swing = r.range(-0.12, 0.2); e.chain([at(lean - 0.06, 0.755, 0.04), at(-0.1 + swing, 0.6, 0.034), at(-0.02 + swing, 0.47, 0.026)], out - 0.02, coat);
  const arm = up ? [at(lean + 0.07, 0.755, 0.042), at(0.19, 0.66, 0.036), at(0.17, 0.92, 0.026)] : [at(lean + 0.07, 0.755, 0.042), at(0.13, 0.6, 0.035), at(0.27, 0.62 + swing * 0.4, 0.026)];
  e.chain(arm.slice(0, 2), out + 0.24, coat); e.chain(arm.slice(1), out + 0.24, robe ? SKIN : coat); e.limb(...arm[2], ...arm[2], out + 0.3, SKIN);
  if (up) { const [a, b] = arm[2]; garland(e, Array.from({ length: 9 }, (_, i) => [a + Math.sin((i / 8) * 6.283) * h * 0.062, b + h * 0.07 - Math.cos((i / 8) * 6.283) * h * 0.062] as const), h * 0.024, out + 0.3, LEAF); } // a wreath
  return arm[2];
}

/** A horse at a walk, 1 m high at its back times `h`, and whoever sits on it. */
function rider(e: Easel, r: Rng, x: number, y: number, h: number, to: number, out: number, seat = true) {
  const at = (a: number, b: number, thick: number) => [x + to * a * h, y + b * h, thick * h] as const, coat = r.pick([WHITE, BROWN, DARK, SAND]), mane = coat === DARK ? BROWN : DARK;
  e.chain([at(-0.66, 0.92, 0.06), at(-0.86, 0.72, 0.075), at(-0.88, 0.36, 0.05)], out - 0.05, mane, 6);
  for (const [k, legs] of [[-0.1, [[-0.5, 0.7, 0.12], [-0.38, 0.44, 0.06], [-0.52, 0.22, 0.038], [-0.46, 0.03, 0.048]]], [-0.1, [[0.34, 0.66, 0.09], [0.3, 0.36, 0.048], [0.24, 0.05, 0.036]]], [0.02, [[-0.56, 0.7, 0.13], [-0.56, 0.44, 0.066], [-0.74, 0.24, 0.04], [-0.72, 0.03, 0.05]]], [0.02, [[0.42, 0.68, 0.1], [0.64, 0.52, 0.052], [0.58, 0.28, 0.036], [0.66, 0.2, 0.046]]]] as const) e.chain(legs.map(([a, b, c]) => at(a, b, c)), out + k, coat);
  e.chain([at(-0.5, 0.8, 0.2), at(-0.1, 0.77, 0.19), at(0.36, 0.82, 0.21)], out + 0.02, coat); e.chain([at(0.42, 0.92, 0.17), at(0.58, 1.16, 0.115), at(0.7, 1.34, 0.085)], out + 0.05, coat);
  e.chain([at(0.7, 1.36, 0.085), at(0.84, 1.22, 0.06), at(0.95, 1.08, 0.045)], out + 0.12, coat); e.limb(...at(0.67, 1.42, 0.028), ...at(0.68, 1.52, 0.012), out + 0.2, coat);
  e.chain([at(0.36, 1.08, 0.04), at(0.48, 1.3, 0.05), at(0.64, 1.46, 0.035)], out + 0.22, mane, 4);
  if (!seat) return;
  const cloth = r.pick([RED, BLUE, WHITE, GREEN]); e.chain([at(-0.12, 1.36, 0.1), at(-0.34, 1.1, 0.13), at(-0.6, 0.86, 0.12)], out + 0.16, r.pick([RED, PLUM, BLUE]), 7);
  e.chain([at(-0.02, 1.0, 0.1), at(0.17, 0.76, 0.068), at(0.08, 0.48, 0.045), at(0.16, 0.43, 0.036)], out + 0.3, DARK); e.chain([at(-0.03, 1.0, 0.105), at(0.02, 1.36, 0.12)], out + 0.26, cloth);
  e.limb(...at(0.04, 1.52, 0.055), ...at(0.05, 1.6, 0.066), out + 0.32, SKIN); e.chain([at(-0.03, 1.6, 0.04), at(0.03, 1.69, 0.045)], out + 0.36, BROWN); e.chain([at(0.06, 1.34, 0.05), at(0.2, 1.14, 0.042), at(0.4, 1.16, 0.03)], out + 0.4, cloth);
}

/** A flag that blows, in two colours, on its pole. */
function banner(e: Easel, x: number, y: number, high: number, long: number, to: number, out: number, one: Hue, two: Hue) {
  e.limb(x, y, 0.022, x + to * 0.06, y + high, 0.018, out + 0.1, BROWN); const n = 14, w = long / n;
  for (let i = 0; i < n; i++) { const u = i / n, a = x + to * (0.06 + u * long), hang = high * 0.17 * (1 - 0.25 * u), wave = Math.sin(u * 8) * 0.05 * high * u, mid = y + high * 0.82 + wave - u * u * high * 0.08; e.limb(a, mid + hang, w * 1.1, a + to * w * 0.4, mid, w * 1.1, out + 0.06 * Math.sin(u * 13), one); e.limb(a, mid, w * 1.1, a + to * w * 0.4, mid - hang, w * 1.1, out + 0.06 * Math.sin(u * 13), two); }
}
/** Leaves along a line, as they are tied into a garland. */
function garland(e: Easel, list: readonly (readonly [number, number])[], size: number, out: number, hue: Hue) {
  for (let i = 1; i < list.length; i++) { const [a, b] = list[i - 1], [c, d] = list[i], n = Math.max(2, Math.round(Math.hypot(c - a, d - b) / size)); for (let k = 0; k < n; k++) { const x = a + ((c - a) * k) / n, y = b + ((d - b) * k) / n, w = Math.atan2(d - b, c - a); for (const q of [-0.75, 0.75, 0]) e.limb(x, y, size * 0.36, x + Math.cos(w + q) * size * 1.5, y + Math.sin(w + q) * size * 1.5, size * 0.12, out + (q ? 0 : 0.1), hue); } }
}
/** Two rows of people one behind the other, with riders and flags between them, from one end of the picture to the other. */
function procession(e: Easel, long: number, foot: number, h: number, seed: number) {
  const r = new Rng(seed), scale = h / 1.8;
  for (let x = 0; x < long - 0.2 * scale; x += r.range(0.4, 0.6) * scale) { const hand = person(e, r, x, foot + 0.26 * scale, h * r.range(0.93, 1.02), r.chance(0.86) ? 1 : -1, 0.08); if (r.chance(0.16)) banner(e, hand[0], foot + 0.8 * scale, h * 0.86, 0.85 * scale, r.chance(0.7) ? -1 : 1, 0.05, ...r.pick([[RED, WHITE], [BLUE, WHITE], [GREEN, OCHRE], [WHITE, RED], [PLUM, OCHRE]] as const)); }
  for (let x = 0.6 * scale, k = 0; x < long - 0.7 * scale; k++) { if (k % 5 === 2) { rider(e, r, x + 0.75 * scale, foot, h * 0.72, 1, 0.34); x += 1.75 * scale; } else { person(e, r, x, foot, h * (r.chance(0.12) ? 0.66 : r.range(0.93, 1)), r.chance(0.8) ? 1 : -1, 0.36); x += r.range(0.56, 0.86) * scale; } }
  for (let x = 0; x < long; x += 0.35 * scale) e.limb(x, foot - 0.08 * scale, r.range(0.05, 0.12) * scale, x + 0.4 * scale, foot - 0.08 * scale, 0.09 * scale, 0.12, SAND);
}

/** The bronze on the base. */
export function frieze(w: number): Easel { const e = new Easel(w, Math.round((w * FRIEZE.high) / FRIEZE.long), w / FRIEZE.long); procession(e, FRIEZE.long, 0.13, 1.74, 1873); return e; }
/** One eighth of the capital: an eagle with open wings on a garland, leaves below. */
export function crown(w: number): Easel {
  const e = new Easel(w, Math.round((w * CROWN.high) / CROWN.long), w / CROWN.long), c = CROWN.long / 2;
  for (let k = -3; k <= 3; k++) { const x = c + k * 0.385, big = k % 2 === 0; e.chain([[x, 0, 0.17], [x, big ? 0.36 : 0.24, 0.165], [x, big ? 0.6 : 0.42, 0.09]], big ? 0.22 : 0.05, SAND, 6); e.limb(x, 0, 0.035, x, big ? 0.56 : 0.38, 0.02, big ? 0.62 : 0.4, SAND); }
  for (const s of [-1, 1]) {
    garland(e, Array.from({ length: 9 }, (_, i) => { const u = i / 8; return [c + s * (0.16 + u * 0.98), 0.98 - Math.sin(u * Math.PI * 0.94) * 0.24 + u * 0.2] as const; }), 0.085, 0.34, LEAF);
    // a wing: long feathers that hang from the arm, and short ones over them
    for (let i = 0; i < 9; i++) { const u = i / 8, x = c + s * (0.16 + u * 0.72), y = 1.62 + Math.sin(u * 2.1) * 0.4; e.limb(x, y, 0.075, x + s * (0.06 + u * 0.24), y - 0.5 - 0.18 * Math.sin(u * 2.4), 0.03, 0.2 + u * 0.05, SAND); e.limb(x, y, 0.07, x + s * 0.07, y - 0.24, 0.04, 0.4, SAND); }
    e.chain([[c + s * 0.12, 1.66, 0.08], [c + s * 0.42, 1.96, 0.075], [c + s * 0.86, 2.0, 0.05]], 0.5, SAND); e.limb(c + s * 0.09, 1.18, 0.055, c + s * 0.13, 0.96, 0.05, 0.5, SAND);
  }
  e.chain([[c, 1.16, 0.12], [c, 1.4, 0.18], [c, 1.7, 0.16], [c + 0.02, 1.92, 0.1]], 0.45, SAND, 5); e.chain([[c + 0.02, 1.96, 0.095], [c + 0.06, 2.06, 0.095]], 0.58, SAND); e.limb(c + 0.13, 2.05, 0.045, c + 0.22, 1.98, 0.014, 0.6, SAND); e.chain([[c - 0.05, 1.1, 0.07], [c, 0.86, 0.12]], 0.3, SAND, 4);
  return e;
}
/** Glass around the wall of the hall: people on their way to a feast, with flags and garlands above them. What nobody stands on stays gold. */
export function glass(w: number): Easel {
  const e = new Easel(w, Math.round((w * GLASS.high) / GLASS.long), w / GLASS.long); procession(e, GLASS.long, 0.42, 3.15, 1876);
  for (let k = 0; k < 16; k++) { const x = (k * GLASS.long) / 16; garland(e, Array.from({ length: 9 }, (_, i) => [x + (i / 8) * (GLASS.long / 16), 4.66 - Math.sin((i / 8) * Math.PI) * 0.34] as const), 0.1, 0.3, LEAF); e.limb(x, 4.66, 0.13, x, 4.66, 0.13, 0.5, RED); e.limb(x, 4.6, 0.05, x - 0.05, 4.2, 0.03, 0.4, RED); }
  return e;
}

/** For a shader: which way the surface leans (x to the right, y up), how far it stands out, and how open it is to the light. `deep` is what 1 stands for, in metres. */
export function relief({ w, h, per, high }: Easel, deep: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(w * h * 4), reach = Math.max(2, Math.round(per * 0.07)), soft = new Float32Array(w * h), n = reach * 2 + 1, by = 1 / n;
  // how high it is around a place: summed along the rows, then along the columns
  for (let j = 0; j < h; j++) { let sum = 0; for (let i = -reach; i <= reach; i++) sum += high[j * w + ((i + w) % w)]; for (let i = 0; i < w; i++) { soft[j * w + i] = sum * by; sum += high[j * w + ((i + reach + 1) % w)] - high[j * w + ((i - reach + w) % w)]; } }
  for (let i = 0; i < w; i++) { let sum = 0; const at = (j: number) => soft[Math.min(h - 1, Math.max(0, j)) * w + i]; for (let j = -reach; j <= reach; j++) sum += at(j); for (let j = 0; j < h; j++) { out[(j * w + i) * 4 + 3] = Math.min(255, Math.max(0, (0.6 + (high[j * w + i] - sum * by) * 1.5) * 255)); sum += at(j + reach + 1) - at(j - reach); } }
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
    const x = (high[j * w + ((i + w - 1) % w)] - high[j * w + ((i + 1) % w)]) * 0.5 * per * deep, y = (high[Math.max(0, j - 1) * w + i] - high[Math.min(h - 1, j + 1) * w + i]) * 0.5 * per * deep, l = 127.5 / Math.sqrt(x * x + y * y + 1);
    out[k] = 127.5 + x * l; out[k + 1] = 127.5 + y * l; out[k + 2] = high[j * w + i] * 255;
  }
  return out;
}

/** Crystals of red granite, 1.1 m of it: feldspar, quartz and dark mica. Repeats itself without a seam. */
function granite(size: number): HTMLCanvasElement {
  const el = document.createElement('canvas'), c = el.getContext('2d', { alpha: false })!, r = new Rng(17), tones = ['#6b4034', '#7b4c3d', '#59332a', '#8e6050', '#472821', '#a37d6c', '#3c2420', '#281b1a', '#181214', '#857570'];
  el.width = el.height = size; c.fillStyle = '#5b372d'; c.fillRect(0, 0, size, size); const k = size / 512;
  for (let i = 0; i < 6200; i++) {
    const x = r.next() * size, y = r.next() * size, a = (1.2 + r.next() ** 2 * 5) * k, turn = r.next() * 6.3; c.fillStyle = tones[Math.floor(r.next() ** 1.25 * tones.length)];
    const at = Array.from({ length: 5 }, (_, n) => { const w = turn + (n / 5) * 6.283, l = a * r.range(0.6, 1.2); return [Math.cos(w) * l, Math.sin(w) * l]; });
    for (const u of x < a * 2 ? [0, size] : x > size - a * 2 ? [0, -size] : [0]) for (const v of y < a * 2 ? [0, size] : y > size - a * 2 ? [0, -size] : [0]) { c.beginPath(); for (const [p, q] of at) c.lineTo(x + u + p, y + v + q); c.fill(); }
  }
  return el;
}

/** The pictures that are drawn point by point, for `k` times smaller ones: as wide as WIDE says. */
const WIDE = { frieze: 3072, crown: 384, glass: 2048 }, SHAPE = { frieze: FRIEZE, crown: CROWN, glass: GLASS };
type Drawn = keyof typeof WIDE;
export function columnPoints(name: Drawn, k: number): Uint8Array<ArrayBuffer> {
  const w = WIDE[name] / k; if (name === 'glass') return glass(w).ink; return name === 'frieze' ? relief(frieze(w), 0.24) : relief(crown(w), 0.3);
}
/** All pictures of the column. A weak chip gets them in half the size. `later` fills those that are drawn. */
export function columnArt(fine: boolean, anisotropy: number, later: (t: DataTexture, name: Drawn, k: number) => DataTexture) {
  const k = fine ? 1 : 2, ready = <T extends DataTexture | CanvasTexture>(t: T): T => { t.wrapS = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy; t.needsUpdate = true; return t; };
  const drawn = (name: Drawn) => { const w = WIDE[name] / k, { long, high } = SHAPE[name]; return { value: later(ready(new DataTexture(null, w, Math.round((w * high) / long), RGBAFormat)), name, k) }; }, stone = ready(new CanvasTexture(granite(512 / k)));
  stone.wrapT = RepeatWrapping; stone.colorSpace = SRGBColorSpace;
  return { tFrieze: drawn('frieze'), tCrown: drawn('crown'), tGlass: drawn('glass'), tStone: { value: stone } };
}
export type ColumnArt = ReturnType<typeof columnArt>;

/** Another graphics level. The shader holds on to the places of the pictures, so the new ones go into the same places, or it would show the small ones until the next start. */
export function changeArt(art: ColumnArt, anisotropy: number, next?: ColumnArt) {
  for (const k of Object.keys(art) as (keyof ColumnArt)[]) {
    if (next) { art[k].value.dispose(); art[k].value = next[k].value; }
    else if (art[k].value.anisotropy !== anisotropy) { art[k].value.anisotropy = anisotropy; /* one that is still being drawn goes to the chip by itself */ if (art[k].value.version) art[k].value.needsUpdate = true; }
  }
}
