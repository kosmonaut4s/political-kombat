import { Matrix4, Quaternion, Ray, type SkinnedMesh, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FINGERS } from '@/game/animation/fingers';
import { type Side, SIDES } from '@/game/animation/joints';
import { P, type Pose } from '@/game/animation/pose';
import { STANCES } from '@/game/animation/stances';
import type { CharacterModel } from '@/game/characters/CharacterModel';
import { getCharacter, ROSTER } from '@/game/characters/roster';
import { Ghosts } from '@/game/rendering/Ghosts';
import { type Figure, openFigure } from './figure';

/** A finger bone as a rounded body, measured on the skin itself: middle and half thickness near both ends, in the space of the bone. */
interface Part { digit: string; k: number; a: Vector3; b: Vector3; ra: number; rb: number }
const DIGITS = [...FINGERS, 'thumb'];

function partsOf(f: Figure, s: Side): Part[] {
  const mesh = f.meshes.find((m) => m.name === 'm_hands')!, { position, skinIndex, skinWeight } = mesh.geometry.attributes, { bones } = mesh.skeleton, main: string[] = [], { rest } = f.rig.joints;
  for (let i = 0; i < position.count; i++) { let j = 0; for (let n = 1; n < 4; n++) if (skinWeight.getComponent(i, n) > skinWeight.getComponent(i, j)) j = n; main.push(bones[skinIndex.getComponent(i, j)].name); }
  const at = (i: number) => new Vector3().fromBufferAttribute(position as never, i), out: Part[] = [];
  for (const digit of DIGITS) for (let k = 0; k < 3; k++) {
    if (digit === 'thumb' && k === 0) continue;
    const name = `${digit}_0${k + 1}_${s}`, own = new Set([name, `${digit}_h${k + 1}_${s}`, `${digit}_h${k + 2}_${s}`]), from = rest.get(name)!, list = main.flatMap((n, i) => (own.has(n) ? [at(i).sub(from)] : []));
    const next = k < 2 ? rest.get(`${digit}_0${k + 2}_${s}`)!.clone().sub(from) : list.reduce((x, y) => (y.length() > x.length() ? y : x)).clone(), l = next.length(), dir = next.clone().normalize();
    const cut = (t: number) => {
      const ring = list.filter((v) => Math.abs(v.dot(dir) / l - t) < 0.13), mid = ring.reduce((x, y) => x.add(y), new Vector3()).divideScalar(ring.length);
      mid.addScaledVector(dir, t * l - mid.dot(dir));
      return { mid, r: ring.reduce((x, v) => x + v.clone().sub(mid).addScaledVector(dir, -(v.clone().sub(mid).dot(dir))).length(), 0) / ring.length };
    };
    const p = cut(0.25), q = cut(0.75);
    out.push({ digit, k, a: p.mid.clone().addScaledVector(dir, -0.25 * l), b: q.mid.clone().addScaledVector(dir, k < 2 ? 0.25 * l : 0.25 * l - q.r * 0.9), ra: p.r, rb: q.r });
  }
  return out;
}
const d1 = new Vector3(), d2 = new Vector3(), dr = new Vector3(), clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Millimetres between two parts, negative when they are in each other. */
function gap(p: { a: Vector3; b: Vector3; ra: number; rb: number }, q: typeof p): number {
  d1.copy(p.b).sub(p.a); d2.copy(q.b).sub(q.a); dr.copy(p.a).sub(q.a);
  const a = d1.lengthSq(), e = d2.lengthSq(), f = d2.dot(dr), c = d1.dot(dr), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-14 ? clamp((b * f - c * e) / den) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
  return (dr.addScaledVector(d1, s).addScaledVector(d2, -t).length() - (p.ra + (p.rb - p.ra) * s) - (q.ra + (q.rb - q.ra) * t)) * 1000;
}
/** How deep two fingers of a hand are in each other at the moment, and which. Neighbours share the web between their first bones. */
function pressed(f: Figure, parts: Part[], s: Side): [number, string] {
  f.root.updateMatrixWorld(true);
  const now = parts.map((p) => { const m = f.rig.joints.bones.get(`${p.digit}_0${p.k + 1}_${s}`)!.matrixWorld; return { ...p, a: p.a.clone().applyMatrix4(m), b: p.b.clone().applyMatrix4(m) }; });
  let worst: [number, string] = [9, ''];
  for (const [i, p] of now.entries()) for (const q of now.slice(i + 1)) if (p.digit !== q.digit && !(p.k === 0 && q.k === 0)) { const g = gap(p, q); if (g < worst[0]) worst = [g, `${p.digit}${p.k + 1} ${q.digit}${q.k + 1}`]; }
  return worst;
}
const stand = (): Pose => STANCES.guard.slice();
const set = (p: Pose, s: Side, v: { fist?: number; wrist?: number; open?: number; fan?: number; pinch?: number; grip?: number }): Pose => {
  const o = s === 'l' ? P.lhX : P.rhX, x = s === 'l' ? P.lSide : P.rSide;
  p[o + 6] = v.fist ?? 0.3; p[o + 5] = v.wrist ?? 0; p[x + 1] = v.open ?? 0; p[x + 2] = v.fan ?? 0; p[x + 3] = v.pinch ?? 0; p[x + 4] = v.grip ?? 0;
  return p;
};
const SHAPES = { loose: { fist: 0.3 }, open: { fist: 0 }, push: { fist: 0, wrist: -60 }, half: { fist: 0.55 }, soft: { fist: 0.75 }, fist: { fist: 1 }, point: { fist: 2 }, flat: { open: 1 }, fan: { fan: 1 }, pinch: { pinch: 1 }, grip: { grip: 1 } };

describe('hands', () => {
  it('have five fingers with natural proportions on every figure', () => {
    for (const c of ROSTER) {
      const f = openFigure(c), { rest } = f.rig.joints, mesh = f.meshes.find((m) => m.name === 'm_hands') as SkinnedMesh | undefined;
      expect(mesh, c.id).toBeDefined();
      for (const s of SIDES) {
        const len = (a: string, b: string) => rest.get(`${a}_${s}`)!.distanceTo(rest.get(`${b}_${s}`)!), hand = 'iris' in c.look ? c.look.hands.length : 0;
        // wrist to fingertip is a little more than a tenth of the height, half of it the palm; the middle finger is the longest, the little one the shortest
        expect(hand / f.height, `${c.id} length of the hand`).toBeGreaterThan(0.099); expect(hand / f.height, `${c.id} length of the hand`).toBeLessThan(0.11);
        expect(len('hand', 'middle_01') / hand, c.id).toBeGreaterThan(0.44); expect(len('hand', 'middle_01') / hand, c.id).toBeLessThan(0.52);
        const long = Object.fromEntries(FINGERS.map((n) => [n, len(`${n}_01`, `${n}_02`) + len(`${n}_02`, `${n}_03`)]));
        expect(long.middle).toBeGreaterThan(long.index); expect(long.middle).toBeGreaterThan(long.ring); expect(long.pinky).toBeLessThan(long.ring * 0.85);
        for (const n of FINGERS) { const a = len(`${n}_01`, `${n}_02`), b = len(`${n}_02`, `${n}_03`); expect(b / a, `${c.id} ${n}`).toBeGreaterThan(0.48); expect(b / a, `${c.id} ${n}`).toBeLessThan(0.78); }
      }
    }
  });

  it('bend every finger for itself and never put one into another, whatever they change into and how fast', () => {
    const f = openFigure(ROSTER.find((c) => c.id === 'scholz')!), g = openFigure(ROSTER.find((c) => c.id === 'weidel')!), names = Object.keys(SHAPES) as (keyof typeof SHAPES)[];
    const all: [number, string][] = []; let turn = 0;
    for (const fig of [f, g]) for (const s of SIDES) {
      const parts = partsOf(fig, s), p = stand();
      for (const n of names) { fig.rig.settle(); fig.rig.apply(set(p, s, SHAPES[n]), 0); const [d, who] = pressed(fig, parts, s); all.push([d, `${n} ${s} ${who}`]); }
      if (fig === g && s === 'r') continue;
      for (const a of names) for (const b of names) if (a !== b) for (const frames of [3, 10]) for (let n = a === 'pinch' && b === 'point' ? 24 : 1; n > 0; n--) {
        const from = set(stand(), s, SHAPES[a]), to = set(stand(), s, SHAPES[b]);
        // fingers are never quite still: every change begins at another moment of that, and the one in which the hand closes around the thumb at many
        fig.rig.settle(); fig.rig.arms.fingers.tick((turn++ * 1.37) % 60); for (let i = 0; i < 3; i++) fig.rig.apply(from, 1 / 60);
        for (let i = 1; i <= 26; i++) {
          const k = Math.min(1, i / frames), e = k * k * (3 - 2 * k);
          for (let c = 0; c < p.length; c++) p[c] = from[c] + (to[c] - from[c]) * e;
          fig.rig.apply(p, 1 / 60);
          if (i % 2) continue;
          const [d, who] = pressed(fig, parts, s); all.push([d, `${a} > ${b} in ${frames}, picture ${i}, ${who}`]);
        }
      }
    }
    // flesh gives way: most of all where the thumb presses the index finger into the fist
    const firm = all.filter(([, w]) => w.endsWith('index2 thumb2')), rest = all.filter(([, w]) => !w.endsWith('index2 thumb2')), worst = (list: [number, string][]) => list.sort((x, y) => x[0] - y[0]).slice(0, 12).map(([d, w]) => `${d.toFixed(1)} mm ${w}`).join('\n');
    expect(all.length).toBeGreaterThan(5000);
    expect(Math.min(...firm.map((x) => x[0])), worst(firm)).toBeGreaterThan(-3);
    expect(Math.min(...rest.map((x) => x[0])), worst(rest)).toBeGreaterThan(-2.8);
  });

  it('are never quite still, never quite alike, and leave no trace when a picture is made twice', () => {
    const f = openFigure(ROSTER[0]), p = set(set(stand(), 'l', {}), 'r', {}), turn = (n: string) => f.rig.joints.bones.get(n)!.quaternion.clone();
    f.rig.arms.fingers.vary(77); f.rig.settle(); f.rig.apply(p, 1 / 60);
    const first = turn('index_02_l'), mirrored = turn('index_02_r');
    for (let i = 0; i < 90; i++) f.rig.apply(p, 1 / 60);
    const later = turn('index_02_l');
    expect(first.angleTo(later)).toBeGreaterThan(0.002); expect(first.angleTo(later)).toBeLessThan(0.25);
    expect(Math.abs(2 * Math.acos(Math.min(1, Math.abs(first.w))) - 2 * Math.acos(Math.min(1, Math.abs(mirrored.w))))).toBeGreaterThan(0.004);
    f.rig.apply(p, 1 / 60, true);
    expect(turn('index_02_l').angleTo(later)).toBeLessThan(1e-6);
  });

  it('belong to the doubles made of light as well, which do a few frames later what the figure did', () => {
    const place = (m: SkinnedMesh, i: number) => {
      const { position, skinIndex, skinWeight } = m.geometry.attributes, from = new Vector3().fromBufferAttribute(position as never, i), sum = new Vector3();
      for (let k = 0; k < 4; k++) sum.addScaledVector(from.clone().applyMatrix4(new Matrix4().fromArray(m.skeleton.boneMatrices!, skinIndex.getComponent(i, k) * 16)), skinWeight.getComponent(i, k));
      return sum;
    };
    for (const id of ['merkel', 'lindner', 'wagenknecht'] as const) {
      const f = openFigure(getCharacter(id)), g = new Ghosts({ root: f.root } as CharacterModel, '#ffffff', 3), own = [...f.meshes.filter((m) => m.name !== 'm_glasses'), ...(f.watch ? [f.watch] : [])], past: Vector3[][] = [], p = stand();
      const some = (m: SkinnedMesh) => Array.from({ length: 60 }, (_, i) => place(m, Math.floor((i / 60) * m.geometry.attributes.position.count)));
      for (let i = 0; i < 24; i++) {
        p[P.lhZ] = 0.2 + 0.012 * i; p[P.hipX] = 0.01 * i; set(p, 'l', { fist: i / 24 }); f.rig.apply(p, 1 / 60); f.root.updateMatrixWorld(true);
        g.update('echo', 1, false, 1, 1 / 60, 0, 0, 1); past.push(own.flatMap(some));
      }
      for (const [k, lag] of [4, 8, 12].entries()) {
        const twins = g.group.children[k].children as SkinnedMesh[], now = twins.flatMap(some), then = past[23 - lag];
        expect(twins.map((m) => m.name).sort(), id).toEqual(own.map((m) => m.name).sort());
        expect(Math.max(...own.flatMap((m, j) => { const o = twins.findIndex((x) => x.name === m.name); return Array.from({ length: 60 }, (_, i) => now[o * 60 + i].distanceTo(then[j * 60 + i])); })), `${id}, double ${k + 1}`).toBeLessThan(1e-5);
        expect(Math.max(...then.map((v, i) => v.distanceTo(past[23][i]))), 'the figure moved').toBeGreaterThan(0.03);
      }
      g.dispose();
    }
  });
});

describe('a wristwatch', () => {
  const wearers = ROSTER.filter((c) => 'iris' in c.look && c.look.watch), place = (m: SkinnedMesh, i: number) => m.applyBoneTransform(i, new Vector3().fromBufferAttribute(m.geometry.attributes.position as never, i)).applyMatrix4(m.matrixWorld);
  /** the triangles of a mesh that are close to the left wrist at the moment; of the hands only the left one, its corners come first */
  const near = (f: Figure, m: SkinnedMesh): Triangle[] => {
    const { index, drawRange, attributes: { position } } = m.geometry, n = m.name === 'm_hands' ? position.count / 2 : position.count, wrist = new Vector3().setFromMatrixPosition(f.rig.joints.bones.get('hand_l')!.matrixWorld), out: Triangle[] = [];
    const at = Array.from({ length: n }, (_, i) => place(m, i));
    for (let i = 0; i < Math.min(drawRange.count, index!.count); i += 3) { const [a, b, c] = [0, 1, 2].map((k) => index!.getX(i + k)); if (a < n && at[a].distanceTo(wrist) < 0.07) out.push(new Triangle(at[a], at[b], at[c])); }
    return out;
  };
  const q = new Vector3(), normal = new Vector3();
  /** millimetres from the skin, negative below it */
  const above = (skin: Triangle[], v: Vector3) => { let best = Infinity, side = 1; for (const t of skin) { const d = t.closestPointToPoint(v, q).distanceTo(v); if (d < best - 1e-9) { best = d; side = t.getNormal(normal).dot(v.clone().sub(q)) < 0 ? -1 : 1; } } return best * side * 1000; };
  /** the corners of the strap and those of the dial; the fourth number of their colour says what they are made of */
  const made = (w: SkinnedMesh, from: number, to: number) => { const { color } = w.geometry.attributes; return Array.from({ length: color.count }, (_, i) => i).filter((i) => color.getW(i) >= from && color.getW(i) <= to); };

  it('is worn by whoever has one, and by nobody else', () => {
    expect(wearers.map((c) => c.id)).toEqual(['lindner']);
    expect(openFigure(getCharacter('merz')).watch).toBeNull();
    for (const c of wearers) {
      const w = openFigure(c).watch!, levels = w.geometry.userData.detail as { count: number; off: number }[];
      expect(w.name).toBe('m_watch'); expect(levels[0].count / 3, 'triangles').toBeLessThan(500);
      for (let i = 1; i < levels.length; i++) { expect(levels[i].count).toBeLessThan(levels[i - 1].count / 2); expect(levels[i].off).toBeGreaterThan(levels[i - 1].off); }
      expect(levels.at(-1)!.count, 'from far away it is not drawn').toBe(0);
    }
  });

  it('lies on the skin, however the hand bends, tilts and turns, with the cuff over a part of it', () => {
    for (const c of wearers) {
      const f = openFigure(c), w = f.watch!, strap = made(w, 0, 0), dial = made(w, 0.3, 0.5), wide: number[] = [], hands = f.meshes.find((m) => m.name === 'm_hands')!;
      for (const [wrist, tilt, roll] of [[0, 0, 0], [30, 0, 0], [60, 0, 0], [-15, 0, 0], [-30, 0, 0], [0, 18, 0], [0, -30, 0], [0, 0, 60], [0, 0, -80], [20, -15, 30]]) {
        const p = set(stand(), 'l', { wrist }), name = `${c.id}, bent ${wrist}, tilted ${tilt}, turned ${roll}`; p[P.lSide] = tilt; p[P.lhX + 4] += roll;
        f.rig.settle(); f.rig.apply(p, 0); f.root.updateMatrixWorld(true);
        const skin = near(f, hands), on = strap.map((i) => above(skin, place(w, i))), face = dial.map((i) => place(w, i)), mid = face.reduce((s, v) => s.add(v), new Vector3()).divideScalar(face.length);
        // most of the strap keeps its distance to the tenth of a millimetre; next to the case, which is stiff, the hand presses against it when it bends back
        expect(on.filter((d) => d < -1.1).length / on.length, `${name}: strap in the skin`).toBeLessThan(wrist < 0 ? 0.12 : 0.001); expect(Math.min(...on), name).toBeGreaterThan(-3); expect(Math.max(...on), `${name}: strap off the skin`).toBeLessThan(5.2);
        expect(Math.min(...face.map((v) => above(skin, v))), `${name}: dial under the skin`).toBeGreaterThan(0); expect(above(skin, mid), `${name}: dial off the skin`).toBeLessThan(6.5);
        // on the back of the hand, and in one piece
        const out = new Vector3().subVectors(face[5], face[0]).cross(new Vector3().subVectors(face[10], face[0])).normalize(), back = f.rig.arms.fingers.axis('l', 'back').applyQuaternion(f.rig.joints.bones.get('fore_h_l')!.getWorldQuaternion(new Quaternion()));
        expect(Math.abs(out.dot(back)), `${name}: turned away`).toBeGreaterThan(0.85); expect(mid.clone().sub(new Vector3().setFromMatrixPosition(f.rig.joints.bones.get('hand_l')!.matrixWorld)).dot(back), name).toBeGreaterThan(0.015);
        wide.push(face[0].distanceTo(face[face.length / 2]));
        if (wrist || tilt || Math.abs(roll) > 60) continue;
        const cloth = near(f, f.meshes.find((m) => m.name === 'm_body')!), ray = new Ray(), covered = (v: Vector3) => cloth.some((t) => ray.set(v, back).intersectTriangle(t.a, t.b, t.c, false, q) !== null);
        expect(covered(mid), `${name}: middle of the dial under the cuff`).toBe(false); expect(face.filter(covered).length / face.length, `${name}: share of the dial under the cuff`).toBeGreaterThan(0.1);
      }
      expect(Math.min(...wide) / Math.max(...wide), `${c.id}: the case changes its shape`).toBeGreaterThan(0.96);
    }
  });
});
