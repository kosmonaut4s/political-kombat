/**
 * The robots that work in the streets, out of free models that are one single piece each (see README.md for where they are from and their licence).
 *
 *   node tools/workers/build.mjs <dir with mint-…/….glb> [trade …]
 *
 * Every model is cut into the parts that move, gets joints where a cut would show that it is hollow, and is thinned out twice: for whoever stands beside it and for everybody else. The pictures come from pictures.py.
 */
import { ball, level, oct, pack, read, SIZE, write } from './cut.mjs';

const [, , DIR, ...ONLY] = process.argv, OUT = new URL('../../public/assets/workers/', import.meta.url), { hypot, abs } = Math;
/** Metres in the model: x to its left, y up, z ahead. `part` says for the middle of a triangle what it belongs to, null for what is left out. `balls`: joints, each with its part, its middle and its radius. Where the parts turn stands in src/world/view/city/WorkerMoves.ts. */
const round = (x, z, a, b) => hypot(x - a, z - b), line = (y, z, [a, b], [c, d]) => { const k = Math.max(0, Math.min(1, ((y - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return hypot(y - a - (c - a) * k, z - b - (d - b) * k); };
const TRADES = {
  sweep: { file: 'street-sweeper-truck', near: 9000, far: 1900, parts: ['body', 'wheelFL', 'wheelFR', 'wheelBL', 'wheelBR', 'brushL', 'brushR'], part(x, y, z) {
    // its wiper: nobody looks out of it, there is a face, and `screen` closes what is behind it
    if (z > 0.6 && z < 0.78 && x > 0.03 && x < 0.29 && y > 0.004 && y < 0.24) return null; if (z > 0.694 && x > 0.03 && x < 0.29 && y > -0.05 && y < 0.01) return null;
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) { if (y < -0.425 && round(x, z, s * 0.317, 0.797) < 0.17) return `brush${n}`; if (x * s > 0.2) { if (round(y, z, -0.447, 0.293) < 0.158) return `wheelF${n}`; if (round(y, z, -0.447, -0.493) < 0.158) return `wheelB${n}`; } }
    return 'body';
  } },
  lamp: { file: 'warehouse-picking-robot', near: 9000, far: 1900, parts: ['body', 'wheelFL', 'wheelFR', 'wheelBL', 'wheelBR', 'turret', 'lower', 'upper', 'hand'], part(x, y, z) {
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) if (x * s > 0.225) { if (round(y, z, -0.826, 0.338) < 0.122) return `wheelF${n}`; if (round(y, z, -0.826, -0.415) < 0.122) return `wheelB${n}`; }
    if (z < -0.245 || y < -0.58 || y > 0.4) return 'body';
    if (z > 0.35 && y < 0.1 && y > -0.2) return 'hand';
    if (y > 0.115 || (z > 0.2 && y > -0.05) || (z < -0.07 && y > 0.06)) return 'upper';
    return abs(x) < 0.056 && (line(y, z, [-0.38, 0.04], [0.19, -0.155]) < 0.085 || round(y, z, -0.38, 0.04) < 0.165) && z > y * -0.4 - 0.2 ? 'lower' : 'turret';
  } },
  vote: { file: 'security-patrol-robot', near: 6500, far: 1500, parts: ['body'], part: () => 'body' },
  office: { file: 'service-robot', near: 7500, far: 1700, parts: ['body'], part: () => 'body' },
  demo: { file: 'white-humanoid-robot', near: 11000, far: 2600, parts: ['body', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'horn'], part(x, y, z) {
    const a = abs(x), n = x > 0 ? 'L' : 'R';
    if (y > 0.705 - (z < 0 ? 0.01 : 0.03) && a < 0.16) return 'head';
    // along the dark plates between chest and arm, and between belly and leg
    if (y > 0.13 ? a > (y > 0.5 ? 0.215 - (y - 0.5) * 0.28 : 0.215) : a > 0.3) return y > 0.335 ? `arm${n}` : y > 0.075 ? `fore${n}` : `hand${n}`;
    if (y > 0.115 - (0.2 - a) * 1.02) return 'body';
    return y > (z > 0.05 ? -0.315 : -0.365) ? `thigh${n}` : y > -0.8 - Math.max(0, z - 0.02) * 0.5 ? `shin${n}` : `foot${n}`;
  }, balls: [['head', 0, 0.675, -0.03, 0.082], ...[1, -1].flatMap((s) => { const n = s > 0 ? 'L' : 'R'; return [[`arm${n}`, s * 0.215, 0.585, -0.045, 0.088], [`fore${n}`, s * 0.311, 0.338, -0.065, 0.049], [`hand${n}`, s * 0.394, 0.078, 0.02, 0.031], [`thigh${n}`, s * 0.118, 0.03, 0.01, 0.098], [`shin${n}`, s * 0.165, -0.365, 0, 0.075], [`foot${n}`, s * 0.212, -0.81, -0.05, 0.05]]; })],
  // the loudspeaker stands on its right shoulder
  more: { file: 'megaphone', near: 2600, far: 420, part: 'horn', keep: (x, y) => !(y < -0.04 && x > -0.1), turn: ([x, y, z]) => [-0.215 - z, 0.79 + y, -0.02 - x * 1.0] } },
};

/** A smooth sheet through what the windscreen is where nothing lies on it: z as a sum of 1, y, y² and x². */
function screen(src, part, fine) {
  const on = []; for (let i = 0; i < src.at.length; i += 3) { const [x, y, z] = src.at.subarray(i, i + 3); if (z > 0.45 && src.look[i + 2] > 0.75 && x > -0.33 && x < 0.01 && y > 0.02 && y < 0.41) on.push([1, y, y * y, x * x, z]); }
  const m = Array.from({ length: 4 }, (_, r) => Array.from({ length: 5 }, (_, c) => on.reduce((s, e) => s + e[r] * e[c], 0))); for (let i = 0; i < 4; i++) { const d = m[i][i]; for (let c = i; c < 5; c++) m[i][c] /= d; for (let r = 0; r < 4; r++) if (r !== i) { const k = m[r][i]; for (let c = i; c < 5; c++) m[r][c] -= k * m[i][c]; } }
  const k = m.map((r) => r[4]), z = (x, y) => k[0] + k[1] * y + k[2] * y * y + k[3] * x * x, w = fine ? 8 : 2, h = fine ? 6 : 2, rows = [], at = (i, j) => { const x = -0.36 + (0.72 * i) / w, y = 0.002 + (0.426 * j) / h, l = [-2 * k[3] * x, -k[1] - 2 * k[2] * y, 1]; return [Math.round(x * SIZE), Math.round(y * SIZE), Math.round((z(x, y) - 0.004) * SIZE), part, 1, ...oct(...l), 0, 0]; };
  console.log('  windscreen from', on.length, 'corners:', k.map((v) => v.toFixed(3)).join(' ')); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; rows.push(q[0], q[1], q[2], q[0], q[2], q[3]); } return rows;
}
for (const [name, t] of Object.entries(TRADES)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const src = read(DIR, t.file), more = t.more && read(DIR, t.more.file), boxes = t.parts.map(() => [[9, 9, 9], [-9, -9, -9]]), levels = ['near', 'far'].map((which) => {
    const { rows, off } = level(src, t[which], t.part, t.parts, 0, which === 'far'); for (const [p, x, y, z, r] of t.balls ?? []) rows.push(...ball(t.parts.indexOf(p), [x, y, z], r, which === 'near')); if (name === 'sweep') rows.push(...screen(src, 0, which === 'near'));
    if (more) rows.push(...level(more, t.more[which], (...m) => (t.more.keep(...m) ? t.more.part : null), t.parts, 2, which === 'far', t.more.turn).rows);
    for (const r of rows) for (let c = 0; c < 3; c++) { const b = boxes[r[3]]; b[0][c] = Math.min(b[0][c], r[c] / SIZE); b[1][c] = Math.max(b[1][c], r[c] / SIZE); }
    console.log(name, which, rows.length / 3, 'triangles, off by', (off * 100).toFixed(2), '%'); return pack(rows);
  });
  console.log(name, write(OUT, name, { parts: t.parts, boxes: boxes.map((b) => b.map((v) => v.map((e) => +e.toFixed(3)))) }, levels), 'bytes', levels.map((l) => l.rows.length).join(' / '), 'corners');
  boxes.forEach((b, i) => console.log('   ', t.parts[i].padEnd(8), b.map((v) => v.map((e) => e.toFixed(2)).join(' ')).join('  …  ')));
}
