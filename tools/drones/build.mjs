/**
 * The drones with a job, the port they start from, and what they bring, out of free models that are one single piece each (see README.md for where they are from and their licence).
 *
 *   node tools/drones/build.mjs <dir with mint-…/….glb> [name …]
 *
 * Works like tools/workers/build.mjs and shares its tools. The pictures come from tools/workers/pictures.py with the word `drones` at the end.
 */
import { ball, level, pack, read, SIZE, write } from '../workers/cut.mjs';

const [, , DIR, ...ONLY] = process.argv, OUT = new URL('../../public/assets/drones/', import.meta.url), { abs, hypot } = Math;
/** x to its left, y up, z ahead, in the metres of the model. Where the parts turn stands in src/world/view/city/Gears.ts. */
const rotors = ['rotorFL', 'rotorFR', 'rotorBL', 'rotorBR'], rotor = (x, z) => `rotor${z > 0 ? 'F' : 'B'}${x > 0 ? 'L' : 'R'}`;
const quad = (x, y, z) => (y > 0.262 && hypot(abs(x) - 0.637, abs(z) - 0.483) < 0.43 && abs(x) > 0.27 ? rotor(x, z) : null);
const MODELS = {
  // the one that films, and that somebody can fly: its camera hangs in a ring and always looks where it should
  film: { file: 'quadcopter-drone', near: 9000, far: 1700, parts: ['body', 'eye', ...rotors], part: (x, y, z) => quad(x, y, z) ?? (abs(x) < 0.16 && y < -0.065 && z > 0.07 ? 'eye' : 'body') },
  // the one of the press: without legs, and with a camera as large as those on a shoulder below it
  press: { file: 'quadcopter-drone', near: 7500, far: 1400, parts: ['body', 'eye', ...rotors], part: (x, y, z) => quad(x, y, z) ?? (y < 0.035 && (abs(x) < 0.45 || y < -0.02) ? (abs(x) < 0.09 && y > -0.045 && z > 0.07 ? 'body' : null) : 'body'),
    more: { file: 'professional-video-camera', near: 6500, far: 900, part: 'eye', keep: () => true, turn: ([x, y, z]) => [(x + 0.15) * 0.52, -0.335 + y * 0.52, 0.06 + z * 0.52] }, balls: [['body', 0, -0.045, 0.19, 0.05]] },
  parcel: { file: 'package-delivery-drone', near: 9000, far: 1700, parts: ['body', ...rotors], part(x, y, z) {
    if (y > 0.345 && hypot(abs(x) - 0.545, abs(z) - 0.56) < 0.6 && (abs(x) > 0.3 || abs(z) > 0.3 || y > 0.352)) return rotor(x, z);
    // its own parcel is another one: that one can be let down and opens
    return y < -0.028 && abs(x) < 0.262 && abs(z) < 0.215 ? null : 'body';
  } },
  box: { file: 'open-cardboard-box', near: 5400, far: 1100, parts: ['body', 'flapL', 'flapR', 'flapF', 'flapB'], part: (x, y, z) => (y > 0.44 && abs(x) > 0.552 ? (x > 0 ? 'flapL' : 'flapR') : y > 0.44 && abs(z) > 0.552 ? (z > 0 ? 'flapF' : 'flapB') : 'body') },
  pad: { file: 'sci-fi-teleporter-pad', near: 5000, far: 800 },
  desk: { file: 'sci-fi-computer-terminal', near: 9000, far: 1500 },
  // the small ones that draw in the sky
  spark: { file: 'sci-fi-hover-drone', near: 5200, far: 600 },
  // what is promised before an election
  ...Object.fromEntries(Object.entries({ crown: 'jeweled-gold-crown', shredder: 'office-paper-shredder', pig: 'pink-ceramic-piggy-bank', typer: 'retro-typewriter', vane: 'garden-weather-vane', chair: 'executive-leather-office-chair', stamp: 'wooden-rubber-stamp', roll: 'toilet-paper-roll', duck: 'rubber-duck', cone: 'orange-traffic-cone', folder: 'accordion-file-folder', bulb: 'incandescent-light-bulb' }).map(([k, file]) => [`gift-${k}`, { file, near: { crown: 6500, folder: 6500, typer: 8500 }[k] ?? 4600, far: 700 }])),
};
for (const [name, { parts = ['body'], part = () => 'body', ...t }] of Object.entries(MODELS)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const src = read(DIR, t.file), more = t.more && read(DIR, t.more.file), boxes = parts.map(() => [[9, 9, 9], [-9, -9, -9]]), levels = ['near', 'far'].map((which) => {
    const { rows, off } = level(src, t[which], part, parts, 0, which === 'far'); for (const [p, x, y, z, r] of t.balls ?? []) rows.push(...ball(parts.indexOf(p), [x, y, z], r, which === 'near'));
    if (more) rows.push(...level(more, t.more[which], (...m) => (t.more.keep(...m) ? t.more.part : null), parts, 2, which === 'far', t.more.turn).rows);
    for (const r of rows) for (let c = 0; c < 3; c++) { const b = boxes[r[3]]; b[0][c] = Math.min(b[0][c], r[c] / SIZE); b[1][c] = Math.max(b[1][c], r[c] / SIZE); }
    return { off, count: rows.length / 3, ...pack(rows) };
  });
  console.log(name.padEnd(14), write(OUT, name, { parts, boxes: boxes.map((b) => b.map((v) => v.map((e) => +e.toFixed(3)))) }, levels), 'bytes,', levels.map((l) => `${l.count} triangles, ${l.rows.length} corners, off by ${(l.off * 100).toFixed(2)} %`).join(' / '));
  if (parts.length > 1) boxes.forEach((b, i) => console.log('   ', parts[i].padEnd(8), b.map((v) => v.map((e) => e.toFixed(3)).join(' ')).join('  …  ')));
}
