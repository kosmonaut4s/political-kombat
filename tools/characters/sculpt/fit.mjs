/**
 * Step 3b: poses the game skeleton like the sculpt.
 *
 * The real PoseRig is bundled and solved for the pose vector and limb lengths that reproduce the measured joints.
 * Its bone matrices in that pose become the bind matrices, so "pose vector of the sculpt" reproduces the sculpt exactly
 * and every other clip moves it from there.
 *
 * Usage: node fit.mjs <id> <m|f> <height in metres>   (SCULPT_WORK must be set)
 * figures.json: "wrists" is the weight of the wrists (1.4 without it); more of it helps where one arm was modelled longer than the
 * other and the hands would sit beside their sleeves. "arms": true puts the bones of both arms onto the measured joints afterwards,
 * for sculpts whose shoulder is held back although the hand is in front (in the rig of the game the shoulder follows the hand).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../..');
const W = process.env.SCULPT_WORK;
const { rolldown } = createRequire(path.join(root, 'package.json'))('rolldown');
const out = path.join(W, `rig.${process.pid}.mjs`);
const b = await rolldown({ input: path.join(here, 'rig-entry.ts'), logLevel: 'silent' });
await b.write({ file: out, format: 'esm' });
const { PoseRig, P, POSE_SIZE, Bone, Group, Quaternion, Vector3, Matrix4 } = await import(pathToFileURL(out).href);
(await import('node:fs')).unlinkSync(out);

const [id, sex, heightArg] = process.argv.slice(2), opt = JSON.parse(readFileSync(path.join(here, 'figures.json'), 'utf8'))[id] ?? {}, WRIST = opt.wrists ?? 1.4;
/** bones of the first figures of the game (0.1.0), Scholz for a man and Merkel for a woman: what is not measured on a sculpt, the fingers above all, keeps their proportions */
const T = JSON.parse(readFileSync(path.join(here, 'template_rig.json'), 'utf8'))[sex];
const M = JSON.parse(readFileSync(path.join(W, `${id}_measure.json`), 'utf8'));
const v = (a) => new Vector3(...a);

// ---- rest skeleton: the template with its own proportions replaced by the measured ones
const SCALES = ['trunk', 'shoulder', 'upper', 'fore', 'thigh', 'calf', 'hip', 'neck', 'shY', 'shZ']; // the last two move the shoulder joint, in metres
const rest = {};
for (const t of T.bones) rest[t.name] = v(t.t).add(t.parent ? rest[t.parent] : v([0, 0, 0]));
function skeleton(s, unit) {
  const off = (a, c) => rest[a].clone().sub(rest[c]);
  const q = {};
  const ankle = (['l', 'r'].reduce((n, k) => n + M.joints[`an_${k}`][1] - M.ground, 0) / 2) * unit;
  for (const k of ['l', 'r']) {
    const f = M.feet[k];
    q[`foot_${k}`] = v([0, ankle, 0]);
    // ball joint: a good two thirds along the shoe, just above the sole
    q[`ball_${k}`] = v([0, 0.012, (f.back + 0.68 * f.len - f.ankle_along) * unit]);
  }
  const legs = {};
  for (const k of ['l', 'r']) {
    const th = off(`calf_${k}`, `thigh_${k}`).multiplyScalar(s.thigh), ca = off(`foot_${k}`, `calf_${k}`).multiplyScalar(s.calf);
    legs[k] = { th, ca };
  }
  const hipY = ankle - legs.l.th.y - legs.l.ca.y;
  const base = rest.thigh_l.y;
  const pelvis = v([0, hipY + (rest.pelvis.y - base) * s.trunk, rest.pelvis.z]);
  q.Root = v([0, 0, 0]); q.pelvis = pelvis;
  for (const k of ['l', 'r']) {
    const h = off(`thigh_${k}`, 'pelvis'); h.x *= s.hip; h.y *= s.trunk; h.z *= s.trunk;
    q[`thigh_${k}`] = pelvis.clone().add(h);
    q[`calf_${k}`] = q[`thigh_${k}`].clone().add(legs[k].th);
    const f = q[`calf_${k}`].clone().add(legs[k].ca), d = q[`ball_${k}`];
    q[`foot_${k}`] = f; q[`ball_${k}`] = v([f.x + d.x, d.y, f.z + d.z]);
  }
  for (const n of ['spine_01', 'spine_02', 'spine_03', 'neck_01']) q[n] = pelvis.clone().add(off(n, 'pelvis').multiplyScalar(s.trunk));
  q.head = q.neck_01.clone().add(off('head', 'neck_01').multiplyScalar(s.neck));
  for (const k of ['l', 'r']) {
    const c = off(`clavicle_${k}`, 'spine_03').multiplyScalar(s.trunk); q[`clavicle_${k}`] = q.spine_03.clone().add(c);
    const u = off(`upperarm_${k}`, `clavicle_${k}`); u.x *= s.shoulder; u.y = u.y * s.trunk + s.shY; u.z = u.z * s.trunk + s.shZ;
    q[`upperarm_${k}`] = q[`clavicle_${k}`].clone().add(u);
    q[`lowerarm_${k}`] = q[`upperarm_${k}`].clone().add(off(`lowerarm_${k}`, `upperarm_${k}`).multiplyScalar(s.upper));
    q[`hand_${k}`] = q[`lowerarm_${k}`].clone().add(off(`hand_${k}`, `lowerarm_${k}`).multiplyScalar(s.fore));
    for (const t of T.bones) if (/^(thumb|index|middle|ring|pinky)/.test(t.name) && t.name.endsWith(k)) q[t.name] = q[`hand_${k}`].clone().add(off(t.name, `hand_${k}`).multiplyScalar(s.hand ?? 1));
  }
  return q;
}
function makeRig(q, height) {
  const g = new Group(), bones = {};
  for (const t of T.bones) {
    const o = new Bone(); o.name = t.name; bones[t.name] = o;
    o.position.copy(q[t.name]); if (t.parent) { o.position.sub(q[t.parent]); bones[t.parent].add(o); } else g.add(o);
  }
  return { rig: new PoseRig(g, height), g, bones };
}

// ---- unknowns
const len = (a, c) => v(M.joints[a]).distanceTo(v(M.joints[c]));
const rl = (a, c) => rest[a].distanceTo(rest[c]);
const chain = len('hip_l', 'kn_l') + len('hip_r', 'kn_r') + len('kn_l', 'an_l') + len('kn_r', 'an_r') + len('sh_l', 'el_l') + len('sh_r', 'el_r') + len('el_l', 'wr_l') + len('el_r', 'wr_r');
const chainT = 2 * (rl('thigh_l', 'calf_l') + rl('calf_l', 'foot_l') + rl('upperarm_l', 'lowerarm_l') + rl('lowerarm_l', 'hand_l'));
const unit = chainT / chain; // sculpt units -> template metres, the final size is applied at the end
const J = Object.fromEntries(Object.entries(M.joints).map(([k, p]) => [k, v([p[0] * unit, (p[1] - M.ground) * unit, p[2] * unit])]));
const Rh = new Matrix4().set(...M.head.R[0], 0, ...M.head.R[1], 0, ...M.head.R[2], 0, 0, 0, 0, 1);
const up = v(M.head.R.map((r) => r[1])), fw = v(M.head.R.map((r) => r[2]));
// the skull rests on the neck a little below and behind the ear canal
const headJ = v([M.head.ear[0], M.head.ear[1] - M.ground, M.head.ear[2]]).multiplyScalar(unit).addScaledVector(up, -0.024).addScaledVector(fw, -0.004);

const POSE = ['hipX', 'hipY', 'hipZ', 'hipP', 'hipYaw', 'hipR', 'spP', 'spYaw', 'spR', 'lhX', 'lhY', 'lhZ', 'lEl', 'rhX', 'rhY', 'rhZ', 'rEl', 'lfX', 'lfY', 'lfZ', 'lKn', 'rfX', 'rfY', 'rfZ', 'rKn'];
const DEG = new Set(['hipP', 'hipYaw', 'hipR', 'spP', 'spYaw', 'spR']);
const x0 = [...POSE.map(() => 0), ...SCALES.map((n) => (n.startsWith('sh') && n !== 'shoulder' ? 0 : 1))];
const at = (n) => POSE.indexOf(n);
const hipMid = J.hip_l.clone().add(J.hip_r).multiplyScalar(0.5);
const neck = headJ.clone().addScaledVector(up, -0.09);
x0[at('hipX')] = hipMid.x; x0[at('hipZ')] = hipMid.z; x0[at('hipY')] = -0.08;
const hl = J.hip_l.clone().sub(J.hip_r); x0[at('hipYaw')] = Math.atan2(-hl.z, hl.x); x0[at('spP')] = 0.3;
for (const [s, k] of [['l', 'l'], ['r', 'r']]) {
  x0[at(`${s}hX`)] = J[`wr_${k}`].x - neck.x; x0[at(`${s}hY`)] = J[`wr_${k}`].y - neck.y; x0[at(`${s}hZ`)] = J[`wr_${k}`].z - neck.z; x0[at(`${s}El`)] = 0.4;
  x0[at(`${s}fX`)] = J[`an_${k}`].x; x0[at(`${s}fZ`)] = J[`an_${k}`].z;
}
const e = new Vector3();
const headEuler = (() => { const m = Rh.elements; const p = Math.asin(-m[9]), y = Math.atan2(m[8], m[10]), r = Math.atan2(m[1], m[5]); return [p, y, r]; })();
function pose(x) {
  const p = new Float32Array(POSE_SIZE), k = T.height / 1.75;
  POSE.forEach((n, i) => { p[P[n]] = DEG.has(n) ? (x[i] * 180) / Math.PI : /^[lr]?(h|f)[XYZ]$|^hip[XYZ]$/.test(n) ? x[i] / k : x[i]; });
  p[P.hdP] = (headEuler[0] * 180) / Math.PI; p[P.hdYaw] = (headEuler[1] * 180) / Math.PI; p[P.hdR] = (headEuler[2] * 180) / Math.PI;
  p[P.lfYaw] = M.feet.l.yaw; p[P.rfYaw] = M.feet.r.yaw; p[P.lFist] = 0; p[P.rFist] = 0;
  return p;
}
const scales = (x) => Object.fromEntries(SCALES.map((n, i) => [n, x[POSE.length + i]]));
const NAMES = [['upperarm_l', 'sh_l', 1], ['upperarm_r', 'sh_r', 1], ['lowerarm_l', 'el_l', 1], ['lowerarm_r', 'el_r', 1], ['hand_l', 'wr_l', WRIST], ['hand_r', 'wr_r', WRIST], ['calf_l', 'kn_l', 1], ['calf_r', 'kn_r', 1], ['foot_l', 'an_l', 1.2], ['foot_r', 'an_r', 1.2]];
function residual(x) {
  const s = scales(x), { rig } = makeRig(skeleton(s, unit), T.height);
  rig.apply(pose(x));
  const r = [];
  const add = (a, c, w) => { e.copy(a).sub(c).multiplyScalar(w); r.push(e.x, e.y, e.z); };
  for (const [n, j, w] of NAMES) add(rig.joint(n), J[j], w);
  // picture-based hip points sit on the outer hip, the joints lie further in and slightly higher
  const c = hipMid.clone(); for (const k of ['l', 'r']) add(rig.joint(`thigh_${k}`), J[`hip_${k}`].clone().sub(c).multiplyScalar(0.72).add(c).add(e.set(0, 0.012, 0).clone()), 0.8);
  add(rig.joint('head'), headJ, 1);
  const g = (n) => x[at(n)];
  r.push(0.25 * (g('hipP') - 0.3 * g('spP') - 0.03), 0.05 * g('hipR'), 0.05 * g('spR'), 0.03 * g('spYaw'), 0.02 * g('lKn'), 0.02 * g('rKn'), 0.02 * (g('lEl') - 0.4), 0.02 * (g('rEl') - 0.4));
  // an upper arm longer than 1.25 forearms lets the forearm of the rig flip over as soon as the arm is folded completely
  r.push(8 * Math.max(0, (rl('upperarm_l', 'lowerarm_l') * s.upper) / (rl('lowerarm_l', 'hand_l') * s.fore) - 1.245));
  const m = SCALES.map((n) => s[n]);
  SCALES.forEach((n, i) => r.push(n === 'shY' || n === 'shZ' ? 0.3 * m[i] : (n === 'neck' ? 0.12 : n === 'hip' ? 0.3 : 0.1) * (m[i] - 1)));
  return r;
}
function solveLM(x) {
  let lam = 1e-3, r = residual(x), c = r.reduce((a, q) => a + q * q, 0);
  for (let it = 0; it < 60; it++) {
    const n = x.length, h = 1e-4, Jc = x.map((_, i) => { const y = x.slice(); y[i] += h; const q = residual(y); return q.map((a, k) => (a - r[k]) / h); });
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (j < n ? Jc[i].reduce((a, q, k) => a + q * Jc[j][k], 0) : -Jc[i].reduce((a, q, k) => a + q * r[k], 0))));
    let done = false;
    for (let t = 0; t < 8; t++) {
      const B = A.map((row, i) => row.map((q, j) => (i === j ? q * (1 + lam) + 1e-9 : q)));
      for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(B[k][i]) > Math.abs(B[p][i])) p = k; [B[i], B[p]] = [B[p], B[i]]; for (let k = 0; k < n; k++) if (k !== i) { const f = B[k][i] / B[i][i]; for (let j = i; j <= n; j++) B[k][j] -= f * B[i][j]; } }
      const y = x.map((q, i) => q + B[i][n] / B[i][i]), q = residual(y), d = q.reduce((a, z) => a + z * z, 0);
      if (d < c) { done = c - d < 1e-9; x = y; r = q; c = d; lam *= 0.3; break; }
      lam *= 4; if (t === 7) done = true;
    }
    if (done) break;
  }
  return x;
}
const x = solveLM(x0), s = scales(x);
// ---- bring everything to the final size
const q0 = skeleton(s, unit);
const top = q0.head.y + 0.024 + M.head.top * unit;
const height = +heightArg, k = height / top, final = unit * k;
s.hand = (((M.hand.l.size + M.hand.r.size) / 2) * unit) / rest.middle_01_l.distanceTo(rest.hand_l);
const rawHand = s.hand; s.hand = Math.min(1.12, Math.max(0.86, s.hand));
const q1 = skeleton(s, unit); for (const n in q1) q1[n].multiplyScalar(k);
const { rig, g, bones } = makeRig(q1, height);
const p = pose(x); for (const n of POSE) if (/^[lr]?(h|f)[XYZ]$|^hip[XYZ]$/.test(n)) p[P[n]] = (p[P[n]] * (T.height / 1.75) * k) / (height / 1.75);
rig.apply(p); g.updateMatrixWorld(true);
const bind = Object.fromEntries(T.bones.map((t) => [t.name, bones[t.name].matrixWorld.toArray()]));
if (opt.arms) for (const f of ['l', 'r']) {
  const to = ['sh', 'el', 'wr'].map((n) => J[`${n}_${f}`].clone().multiplyScalar(k)), from = ['upperarm', 'lowerarm', 'hand'].map((n) => rig.joint(`${n}_${f}`).clone());
  // a bone and the plane of the bent elbow make a frame; the bone turns from the frame of the rig into the one that was measured
  const frame = ([a, c, d], i) => { const u = c.clone().sub(a).normalize(), w = d.clone().sub(c).normalize(), n = u.clone().cross(w).normalize(), y = i ? w : u; return new Matrix4().makeBasis(y, n, y.clone().cross(n)); };
  const turn = [0, 1].map((i) => new Quaternion().setFromRotationMatrix(frame(to, i).multiply(frame(from, i).transpose())));
  // both bones look across the plane of the elbow the same way; where the solution had the forearm flipped it is turned back
  const across = [0, 1].map((i) => { const z = new Vector3().fromArray(bind[`${i ? 'lowerarm' : 'upperarm'}_${f}`], 8).applyQuaternion(turn[i]); return Math.sign(z.dot(new Vector3().setFromMatrixColumn(frame(to, i), 2))); });
  if (across[0] !== across[1]) turn[1].premultiply(new Quaternion().setFromAxisAngle(to[2].clone().sub(to[1]).normalize(), Math.PI));
  for (const t of T.bones) {
    const i = t.name === `upperarm_${f}` ? 0 : t.name === `lowerarm_${f}` ? 1 : t.name.endsWith(`_${f}`) && /^(hand|thumb|index|middle|ring|pinky)/.test(t.name) ? 2 : -1; if (i < 0) continue;
    const m = new Matrix4().fromArray(bind[t.name]), p0 = new Vector3(), r = new Quaternion(), one = new Vector3(); m.decompose(p0, r, one);
    const by = turn[Math.min(i, 1)]; p0.sub(from[i]).applyQuaternion(by).add(to[i]); bind[t.name] = m.compose(p0, r.premultiply(by), one).toArray();
  }
  console.log(`          arm ${f} moved onto its joints: shoulder ${(from[0].distanceTo(to[0]) * 100).toFixed(1)} elbow ${(from[1].distanceTo(to[1]) * 100).toFixed(1)} wrist ${(from[2].distanceTo(to[2]) * 100).toFixed(1)} cm`);
}
const err = NAMES.map(([n, j]) => [j, rig.joint(n).distanceTo(J[j].clone().multiplyScalar(k))]);
writeFileSync(path.join(W, `${id}_rig.json`), JSON.stringify({ id, height, unit: final, ground: M.ground, pose: [...p], bones: T.bones.map((t) => ({ name: t.name, parent: t.parent, rest: q1[t.name].toArray(), bind: bind[t.name] })) }));
console.log(id.padEnd(9), 'standing', (top / unit).toFixed(2), 'units, metre per unit', final.toFixed(3), '| scales', SCALES.map((n) => `${n} ${s[n].toFixed(2)}`).join(' '), `hand ${rawHand.toFixed(2)}`);
console.log('          errors cm', err.map(([n, d]) => `${n} ${(d * 100).toFixed(1)}`).join(' '), '| hipP', p[P.hipP].toFixed(0), 'spP', p[P.spP].toFixed(0), 'hipYaw', p[P.hipYaw].toFixed(0), 'spYaw', p[P.spYaw].toFixed(0), 'El', p[P.lEl].toFixed(2), p[P.rEl].toFixed(2), 'Kn', p[P.lKn].toFixed(2), p[P.rKn].toFixed(2));
