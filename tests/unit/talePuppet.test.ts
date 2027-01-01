import { readFileSync } from 'node:fs';
import { Bone, BufferAttribute, BufferGeometry, Group, type Object3D, Vector2, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Tale, WIDE } from '@/world/view/Tale';
import { GLOW, type Puppet, whole } from '@/world/view/TaleLook';
import { ClerkRig, FuseRig, LanternRig, POSE, type Pose, reach, STAMPED, Walk } from '@/world/view/TalePose';

/** The bones of a figure as they stand in its file, without what is seen of it. */
function open(name: string): Puppet {
  const file = readFileSync(`public/assets/tale/${name}.glb`), doc = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as { nodes: { name: string; translation?: [number, number, number]; children?: number[] }[]; scenes: { extras: { bones: string[] } }[] };
  const names = doc.scenes[0].extras.bones, all = doc.nodes.map((n) => { const o = new Bone(); o.name = n.name; o.position.set(...(n.translation ?? [0, 0, 0])); return o; }), root = new Group(), bones: Record<string, Object3D> = {}, rest: Record<string, Vector3> = {};
  doc.nodes.forEach((n, i) => n.children?.forEach((c) => all[i].add(all[c]))); for (const o of all) if (names.includes(o.name)) { bones[o.name] = o; rest[o.name] = o.position.clone(); if (!o.parent) root.add(o); }
  const v = <T>(value: T) => ({ value });
  return { root, bones, rest, state: { uFire: v(new Vector3()), uFlame: v(new Vector3()), uWild: v(0), uGaze: v(new Vector2()), uIris: v(new Vector3()), uPupil: v(0), uTalk: v(0), uHeat: v(0), uFoot: v(0), uThick: v(0), uMid: v(new Vector3()), uStage: v(0), uTint: v(new Vector3()), uLamps: v([new Vector3(), new Vector3()]), uCut: v(0) }, far: () => {} };
}
const at = (p: Puppet, bone: string) => { p.root.updateMatrixWorld(true); return new Vector3().setFromMatrixPosition(p.bones[bone].matrixWorld); }, ahead = { side: 0, high: 0, talk: 0 };
const whatever = (p: Puppet) => { p.root.updateMatrixWorld(true); return Object.values(p.bones).every((b) => b.matrixWorld.elements.every(Number.isFinite)); };

describe('the other side of a figure', () => {
  it('is mirrored, moves with the bones of that side, and still looks outwards', () => {
    const g = new BufferGeometry(), put = (name: string, list: number[], n: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), n));
    put('position', [16000, 0, 0, 16000, 16000, 0, 32000, 0, 0], 3); put('normal', [0, 0, 1, 0, 0, 1, 0, 0, 1], 3); put('uv', [0, 0, 0, 1, 1, 0], 2); put('_bone', [1, 0, 255, 0, 1, 0, 255, 0, 1, 0, 255, 0], 4); put('_part', [GLOW.eyeL, 1, 200, 128, GLOW.eyeL, 1, 128, 128, GLOW.eyeL, 1, 0, 128], 4); g.setIndex([0, 2, 1]);
    const { position: p, skinIndex: s, aPart: a } = whole(g, ['body', 'armL', 'armR'], 1 / 16000).attributes, index = [...whole(g, ['body', 'armL', 'armR'], 1 / 16000).index!.array];
    expect(p.count).toBe(6); expect([p.getX(3), p.getX(5)]).toEqual([-1, -2]); expect([s.getX(0), s.getX(3)]).toEqual([1, 2]); expect([a.getX(0), a.getX(3)]).toEqual([GLOW.eyeL, GLOW.eyeR]); expect([a.getY(0), a.getY(3)]).toEqual([200, 56]);
    const turn = (i: number) => { const [x, y, z] = index.slice(i, i + 3).map((k) => new Vector3().fromBufferAttribute(p, k)); return y.sub(x).cross(z.sub(x)).z; }; expect(turn(0)).toBeGreaterThan(0); expect(turn(3)).toBeGreaterThan(0);
  });
});

it.each(['lantern', 'fuse', 'clerk', 'cabinet', 'counter', 'lever'])('the whole numbers in the file of %s are large enough for it', (name) => {
  const file = readFileSync(`public/assets/tale/${name}.glb`), doc = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))) as { nodes: { name: string; scale?: number[] }[]; accessors: { type: string; min?: number[]; max?: number[] }[] };
  const ends = doc.accessors.filter((a) => a.min).flatMap((a) => [...a.min!, ...a.max!]), unit = doc.nodes.find((n) => n.name === 'near')!.scale![0], low = Math.min(...doc.accessors.filter((a) => a.min).map((a) => a.min![1])) * unit;
  expect(Math.max(...ends.map(Math.abs))).toBeLessThan(32767); expect(low).toBeGreaterThan(-1); // what does not fit comes out far below the ground
});

describe('how they move', () => {
  it('a hand gets to where it should be, with its elbow to the side it is told', () => {
    const a = new Bone(), b = new Bone(), hand = new Bone(), mid = new Vector3(0.05, -0.17, 0), end = new Vector3(0.02, -0.17, 0.03); b.position.copy(mid); hand.position.copy(end); a.add(b); b.add(hand);
    for (const to of [new Vector3(0.1, -0.2, 0.1), new Vector3(0.15, 0.2, 0.05), new Vector3(-0.1, 0.05, 0.2), new Vector3(0, -0.3, 0)]) {
      reach(a, b, mid, end, to, new Vector3(0.3, 0, -1), -1); a.updateMatrixWorld(true); const got = new Vector3().setFromMatrixPosition(hand.matrixWorld), elbow = new Vector3().setFromMatrixPosition(b.matrixWorld); expect(got.distanceTo(to)).toBeLessThan(1e-3); expect(elbow.sub(got.multiplyScalar(0.5)).dot(new Vector3(0.3, 0, -1))).toBeGreaterThan(0);
    }
    reach(a, b, mid, end, new Vector3(0, -9, 0), new Vector3(0, 0, -1), -1); a.updateMatrixWorld(true); expect(new Vector3().setFromMatrixPosition(hand.matrixWorld).length()).toBeCloseTo(mid.length() + end.length(), 2);
  });
  it.each([0.8, 1.6, 3, 5])('a foot on the ground stays where it is at %s m a second', (speed) => {
    const w = new Walk(0.36, 0.62, 0.3); let way = 0, slid = 0, stood = 0, was: { z: number; on: boolean } | null = null;
    for (let i = 0; i < 600; i++) { w.update((way += speed / 120), 0, 1 / 120); const on = w.phase < w.duty, z = way + w.foot(0, 0.1).z; if (i > 200 && on && was?.on) { slid += Math.abs(z - was.z); stood += speed / 120; } was = { z, on }; }
    expect(stood).toBeGreaterThan(0.3); expect(slid / stood).toBeLessThan(0.05);
  });
  /** As much of everything as the story ever asks for. */
  const moods: Partial<Pose>[] = [{}, { stiff: 1 }, { wave: 1 }, { glad: 1, up: 0.3 }, { kick: 1 }, { charge: 1 }, { worn: 1 }, { sits: 1 }, { run: 1 }];
  it.each(['lantern', 'fuse'] as const)('the %s keeps its feet above the ground and its bones together, whatever happens, and never reaches into the trail of light', (who) => {
    const p = open(who), rig = who === 'lantern' ? new LanternRig(p) : new FuseRig(p), sole = at(p, 'footL').y; let way = 0;
    for (const m of moods) for (let i = 0; i < 180; i++) {
      way += (m.run ?? 0) / 20; rig.pose({ ...POSE, ...m, way, yaw: i / 60 }, { side: Math.sin(i), high: Math.cos(i), talk: (i % 60) / 60, waits: i > 90 }, i === 90 ? 3 : 1 / 60); if (i % 20) continue;
      expect(whatever(p), JSON.stringify(m)).toBe(true); expect(Math.max(...Object.keys(p.bones).map((b) => { const { x, z } = at(p, b); return Math.hypot(x, z); })), JSON.stringify(m)).toBeLessThan(WIDE); for (const f of ['footL', 'footR']) expect(at(p, f).y, `${f} ${JSON.stringify(m)}`).toBeGreaterThan(sole - (m.up ? 0.07 : 0.045));
    }
  });
  it('she keeps her suitcase upright and off the ground', () => {
    const p = open('fuse'), rig = new FuseRig(p); for (const m of [{}, { sits: 1 }, { glad: 1 }]) { for (let i = 0; i < 240; i++) rig.pose({ ...POSE, ...m }, ahead, 1 / 60); p.root.updateMatrixWorld(true); const e = p.bones.case.matrixWorld.elements; expect(e[5], JSON.stringify(m)).toBeGreaterThan(0.97); expect(e[13]).toBeGreaterThan(m.sits ? 0.1 : 0.3); }
  });
  it('he stamps the counter and not the air above it', () => {
    const p = open('clerk'), rig = new ClerkRig(p), low = (down: number) => { for (let i = 0; i < 240; i++) rig.pose({ down, hurry: 0, sight: ahead }, 1 / 60); return at(p, 'stamp').y - 0.1285; };
    expect(low(0)).toBeGreaterThan(0.12); expect(Math.abs(low(1))).toBeLessThan(0.02); expect(STAMPED).toBeGreaterThan(0.1);
  });
});

describe('the loading screen', () => {
  it('waits for every figure on its way, and for none that cannot be loaded', async () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {}), t = Object.assign(Object.create(Tale.prototype) as { waits: boolean; bring(job: Promise<unknown>, failed?: () => void): void }, { due: 0 }), failed = vi.fn(); let come!: () => void;
    expect(t.waits).toBe(false); t.bring(new Promise<void>((yes) => { come = yes; })); t.bring(Promise.reject(new Error('weg')), failed); await new Promise((r) => setTimeout(r)); expect(t.waits).toBe(true); expect(failed).toHaveBeenCalledOnce();
    come(); await new Promise((r) => setTimeout(r)); expect(t.waits).toBe(false); quiet.mockRestore();
  });
});
