import { describe, expect, it } from 'vitest';
import { SHAPES } from '@/game/animation/fingers';
import { type ArmPose, BUILD, elbowOf, Flesh, hand, type Kind, Part, type Pose, type PoseId, POSES, SEATED, spectator, STANDING, TALL } from '@/game/arenas/kitPeople';

/** The people in the background: their hands, their arms and what they do with them. */
const poses = Object.entries(POSES) as [PoseId, Pose][], kinds: [string, Kind, boolean][] = [...STANDING.map((k, i): [string, Kind, boolean] => [`standing ${i}`, k, false]), ...SEATED.map((k, i): [string, Kind, boolean] => [`seated ${i}`, k, true])];
const length = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('people in the background', () => {
  it('have hands of the right size with five separate fingers', () => {
    for (const fine of [false, true]) for (const side of [1, -1] as const) {
      const flesh = new Flesh(), open: ArmPose = { wrist: [0, 0, 0], elbow: [0, 0, -1], fingers: [0, 1, 0], palm: [0, 0, 1], grasp: SHAPES.fan };
      hand(flesh, side, open, BUILD.hand, fine);
      const P = flesh.position, high = Math.max(...P.filter((_, i) => i % 3 === 1));
      expect(high / TALL).toBeGreaterThan(0.1); expect(high / TALL).toBeLessThan(0.11);
      // cut across above the row of knuckles: every finger is a piece of its own there
      const cut = BUILD.hand * 0.66, xs: number[] = [];
      for (let i = 0; i < flesh.index.length; i += 3) {
        const t = [0, 1, 2].map((k) => { const n = flesh.index[i + k] * 3; return [P[n], P[n + 1]]; });
        for (let k = 0; k < 3; k++) { const [a, b] = [t[k], t[(k + 1) % 3]]; if ((a[1] - cut) * (b[1] - cut) < 0) xs.push(a[0] + ((b[0] - a[0]) * (cut - a[1])) / (b[1] - a[1])); }
      }
      xs.sort((a, b) => a - b);
      expect(xs.filter((x, i) => i && x - xs[i - 1] > 0.002).length + 1, `${fine} ${side}`).toBeGreaterThanOrEqual(4);
      expect(flesh.index.length / 3).toBeLessThanOrEqual(fine ? 210 : 100);
    }
  });

  it('reach what they touch with arms that keep their length', () => {
    for (const [id, pose] of poses) for (const [side, p] of [[1, pose.l], [-1, pose.r]] as const) {
      const { from, elbow, wrist } = elbowOf(BUILD, side, p);
      expect(Math.hypot(wrist.x - p.wrist[0], wrist.y - p.wrist[1], wrist.z - p.wrist[2]), id).toBeLessThan(0.012);
      expect(length(from, elbow), id).toBeCloseTo(BUILD.upper, 3); expect(length(elbow, wrist), id).toBeCloseTo(BUILD.fore, 3);
    }
  });

  it('never stretch out a single raised arm', () => {
    const shoulder = BUILD.shoulder[1];
    for (const [id, pose] of poses) {
      const high = ([[1, pose.l], [-1, pose.r]] as const).filter(([, p]) => p.wrist[1] > shoulder + 0.05);
      for (const [side, p] of high) {
        const { from, elbow, wrist } = elbowOf(BUILD, side, p), bent = Math.acos((length(from, elbow) ** 2 + length(elbow, wrist) ** 2 - length(from, wrist) ** 2) / (2 * length(from, elbow) * length(elbow, wrist))) * 180 / Math.PI;
        // a hand alone goes no farther than to the chin, and it is not open
        if (high.length < 2) { expect(bent, id).toBeLessThan(60); expect(p.grasp[2], id).toBeGreaterThan(30); } else expect(bent, id).toBeLessThan(135);
        // above the head there are only fists
        if (p.wrist[1] > TALL * 0.95) expect(p.grasp, id).toBe(SHAPES.fist);
      }
    }
    // on the way up neither arm runs ahead
    for (const [name, k] of kinds) for (const from of [k.calm, k.other]) for (let t = 0; t <= 1; t += 0.05) {
      const at = (s: 'l' | 'r') => (POSES[from] as Pose)[s].wrist[1] * (1 - t) * (1 - 2 * t) + (POSES[k.way] as Pose)[s].wrist[1] * 4 * t * (1 - t) + (POSES[k.wild] as Pose)[s].wrist[1] * t * (2 * t - 1), l = at('l'), r = at('r');
      if (Math.max(l, r) > shoulder + 0.12) expect(Math.min(l, r), `${name} ${from} ${t}`).toBeGreaterThan(shoulder - 0.06);
    }
  });

  it('keep their hands out of their bodies', () => {
    const inside = new Set<string>();
    for (const [name, kind, seated] of kinds) {
      const g = spectator(kind, seated), P = g.attributes.position, part = g.attributes.aPart, drop = seated ? -0.42 : 0, trunk: [number, number][] = [[0.84, 0.2], [1.1, 0.158], [1.29, 0.18], [1.405, 0.152], [1.48, 0.058]];
      for (const [pose, O] of [['calm', null], ['other', g.attributes.aOther], ['way', g.attributes.aWay], ['wild', g.attributes.aWild]] as const) for (let i = 0; i < P.count; i++) {
        const x = P.getX(i) + (O?.getX(i) ?? 0), y = P.getY(i) + (O?.getY(i) ?? 0) - drop, z = P.getZ(i) + (O?.getZ(i) ?? 0);
        expect(Number.isFinite(x + y + z)).toBe(true);
        if (part.getX(i) !== Part.Skin || y > 1.4 || y < 0.84) continue;
        const n = trunk.findIndex((t) => t[0] >= y), [a, b] = [trunk[n - 1], trunk[n]], r = a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
        // clothes give way a little
        if (Math.hypot(x / r, z / (r * 0.64)) < 0.87) inside.add(`${name} ${pose}: ${[x, y, z].map((v) => v.toFixed(2)).join(' ')}`);
      }
      g.dispose();
    }
    expect([...inside]).toEqual([]);
  });
});
