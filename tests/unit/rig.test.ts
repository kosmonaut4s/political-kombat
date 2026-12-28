import { readFileSync } from 'node:fs';
import { Bone, type BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { timing } from '@/game/animation/Animator';
import { attackClip, SCENE_ANIMS, sceneClip } from '@/game/animation/clips';
import { DANCES, sampleAct } from '@/game/animation/life';
import { type Motion, motionLength, sampleMotion, setMotion } from '@/game/animation/motion';
import { P, POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { stanceOf } from '@/game/animation/stances';
import { holdBack, type PoseRig } from '@/game/animation/PoseRig';
import { buildFighterDef } from '@/game/characters/derive';
import { ROSTER } from '@/game/characters/roster';
import type { CharacterConfig } from '@/game/characters/types';
import { lend } from '@/game/core/SkillLab';
import { WORLD_IDS } from '@/game/effects/world/moves';
import { loadFigure, openFigure } from './figure';

const file = (n: string) => readFileSync(new URL(`../../public/assets/motion/${n}`, import.meta.url));
const index = JSON.parse(file('motion.json').toString()) as { scale: { length: number; angle: number }; clips: Record<string, Motion> };
const raw = file('motion.bin');

beforeAll(() => setMotion(index, new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2)));
afterAll(() => setMotion({ scale: { length: 1, angle: 1 }, clips: {} }, new Int16Array()));

const D = 180 / Math.PI, pose = new Float32Array(POSE_SIZE);
type Player = [name: string, seconds: number, at: (t: number) => void, recorded: boolean];

/** Every movement a figure can show: recorded acts and falls, drawn scenes and all of its attacks. */
function movements(c: CharacterConfig): Player[] {
  const list: Player[] = [];
  for (const [id, m] of Object.entries(index.clips)) if (m.kind === 'act' || m.kind === 'fall' || m.kind === 'cycle') list.push([id, motionLength(m), (t) => (m.kind === 'act' ? sampleAct(pose, m, t) : sampleMotion(pose, m, t)), true]);
  for (const id in DANCES) list.push([id, 4.5, (t) => DANCES[id](pose, t), false]);
  for (const id of SCENE_ANIMS) { const clip = sceneClip(id, stanceOf(c)); list.push([id, clip[clip.length - 1].f / 60 + 0.1, (t) => sampleClip(pose, clip, t * 60), false]); }
  // with everything the skill lab lends
  const def = buildFighterDef(c); for (const id of WORLD_IDS) lend(def, id);
  for (const m of Object.values(def.moves)) { const T = timing(m), clip = attackClip(m.anim, stanceOf(c), T); list.push([`${m.id} ${m.anim}`, T.T / 60, (t) => sampleClip(pose, clip, t * 60), false]); }
  return list;
}

/** Directions from which somebody could look at the figure or take a picture of it. */
const VIEWS = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12);

/**
 * Could a still picture of this pose be taken for a banned salute (§ 86a StGB)? That is one open hand raised forwards at the end of an
 * arm that looks long and straight, while the other arm hangs down. Judged by what the picture shows, not by the bend in space: an
 * elbow that points at the camera makes a bent arm look straight. Returns the raising angle, or 0.
 */
function saluteLike(rig: PoseRig, s: 'l' | 'r', fingers: Vector3): number {
  const o = s === 'l' ? P.lhX : P.rhX, t = s === 'l' ? 'r' : 'l';
  if (pose[o + 6] > 0.7) return 0;
  const a = rig.joint(`upperarm_${s}`), b = rig.joint(`lowerarm_${s}`), c = rig.joint(`hand_${s}`), tip = fingers.clone().applyQuaternion(rig.turn(`hand_${s}`, new Quaternion())).add(c), a2 = rig.joint(`upperarm_${t}`), c2 = rig.joint(`hand_${t}`);
  const across = rig.joint('upperarm_l').clone().sub(rig.joint('upperarm_r')), spine = rig.joint('neck_01').clone().sub(rig.joint('pelvis')).normalize(), ahead = across.cross(spine).normalize(), length = a.distanceTo(b) + b.distanceTo(c);
  if (spine.y < 0.7 || c.clone().sub(a).normalize().dot(ahead) < -0.2) return 0;
  const steep = (p: Vector3, q: Vector3) => Math.asin((q.y - p.y) / q.distanceTo(p)) * D;
  // both arms up is a cheer
  if (steep(a2, c2) > Math.max(-4, steep(a, c) - 40) && a2.distanceTo(c2) > 0.5 * length) return 0;
  for (const v of VIEWS) {
    const x = Math.cos(v), z = Math.sin(v), flat = (p: Vector3, q: Vector3): [number, number] => [(q.x - p.x) * x + (q.z - p.z) * z, q.y - p.y];
    const turn = (p: [number, number], q: [number, number]) => Math.abs(Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1])) * D;
    const whole = flat(a, tip), up = Math.atan2(whole[1], Math.abs(whole[0])) * D, upper = flat(a, b), fore = flat(b, c), hand = flat(c, tip);
    if (up > 12 && up < 68 && Math.hypot(...flat(a, c)) > 0.62 * length && turn(upper, fore) < 38 && turn(fore, hand) < 40) return up;
  }
  return 0;
}

describe('arms of the figures', () => {
  it.each(ROSTER.map((c) => [c.id, c] as const))('%s: hands stay out of the body, elbows do not jump, no arm looks like a banned salute', (_id, c) => {
    const rig = loadFigure(c), reach = (s: string) => rig.joint(`middle_03_${s}`).clone().sub(rig.joint(`hand_${s}`)), fingers = { l: reach('l'), r: reach('r') }, out = new Vector3(), last = { l: new Vector3(), r: new Vector3() }, now = new Vector3(), turn = new Quaternion(), wrong: string[] = [];
    for (const [name, length, at, recorded] of movements(c)) {
      rig.settle();
      for (let t = 0, first = true; t < length; t += 1 / 60, first = false) {
        at(t);
        rig.apply(pose, 1 / 60);
        rig.turn('spine_03', turn).invert();
        for (const s of ['l', 'r'] as const) {
          const where = `${name} at ${t.toFixed(2)} s, ${s}`, deep = rig.trunk!.clear(rig.joint(`hand_${s}`), 0, out);
          if (deep > 0.05) wrong.push(`${where}: wrist ${(deep * 100).toFixed(1)} cm in the body`);
          const up = saluteLike(rig, s, fingers[s]);
          if (up) wrong.push(`${where}: open hand raised ${up.toFixed(0)} deg on a straight arm`);
          now.copy(rig.joint(`lowerarm_${s}`)).sub(rig.joint('spine_03')).applyQuaternion(turn);
          // drawn blows and hit reactions are meant to snap
          if (!first && recorded && now.distanceTo(last[s]) > 0.24) wrong.push(`${where}: elbow jumps ${(now.distanceTo(last[s]) * 100).toFixed(0)} cm`);
          last[s].copy(now);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it('every body has a plausible size', () => {
    for (const c of ROSTER) {
      const parts = loadFigure(c).trunk!.describe();
      expect(new Set(parts.map((p) => p.bone)).size, c.id).toBe(6);
      for (const p of parts) { expect(p.width, `${c.id} ${p.bone}`).toBeGreaterThan(0.025); expect(p.width, `${c.id} ${p.bone}`).toBeLessThan(0.34); expect(p.front, `${c.id} ${p.bone}`).toBeGreaterThan(p.back); }
    }
  });

  it('every chin stays on its head when the figure looks up or down', () => {
    // a chin that hangs on the chest by a third is drawn out like chewing gum: it happened to a grey beard above a black shirt
    const at = new Vector3(), firm = new Vector3(), q = new Vector3(), m = new Matrix4(), side = new Vector3(1, 0, 0), stray: Record<string, number> = {};
    for (const c of ROSTER) {
      const { root, meshes, face: f } = openFigure(c), neck = root.getObjectByName('neck_01') as Bone, head = root.getObjectByName('head') as Bone; let worst = 0, seen = 0;
      const skins = meshes.filter((x) => x.name === 'm_body' || x.name === 'm_face'), chin = skins.map((x) => { const { position: p, skinIndex: j, skinWeight: w } = x.geometry.attributes, top = x.skeleton.bones.indexOf(head), list: number[] = [];
        // what follows the head less than that is cloth or throat
        const share = (i: number) => [0, 1, 2, 3].reduce((sum, k) => sum + (j.getComponent(i, k) === top ? w.getComponent(i, k) : 0), 0);
        for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const [a, b, d] = [0, 4, 8].map((r) => f![r] * q.x + f![r + 1] * q.y + f![r + 2] * q.z + f![r + 3]); if (b > -128 && b < -95 && d > -8 && Math.abs(a) < 40 && share(i) > 0.15) list.push(i); }
        return list; });
      for (const deg of [-20, 20]) {
        neck.quaternion.setFromAxisAngle(side, deg * 0.4 / D); head.quaternion.setFromAxisAngle(side, deg * 0.6 / D); root.updateMatrixWorld(true);
        skins.forEach((x, k) => { const { bones, boneInverses } = x.skeleton; m.multiplyMatrices(head.matrixWorld, boneInverses[bones.indexOf(head)]);
          for (const i of chin[k]) { x.applyBoneTransform(i, at.fromBufferAttribute(x.geometry.attributes.position, i)); firm.fromBufferAttribute(x.geometry.attributes.position, i).applyMatrix4(m); worst = Math.max(worst, at.distanceTo(firm) * 1000); seen++; } });
      }
      expect(seen, c.id).toBeGreaterThan(40); stray[c.id] = Math.round(worst * 10) / 10;
    }
    expect(Object.entries(stray).filter(([, mm]) => mm > 12), JSON.stringify(stray)).toEqual([]);
  });

  it('the skin has no cracks: whatever lies on one spot goes along with the same bones', () => {
    // where a texture island or the head piece ends, a corner is stored once for every side; when only one of them is bound anew, a dark hairline opens there as soon as the head moves
    const open: Record<string, number> = {};
    for (const c of ROSTER) {
      const spots = new Map<string, string>(), torn = new Set<string>(); let seams = 0;
      for (const { geometry: g } of openFigure(c).meshes.filter((m) => m.name === 'm_body' || m.name === 'm_face')) {
        const { position: p, skinIndex: j, skinWeight: w } = g.attributes;
        for (let i = 0; i < p.count; i++) {
          const spot = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 2e4)).join(), held = [0, 1, 2, 3].filter((k) => w.getComponent(i, k) > 0).map((k) => `${j.getComponent(i, k)}:${w.getComponent(i, k).toFixed(4)}`).sort().join(), other = spots.get(spot);
          if (other === undefined) spots.set(spot, held); else { seams++; if (other !== held) torn.add(spot); }
        }
      }
      expect(seams, c.id).toBeGreaterThan(1000); open[c.id] = torn.size;
    }
    expect(Object.entries(open).filter(([, n]) => n), JSON.stringify(open)).toEqual([]);
  });

  it('there is no hollow behind an eye', () => {
    // the drawn eye hides it, a closed lid does not: one of the sculpts had a pit of three centimetres there, dark at every blink
    const deep: Record<string, number> = {}, q = new Vector3();
    for (const c of ROSTER) {
      const { meshes, face: f, eyes } = openFigure(c); let worst = -Infinity;
      for (const { geometry: g } of meshes.filter((m) => m.name === 'm_body' || m.name === 'm_face')) for (const i of g.index!.array) {
        q.fromBufferAttribute(g.attributes.position as BufferAttribute, i); const [x, y, z] = [0, 4, 8].map((r) => f![r] * q.x + f![r + 1] * q.y + f![r + 2] * q.z + f![r + 3]);
        for (const { center: [a, b, d], half } of eyes) if (Math.abs(x - a) < half && Math.abs(y - b) < 10 && z > d - 60) worst = Math.max(worst, d - z);
      }
      expect(eyes, c.id).toHaveLength(2); expect(worst, c.id).toBeGreaterThan(-10); deep[c.id] = Math.round(worst * 10) / 10;
    }
    expect(Object.entries(deep).filter(([, mm]) => mm > 12), JSON.stringify(deep)).toEqual([]);
  });

  it('fingertips that touch stay together in front of any belly', () => {
    const clip = sceneClip('raute', 'guard');
    for (const c of ROSTER) {
      const rig = loadFigure(c), gap = () => { sampleClip(pose, clip, clip[clip.length - 1].f); rig.apply(pose); return rig.joint('hand_l').distanceTo(rig.joint('hand_r')); };
      const kept = gap(); rig.trunk = null; rig.limits = false;
      expect(Math.abs(kept - gap()), c.id).toBeLessThan(0.02);
    }
  });

  it('a hand in front of the shoulder stays where it is, one behind it swings out to the side', () => {
    const shoulder = new Vector3(0.18, 1.4, 0), chest = new Quaternion(), ahead = new Vector3(0.1, 1.3, 0.4), behind = new Vector3(0.18, 1.3, -0.35);
    expect(holdBack(ahead.clone(), shoulder, chest, 1, 0.52).distanceTo(ahead)).toBe(0);
    const held = holdBack(behind.clone(), shoulder, chest, 1, 0.52).sub(shoulder);
    expect(-held.z / held.length()).toBeLessThan(0.61);
    expect(held.x).toBeGreaterThan(0.1);
    // turned around with the chest the result is the same
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 2), turned = holdBack(behind.clone().sub(shoulder).applyQuaternion(q).add(shoulder), shoulder, q, 1, 0.52).sub(shoulder);
    expect(turned.distanceTo(held.applyQuaternion(q))).toBeLessThan(1e-6);
  });
});
