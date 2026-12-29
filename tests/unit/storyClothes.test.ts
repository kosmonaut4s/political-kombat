import { type Bone, type BufferAttribute, type Matrix4, Ray, type SkinnedMesh, type Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { sceneClip } from '@/game/animation/clips';
import { motion, sampleMotion } from '@/game/animation/motion';
import { type Pose, POSE_SIZE, sampleClip } from '@/game/animation/pose';
import { STANCES, stanceOf } from '@/game/animation/stances';
import { Cloth, clothUniforms, hangJacket } from '@/game/characters/cloth';
import { avatarConfig, BODIES, DEFAULT_AVATAR } from '@/game/characters/storyAvatar';
import { type Figure, openFigure } from './figure';
import { readMotion } from './stage';

readMotion();
const CUTS = [0, 1, 2], SIDES = ['l', 'r'] as const, figures = new Map<string, Figure>();
const open = (body: 'male' | 'female', face = 0): Figure => { const k = `${body}-${face}`; if (!figures.has(k)) figures.set(k, openFigure(avatarConfig({ ...DEFAULT_AVATAR, body, face }))); return figures.get(k)!; };
const mesh = (f: Figure, name: string) => f.meshes.find((m) => m.name === name)!;
const fresh = () => new Float32Array(POSE_SIZE), stance = stanceOf(avatarConfig(DEFAULT_AVATAR));
const POSES: [string, () => Pose][] = [
  ['stand', () => sampleClip(fresh(), sceneClip('stand', stance), 0)], ['guard', () => fresh().map((_, i) => STANCES[stance][i])], ['hit', () => sampleClip(fresh(), sceneClip('hitHigh', stance), 5)],
  ...[0, 0.3, 0.6, 0.9].map((t): [string, () => Pose] => [`walk ${t}`, () => sampleMotion(fresh(), motion('level')!, t)]),
];
/** A garment whose corners at one place are one: seams of its picture do not count. `part` 1 is what reaches down to the feet. */
class Garment {
  readonly first: number[] = []; readonly at: number[]; readonly tri: number[][] = []; readonly trousers: boolean[]; readonly place: Vector3[]; readonly bind: Vector3[];
  constructor(readonly m: SkinnedMesh) {
    const p = m.geometry.attributes.position, seen = new Map<string, number>(), index = m.geometry.index!;
    this.at = Array.from({ length: p.count }, (_, i) => { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 5e4)).join(); if (!seen.has(k)) { seen.set(k, this.first.length); this.first.push(i); } return seen.get(k)!; });
    for (let i = 0; i < index.count; i += 3) this.tri.push([0, 1, 2].map((k) => this.at[index.getX(i + k)]));
    const root = this.first.map((_, i) => i), find = (i: number) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
    for (const [a, b, c] of this.tri) { root[find(b)] = find(a); root[find(c)] = find(a); }
    this.bind = this.first.map((i) => new Vector3().fromBufferAttribute(p, i)); this.place = this.bind.map((v) => v.clone());
    const low = find(this.bind.reduce((a, v, i) => (v.y < this.bind[a].y ? i : a), 0)); this.trousers = root.map((_, i) => find(i) === low);
  }
  /** follows the bones, a hanging hem the springs as well: the same sum as in the vertex shader of cloth.ts */
  pose(hem?: Matrix4, middle?: Vector2) {
    const s = this.m.geometry.attributes._sway as BufferAttribute | undefined, p = this.m.geometry.attributes.position, way = new Vector3(), out = new Vector3(), e = hem?.elements;
    for (const [k, i] of this.first.entries()) {
      const v = this.place[k].fromBufferAttribute(p, i);
      if (e && s && s.getX(i) > 0) {
        out.set(v.x - middle!.x, 0, v.z - middle!.y).normalize(); const share = [Math.max(out.z, 0) ** 2, Math.min(out.z, 0) ** 2, Math.max(out.x, 0) ** 2, Math.min(out.x, 0) ** 2];
        way.set(0, 0, 0); share.forEach((x, j) => { way.x += e[j * 4] * x; way.y += e[j * 4 + 1] * x; way.z += e[j * 4 + 2] * x; }); way.multiplyScalar(s.getX(i));
        v.add(way).addScaledVector(out, -0.85 * Math.min(0, way.x * out.x + way.z * out.z));
      }
      this.m.applyBoneTransform(i, v);
    }
  }
  normals(): Vector3[] {
    const n = this.place.map(() => new Vector3()), a = new Vector3(), b = new Vector3();
    for (const [i, j, k] of this.tri) { a.subVectors(this.place[j], this.place[i]).cross(b.subVectors(this.place[k], this.place[i])); n[i].add(a); n[j].add(a); n[k].add(a); }
    return n.map((v) => v.normalize());
  }
}
/** the cloth below a shoulder, as in repair.py */
function pit(f: Figure, s: 'l' | 'r'): Vector3 {
  const at = (n: string) => new Vector3().setFromMatrixPosition(mesh(f, 'm_suit_0').skeleton.boneInverses[mesh(f, 'm_suit_0').skeleton.bones.findIndex((b) => b.name === n)].clone().invert());
  const top = at(`upperarm_${s}`), along = at(`lowerarm_${s}`).sub(top).normalize(), down = new Vector3(0, -1, 0).addScaledVector(along, along.y).normalize();
  return top.addScaledVector(along, 0.05).addScaledVector(down, 0.085);
}

describe('clothes of the story figure', () => {
  // The rows of corners between sleeve and body changed from one bone to the other within two centimetres: they folded into a pocket that looked like a hole.
  it('has no folded pocket below the arms, whatever they do', () => {
    for (const body of BODIES) for (const cut of CUTS) {
      const f = open(body), g = new Garment(mesh(f, `m_suit_${cut}`)), a = new Vector3(), b = new Vector3(), flat = g.tri.map(() => new Vector3()), pits = SIDES.map((s) => pit(f, s));
      const near = g.tri.map((t) => !g.trousers[t[0]] && t.every((i) => pits.some((q) => q.distanceTo(g.bind[i]) < 0.09))), beside = new Map<string, number[]>();
      g.tri.forEach((t, i) => { if (near[i]) for (const [x, y] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]]) { const k = x < y ? `${x},${y}` : `${y},${x}`; beside.set(k, [...(beside.get(k) ?? []), i]); } });
      let folded = 0;
      for (const [, pose] of POSES) {
        f.rig.settle(); f.rig.apply(pose()); f.root.updateWorldMatrix(true, true); g.pose();
        g.tri.forEach(([i, j, k], n) => { if (near[n]) flat[n].copy(a.subVectors(g.place[j], g.place[i])).cross(b.subVectors(g.place[k], g.place[i])).normalize(); });
        folded += [...beside.values()].filter((t) => t.length === 2 && flat[t[0]].dot(flat[t[1]]) < 0).length;
      }
      // edges bent by more than a right angle, all seven poses together: 157 to 306 before the repair
      expect(folded, `${body} ${cut}`).toBeLessThan(90);
    }
  });
  it('keeps the trousers below the jacket, standing, walking and while its hem swings', () => {
    for (const body of BODIES) for (const cut of CUTS) {
      const f = open(body), m = mesh(f, `m_suit_${cut}`), inverse = m.skeleton.boneInverses, bones = m.skeleton.bones, bind = new Map(bones.map((b, i) => [b.name, inverse[i].clone().invert()])), waist = new Vector3().setFromMatrixPosition(bind.get('pelvis')!).y + 0.07;
      hangJacket(m, waist); const g = new Garment(m), hem = clothUniforms(), cloth = new Cloth([m], (n) => bones.find((b) => b.name === n) as Bone, bind, hem, null);
      const jacket = g.tri.filter((t) => !g.trousers[t[0]] && t.some((i) => g.bind[i].y < waist + 0.03)), edge = new Vector3(), hit = new Vector3(), ray = new Ray();
      /** how far the jacket lies above a corner of the trousers, or nothing when it does not */
      const above = (v: Vector3, n: Vector3) => { ray.set(edge.copy(v).addScaledVector(n, -0.003), n); return jacket.reduce((d, [a, b, c]) => (ray.intersectTriangle(g.place[a], g.place[b], g.place[c], false, hit) ? Math.min(d, hit.distanceTo(edge) - 0.003) : d), Infinity); };
      const look = (name: string) => { const n = g.normals(), d = deep.map((i) => above(g.place[i], n[i])).sort((x, y) => x - y), bare = d.filter((x) => x > 0.12).length;
        // the slit in its back lay open with three to eight of them bare, and nine of ten corners were only 4 to 9 mm below it
        expect(bare, `${body} ${cut} ${name}: bare`).toBeLessThan(3); expect(d[Math.floor(d.length * 0.1)], `${body} ${cut} ${name}: below the jacket`).toBeGreaterThan(0.015);
      };
      // more than three centimetres above the hem: nobody is meant to see that part of the trousers
      const low = (x: number) => Math.min(...g.bind.filter((v, i) => !g.trousers[i] && v.y < waist && Math.abs(v.x - x) < 0.05).map((v) => v.y)), deep = g.bind.flatMap((v, i) => (g.trousers[i] && v.y < waist - 0.02 && v.y > low(v.x) + 0.035 ? [i] : []));
      for (const [name, pose] of POSES) { f.rig.settle(); f.rig.apply(pose()); f.root.updateWorldMatrix(true, true); g.pose(); look(name); }
      const walk = motion('level')!; f.rig.settle();
      for (let i = 0; i < 90; i++) { f.rig.apply(sampleMotion(fresh(), walk, i / 60), 1 / 60); f.root.updateWorldMatrix(true, true); cloth.step(1 / 60); if (i % 15 === 14) { g.pose(hem.uHem.value, hem.uHemAt.value); look(`~${i}`); } }
    }
  });
  // what lies under the cloth is taken away; in an open collar the nearest cloth is an edge beside the skin, and one triangle went that should have stayed
  it('keeps all the skin that an open collar shows', () => {
    for (const body of BODIES) for (const cut of [1, 2]) {
      const f = open(body), g = new Garment(mesh(f, `m_suit_${cut}`)), skin = new Garment(mesh(f, `m_skin_${cut}`)), head = new Garment(mesh(f, 'm_skin')), n = skin.normals(), ray = new Ray(), hit = new Vector3(), middle = new Vector3(), up = new Vector3();
      const bones = mesh(f, 'm_suit_0').skeleton, neck = new Vector3().setFromMatrixPosition(bones.boneInverses[bones.bones.findIndex((b) => b.name === 'neck_01')].clone().invert());
      const edges = new Map<string, number>(); for (const [a, b, c] of skin.tri) for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = `${Math.min(x, y)},${Math.max(x, y)}`; edges.set(k, (edges.get(k) ?? 0) + 1); }
      const bare = [...edges].filter(([k, times]) => {
        const [a, b] = k.split(',').map(Number); middle.addVectors(skin.bind[a], skin.bind[b]).multiplyScalar(0.5);
        if (times > 1 || middle.distanceTo(neck) > 0.2 || [a, b].every((i) => head.bind.some((v) => v.distanceTo(skin.bind[i]) < 1e-3))) return false;
        ray.set(middle, up.addVectors(n[a], n[b]).normalize());
        return !g.tri.some(([i, j, l]) => { const h = ray.intersectTriangle(g.bind[i], g.bind[j], g.bind[l], false, hit); return h !== null && h.distanceTo(middle) < 0.05; });
      });
      expect(bare.length, `${body} ${cut}`).toBe(0);
    }
  });
  it('shows no arm through a sleeve', () => {
    for (const body of BODIES) { const cut = 2; // the others cover the whole arm
      const f = open(body), g = new Garment(mesh(f, `m_suit_${cut}`)), skin = new Garment(mesh(f, `m_skin_${cut}`)), pits = SIDES.map((s) => pit(f, s)), ray = new Ray(), hit = new Vector3();
      const times = new Map<string, number>(); for (const [a, b, c] of g.tri) for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = `${Math.min(x, y)},${Math.max(x, y)}`; times.set(k, (times.get(k) ?? 0) + 1); }
      // where the cloth ends its skin is meant to be seen
      const rim = [...times].flatMap(([k, n]) => (n === 1 ? k.split(',').map((i) => g.bind[+i]) : []));
      const sleeve = g.tri.filter((t) => t.some((i) => pits.some((q) => q.distanceTo(g.bind[i]) < 0.16)));
      /** below the cloth: something of it lies over the skin within three centimetres */
      const under = (v: Vector3, n: Vector3) => { ray.set(v, n); return sleeve.some(([a, b, c]) => { const h = ray.intersectTriangle(g.place[a], g.place[b], g.place[c], false, hit); return h !== null && h.distanceTo(v) < 0.03; }); };
      const n = skin.normals(), inner = skin.bind.flatMap((v, i) => (pits.some((q) => q.distanceTo(v) < 0.13) && rim.every((r) => r.distanceTo(v) > 0.02) && under(v, n[i]) ? [i] : []));
      for (const [name, pose] of POSES) { f.rig.settle(); f.rig.apply(pose()); f.root.updateWorldMatrix(true, true); g.pose(); skin.pose(); const n = skin.normals(); /* up to twelve before the repair; the four left are squeezed in between arm and body */ expect(inner.filter((i) => !under(skin.place[i], n[i])).length, `${body} ${cut} ${name}`).toBeLessThan(5); }
    }
  });
});
