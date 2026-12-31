import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping } from 'three';

type P = readonly [number, number];
const TAU = Math.PI * 2;

/** Draws with light on a square of 0..1, y downwards. Red is how bright a line is, green how far along the drawing one is there: the wall lights it up in that order. */
class Pen {
  private c: CanvasRenderingContext2D;
  private n: number;
  constructor(c: CanvasRenderingContext2D, n: number) { this.c = c; this.n = n; c.globalCompositeOperation = 'lighten'; c.lineCap = 'round'; c.lineJoin = 'round'; }
  /** `from`..`to`: the share of the drawing that this line is. */
  line(points: readonly P[], o: { w?: number; from?: number; to?: number; b?: number } = {}): this {
    const { w = 0.014, from = 0, to = 1, b = 1 } = o, { c, n } = this, far = [0];
    for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    c.lineWidth = w * n;
    for (let i = 1; i < points.length; i++) {
      const parts = Math.max(1, Math.ceil((far[i] - far[i - 1]) / 0.03)), [ax, ay] = points[i - 1], [bx, by] = points[i];
      for (let k = 0; k < parts; k++) {
        const at = (u: number): P => [(ax + (bx - ax) * u) * n, (ay + (by - ay) * u) * n], s = from + (to - from) * ((far[i - 1] + (far[i] - far[i - 1]) * (k / parts)) / far.at(-1)!);
        c.strokeStyle = `rgb(${Math.round(255 * b)},${Math.round(255 * b * s)},0)`; c.beginPath(); c.moveTo(...at(k / parts)); c.lineTo(...at((k + 1) / parts)); c.stroke();
      }
    }
    return this;
  }
  arc(x: number, y: number, r: number, a: number, b: number, o: Parameters<Pen['line']>[1] & { flat?: number } = {}): this {
    const k = Math.max(6, Math.ceil(Math.abs(b - a) * 14));
    return this.line(Array.from({ length: k + 1 }, (_, i) => { const t = a + ((b - a) * i) / k; return [x + Math.cos(t) * r, y + Math.sin(t) * r * (o.flat ?? 1)] as const; }), o);
  }
  /** A filled shape, all of it at the same moment. */
  fill(points: readonly P[], at = 0.5, b = 1): this {
    const { c, n } = this; c.fillStyle = `rgb(${Math.round(255 * b)},${Math.round(255 * b * at)},0)`; c.beginPath(); points.forEach(([x, y], i) => { if (i) c.lineTo(x * n, y * n); else c.moveTo(x * n, y * n); }); c.fill(); return this;
  }
  word(t: string, y: number, high: number, at = 0.5): this { const { c, n } = this; c.fillStyle = `rgb(255,${Math.round(255 * at)},0)`; c.font = `italic 900 ${high * n}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, n / 2, y * n); return this; }
}

const kite = (r: number, y = 0.5): P[] => [[0.5, y - r * 1.12], [0.5 + r, y], [0.5, y + r * 1.12], [0.5 - r, y], [0.5, y - r * 1.12]];
const wave = (y: number, high: number, n: number, x0 = 0.08, x1 = 0.92): P[] => Array.from({ length: 49 }, (_, i) => [x0 + ((x1 - x0) * i) / 48, y + Math.sin((i / 48) * TAU * n) * high] as const);
const star = (x: number, y: number, a: number, b: number, n: number, turn = -Math.PI / 2): P[] => Array.from({ length: n * 2 + 1 }, (_, i) => { const r = i % 2 ? b : a, t = turn + (i * Math.PI) / n; return [x + Math.cos(t) * r, y + Math.sin(t) * r] as const; });

/** What hangs in light behind somebody: something they are known for, never the sign of a party or a state. */
export const EMBLEMS = {
  /** hands put together */
  raute: (p) => { p.line(kite(0.42)).line(kite(0.32), { w: 0.008, b: 0.7 }).line(kite(0.2), { w: 0.022 }).fill(kite(0.07)); },
  /** a speech bubble with nothing in it */
  silence: (p) => { p.line([[0.2, 0.18], [0.8, 0.18], [0.92, 0.3], [0.92, 0.58], [0.8, 0.7], [0.46, 0.7], [0.3, 0.88], [0.32, 0.7], [0.2, 0.7], [0.08, 0.58], [0.08, 0.3], [0.2, 0.18]], { w: 0.018 }); for (const [i, x] of [0.32, 0.5, 0.68].entries()) p.arc(x, 0.44, 0.03, 0, TAU, { w: 0.05, from: 0.3 + i * 0.25, to: 0.32 + i * 0.25 }); },
  /** upwards, and quickly please */
  upwards: (p) => { for (const [i, y] of [0.78, 0.56, 0.34].entries()) p.line([[0.18, y], [0.5, y - 0.24], [0.82, y]], { w: 0.018 + i * 0.012, from: i * 0.33, to: i * 0.33 + 0.3 }); },
  /** the sun over the sea */
  coast: (p) => { p.arc(0.5, 0.46, 0.26, Math.PI * 0.94, Math.PI * 2.06, { w: 0.02 }); for (let i = 0; i < 9; i++) { const a = Math.PI * (1.04 + i * 0.115); p.line([[0.5 + Math.cos(a) * 0.32, 0.46 + Math.sin(a) * 0.32], [0.5 + Math.cos(a) * 0.4, 0.46 + Math.sin(a) * 0.4]], { from: i / 9, to: i / 9 + 0.1 }); } for (const [i, y] of [0.58, 0.68, 0.78].entries()) p.line(wave(y, 0.022, 3 - i * 0.5, 0.06 + i * 0.07, 0.94 - i * 0.07), { w: 0.018 - i * 0.003 }); },
  /** mountains */
  alps: (p) => { p.line([[0.03, 0.78], [0.2, 0.5], [0.28, 0.6], [0.5, 0.18], [0.66, 0.48], [0.75, 0.36], [0.97, 0.78]], { w: 0.022 }).line([[0.38, 0.41], [0.45, 0.47], [0.5, 0.4], [0.56, 0.48], [0.63, 0.42]], { b: 0.8 }).line([[0.03, 0.85], [0.97, 0.85]], { w: 0.01, b: 0.6 }); },
  /** a price that goes everywhere */
  price: (p) => { for (let i = 0; i < 6; i++) p.line([[0.08, 0.2 + i * 0.12], [0.92, 0.2 + i * 0.12]], { w: 0.004, b: 0.35 }); p.line([[0.08, 0.62], [0.2, 0.44], [0.3, 0.54], [0.42, 0.26], [0.54, 0.5], [0.64, 0.4], [0.78, 0.72], [0.92, 0.8]], { w: 0.022 }).line([[0.83, 0.84], [0.92, 0.8], [0.88, 0.71]], { w: 0.022, from: 0.95 }); },
  /** round the world */
  globe: (p) => { p.arc(0.5, 0.5, 0.34, 0, TAU, { w: 0.02 }); for (const s of [0.36, 0.76]) p.line(Array.from({ length: 41 }, (_, i) => [0.5 + Math.cos((i / 40) * TAU) * 0.34 * s, 0.5 + Math.sin((i / 40) * TAU) * 0.34] as const), { w: 0.008, b: 0.7 }); for (const y of [-0.18, 0, 0.18]) { const w = Math.sqrt(0.34 ** 2 - y * y); p.line([[0.5 - w, 0.5 + y], [0.5 + w, 0.5 + y]], { w: 0.008, b: 0.7 }); } p.arc(0.5, 0.5, 0.46, 0.35, TAU - 0.1, { w: 0.014, flat: 0.34 }); p.fill([[0.93, 0.47], [0.99, 0.51], [0.92, 0.55]], 1); },
  /** a stopwatch that has never been in debt */
  zero: (p) => { p.arc(0.5, 0.54, 0.36, -Math.PI / 2, Math.PI * 1.5, { w: 0.02 }).line([[0.5, 0.17], [0.5, 0.08]], { w: 0.04 }).line([[0.43, 0.075], [0.57, 0.075]], { w: 0.03 }); for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU - Math.PI / 2, r = i % 6 ? 0.31 : 0.28; p.line([[0.5 + Math.cos(a) * r, 0.54 + Math.sin(a) * r], [0.5 + Math.cos(a) * 0.33, 0.54 + Math.sin(a) * 0.33]], { w: 0.008, from: i / 24, to: i / 24 + 0.03 }); } p.line(Array.from({ length: 41 }, (_, i) => [0.5 + Math.cos((i / 40) * TAU) * 0.1, 0.54 + Math.sin((i / 40) * TAU) * 0.16] as const), { w: 0.045 }); },
  /** straight on, wherever that is */
  road: (p) => { p.line([[0.06, 0.92], [0.42, 0.3]], { w: 0.022 }).line([[0.94, 0.92], [0.58, 0.3]], { w: 0.022 }); for (const [i, [y, l, w]] of ([[0.9, 0.13, 0.036], [0.7, 0.1, 0.028], [0.54, 0.07, 0.02], [0.42, 0.05, 0.014]] as const).entries()) p.line([[0.5, y], [0.5, y - l]], { w, from: i * 0.2, to: i * 0.2 + 0.18 }); p.line([[0.34, 0.24], [0.5, 0.08], [0.66, 0.24]], { w: 0.034, from: 0.85 }); },
  /** one that has become two */
  split: (p) => { p.arc(0.46, 0.52, 0.36, Math.PI * 0.56, Math.PI * 1.4, { w: 0.024 }).arc(0.54, 0.48, 0.36, Math.PI * -0.44, Math.PI * 0.4, { w: 0.024 }).line([[0.58, 0.06], [0.44, 0.36], [0.57, 0.44], [0.4, 0.94]], { w: 0.018 }); },
  /** he quotes, himself above all */
  quotes: (p) => { for (const [i, x] of [0.22, 0.58].entries()) p.line([[x + 0.18, 0.26], [x, 0.42], [x, 0.66], [x + 0.2, 0.66], [x + 0.2, 0.46], [x + 0.06, 0.46], [x + 0.18, 0.26]], { w: 0.03, from: i * 0.5, to: i * 0.5 + 0.45 }); for (const r of [0.44, 0.49]) p.arc(0.5, 0.48, r, -0.5, 0.5, { w: 0.008, b: 0.6 }).arc(0.5, 0.48, r, Math.PI - 0.5, Math.PI + 0.5, { w: 0.008, b: 0.6 }); },
  /** a heart that worries */
  pulse: (p) => { p.arc(0.5, 0.5, 0.43, 0, TAU, { w: 0.01, b: 0.7 }).line([[0.02, 0.52], [0.28, 0.52], [0.34, 0.44], [0.4, 0.52], [0.45, 0.6], [0.51, 0.16], [0.58, 0.84], [0.63, 0.52], [0.72, 0.52], [0.78, 0.46], [0.83, 0.52], [0.98, 0.52]], { w: 0.024 }); },
  /** the light at the front of the stage */
  stage: (p) => { p.line(star(0.5, 0.45, 0.34, 0.145, 5), { w: 0.022 }).line(star(0.5, 0.45, 0.2, 0.085, 5), { w: 0.008, b: 0.7 }); for (let i = 0; i < 9; i++) p.arc(0.14 + i * 0.09, 0.88, 0.014, 0, TAU, { w: 0.026, from: i / 9, to: i / 9 + 0.05 }); },
  /** frost on the window */
  crystal: (p) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU - Math.PI / 2, at = (r: number, d = 0): P => [0.5 + Math.cos(a) * r - Math.sin(a) * d, 0.5 + Math.sin(a) * r + Math.cos(a) * d]; p.line([at(0.03), at(0.44)], { w: 0.018 }); for (const [r, l] of [[0.16, 0.08], [0.26, 0.11], [0.35, 0.07]] as const) p.line([at(r + l, l), at(r), at(r + l, -l)], { w: 0.012, from: r * 2, to: r * 2 + 0.15 }); } },
  /** hole in one, he says */
  golf: (p) => { p.line([[0.62, 0.84], [0.62, 0.14]], { w: 0.016 }).fill([[0.63, 0.14], [0.9, 0.24], [0.63, 0.35]], 0.9).arc(0.62, 0.86, 0.13, 0, TAU, { w: 0.012, flat: 0.28 }); p.line(Array.from({ length: 33 }, (_, i) => { const u = i / 32; return [0.06 + u * 0.54, 0.84 - Math.sin(u * Math.PI) * 0.56] as const; }), { w: 0.012 }).arc(0.06, 0.84, 0.018, 0, TAU, { w: 0.03, from: 0, to: 0.02 }); },
  /** nobody is there yet */
  open: (p) => { p.word('?', 0.52, 0.72).arc(0.5, 0.5, 0.45, 0, TAU, { w: 0.01, b: 0.6 }); },
} satisfies Record<string, (p: Pen) => void>;
export type EmblemId = keyof typeof EMBLEMS;

/** What runs over the whole wall behind it, a tile of 1 by 1 that goes on in both directions. */
const TILES = {
  lozenge: (c, n) => { c.fillStyle = '#fff'; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]] as const) { c.beginPath(); c.moveTo(x * n, (y - 0.46) * n); c.lineTo((x + 0.23) * n, y * n); c.lineTo(x * n, (y + 0.46) * n); c.lineTo((x - 0.23) * n, y * n); c.fill(); } },
  lines: (c, n) => { for (let i = 0; i < 8; i++) { c.fillStyle = `rgba(255,255,255,${[1, 0.3, 0.6, 0.2, 0.9, 0.35, 0.5, 0.25][i]})`; c.fillRect(0, (i / 8) * n, n, n * 0.03); } },
  bars: (c, n) => { c.lineWidth = n * 0.12; for (const x of [-1, -0.5, 0, 0.5, 1]) { c.globalAlpha = x % 1 ? 0.45 : 1; c.beginPath(); c.moveTo(x * n, n); c.lineTo((x + 1) * n, 0); c.stroke(); } },
  waves: (c, n) => { c.lineWidth = n * 0.035; for (let i = 0; i < 4; i++) { c.globalAlpha = i % 2 ? 0.45 : 1; c.beginPath(); for (let x = -8; x <= n + 8; x += 4) c.lineTo(x, ((i + 0.5) / 4) * n + Math.sin((x / n) * TAU) * n * 0.05); c.stroke(); } },
  grid: (c, n) => { c.lineWidth = n * 0.018; for (let i = 0; i < 4; i++) { const v = ((i + 0.5) / 4) * n; c.globalAlpha = i ? 0.35 : 1; c.beginPath(); c.moveTo(v, 0); c.lineTo(v, n); c.moveTo(0, v); c.lineTo(n, v); c.stroke(); } },
  dots: (c, n) => { c.fillStyle = '#fff'; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc((((i % 4) + 0.5) / 4) * n, ((Math.floor(i / 4) + 0.5) / 4) * n, n * (i % 5 ? 0.025 : 0.05), 0, TAU); c.fill(); } },
  dashes: (c, n) => { for (let i = 0; i < 9; i++) { const x = (i * 0.37) % 1, w = 0.18 + ((i * 7) % 5) * 0.08; c.fillStyle = `rgba(255,255,255,${0.35 + ((i * 3) % 4) * 0.2})`; for (const o of [0, -1]) c.fillRect((x + o) * n, ((i + 0.4) / 9) * n, w * n, n * 0.025); } },
  chevrons: (c, n) => { c.lineWidth = n * 0.08; for (const x of [-0.5, 0, 0.5, 1]) { c.globalAlpha = x % 1 ? 0.4 : 1; c.beginPath(); c.moveTo(x * n, 0); c.lineTo((x + 0.3) * n, n / 2); c.lineTo(x * n, n); c.stroke(); } },
  plus: (c, n) => { c.fillStyle = '#fff'; for (const [x, y, s] of [[0.25, 0.25, 0.09], [0.75, 0.75, 0.09], [0.75, 0.25, 0.045], [0.25, 0.75, 0.045]] as const) { c.fillRect((x - s) * n, (y - s / 4) * n, s * 2 * n, (s / 2) * n); c.fillRect((x - s / 4) * n, (y - s) * n, (s / 2) * n, s * 2 * n); } },
  stars: (c, n) => { c.fillStyle = '#fff'; for (const [x, y, s] of [[0.22, 0.3, 0.09], [0.7, 0.18, 0.05], [0.6, 0.66, 0.1], [0.14, 0.8, 0.05], [0.88, 0.84, 0.06]] as const) { c.beginPath(); for (const [px, py] of star(x, y, s, s * 0.4, 5)) c.lineTo(px * n, py * n); c.fill(); } },
  shards: (c, n) => { c.lineWidth = n * 0.02; c.beginPath(); for (const [a, b] of [[[0, 0.2], [0.4, 0.35]], [[0.4, 0.35], [0.55, 0]], [[0.4, 0.35], [0.7, 0.7]], [[0.7, 0.7], [1, 0.2]], [[0.7, 0.7], [0.55, 1]], [[0.4, 0.35], [0.12, 0.8]], [[0.12, 0.8], [0, 0.95]], [[0.12, 0.8], [0.55, 1]], [[1, 0.95], [0.7, 0.7]]] as const) { c.moveTo(a[0] * n, a[1] * n); c.lineTo(b[0] * n, b[1] * n); } c.stroke(); },
} satisfies Record<string, (c: CanvasRenderingContext2D, n: number) => void>;
export type TileId = keyof typeof TILES;

function sheet(n: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
  const c = canvas.getContext('2d')!; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); draw(c);
  const t = new CanvasTexture(canvas); t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; return t;
}
export const emblem = (id: EmblemId, n: number): CanvasTexture => sheet(n, (c) => (EMBLEMS[id] as (p: Pen) => void)(new Pen(c, n)));
export function tile(id: TileId): CanvasTexture { const t = sheet(256, (c) => { c.strokeStyle = c.fillStyle = '#fff'; TILES[id](c, 256); }); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4; return t; }
