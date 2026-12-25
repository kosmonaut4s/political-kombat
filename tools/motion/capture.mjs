/** Reads CMU motion capture recordings (BVH, 120 pictures per second) and turns single moments into pose vectors of the game. */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../..');
const MIRROR = 'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data';

/** The real rig of the game, bundled for Node. */
export async function loadRig(tmp) {
  const { rolldown } = createRequire(path.join(root, 'package.json'))('rolldown');
  mkdirSync(tmp, { recursive: true });
  const out = path.join(tmp, `rig.${process.pid}.mjs`);
  const b = await rolldown({ input: path.join(root, 'tools/characters/sculpt/rig-entry.ts'), logLevel: 'silent', resolve: { alias: { '@': path.join(root, 'src') } } });
  await b.write({ file: out, format: 'esm' });
  const m = await import(pathToFileURL(out).href);
  unlinkSync(out);
  return m;
}

/** Average proportions of the figures, scaled to the 1.75 m body the pose vectors are made for. */
export function referenceSkeleton(ids) {
  const sum = new Map(); let parents = null;
  for (const id of ids) {
    const b = readFileSync(path.join(root, `public/assets/characters/${id}.glb`)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    const h = j.nodes.find((n) => n.extras?.height).extras.height, at = new Map(), par = new Map();
    const visit = (i, p, pn) => { const n = j.nodes[i], t = (n.translation ?? [0, 0, 0]).map((x, k) => x + p[k]); if (n.mesh === undefined) { at.set(n.name, t); par.set(n.name, pn); } for (const c of n.children ?? []) visit(c, t, n.name); };
    visit(j.nodes.findIndex((n) => n.name === 'Root'), [0, 0, 0], null);
    for (const [k, t] of at) { const s = sum.get(k) ?? [0, 0, 0]; sum.set(k, s.map((x, i) => x + (t[i] * 1.75) / h / ids.length)); }
    parents ??= [...par];
  }
  return parents.filter(([k]) => !/_h_|_t_/.test(k)).map(([name, parent]) => ({ name, parent, at: sum.get(name) }));
}

const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
const turn = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
const axis = { X: (h) => [Math.sin(h), 0, 0, Math.cos(h)], Y: (h) => [0, Math.sin(h), 0, Math.cos(h)], Z: (h) => [0, 0, Math.sin(h), Math.cos(h)] };

export class Recording {
  static async open(name, dir) {
    const file = path.join(dir, `${name}.bvh`);
    if (!existsSync(file)) {
      mkdirSync(dir, { recursive: true });
      const r = await fetch(`${MIRROR}/${name.split('_')[0].padStart(3, '0')}/${name}.bvh`);
      if (!r.ok) throw new Error(`${name}: ${r.status}`);
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    }
    return new Recording(readFileSync(file, 'latin1'));
  }

  constructor(text) {
    const [head, motion] = text.split('MOTION');
    this.joints = []; const stack = [];
    for (const line of head.split('\n')) {
      const w = line.trim().split(/\s+/);
      if (w[0] === 'ROOT' || w[0] === 'JOINT') this.joints.push({ name: w[1], parent: stack.at(-1) ?? -1, off: null, ch: [] });
      else if (w[0] === 'End') this.joints.push({ name: `${this.joints.at(-1).name}End`, parent: stack.at(-1), off: null, ch: [] });
      else if (w[0] === '{') stack.push(this.joints.length - 1);
      else if (w[0] === '}') stack.pop();
      else if (w[0] === 'OFFSET') this.joints.at(-1).off = w.slice(1, 4).map(Number);
      else if (w[0] === 'CHANNELS') this.joints.at(-1).ch = w.slice(2);
    }
    const m = motion.match(/Frames:\s*(\d+)\s*Frame Time:\s*[\d.]+\s*/);
    this.length = Number(m[1]);
    const nums = motion.slice(m.index + m[0].length).trim().split(/\s+/);
    this.width = nums.length / this.length; this.data = Float64Array.from(nums, Number);
    this.index = new Map(this.joints.map((j, i) => [j.name, i]));
    this.memo = new Map();
    this.tpose = this.raw(0);
    const len = (a, b) => Math.hypot(...this.tpose.pos[this.index.get(a)].map((x, i) => x - this.tpose.pos[this.index.get(b)][i]));
    this.leg = len('LeftUpLeg', 'LeftLeg') + len('LeftLeg', 'LeftFoot');
    const low = []; for (let f = 1; f < this.length; f += 6) { const p = this.raw(f).pos; low.push(Math.min(p[this.index.get('LeftFoot')][1], p[this.index.get('RightFoot')][1])); }
    this.floor = low.sort((a, b) => a - b)[Math.floor(low.length * 0.12)];
    this.memo.clear();
  }

  raw(f) {
    let r = this.memo.get(f); if (r) return r;
    const pos = [], rot = []; let k = f * this.width;
    for (const j of this.joints) {
      let q = [0, 0, 0, 1]; const t = [...j.off];
      for (const c of j.ch) { const v = this.data[k++]; if (c.endsWith('position')) t['XYZ'.indexOf(c[0])] += v; else q = mul(q, axis[c[0]]((v * Math.PI) / 360)); }
      if (j.parent < 0) { rot.push(q); pos.push(t); } else { const p = turn(rot[j.parent], t), o = pos[j.parent]; rot.push(mul(rot[j.parent], q)); pos.push([p[0] + o[0], p[1] + o[1], p[2] + o[2]]); }
    }
    r = { pos, rot }; if (this.memo.size > 4000) this.memo.clear(); this.memo.set(f, r); return r;
  }

  /** Positions and rotations (relative to the T-pose) at a fractional frame, lightly smoothed over neighbouring pictures. */
  at(f, sigma = 1.4) {
    const n = Math.ceil(sigma * 2.2), c = Math.round(f), pos = this.joints.map(() => [0, 0, 0]), rot = this.joints.map(() => [0, 0, 0, 0]); let sum = 0;
    for (let i = c - n; i <= c + n; i++) {
      const w = Math.exp(-(((i - f) / sigma) ** 2) / 2), r = this.raw(Math.min(this.length - 1, Math.max(1, i))); sum += w;
      for (let j = 0; j < pos.length; j++) { const p = r.pos[j], q = r.rot[j], o = rot[j], s = o[0] * q[0] + o[1] * q[1] + o[2] * q[2] + o[3] * q[3] < 0 ? -w : w; for (let k = 0; k < 3; k++) pos[j][k] += w * p[k]; for (let k = 0; k < 4; k++) o[k] += s * q[k]; }
    }
    const P = {}, Q = {};
    this.joints.forEach((j, i) => { P[j.name] = pos[i].map((x) => x / sum); const l = Math.hypot(...rot[i]); Q[j.name] = mul(rot[i].map((x) => x / l), conj(this.tpose.rot[i])); });
    return { pos: P, rot: Q };
  }
}

/** Swaps left and right of a captured moment. */
export function mirrored(m) {
  const swap = (k) => (k.startsWith('Left') ? k.replace('Left', 'Right') : k.startsWith('Right') ? k.replace('Right', 'Left') : k), pos = {}, rot = {};
  for (const k in m.pos) { const p = m.pos[k], q = m.rot[k]; pos[swap(k)] = [-p[0], p[1], p[2]]; rot[swap(k)] = [q[0], -q[1], -q[2], q[3]]; }
  return { pos, rot };
}

const D = 180 / Math.PI, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Solves the pose vector that lets the game's rig show a captured moment. */
export class Retarget {
  constructor(lib, bones) {
    Object.assign(this, { P: lib.P, V: lib.Vector3, Q: lib.Quaternion, size: lib.POSE_SIZE, mirror: lib.mirrorPose, isAngle: new Set(Array.from({ length: lib.POSE_SIZE }, (_, i) => i).filter(lib.isAngle)) });
    const g = new lib.Group(), made = {}; this.rest = {};
    for (const b of bones) { const o = new lib.Bone(); o.name = b.name; made[b.name] = o; this.rest[b.name] = new lib.Vector3(...b.at); o.position.set(...b.at); if (b.parent) { o.position.sub(this.rest[b.parent]); made[b.parent].add(o); } else g.add(o); }
    this.rig = new lib.PoseRig(g, 1.75); this.rig.limits = false; this.bones = made;
    const d = (a, b) => this.rest[a].distanceTo(this.rest[b]);
    this.len = { thigh: d('thigh_l', 'calf_l'), calf: d('calf_l', 'foot_l'), upper: d('upperarm_l', 'lowerarm_l'), fore: d('lowerarm_l', 'hand_l') };
    this.ankle = this.rest.foot_l.y; this.toe = this.rest.ball_l.z - this.rest.foot_l.z;
    // the arms of the game's rest pose hang, those of the recordings are held out
    this.align = {}; for (const s of ['l', 'r']) this.align[s] = new this.Q().setFromUnitVectors(this.rest[`hand_${s}`].clone().sub(this.rest[`upperarm_${s}`]).normalize(), new this.V(s === 'l' ? 1 : -1, 0, 0));
  }

  euler(q) { // YXZ, degrees
    const [x, y, z, w] = [q.x, q.y, q.z, q.w], m23 = 2 * (y * z - w * x), p = Math.asin(clamp(-m23, -1, 1));
    return [p * D, Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * D, Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)) * D];
  }

  /**
   * @param m captured moment, @param o { yaw, x, z, scale, floor, tilt, down }: direction of the opponent and origin in the recording,
   * `tilt` leans the whole reference frame (falls), `down` lowers the body (jumps, whose height the simulation adds itself)
   * @param prev pose of the previous picture, keeps ambiguous angles steady
   */
  solve(m, o, prev) {
    const { P, V, Q } = this, p = new Float32Array(this.size), c = Math.cos(o.yaw / D), s = Math.sin(o.yaw / D), k = o.scale;
    let at = (n) => { const [x, y, z] = m.pos[n], a = x - o.x, b = z - o.z; return new V((c * a - s * b) * k, (y - o.floor) * k + this.ankle - (o.down ?? 0), (s * a + c * b) * k); };
    const face = new Q().setFromAxisAngle(new V(0, 1, 0), -o.yaw / D);
    this.loose = o.tilt !== undefined || o.down !== undefined;
    if (o.tilt) {
      const back = new Q().setFromAxisAngle(new V(1, 0, 0), -o.tilt / D), flat = at;
      const c0 = flat('LeftUpLeg').add(flat('RightUpLeg')).multiplyScalar(0.5), up = this.rest.pelvis.clone().sub(this.rest.thigh_l.clone().add(this.rest.thigh_r).multiplyScalar(0.5)).applyQuaternion(new Q(...m.rot.Hips).premultiply(face));
      c0.add(up); at = (n) => flat(n).sub(c0).applyQuaternion(back).add(c0); face.premultiply(back);
    }
    const rot = (n) => new Q(...m.rot[n]).premultiply(face);
    const pel = rot('Hips'), chest = rot('Spine1'), head = rot('Head');
    const mid = at('LeftUpLeg').add(at('RightUpLeg')).multiplyScalar(0.5), dg = this.rest.pelvis.clone().sub(this.rest.thigh_l.clone().add(this.rest.thigh_r).multiplyScalar(0.5)).applyQuaternion(pel);
    const hip = mid.add(dg); p[P.hipX] = hip.x; p[P.hipY] = hip.y - this.rest.pelvis.y; p[P.hipZ] = hip.z - this.rest.pelvis.z;
    [p[P.hipP], p[P.hipYaw], p[P.hipR]] = this.euler(pel);
    const rel = pel.clone().invert().multiply(chest); if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
    const third = new Q().slerp(rel, 1 / 3), e3 = this.euler(third); p[P.spP] = e3[0] * 3; p[P.spYaw] = e3[1] * 3; p[P.spR] = e3[2] * 3;
    [p[P.hdP], p[P.hdYaw], p[P.hdR]] = this.euler(head);
    if (prev) for (const i of [P.hipYaw, P.hdYaw]) while (p[i] - prev[i] > 180) p[i] -= 360; if (prev) for (const i of [P.hipYaw, P.hdYaw]) while (p[i] - prev[i] < -180) p[i] += 360;
    for (const [side, L] of [['l', 'Left'], ['r', 'Right']]) this.leg(p, side, L, at, rot, prev);
    for (const [side, L] of [['l', 'Left'], ['r', 'Right']]) this.arm(p, side, L, at, rot, prev);
    p[P.rtP] = o.tilt ?? 0; // everything above is solved in the upright frame
    return p;
  }

  /** Mean angle between the limbs of the rig in pose `p` and those of the recording, in radians. */
  error(p, m, o) {
    const { V } = this, c = Math.cos(o.yaw / D), s = Math.sin(o.yaw / D), dir = (a, b) => { const x = m.pos[b][0] - m.pos[a][0], y = m.pos[b][1] - m.pos[a][1], z = m.pos[b][2] - m.pos[a][2]; return new V(c * x - s * z, y, s * x + c * z).normalize(); };
    this.rig.apply(p); let e = 0;
    for (const [l, L] of [['l', 'Left'], ['r', 'Right']]) for (const [a, b, A, B] of [['upperarm', 'lowerarm', 'Arm', 'ForeArm'], ['lowerarm', 'hand', 'ForeArm', 'Hand'], ['thigh', 'calf', 'UpLeg', 'Leg'], ['calf', 'foot', 'Leg', 'Foot']]) {
      const u = this.rig.joint(`${b}_${l}`).clone().sub(this.rig.joint(`${a}_${l}`)).normalize(); e += Math.acos(clamp(u.dot(dir(L + A, L + B)), -1, 1)) / 8;
    }
    return e;
  }

  scan(p, i, lo, hi, n, cost) {
    let best = lo, bc = Infinity, step = (hi - lo) / n;
    for (let r = 0; r < 4; r++) { const a = r ? best - step : lo, b = r ? best + step : hi, st = r ? step / 4 : step; for (let x = a; x <= b + 1e-9; x += st) { if (x < lo - 1e-9 || x > hi + 1e-9) continue; p[i] = x; const q = cost(x); if (q < bc) { bc = q; best = x; } } step = st; }
    p[i] = best;
  }

  arm(p, side, L, at, rot, prev) {
    const { P, Q } = this, o = side === 'l' ? P.lhX : P.rhX, S = at(`${L}Arm`), E = at(`${L}ForeArm`), W = at(`${L}Hand`);
    const d1 = E.clone().sub(S).normalize(), d2 = W.clone().sub(E).normalize();
    p[o] = side === 'l' ? 0.2 : -0.2; p[o + 1] = -0.2; p[o + 2] = 0.2; p[o + 3] = prev ? prev[o + 3] : 0.3;
    let elbow = null;
    for (let i = 0; i < 5; i++) {
      this.rig.apply(p); const sh = this.rig.joint(`upperarm_${side}`).clone(), neck = this.rig.joint('neck_01');
      elbow = sh.clone().addScaledVector(d1, this.len.upper); const w = elbow.clone().addScaledVector(d2, this.len.fore);
      p[o] = w.x - neck.x; p[o + 1] = w.y - neck.y; p[o + 2] = w.z - neck.z;
    }
    const before = prev?.[o + 3];
    this.scan(p, o + 3, -2, 2.95, 33, (x) => { this.rig.apply(p); return this.rig.joint(`lowerarm_${side}`).distanceToSquared(elbow) + (before === undefined ? 0 : 0.0012 * (x - before) ** 2); });
    // palm: roll about the forearm, then the bend of the wrist
    const want = rot(`${L}Hand`).multiply(this.align[side]), bone = this.bones[`hand_${side}`], q = new Q();
    const miss = () => { this.rig.apply(p); bone.getWorldQuaternion(q); return 1 - Math.abs(q.dot(want)); };
    const pr = prev?.[o + 4], pw = prev?.[o + 5];
    p[o + 5] = pw ?? 0; this.scan(p, o + 4, -130, 130, 26, (x) => miss() + (pr === undefined ? 0 : 0.0000006 * (x - pr) ** 2));
    this.scan(p, o + 5, -70, 55, 10, (x) => miss() + 0.000006 * (x - (pw ?? 0)) ** 2);
    p[o + 6] = 0.5;
  }

  leg(p, side, L, at, rot, prev) {
    const { P, V, Q } = this, o = side === 'l' ? P.lfX : P.rfX, H = at(`${L}UpLeg`), K = at(`${L}Leg`), A = at(`${L}Foot`);
    const d1 = K.clone().sub(H).normalize(), d2 = A.clone().sub(K).normalize();
    this.rig.apply(p); const h = this.rig.joint(`thigh_${side}`).clone(), knee = h.clone().addScaledVector(d1, this.len.thigh), free = knee.clone().addScaledVector(d2, this.len.calf);
    const lift = clamp((A.y - this.ankle - 0.1) / 0.3, 0, 1), foot = A.clone().lerp(free, lift * lift * (3 - 2 * lift));
    const f = new V(0, 0, 1).applyQuaternion(rot(`${L}Foot`)), yaw = Math.atan2(f.x, f.z) * D, pitch = Math.asin(clamp(-f.y, -1, 1)) * D;
    p[o + 4] = yaw; if (prev) { while (p[o + 4] - prev[o + 4] > 180) p[o + 4] -= 360; while (p[o + 4] - prev[o + 4] < -180) p[o + 4] += 360; if (Math.hypot(f.x, f.z) < 0.35) p[o + 4] = prev[o + 4]; }
    const calf = new Q().setFromUnitVectors(new V(0, -1, 0), d2), rel = f.clone().applyQuaternion(calf.invert()), bend = Math.atan2(-rel.y, Math.hypot(rel.x, rel.z)) * D;
    const loose = clamp((foot.y - this.ankle - 0.08) / 0.2, 0, 1), pt = clamp(pitch * (1 - loose) + bend * loose, -40, 75);
    p[o + 3] = pt; p[o] = foot.x; p[o + 2] = foot.z; p[o + 1] = foot.y - this.ankle - Math.max(0, Math.sin(pt / D)) * this.toe;
    if (!this.loose && p[o + 1] < 0.022) p[o + 1] = 0;
    // straight legs say little about the knee: without evidence it points where pelvis and foot do
    const before = prev?.[o + 5], ahead = new V(0, 0, 1).applyQuaternion(rot('Hips')).setY(0).normalize().add(f.clone().setY(0)).setY(0).normalize();
    this.scan(p, o + 5, -5.6, 5.6, 45, (x) => {
      this.rig.apply(p); const at = this.rig.joint(`calf_${side}`), a = this.rig.joint(`thigh_${side}`), b = this.rig.joint(`foot_${side}`), ab = b.clone().sub(a), out = at.clone().sub(a).addScaledVector(ab, -at.clone().sub(a).dot(ab) / ab.lengthSq()).setY(0).normalize();
      const c = out.dot(ahead); // knees bend forwards, whatever the markers of an overstretched leg say
      return at.distanceToSquared(knee) + 0.012 * (1 - c) + (c < 0.3 ? 0.1 * (0.3 - c) : 0) + (before === undefined ? 0.0002 * x * x : 0.0006 * (x - before) ** 2);
    });
  }
}
