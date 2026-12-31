import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AXLES, type Pose, Poses, type Seen, WHEELS } from '@/world/view/city/LifeRobotPose';
import { KIND, MOVE } from '@/world/view/city/LifeRobotLook';

type Mind = { -readonly [K in keyof Seen]: Seen[K] };
const robot = (): Mind => ({ id: 7, x: 0, y: 0, z: 0, yaw: 0, tilt: 0, mood: 0, stare: 0, there: true });
/** Drives for so many seconds and gives back how it stands at the end. */
const drive = (seconds: number, b: Mind, step: (dt: number, t: number) => void, height: (x: number, z: number) => number = () => 0, poses = new Poses()): Pose => { const n = Math.round(seconds * 60); for (let i = 0; i <= n; i++) { if (i) step(1 / 60, i / 60); poses.update(1 / 60, [b], height, i / 60, 0, 30); } return poses.all.get(b.id)!; };

describe('the robot on its wheels', () => {
  it('rolls without slipping, and its wheels turn against each other when it turns on the spot', () => {
    const b = robot(), round = 2 * Math.PI * WHEELS.r, p = drive(2, b, (dt) => { b.z += (dt * round) / 2 * 0.9; });
    expect(p.left).toBeCloseTo(0.9 * 2 * Math.PI, 3); expect(p.right).toBeCloseTo(p.left, 6);
    const c = robot(), q = drive(1, c, (dt) => { c.yaw += dt; }); expect(q.left).toBeCloseTo(-WHEELS.x / WHEELS.r, 3); expect(q.right).toBeCloseTo(WHEELS.x / WHEELS.r, 3); expect(q.signal).toBe(1);
  });
  it('has every wheel on the ground on a slope, and lies on it as the slope does', () => {
    // up to the front and up to its left
    const slope = (x: number, z: number) => z * 0.12 + x * 0.08, b = robot(), p = drive(4, b, (dt) => { b.z += dt * 0.95; b.y = slope(b.x, b.z); }, slope);
    AXLES.forEach((a, i) => expect(Math.abs(p.low[i] - slope(a.x, a.z))).toBeLessThan(0.008)); expect(p.pitch.at).toBeCloseTo(0.12, 1); expect(p.roll.at).toBeCloseTo(0.08, 1); expect(Math.abs(p.lift.at)).toBeLessThan(0.02);
  });
  it('climbs a kerb wheel by wheel', () => {
    const kerb = (_x: number, z: number) => (z > 1 ? 0.1 : 0), b = robot(), p = drive(1, b, (dt) => { b.z += dt * 0.85; }, kerb);
    expect(p.low[0]).toBeGreaterThan(0.08); expect(p.low[4]).toBeLessThan(0.02); expect(p.pitch.at).toBeGreaterThan(0.05);
  });
  it('dips when it brakes, leans back when it looks up, and lets its wheels hang in the air', () => {
    const b = robot(), poses = new Poses(); let v = 4; drive(1, b, (dt) => { b.z += v * dt; }, undefined, poses); let low = 0; drive(0.3, b, (dt) => { v = Math.max(0, v - 14 * dt); b.z += v * dt; low = Math.min(low, poses.all.get(7)!.pitch.at); }, undefined, poses); expect(low).toBeLessThan(-0.02); expect(poses.all.get(7)!.brake).toBeGreaterThan(0.6);
    b.tilt = 0.34; b.mood = 1; const p = drive(2, b, () => {}, undefined, poses); expect(p.pitch.at).toBeCloseTo(0.17, 1); for (const l of p.low) expect(Math.abs(l)).toBeLessThan(0.006);
    b.tilt = 0; b.y = 0.7; for (const l of drive(1, b, () => {}, undefined, poses).low) expect(l).toBeLessThan(-0.03);
  });
  it('stays calm in slow pictures and forgets who is gone', () => {
    const poses = new Poses(), b = robot(); for (let i = 0; i < 200; i++) { b.z += i % 7 ? 0.09 : 0; b.yaw += 0.1; poses.update(0.1, [b], () => 0, i / 10, 0, 0); const p = poses.all.get(7)!; for (const v of [p.pitch.at, p.roll.at, p.lift.at, p.bendX.at, p.bendZ.at]) expect(Math.abs(v)).toBeLessThan(0.2); }
    b.there = false; poses.update(0.1, [b], () => 0, 21, 0, 0); expect(poses.all.size).toBe(0);
  });
});

describe('its model', () => {
  const file = readFileSync('public/assets/robot/robot.glb'), size = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + size).toString('utf8')), bin = file.subarray(28 + size);
  const mesh = (name: string) => { const { attributes, indices } = json.meshes.find((m: { name: string }) => m.name === name).primitives[0], at = json.accessors[attributes.POSITION], part = json.accessors[attributes._PART], view = json.bufferViews[part.bufferView]; return { triangles: json.accessors[indices].count / 3, min: at.min.map((v: number) => v / 20000), max: at.max.map((v: number) => v / 20000), parts: Array.from({ length: part.count }, (_, i) => [...bin.subarray(view.byteOffset + i * 4, view.byteOffset + i * 4 + 3)]) }; };
  it('has the measures that the wheels and the shader reckon with', () => {
    const near = mesh('bodyNear'), wheel = mesh('wheelNear'); expect(wheel.max[1]).toBeCloseTo(WHEELS.r, 2); expect(wheel.min[0]).toBeCloseTo(-0.062, 2); expect(near.max[1]).toBeCloseTo(1.054, 2); expect(near.max[2] - near.min[2]).toBeCloseTo(0.884, 1);
    expect(near.triangles + 6 * wheel.triangles).toBeLessThan(40_000); expect(mesh('bodyFar').triangles + 6 * mesh('wheelFar').triangles).toBeLessThan(5000);
  });
  it('knows only what the shader knows, near and far', () => {
    const kinds = new Set<number>(Object.values(KIND)), moves = new Set<number>([MOVE.body, MOVE.mast, MOVE.flag, ...AXLES.map((_, i) => MOVE.arm + i)]);
    for (const name of ['bodyNear', 'bodyFar']) { const { parts } = mesh(name); for (const [k, m] of parts) { expect(kinds.has(k)).toBe(true); expect(moves.has(m)).toBe(true); } for (const k of [KIND.face, KIND.headL, KIND.tailR, KIND.trim, KIND.beacon, KIND.cloth]) expect(parts.some((p) => p[0] === k), `${name} ${k}`).toBe(true); }
  });
});
