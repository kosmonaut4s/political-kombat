import { readFileSync } from 'node:fs';
import { Bone, DataUtils, Matrix4, Quaternion, Skeleton, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Rng } from '@/utils/random';
import { BONES, CAST, type Clip, CLIPS, MOVES, PARENT } from '@/world/people/cast';
import { alike, bake, canHold, FEET, HELD, type Motion, moment, type Rig, rigOf, ROWS, SIDE, WIDE } from '@/world/view/city/PeopleBake';
import { lines, umbrella } from '@/world/view/city/PeopleLook';

const DIR = 'public/assets/people/', N = BONES.length, MOMENT = N * 4 + 3, SEXES = ['f', 'm'] as const;
type Sex = (typeof SEXES)[number];
const file = (name: string) => { const b = readFileSync(`${DIR}${name}.bin`); return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
function run<T>(work: Generator<void, T>): T { let r = work.next(); while (!r.done) r = work.next(); return r.value; }

/** The skeleton of a model file, made without the loader, which wants a browser for its pictures. */
function skeleton(id: string): Skeleton {
  const b = readFileSync(`${DIR}${id}.glb`), long = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + long)) as { nodes: { name: string; translation?: number[]; rotation?: number[]; children?: number[] }[]; skins: { joints: number[]; inverseBindMatrices: number }[]; accessors: { bufferView: number; byteOffset?: number }[]; bufferViews: { byteOffset?: number }[] };
  const nodes = j.nodes.map((n) => { const o = new Bone(); o.name = n.name; o.position.fromArray(n.translation ?? [0, 0, 0]); o.quaternion.fromArray(n.rotation ?? [0, 0, 0, 1]); return o; }), [skin] = j.skins, view = j.accessors[skin.inverseBindMatrices], from = 28 + long + (view.byteOffset ?? 0) + (j.bufferViews[view.bufferView].byteOffset ?? 0);
  j.nodes.forEach((n, i) => { for (const c of n.children ?? []) nodes[i].add(nodes[c]); }); nodes[0].updateMatrixWorld(true);
  return new Skeleton(skin.joints.map((k) => nodes[k]), skin.joints.map((_, i) => new Matrix4().fromArray(Array.from({ length: 16 }, (_, e) => b.readFloatLE(from + (i * 16 + e) * 4)))));
}
/** The matrix that the graphics chip finds for a moment and a bone. */
function found({ table }: Motion, row: number, bone: number): Matrix4 {
  const { data, width } = table.image as { data: Uint16Array; width: number }, o = (Math.floor(row / SIDE) * width + (row % SIDE) * WIDE + bone * 3) * 4, v = Array.from(data.subarray(o, o + 12), (h) => DataUtils.fromHalfFloat(h));
  return new Matrix4().set(...([...v, 0, 0, 0, 1] as Parameters<Matrix4['set']>));
}
const moved = new Vector3(), other = new Vector3();
const far = (a: Matrix4, b: Matrix4, p: Vector3) => moved.copy(p).applyMatrix4(a).distanceTo(other.copy(p).applyMatrix4(b));

const bodies = {} as Record<Sex, { bones: Skeleton; rig: Rig; list: Int16Array; motion: Motion }>;
beforeAll(() => { for (const sex of SEXES) { const bones = skeleton(`${sex}1`), rig = rigOf(bones), list = file(`moves_${sex}`); bodies[sex] = { bones, rig, list, motion: run(bake(sex, rig, list, file('blows'))) }; } });

describe('the movements of the people', () => {
  it('are the same in the table as with the bones of three.js', () => {
    const rng = new Rng(5), q = new Quaternion(), p = new Vector3();
    for (const sex of SEXES) {
      const { bones, list, motion } = bodies[sex];
      for (let k = 0; k < 40; k++) {
        const row = rng.int(list.length / MOMENT);
        bones.bones.forEach((b, i) => { b.quaternion.copy(q.fromArray(Array.from(list.subarray(row * MOMENT + i * 4, row * MOMENT + i * 4 + 4), (v) => v / 32767)).normalize()); });
        bones.bones[0].position.fromArray(Array.from(list.subarray(row * MOMENT + N * 4, (row + 1) * MOMENT), (v) => v / 1000)); bones.bones[0].parent!.updateMatrixWorld(true);
        // a corner of the skin near each bone; numbers of sixteen bits are good for a little more than a millimetre
        for (let i = 0; i < N; i++) { p.setFromMatrixPosition(new Matrix4().copy(bones.boneInverses[i]).invert()); expect(far(new Matrix4().multiplyMatrices(bones.bones[i].matrixWorld, bones.boneInverses[i]), found(motion, row, i), p), `${sex} ${row} ${BONES[i]}`).toBeLessThan(0.004); }
      }
    }
  });
  it('take the right arm of somebody with an umbrella and leave everything else', () => {
    const p = new Vector3(0.2, 1.2, 0.1);
    for (const sex of SEXES) for (const clip of CLIPS.filter(canHold)) {
      const { motion } = bodies[sex], { first, frames } = MOVES[sex][clip], second = ROWS[sex].under[clip]!; let arm = 0;
      for (let i = 0; i < frames; i += 7) for (let b = 0; b < N; b++) { const d = far(found(motion, first + i, b), found(motion, second + i, b), p); if (/^R (Clavicle|UpperArm|Forearm|Hand|Finger)/.test(BONES[b])) arm = Math.max(arm, d); else expect(d, `${clip} ${BONES[b]}`).toBeLessThan(1e-6); }
      expect(arm, clip).toBeGreaterThan(0.05);
      // it ends where it began
      for (const b of [19, 25]) expect(far(found(motion, second, b), found(motion, second + frames - 1, b), p), clip).toBeLessThan(0.06);
      for (let i = 0; i < frames; i++) { const o = (second + i) * HELD, [x, y, z] = motion.held.subarray(o, o + 3); expect(y, clip).toBeGreaterThan(0.75); expect(y, clip).toBeLessThan(1.65); expect(Math.hypot(x, z), clip).toBeLessThan(0.75); }
    }
  });
  it('stay on the ground', () => {
    for (const sex of SEXES) for (const clip of ['walk', 'stroll', 'hurry', 'idle', 'wait', 'talk', 'listen', 'text'] as Clip[]) {
      const { first, frames } = MOVES[sex][clip], { feet } = bodies[sex].motion;
      for (let i = 0; i < frames; i++) { const low = Math.min(feet[(first + i) * FEET + 1], feet[(first + i) * FEET + 4]); expect(low, `${sex} ${clip} ${i}`).toBeGreaterThan(-0.03); expect(low, `${sex} ${clip} ${i}`).toBeLessThan(0.09); }
    }
  });
  it('hold a telephone in front of the face, the screen towards it', () => {
    for (const sex of SEXES) for (const clip of ['text', 'phone', 'photo'] as Clip[]) {
      const { first, frames } = MOVES[sex][clip], { held } = bodies[sex].motion;
      for (let i = 0; i < frames; i++) {
        const [x, y, z, a, b, c, u, v, w] = held.subarray((first + i) * HELD, (first + i + 1) * HELD);
        expect(Math.hypot(x, z), `${clip} ${i}`).toBeLessThan(0.75); expect(y, clip).toBeGreaterThan(0.7); expect(y, clip).toBeLessThan(2.1);
        expect(Math.hypot(a, b, c)).toBeCloseTo(1, 4); expect(Math.hypot(u, v, w)).toBeCloseTo(1, 4); expect(a * u + b * v + c * w).toBeCloseTo(0, 4);
      }
    }
  });
  it('are worked out once for everybody with the same bones', () => { for (const { id, sex } of CAST) expect(alike(bodies[sex].rig, rigOf(skeleton(id))), id).toBe(true); expect(alike(bodies.f.rig, bodies.m.rig)).toBe(false); });
  it('fight like the fighters: the fist and the foot go out, the feet stay on the ground, and whoever falls lies', () => {
    const joint = (sex: Sex, clip: Clip, i: number, name: (typeof BONES)[number]) => { const b = BONES.indexOf(name); return new Vector3().setFromMatrixPosition(new Matrix4().copy(bodies[sex].bones.boneInverses[b]).invert()).applyMatrix4(found(bodies[sex].motion, MOVES[sex][clip].first + i, b)); };
    for (const sex of SEXES) {
      expect(joint(sex, 'jab', 6, 'L Hand').z, 'jab').toBeGreaterThan(0.5); expect(joint(sex, 'jab', 6, 'L Hand').y).toBeGreaterThan(1.15); expect(joint(sex, 'cross', 7, 'R Hand').z, 'cross').toBeGreaterThan(0.5);
      expect(joint(sex, 'roundhouse', 15, 'R Foot').y, 'roundhouse').toBeGreaterThan(1); expect(joint(sex, 'frontkick', 9, 'L Foot').y + joint(sex, 'frontkick', 9, 'R Foot').y, 'front kick').toBeGreaterThan(0.75);
      const shut = (s: 'L' | 'R') => joint(sex, 'guard', 0, `${s} Finger21`).distanceTo(joint(sex, 'guard', 0, `${s} Hand`)); expect(Math.abs(shut('L') - shut('R')), 'both hands are fists').toBeLessThan(0.02);
      for (const clip of ['guard', 'jab', 'blockStand', 'hitHigh', 'hitHeavy'] as Clip[]) for (let i = 0; i < MOVES[sex][clip].frames; i += 4) { const low = Math.min(joint(sex, clip, i, 'L Toe0').y, joint(sex, clip, i, 'R Toe0').y); expect(low, `${sex} ${clip} ${i}`).toBeGreaterThan(-0.03); expect(low, `${sex} ${clip} ${i}`).toBeLessThan(0.12); }
      const end = MOVES[sex].fall.frames - 1; for (const b of ['Pelvis', 'Head'] as const) { expect(joint(sex, 'fall', end, b).y, `${b} lies`).toBeLessThan(0.4); expect(joint(sex, 'rise', 0, b).distanceTo(joint(sex, 'fall', end, b))).toBeLessThan(0.05); } expect(joint(sex, 'rise', MOVES[sex].rise.frames - 1, 'Head').y, 'stands again').toBeGreaterThan(1.35);
    }
  });
  it('refuse a file that belongs to something else', () => { expect(() => run(bake('f', bodies.f.rig, bodies.f.list.subarray(1), file('blows')))).toThrow('Bewegungen'); expect(() => rigOf(new Skeleton([new Bone()]))).toThrow('Knochen'); });
  it('have parents that come before their children', () => { PARENT.forEach((p, i) => expect(p).toBeLessThan(i)); });
});

describe('the moment of a clip', () => {
  const at = (clip: Clip, t: number, umbrella = false) => { const out = new Float32Array(4); moment('f', clip, t, umbrella, out, 1); return [...out.subarray(1)]; };
  it('lies between two that belong to it, however long it has been going on', () => {
    for (const clip of CLIPS) { const { first, frames, seconds } = MOVES.f[clip]; for (let t = -3; t < 40; t += 0.37) { const [a, b, k] = at(clip, t); expect(a).toBeGreaterThanOrEqual(first); expect(b).toBe(a + 1); expect(b).toBeLessThan(first + frames); expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThanOrEqual(1); } expect(at(clip, seconds)).toEqual(at(clip, 0)); }
  });
  it('is one with an umbrella only where the arm is free for it', () => { expect(at('walk', 0.5, true)[0] - at('walk', 0.5)[0]).toBe(ROWS.f.under.walk! - MOVES.f.walk.first); expect(at('text', 0.5, true)).toEqual(at('text', 0.5)); expect(canHold('photo')).toBe(false); });
});

describe('what people carry and say', () => {
  it('is an umbrella that is wide enough, over the head and with its stick in the fist', () => {
    for (const fine of [true, false]) {
      const g = umbrella(fine), { position: p, aWhere: w, normal: n } = g.attributes; let wide = 0, low = Infinity;
      for (let i = 0; i < p.count; i++) { expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i) + n.getX(i))).toBe(true); if (w.getY(i) >= 0) { wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i))); low = Math.min(low, p.getY(i)); } else low = Math.min(low, 1); }
      expect(wide).toBeGreaterThan(0.5); expect(low).toBeGreaterThan(0.6); expect(Math.max(...g.index!.array)).toBeLessThan(p.count); expect(g.index!.count / 3).toBeLessThan(fine ? 360 : 140); g.dispose();
    }
  });
  it('is written on at most two lines of about the same length', () => {
    const wide = (s: string) => s.length;
    expect(lines('Nein.', wide, 20)).toEqual(['Nein.']); expect(lines('Donaudampfschifffahrt', wide, 5)).toHaveLength(1);
    const two = lines('Der Aufzug kommt, sobald er genehmigt ist.', wide, 24); expect(two).toHaveLength(2); expect(two.join(' ')).toBe('Der Aufzug kommt, sobald er genehmigt ist.'); expect(Math.abs(two[0].length - two[1].length)).toBeLessThan(9);
  });
});
