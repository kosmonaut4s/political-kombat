/**
 * Turns the recordings listed in clips.json into the motion library of the game:
 *   MOCAP_DIR=<folder for the downloads> node tools/motion/convert.mjs [--only id,id] [--jobs 3]
 * `--only` converts these recordings and leaves the others in the library untouched;
 * writes public/assets/motion/motion.json (index) and motion.bin (16 bit samples).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { here, loadRig, mirrored, Recording, referenceSkeleton, Retarget, root } from './capture.mjs';
import { tidy } from './gait.mjs';

const RAW = process.env.MOCAP_DIR ?? path.join(here, '.cache'), FIGURES = ['scholz', 'merz', 'habeck', 'soeder', 'trump', 'putin', 'zelensky', 'merkel', 'weidel'];
const D = 180 / Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const ANGLES = [3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 23, 24, 29, 30, 35, 36, 38, 39, 40, 42, 43, 44, 45, 46, 47, 48], isAngle = new Set(ANGLES);
/** Rate of the stored samples per kind, in pictures per second. */
const RATE = { strike: 60, fall: 60, cycle: 60, act: 30, bounce: 30, sway: 20 };

const mid = (m) => [(m.pos.LeftFoot[0] + m.pos.RightFoot[0]) / 2, (m.pos.LeftFoot[2] + m.pos.RightFoot[2]) / 2];
const heading = (q) => Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])) * D;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

function gauss(row, sigma, circular) {
  const n = Math.ceil(sigma * 3), N = row.length;
  return row.map((_, i) => { let s = 0, w = 0; for (let k = -n; k <= n; k++) { const j = circular ? (i + k + N * 8) % N : clamp(i + k, 0, N - 1), g = Math.exp(-((k / sigma) ** 2) / 2); s += g * row[j]; w += g; } return s / w; });
}

const KEY = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg', 'Head'];
/** Picture near `t` whose posture and movement come closest to those at `a`, so that the loop closes by itself. */
function seekLoop(rec, a, t, range) {
  const shape = (f) => { const m = rec.at(f, 2), h = m.pos.Hips, y = -heading(m.rot.Hips) / D, c = Math.cos(y), s = Math.sin(y); return KEY.flatMap((k) => { const x = m.pos[k][0] - h[0], z = m.pos[k][2] - h[2]; return [c * x + s * z, m.pos[k][1], -s * x + c * z]; }); };
  const a0 = shape(a - 6), a1 = shape(a + 6); let best = t, bc = Infinity;
  for (let f = t - range; f <= Math.min(rec.length - 8, t + range); f += 2) { const b0 = shape(f - 6), b1 = shape(f + 6); let e = 0; for (let i = 0; i < a0.length; i++) e += (a0[i] - b0[i]) ** 2 + (a1[i] - b1[i]) ** 2; if (e < bc) { bc = e; best = f; } }
  return best;
}

async function convert(rt, kind, c) {
  const rec = await Recording.open(c.rec, RAW), step = 120 / (c.fps ?? RATE[kind]), scale = (rt.len.thigh + rt.len.calf) / rec.leg;
  const get = (f) => { const m = rec.at(f, c.sigma ?? 1.4); return c.mirror ? mirrored(m) : m; };
  const loop = kind === 'bounce' || kind === 'sway' || kind === 'cycle' || (kind === 'act' && c.t.length === 3), T = [...c.t];
  if (c.seek) T[T.length - 1] = seekLoop(rec, T.at(-2), T.at(-1), c.seek);
  const from = T[0], to = T.at(-1), loopFrom = loop ? T.at(-2) : from, fade = loop ? (c.fade ?? (kind === 'cycle' ? 10 : kind === 'act' ? 48 : 36)) : 0;
  // grid: the moment of contact lies exactly on a sample
  const pin = kind === 'strike' ? T[1] : loopFrom, first = pin - Math.floor((pin - from) / step + 1e-6) * step, frames = [];
  for (let f = first; f <= to + 1e-6; f += step) frames.push(f);
  const pre = []; if (fade) for (let f = first - step; f >= loopFrom - fade - 1e-6 && f > 1; f -= step) pre.unshift(f);
  const all = [...pre, ...frames], m = all.map(get);

  // direction of the opponent and origin
  let yaw0 = c.yaw; const pel = m.map((x) => heading(x.rot.Hips)); for (let i = 1; i < pel.length; i++) pel[i] = pel[i - 1] + wrap(pel[i] - pel[i - 1]);
  if (c.mirror && yaw0 !== undefined) yaw0 = -yaw0;
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  if (yaw0 === undefined) yaw0 = mean(loop ? pel.slice(all.findIndex((f) => f >= loopFrom - 1e-6)) : pel) - (c.face ?? (kind === 'bounce' ? -40 : kind === 'sway' ? -12 : kind === 'act' ? -16 : 0));
  const at = (f) => { let b = 0; all.forEach((x, i) => { if (Math.abs(x - f) < Math.abs(all[b] - f)) b = i; }); return b; }, A = at(loop ? loopFrom : from), B = all.length - 1;
  const spot = (x) => (c.centre === 'hips' ? [x.pos.Hips[0], x.pos.Hips[2]] : mid(x)), o0 = spot(m[A]), o1 = spot(m[B]), turned = loop && kind !== 'cycle' ? pel[B] - pel[A] : 0;
  let origin;
  if (kind === 'bounce' || kind === 'sway' || c.travel) { const s = (c.travel ?? (kind === 'bounce' ? 70 : 240)) / step, xs = gauss(m.map((x) => mid(x)[0]), s), zs = gauss(m.map((x) => mid(x)[1]), s); origin = (i) => [xs[i], zs[i]]; }
  else if (kind === 'cycle') { const hx = m.map((x) => x.pos.Hips[0]), hz = m.map((x) => x.pos.Hips[2]); const x0 = mean(hx), z0 = mean(hz), i0 = mean(hx.map((_, i) => i)); let sxx = 0, sx = 0, sz = 0; hx.forEach((x, i) => { sxx += (i - i0) ** 2; sx += (i - i0) * (x - x0); sz += (i - i0) * (hz[i] - z0); }); origin = (i) => [x0 + (sx / sxx) * (i - i0), z0 + (sz / sxx) * (i - i0)]; c.speed = (Math.hypot(sx, sz) / sxx) * scale * (120 / step); }
  else if (kind === 'fall') { // the simulation keeps the body in place: the pelvis stays over the spot, `back` metres behind it, until the feet are planted
    const s = 8 / step, xs = gauss(m.map((x) => x.pos.Hips[0]), s), zs = gauss(m.map((x) => x.pos.Hips[2]), s), y = yaw0 / D, [b0, b1] = c.back ?? [0, 0];
    origin = (i) => { const u = smooth((all[i] - from) / ((c.plant ?? to) - from)), b = (b0 + (b1 - b0) * u) / scale, x = xs[i] + Math.sin(y) * b, z = zs[i] + Math.cos(y) * b; return c.plant ? [x + (o1[0] - x) * u, z + (o1[1] - z) * u] : [x, z]; };
  } else { const u = (i) => { const t = (all[i] - all[A]) / (all[B] - all[A]); return loop ? t : smooth(t); }; origin = (i) => [o0[0] + (o1[0] - o0[0]) * u(i), o0[1] + (o1[1] - o0[1]) * u(i)]; }
  const shift = c.shift ?? [0, 0];
  // the ground is where the lower foot spends its time in this excerpt
  const low = m.map((x) => Math.min(x.pos.LeftFoot[1], x.pos.RightFoot[1])).sort((a, b) => a - b), ground = kind === 'fall' || kind === 'cycle' || c.air ? rec.floor : low[Math.floor(low.length * 0.2)];

  let tilt = null;
  if (kind === 'fall') { // the body frame follows the trunk while it tips over
    tilt = m.map((x) => { const q = x.rot.Hips, u = [2 * (q[0] * q[1] - q[3] * q[2]), 1 - 2 * (q[0] * q[0] + q[2] * q[2]), 2 * (q[1] * q[2] + q[3] * q[0])], y = yaw0 / D; return Math.atan2(Math.sin(y) * u[0] + Math.cos(y) * u[2], u[1]) * D; });
    for (let i = 1; i < tilt.length; i++) tilt[i] = tilt[i - 1] + wrap(tilt[i] - tilt[i - 1]);
    tilt = gauss(tilt, 14 / step).map((x) => (Math.abs(x) < 4 ? 0 : x));
  }
  // people were caught by mats: the lowest part of the lying body comes down to the ground
  const PARTS = ['Hips', 'Spine1', 'Head', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'];
  const drop = kind === 'fall' ? gauss(m.map((x, i) => { const y = Math.min(...PARTS.map((k) => x.pos[k][1] - (k === 'Hips' || k === 'Spine1' ? 1.4 : k === 'Head' ? 1.1 : 0.3) * (0.1 / scale))); return Math.max(0, y - rec.floor) * clamp(Math.abs(tilt[i]) / 70, 0, 1); }), 10 / step) : null;
  let prev = null, miss = 0; const poses = m.map((x, i) => {
    const [ox, oz] = origin(i), yaw = yaw0 + (turned * (all[i] - all[A])) / (all[B] - all[A] || 1), cy = Math.cos(yaw / D), sy = Math.sin(yaw / D);
    const o = { yaw, x: ox - (cy * shift[0] + sy * shift[1]) / scale, z: oz - (-sy * shift[0] + cy * shift[1]) / scale, scale, floor: ground + (c.floor ?? 0) / scale + (drop?.[i] ?? 0) };
    if (tilt) o.tilt = tilt[i]; if (c.air) o.down = 0;
    prev = rt.solve(x, o, prev); miss += rt.error(prev, x, o); return prev;
  });
  // loops: the last pictures fade into those that lead to the first one
  const n0 = pre.length, N = frames.length, keep = poses.slice(n0).map((p) => Array.from(p)), start = at(loopFrom) - n0, L = Math.min(n0 + start, Math.floor(fade / step));
  if (loop) {
    for (const i of ANGLES) for (let k = 0; k < keep.length; k++) if (k) keep[k][i] = keep[k - 1][i] + wrap(keep[k][i] - keep[k - 1][i]);
    for (let k = 0; k <= L; k++) { const w = smooth(k / L), a = keep[N - 1 - L + k], b = poses[n0 + start - L + k]; for (let i = 0; i < a.length; i++) { let y = b[i]; if (isAngle.has(i)) y = a[i] + wrap(y - a[i]); a[i] += (y - a[i]) * w; } }
    keep.pop(); // equals the first picture of the loop
  }
  // the head marker sits differently on every actor: on average people look straight ahead (`look`: degrees downwards)
  if ((kind === 'act' || kind === 'cycle') && c.look !== null) { const l = loop ? keep.slice(start) : keep, h = l.map((p) => p[9]).sort((a, b) => a - b)[l.length >> 1], d = (c.look ?? 1) - h; for (const p of keep) p[9] += d; }
  if (kind === 'sway') for (const p of keep) { p.fill(0, 12); p[4] *= 0.55; p[7] *= 0.7; p[9] *= 0.7; p[10] = p[10] * 0.2 + p[4] * 0.6; } // weight shifts of the trunk only: hands and feet stay where the scene has them, the eyes where the audience is
  if (kind === 'bounce' || kind === 'sway') for (let i = 0; i < keep[0].length; i++) {
    let r = keep.map((p) => p[i]); const a = mean(r), g = c.gain ?? 1; r = r.map((x) => (x - a) * g);
    if (i >= 26 && i < 42 && !c.feet) r.fill(0); if (i === 18 || i === 25) r.fill(0);
    keep.forEach((p, k) => { p[i] = r[k]; });
  }
  const fps = 120 / step, info = { kind, fps, n: keep.length };
  if (kind === 'cycle' && c.tidy) {
    const long = keep.length / fps, dist = c.speed * long, g = tidy(keep, dist, rt, { ...c.tidy, speed: c.speed });
    return { info: { kind, fps: +(g.poses.length / long).toFixed(3), n: g.poses.length, dist: +g.dist.toFixed(3) }, poses: g.poses, miss: miss / m.length, t: T };
  }
  if (kind === 'strike') info.t = [0, (T[1] - first) / 120, (T[2] - first) / 120, (keep.length - 1) / fps];
  if (kind === 'act') info.loop = loop ? start / fps : undefined;
  if (kind === 'cycle') info.dist = +(c.speed * (keep.length / fps)).toFixed(3);
  for (const k of ['air', 'fist', 'speed', 'stands']) if (c[k] !== undefined && kind !== 'cycle') info[k] = c[k];
  return { info, poses: keep, miss: miss / m.length, t: T };
}

if (!isMainThread) {
  const lib = await loadRig(path.join(RAW, 'tmp', String(workerData))), rt = new Retarget(lib, referenceSkeleton(FIGURES));
  parentPort.on('message', async (j) => { const t = Date.now(); try { const r = await convert(rt, j.kind, j.clip); parentPort.postMessage({ id: j.id, ...r, ms: Date.now() - t }); } catch (e) { parentPort.postMessage({ id: j.id, error: String(e.stack ?? e) }); } });
  parentPort.postMessage('ready');
} else {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
  const list = JSON.parse(readFileSync(path.join(here, 'clips.json'))), only = arg('only', '')?.split(',').filter(Boolean), jobs = [], done = new Map();
  const code = createHash('sha1').update(readFileSync(path.join(here, 'capture.mjs'))).update(readFileSync(path.join(here, 'gait.mjs'))).update(readFileSync(fileURLToPath(import.meta.url))).digest('hex').slice(0, 10), memo = path.join(RAW, 'solved'); mkdirSync(memo, { recursive: true });
  for (const kind of Object.keys(RATE)) for (const id in list[kind] ?? {}) {
    const clip = list[kind][id], file = path.join(memo, `${id}.${createHash('sha1').update(JSON.stringify([kind, clip, code])).digest('hex').slice(0, 12)}.json`);
    if (existsSync(file)) done.set(id, JSON.parse(readFileSync(file))); else if (!only.length || only.includes(id)) jobs.push({ id, kind, clip, file });
  }
  const order = Object.keys(RATE).flatMap((k) => Object.keys(list[k] ?? {})), queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(queue.length, Number(arg('jobs', 3))) }, (_, i) => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: `${process.pid}-${i}` }); let job;
    const next = () => { job = queue.shift(); if (job) w.postMessage(job); else { w.terminate(); res(); } };
    w.on('error', rej); w.on('message', (r) => {
      if (r !== 'ready') { if (r.error) console.error(`${r.id}: ${r.error}`); else { console.log(`${r.id.padEnd(12)} ${String(r.poses.length).padStart(4)} samples  limbs off by ${(r.miss * D).toFixed(1)} deg  ${r.ms} ms${r.t.join() === job.clip.t.join() ? '' : `  loop ends at ${r.t.at(-1)}`}`); writeFileSync(job.file, JSON.stringify(r)); done.set(r.id, r); } }
      next();
    });
  })));
  const dir = path.join(root, 'public/assets/motion'), clips = {}, parts = []; let at = 0;
  // with --only everything else stays as it is in the library, sample by sample
  const old = only.length && existsSync(path.join(dir, 'motion.json')) ? { clips: JSON.parse(readFileSync(path.join(dir, 'motion.json'))).clips, bin: readFileSync(path.join(dir, 'motion.bin')) } : null;
  for (const id of order) {
    if (old?.clips[id] && !only.includes(id)) { const c = old.clips[id], size = c.ch.length * c.n; clips[id] = { ...c, at }; parts.push(old.bin.subarray(c.at * 2, (c.at + size) * 2)); at += size; continue; }
    const r = done.get(id); if (!r) continue;
    // only channels that move or differ from zero are stored
    const ch = []; for (let i = 0; i < r.poses[0].length; i++) if (i !== 18 && i !== 25 && r.poses.some((p) => Math.abs(p[i]) > (isAngle.has(i) ? 0.05 : 0.0005))) ch.push(i);
    const b = new Int16Array(ch.length * r.poses.length); let k = 0;
    for (const p of r.poses) for (const i of ch) b[k++] = clamp(Math.round(p[i] * (isAngle.has(i) ? 48 : 8192)), -32768, 32767);
    clips[id] = { ...r.info, at, ch }; at += b.length; parts.push(Buffer.from(b.buffer));
  }
  mkdirSync(dir, { recursive: true });
  // the legs all of this was made for: figures with longer or shorter ones take their steps in proportion
  const at0 = new Map(referenceSkeleton(FIGURES).map((b) => [b.name, b.at])), bone = (a, b) => Math.hypot(...at0.get(a).map((x, i) => x - at0.get(b)[i])), body = { leg: +(bone('thigh_l', 'calf_l') + bone('calf_l', 'foot_l')).toFixed(4), hip: +(at0.get('thigh_l')[1] - at0.get('foot_l')[1]).toFixed(4) };
  const bin = Buffer.concat(parts); writeFileSync(path.join(dir, 'motion.bin'), bin);
  writeFileSync(path.join(dir, 'motion.json'), JSON.stringify({ source: 'Carnegie Mellon University Graphics Lab Motion Capture Database, mocap.cs.cmu.edu', scale: { length: 8192, angle: 48 }, body, clips }));
  console.log(`${Object.keys(clips).length} clips, ${(bin.length / 1024).toFixed(0)} KB`);
}
