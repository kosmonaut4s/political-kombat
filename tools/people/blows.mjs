/** Turns the movements of the fight into `public/assets/people/blows.bin` for the passers-by: node tools/people/blows.mjs */
import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { referenceSkeleton, root } from '../motion/capture.mjs';

const { rolldown } = createRequire(path.join(root, 'package.json'))('rolldown'), out = path.join(root, 'tools/people', `.blows.${process.pid}.mjs`);
const b = await rolldown({ input: path.join(root, 'tools/people/blows-entry.ts'), logLevel: 'silent', resolve: { alias: { '@': path.join(root, 'src') } } });
let lib; try { await b.write({ file: out, format: 'esm' }); lib = await import(pathToFileURL(out).href); } finally { unlinkSync(out); }
const { BLOWS, blowPose, PoseRig, setMotion, Bone, Group } = lib;
const bin = readFileSync(path.join(root, 'public/assets/motion/motion.bin'));
setMotion(JSON.parse(readFileSync(path.join(root, 'public/assets/motion/motion.json'), 'utf8')), new Int16Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength)));

const bones = {}, g = new Group(), at = {};
for (const { name, parent, at: p } of referenceSkeleton(['merz', 'scholz', 'habeck'])) { const o = bones[name] = new Bone(); o.name = name; at[name] = p; o.position.set(...p.map((v, i) => v - (parent ? at[parent][i] : 0))); (parent ? bones[parent] : g).add(o); }
const rig = new PoseRig(g, 1.75), hip = at.pelvis[1];
const TURN = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'];
const LIMB = ['l', 'r'].flatMap((s) => [[`upperarm_${s}`, `lowerarm_${s}`], [`lowerarm_${s}`, `hand_${s}`]]).concat(['l', 'r'].flatMap((s) => [[`thigh_${s}`, `calf_${s}`], [`calf_${s}`, `foot_${s}`], [`foot_${s}`, `ball_${s}`]]));
const all = [], unit = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767), mm = (v) => Math.round((v / hip) * 1000);
for (const [id, frames] of Object.entries(BLOWS)) for (let i = 0; i < frames; i++) {
  rig.apply(blowPose(id, i, frames));
  for (const n of TURN) { const q = rig.joints.turn.get(n); all.push(unit(q.x), unit(q.y), unit(q.z), unit(q.w)); }
  for (const [a, c] of LIMB) { const p = rig.joint(a), q = rig.joint(c), l = p.distanceTo(q); all.push(unit((q.x - p.x) / l), unit((q.y - p.y) / l), unit((q.z - p.z) / l)); }
  const p = rig.joint('pelvis'); all.push(mm(p.x - at.pelvis[0]), mm(p.y), mm(p.z - at.pelvis[2]), mm(Math.min(...['l', 'r'].map((s) => rig.joint(`ball_${s}`).y - at[`ball_${s}`][1]))));
}
if (all.some((v) => !Number.isFinite(v))) throw new Error('not a number');
writeFileSync(path.join(root, 'public/assets/people/blows.bin'), new Int16Array(all)); console.log(`${all.length * 2} bytes`);
