import { type SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FINGERS } from '@/game/animation/fingers';
import { type Side, SIDES } from '@/game/animation/joints';
import { P, type Pose } from '@/game/animation/pose';
import { STANCES } from '@/game/animation/stances';
import { ROSTER } from '@/game/characters/roster';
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
    const all: [number, string][] = [];
    for (const fig of [f, g]) for (const s of SIDES) {
      const parts = partsOf(fig, s), p = stand();
      for (const n of names) { fig.rig.settle(); fig.rig.apply(set(p, s, SHAPES[n]), 0); const [d, who] = pressed(fig, parts, s); all.push([d, `${n} ${s} ${who}`]); }
      if (fig === g && s === 'r') continue;
      for (const a of names) for (const b of names) if (a !== b) for (const frames of [3, 10]) {
        const from = set(stand(), s, SHAPES[a]), to = set(stand(), s, SHAPES[b]);
        fig.rig.settle(); for (let i = 0; i < 3; i++) fig.rig.apply(from, 1 / 60);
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
});
