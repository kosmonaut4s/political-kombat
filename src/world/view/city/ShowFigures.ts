import { tr } from '@/i18n';
/** The figures are drawn on a sheet of this size; a step on it is half a metre in the sky. */
export const SHEET = { w: 320, h: 180, metre: 0.5 };
export type Pen = CanvasRenderingContext2D;
/** Where a part is in a frame: moved, turned and stretched around `hold`, and whether its lamps are down. */
type Move = readonly [x: number, y: number, turn?: number, wide?: number, high?: number, dark?: boolean];
/** Every part gets drones by its size. They keep their places in it while it moves. */
export interface Part { draw(c: Pen): void; hold?: readonly [number, number]; moves?: readonly Move[] }
/** `beats`: which frame, how many seconds it takes to get there, how long it stays. `turn`: seconds for going once around. */
export interface Figure { frames: number; parts: Part[]; beats: readonly (readonly [frame: number, move: number, stay: number])[]; turn?: number }

export const blob = (c: Pen, color: string, ...list: (readonly [number, number, number, number?, number?])[]) => { c.fillStyle = color; for (const [x, y, a, b = a, t = 0] of list) { c.beginPath(); c.ellipse(x, y, a, b, t, 0, 7); c.fill(); } };
export const area = (c: Pen, color: string, ...p: number[]) => { c.fillStyle = color; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
export const stroke = (c: Pen, color: string, wide: number, ...p: number[]) => { c.strokeStyle = color; c.lineWidth = wide; c.lineCap = c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
export const write = (c: Pen, text: string, font: string, x: number, y: number, wide: number) => { text = tr(text); c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(x, y); c.scale(wide / c.measureText(text).width, 1); c.fillText(text, 0, 0); c.restore(); };
export const again = <T,>(n: number, list: readonly T[]): T[] => Array.from({ length: n }, () => list).flat();
export const HEAVY = '900 104px "Arial Black", "Segoe UI Black", Arial, sans-serif', BOLD = '700 26px "Arial Narrow", Arial, sans-serif';

const letters: Figure = { frames: 1, beats: [[0, 0, 9]], parts: [{ draw: (c) => { const g = c.createLinearGradient(0, 0, 320, 0); g.addColorStop(0, '#00c8ff'); g.addColorStop(0.5, '#8a5cff'); g.addColorStop(1, '#ff2f92'); c.fillStyle = g; write(c, 'BERLIN', HEAVY, 160, 94, 314); } }] };

const heart: Figure = {
  frames: 2, beats: again(6, [[1, 0.28, 0.05], [0, 0.32, 0.05], [1, 0.26, 0.05], [0, 0.45, 0.35]]),
  parts: [{ hold: [160, 92], moves: [[0, 0], [0, 0, 0, 1.13, 1.13]], draw: (c) => { c.fillStyle = '#ff1440'; c.beginPath(); c.moveTo(160, 168); c.bezierCurveTo(128, 134, 72, 106, 72, 62); c.bezierCurveTo(72, 14, 140, 4, 160, 48); c.bezierCurveTo(180, 4, 248, 14, 248, 62); c.bezierCurveTo(248, 106, 192, 134, 160, 168); c.fill(); } }],
};

// the legs of one side swing against those of the other
const STEP: readonly number[] = [0.42, 0, -0.42, 0];
const leg = (x: number, color: string, from: number): Part => ({
  hold: [x, 98], moves: STEP.map((_, i) => [0, (i + from) % 4 === 1 ? -7 : 0, STEP[(i + from) % 4]] as const),
  draw: (c) => { stroke(c, color, 27, x, 104, x - 2, 146); blob(c, color, [x + 6, 157, 21, 10]); },
});
const bear: Figure = {
  frames: 4, beats: again(5, [[0, 0.44, 0], [1, 0.44, 0], [2, 0.44, 0], [3, 0.44, 0]]),
  parts: [
    leg(98, '#a03c00', 2), leg(196, '#a03c00', 0),
    { moves: [[0, 1], [0, -3], [0, 1], [0, -3]], draw: (c) => {
      blob(c, '#ff8a1a', [92, 82, 46, 38], [140, 80, 58, 36], [184, 78, 46, 42, -0.2], [44, 66, 8], [222, 62, 24, 26], [252, 60, 29, 27], [280, 71, 21, 13, 0.12], [236, 33, 10], [262, 32, 9]);
      blob(c, '#ffffff', [264, 54, 4.5]); blob(c, '#7fe8ff', [299, 66, 5, 4]);
    } },
    leg(76, '#ffa336', 0), leg(178, '#ffa336', 2),
  ],
};

const paragraph: Figure = { frames: 1, beats: [[0, 0, 9.5]], turn: 5.5, parts: [{ draw: (c) => { c.fillStyle = '#ffd23a'; write(c, '§', '700 196px Georgia, "Times New Roman", serif', 160, 86, 104); } }] };

const ballot: Figure = {
  frames: 3, beats: again(2, [[0, 1, 1.1], [1, 0.9, 0.15], [2, 0.5, 1.7]]),
  parts: [
    { draw: (c) => {
      area(c, '#0a6cff', 84, 92, 236, 92, 226, 176, 94, 176); area(c, '#25d6ff', 84, 92, 108, 72, 212, 72, 236, 92); area(c, '#000', 122, 78, 198, 78, 202, 86, 118, 86);
      c.globalCompositeOperation = 'destination-out'; area(c, '#000', 122, 78, 198, 78, 202, 86, 118, 86); blob(c, '#000', [160, 134, 31]); c.globalCompositeOperation = 'source-over';
    } },
    { hold: [160, 36], moves: [[0, -4], [0, 40, 0, 0.9, 0.45], [0, 98, 0, 0.62, 0.62]], draw: (c) => { stroke(c, '#ff2f6a', 13, 136, 12, 184, 60); stroke(c, '#ff2f6a', 13, 184, 12, 136, 60); } },
  ],
};

const wurst: Figure = {
  frames: 2, beats: [[0, 0, 2], ...again(3, [[1, 0.45, 0.25], [0, 0.6, 0.9]] as const)],
  parts: [
    { draw: (c) => { area(c, '#e8f4ff', 40, 112, 280, 112, 246, 168, 74, 168); for (const x of [80, 128, 176, 224]) area(c, '#ff2430', x - 7, 118, x + 11, 118, x + 9, 162, x - 3, 162); } },
    { draw: (c) => {
      for (const [i, x] of [76, 118, 160, 202, 244].entries()) { const y = i % 2 ? 78 : 88; blob(c, '#c8500e', [x, y, 27, 23, -0.3]); blob(c, '#ffb060', [x + 3, y - 1, 18, 15, -0.3]); }
      c.fillStyle = '#ff1a10'; c.beginPath(); c.moveTo(56, 72); c.bezierCurveTo(90, 44, 120, 78, 150, 58); c.bezierCurveTo(180, 44, 210, 74, 262, 62); c.bezierCurveTo(262, 84, 250, 92, 240, 80); c.bezierCurveTo(226, 74, 222, 106, 212, 100); c.bezierCurveTo(200, 78, 170, 74, 158, 86); c.bezierCurveTo(150, 110, 138, 96, 132, 82); c.bezierCurveTo(112, 76, 98, 104, 90, 96); c.bezierCurveTo(84, 78, 66, 88, 56, 72); c.fill();
    } },
    { moves: [[14, -16], [0, 6]], draw: (c) => { stroke(c, '#7fe8ff', 7, 214, 34, 252, 4); stroke(c, '#7fe8ff', 5, 214, 34, 196, 56); stroke(c, '#7fe8ff', 5, 208, 27, 186, 46); stroke(c, '#7fe8ff', 5, 221, 42, 207, 65); } },
  ],
};

const stamp: Figure = {
  frames: 3, beats: again(2, [[0, 0.9, 0.7], [1, 0.32, 0.4], [2, 0.7, 2.6]]),
  parts: [
    { draw: (c) => { stroke(c, '#9fc4ff', 4, 62, 92, 258, 92, 258, 176, 62, 176, 62, 92); for (const [y, x] of [[104, 150], [114, 236], [163, 190]]) stroke(c, '#4a78c8', 3, 76, y, x, y); } },
    { moves: [[0, 0], [0, 54], [66, -8, 0.32]], hold: [160, 40], draw: (c) => { blob(c, '#ff9a3c', [160, 14, 15, 13]); area(c, '#ff9a3c', 153, 20, 167, 20, 172, 52, 148, 52); area(c, '#ffd08a', 112, 52, 208, 52, 208, 68, 112, 68); } },
    // until it is printed the writing waits in the foot of the stamp
    { hold: [160, 138], moves: [[0, -72, 0, 0.62, 0.12, true], [0, -16, 0, 0.62, 0.12, true], [0, 0, -0.1]], draw: (c) => { c.fillStyle = '#ff1c3c'; write(c, 'ABGELEHNT', BOLD, 160, 139, 142); c.strokeStyle = '#ff1c3c'; c.lineWidth = 4; c.strokeRect(78, 121, 164, 35); } },
  ],
};

const arcs = (c: Pen) => { c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = '#35e0ff'; for (const r of [26, 42, 58]) for (const a of [0, Math.PI]) { c.beginPath(); c.arc(160, 22, r, a - 0.5, a + 0.5); c.stroke(); } };
const tower: Figure = {
  frames: 2, beats: again(5, [[1, 0.8, 0.1], [0, 0.8, 0.1]]),
  parts: [
    { draw: (c) => {
      area(c, '#dfe8ff', 151, 176, 169, 176, 164, 88, 156, 88); area(c, '#dfe8ff', 157, 60, 163, 60, 162, 36, 158, 36); blob(c, '#9fd8ff', [160, 73, 20, 19]); area(c, '#ff4a7a', 139, 71, 181, 71, 181, 77, 139, 77);
      for (let i = 0; i < 5; i++) area(c, i % 2 ? '#ffffff' : '#ff2a3a', 158, 36 - i * 7, 162, 36 - i * 7, 162, 29 - i * 7, 158, 29 - i * 7);
    } },
    // a dome on the left and the gate on the right
    { draw: (c) => {
      const V = '#8a45ff'; area(c, V, 16, 176, 16, 146, 124, 146, 124, 176); c.beginPath(); c.arc(70, 146, 33, Math.PI, 0); c.fill(); area(c, V, 66, 116, 66, 98, 74, 98, 74, 116);
      for (const x of [16, 110]) { area(c, V, x, 146, x, 128, x + 14, 128, x + 14, 146); blob(c, V, [x + 7, 128, 7, 8]); }
      area(c, V, 196, 142, 196, 128, 300, 128, 300, 142); area(c, V, 214, 128, 214, 118, 282, 118, 282, 128); blob(c, '#25d6ff', [248, 108, 12, 9]); for (let x = 198; x < 300; x += 18.4) area(c, V, x, 142, x + 8, 142, x + 8, 176, x, 176);
    } },
    { hold: [160, 22], moves: [[0, 0, 0, 0.8, 0.8], [0, 0, 0, 1.35, 1.35]], draw: arcs },
  ],
};

const smile: Figure = {
  frames: 2, beats: [[0, 0, 3.4], [1, 0.22, 0.3], [0, 0.25, 2.2], [1, 0.22, 0.12], [0, 0.22, 0.12], [1, 0.22, 0.3], [0, 0.25, 2]],
  parts: [
    { draw: (c) => {
      c.strokeStyle = '#ffcf1a'; c.lineWidth = 13; c.beginPath(); c.arc(160, 90, 80, 0, 7); c.stroke(); blob(c, '#ffffff', [132, 68, 10, 16]);
      c.fillStyle = '#ff7a1a'; c.beginPath(); c.arc(160, 98, 50, 0.12, Math.PI - 0.12); c.quadraticCurveTo(160, 124, 210, 104); c.fill();
    } },
    { hold: [188, 70], moves: [[0, 0], [0, 3, 0, 1.5, 0.16]], draw: (c) => blob(c, '#ffffff', [188, 68, 10, 16]) },
  ],
};

export const FIGURES: readonly Figure[] = [letters, bear, heart, ballot, tower, stamp, smile, paragraph, wurst];

/** Pixels for a step on the sheet, and the least that two drones keep between them: closer together they would melt into one glaring patch. */
const FINE = 2, W = SHEET.w * FINE, H = SHEET.h * FINE, APART = 5.6;
interface Drawing { data: Uint8ClampedArray; full: number }
function drawn(c: Pen, draw: (c: Pen) => void): Drawing {
  c.setTransform(FINE, 0, 0, FINE, 0, 0); c.clearRect(0, 0, SHEET.w, SHEET.h); draw(c);
  const { data } = c.getImageData(0, 0, W, H); let full = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 127) full++;
  return { data, full };
}
/** Places for at most `n` drones in a drawing: evenly along every contour, and a honeycomb inside. x, y and colour in turn; what is on a contour has 65536 more. */
function* places({ data, full }: Drawing, n: number): Generator<void, number[]> {
  const rgb = (i: number) => ((data[i * 4] >> 3) << 11) | ((data[i * 4 + 1] >> 2) << 5) | (data[i * 4 + 2] >> 3), on = (i: number) => data[i * 4 + 3] > 127;
  const other = (i: number, k: number) => !on(k) || Math.abs(data[i * 4] - data[k * 4]) + Math.abs(data[i * 4 + 1] - data[k * 4 + 1]) + Math.abs(data[i * 4 + 2] - data[k * 4 + 2]) > 70;
  const rim = new Uint8Array(W * H), rims: number[] = [];
  for (let y = 1, i = W; y < H - 1; y++) for (let x = 0; x < W; x++, i++) if (x && x < W - 1 && on(i) && (other(i, i - 1) || !on(i + 1) || other(i, i - W) || !on(i + W))) { rim[i] = 1; rims.push(i); }
  const around = [1, W, -1, -W, W + 1, W - 1, -W - 1, 1 - W], seen = new Uint8Array(W * H);
  const spread = (gap: number): number[] => {
    const out: number[] = [], side = gap * 0.72, cols = Math.ceil(W / side) + 1, grid = new Int32Array(cols * (Math.ceil(H / side) + 1));
    const free = (x: number, y: number, least: number) => {
      const gx = Math.floor(x / side), gy = Math.floor(y / side);
      for (let j = Math.max(0, gy - 2); j <= gy + 2; j++) for (let i = Math.max(0, gx - 2); i <= gx + 2; i++) { const o = grid[j * cols + i]; if (o && (out[o - 1] - x) ** 2 + (out[o] - y) ** 2 < least * least) return false; }
      return true;
    };
    const put = (x: number, y: number, i: number, edge: number) => { grid[Math.floor(y / side) * cols + Math.floor(x / side)] = out.length + 1; out.push(x, y, rgb(i) + edge); };
    seen.fill(0);
    for (const start of rims) for (let at = start, way = gap; at && !seen[at];) {
      seen[at] = 1;
      if (way >= gap) { const x = at % W, y = Math.floor(at / W); if (free(x, y, gap * 0.74)) { put(x, y, at, 65536); way = 0; } }
      let next = 0; for (let k = 0; k < 8 && !next; k++) if (rim[at + around[k]] && !seen[at + around[k]]) { next = at + around[k]; way += k < 4 ? 1 : 1.414; }
      at = next;
    }
    for (let y = gap / 2, row = 0; y < H - 1; y += gap * 0.866, row++) for (let x = row % 2 ? gap : gap / 2; x < W - 1; x += gap) { const i = Math.floor(y) * W + Math.floor(x); if (on(i) && free(x, y, gap * 0.8)) put(x, y, i, 0); }
    return out;
  };
  let gap = Math.max(APART, Math.sqrt((full + rims.length * 2) / n)), all = spread(gap);
  yield;
  for (let k = 0; k < 6 && (all.length > n * 3 || (all.length < n * 2.88 && gap > APART)); k++) { gap = Math.max(APART, gap * Math.sqrt(all.length / (n * (2.94 - k * 0.02)))); all = spread(gap); yield; }
  return all.slice(0, n * 3);
}

const SKY: Part = { draw: () => undefined }, STAR = (3 << 11) | (9 << 5) | 9;
/** How far along a curve that fills the sheet a place is: drones that are close to each other fly to places that are close to each other. */
function along(x: number, y: number): number {
  let d = 0, px = Math.max(0, Math.min(255, Math.floor((x / SHEET.w) * 256))), py = Math.max(0, Math.min(255, Math.floor((y / SHEET.w) * 256)));
  for (let s = 128; s > 0; s >>= 1) { const rx = px & s ? 1 : 0, ry = py & s ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { px = 255 - px; py = 255 - py; } [px, py] = [py, px]; } }
  return d;
}

/** First row of every figure in the picture of places; row 0 is where they wait. */
export const ROWS: readonly number[] = FIGURES.map((_, i) => rowsOf(FIGURES.slice(0, i)));
export const ALL_ROWS = rowsOf(FIGURES);
export function rowsOf(figures: readonly Figure[]): number { return 1 + figures.reduce((n, f) => n + f.frames, 0); }

/** Fills the picture of places for `n` drones: x and y in metres from the middle, nothing, colour. It stops again and again, so that it can be spread over many pictures. */
export function* rehearse(n: number, out: Float32Array, figures: readonly Figure[] = FIGURES): Generator<void> {
  const el = document.createElement('canvas'); el.width = W; el.height = H;
  const c = el.getContext('2d', { willReadFrequently: true })!, side = Math.ceil(Math.sqrt(n * 1.8));
  for (let i = 0; i < n; i++) out.set([((i % side) / side - 0.5) * 90, -130, (Math.floor(i / side) / side) * 80 - 20, 0], i * 4);
  let first = 1;
  for (const { parts, frames } of figures) {
    const list: { x: number; y: number; color: number; part: Part; at: number }[] = [], all: Drawing[] = [];
    for (const p of parts) { all.push(drawn(c, p.draw)); yield; }
    const whole = all.reduce((v, a) => v + a.full, 0);
    for (const [i, part] of parts.entries()) {
      const p = yield* places(all[i], Math.floor((n * all[i].full) / whole));
      for (let j = 0; j < p.length; j += 3) list.push({ x: p[j] / FINE, y: p[j + 1] / FINE, color: p[j + 2], part, at: along(p[j] / FINE, p[j + 1] / FINE) });
      yield;
    }
    // those that are left over are faint stars around the figure
    for (let i = 0; list.length < n; i++) { const a = i * 0.7548777 * 2 * Math.PI, r = 78 + 118 * ((i * 0.5698403) % 1), x = 160 + Math.cos(a) * r, y = 90 + Math.sin(a) * r * 0.62; list.push({ x, y, color: STAR, part: SKY, at: along(x, y) }); }
    list.sort((a, b) => a.at - b.at);
    for (let f = 0; f < frames; f++) for (const [i, { x, y, color, part: { hold: [hx, hy] = [160, 90], moves } }] of list.entries()) {
      const [dx, dy, turn = 0, wide = 1, high = 1, dark] = moves?.[f] ?? [0, 0], px = (x - hx) * wide, py = (y - hy) * high, s = Math.sin(turn), q = Math.cos(turn);
      out.set([(hx + dx + px * q - py * s - SHEET.w / 2) * SHEET.metre, (SHEET.h / 2 - hy - dy - px * s - py * q) * SHEET.metre, 0, dark ? STAR : color], ((first + f) * n + i) * 4);
    }
    first += frames; yield;
  }
}
