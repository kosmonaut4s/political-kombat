import { BoxGeometry, type BufferGeometry, Group, MathUtils, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ROSTER } from '@/game/characters/roster';
import type { FighterFrame, FighterView } from '@/game/rendering/FighterView';
import { Walker } from '@/world/actor/Walker';
import { frameOf, held, hold, LOOKS, postOf } from '@/world/play/cabin';
import { Bearing } from '@/world/play/drive';
import { CARS, HULLS, isShut, KERB_RIDES, type KerbRide } from '@/world/play/seat';
import { DRIVES } from '@/world/play/drive';
import { cockpit } from '@/world/view/city/CarsModel';
import { gauge } from '@/world/view/city/Props';
import { GLOWS } from '@/world/view/city/PropsFurniture';
import { openFigure } from './figure';
import { envOf } from './helpers';
import { Double, Puppet, readMotion } from './stage';

beforeAll(() => { readMotion(); });
/** The smallest, the tallest and somebody in between. */
const people = () => { const by = ROSTER.map((c) => ({ id: c.id, h: openFigure(c).height })).sort((a, b) => a.h - b.h); return [by[0], by[by.length >> 1], by[by.length - 1]].map((c) => c.id); };

describe('whoever drives is part of what they drive', () => {
  it('whoever sits behind on two wheels keeps to the saddle, the pegs and the waist in front of them', { timeout: 60_000 }, () => {
    const worst: Record<string, number> = {}, frame = new Matrix4(), out = new Vector3(), grip = new Vector3(), turn = new Quaternion();
    for (const id of people()) for (const kind of ['moto', 'hover'] as const) {
      const env = envOf(id, id === 'merkel' ? 'merz' : 'merkel'), puppet = new Puppet(id); puppet.enter(env, 1);
      const plain = new Double(puppet, env.def[0]), world = new Group(), walker = new Walker(Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (i: FighterFrame) => { Double.prototype.update.call(plain, i); } }) as unknown as FighterView).addTo(world);
      const h = held(kind, true)!, b = new Bearing(kind), { rig } = puppet.figure;
      for (let i = 0; i < 40; i++) {
        const o = { x: 300 + i * 0.5, y: 34 + Math.abs(Math.sin(i * 0.8)) * 2, z: -200, yaw: i * 0.13, pitch: Math.sin(i * 0.9) * 0.4, bank: Math.cos(i * 0.7) * 0.5 };
        hold(h, kind, null); frameOf(o, frame);
        walker.update(1 / 60, i / 60, { ...o, floor: o.y, heading: o.yaw, speed: 20, rise: 0, grounded: true, lean: b, held: h, frame, within: false }, true, { clip: 'car', frame: 10 }, true);
        world.updateMatrixWorld(true);
        const off = (what: string, at: Vector3, want: Vector3) => { const d = at.distanceTo(out.copy(want).applyMatrix4(frame)), key = `${id} ${kind} ${what}`; if (i > 1) worst[key] = Math.max(worst[key] ?? 0, d); };
        off('hip', puppet.joint('pelvis'), h.sat.hip);
        for (const s of ['l', 'r'] as const) {
          turn.setFromRotationMatrix(puppet.turned.matrixWorld).multiply(rig.turn(`hand_${s}`, new Quaternion()));
          grip.fromArray(rig.arms.fingers.rest(s).hold as number[]).multiplyScalar(puppet.turned.getWorldScale(new Vector3()).x).applyQuaternion(turn).add(puppet.joint(`hand_${s}`));
          off(`hand ${s}`, grip, h.hands[s]); off(`foot ${s}`, puppet.joint(`foot_${s}`), h.feet[s]);
        }
      }
      // room between them: the hips stay behind those of whoever steers
      if (postOf(kind)!.hip[2] - h.sat.hip.z < 0.25) worst[`${id} ${kind} too near`] = postOf(kind)!.hip[2] - h.sat.hip.z;
    }
    expect(Object.entries(worst).filter(([k, d]) => k.endsWith('near') || d > (k.endsWith('hip') ? 0.005 : 0.03)).map(([k, d]) => `${k}: ${(d * 100).toFixed(1)} cm`)).toEqual([]);
  });
  it('hips, hands and feet keep their place in every vehicle, whatever it does and however tall they are', { timeout: 60_000 }, () => {
    const unseen: string[] = [], worst: Record<string, number> = {}, frame = new Matrix4(), out = new Vector3(), grip = new Vector3(), turn = new Quaternion();
    for (const id of people()) for (const [kind, within] of [...[...CARS, ...KERB_RIDES, ...HULLS].map((k) => [k, false] as const), ...KERB_RIDES.map((k) => [k, true] as const)]) {
      const env = envOf(id, id === 'merkel' ? 'merz' : 'merkel'), puppet = new Puppet(id); puppet.enter(env, /* other players are loaded facing the other way */ 1);
      const plain = new Double(puppet, env.def[0]), world = new Group(), walker = new Walker(Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (i: FighterFrame) => { Double.prototype.update.call(plain, i); } }) as unknown as FighterView).addTo(world);
      const h = held(kind)!, b = new Bearing(kind), { rig } = puppet.figure;
      for (let i = 0; i < (within ? 70 : 40); i++) {
        // thrown about: leaps to the side, half turns, hits from below, everything from one picture to the next
        const jolt = i % 9 === 0 ? 3 : 0, o = { x: 300 + i * 0.5 + jolt, y: 34 + Math.abs(Math.sin(i * 0.8)) * 2, z: -200 + Math.cos(i) * jolt, yaw: i * 0.13 + (i > 20 ? 2.5 : 0), pitch: Math.sin(i * 0.9) * 0.4, bank: Math.cos(i * 0.7) * 0.5 };
        b.wheel = i < 40 ? Math.sin(i * 0.5) : 0; b.brake = i % 7 < 3 ? 1 : 0; b.gain = i % 5; hold(h, kind, b); frameOf(o, frame);
        walker.update(1 / 60, i / 60, { ...o, floor: o.y, heading: o.yaw, speed: 20, rise: 0, grounded: true, lean: b, held: h, frame, within }, true, { clip: isShut(kind) ? 'car' : kind, frame: 10 + b.wheel * 10 }, true);
        world.updateMatrixWorld(true);
        const off = (what: string, at: Vector3, want: Vector3) => { const d = at.distanceTo(out.copy(want).applyMatrix4(frame)), key = `${kind}${within ? ' own eyes' : ''} ${what}`; if (i > 1 || what === 'hip') worst[key] = Math.max(worst[key] ?? 0, d); };
        off('hip', puppet.joint('pelvis'), h.sat.hip);
        for (const s of ['l', 'r'] as const) {
          turn.setFromRotationMatrix(puppet.turned.matrixWorld).multiply(rig.turn(`hand_${s}`, new Quaternion()));
          grip.fromArray(rig.arms.fingers.rest(s).hold as number[]).multiplyScalar(puppet.turned.getWorldScale(new Vector3()).x).applyQuaternion(turn).add(puppet.joint(`hand_${s}`));
          off(`hand ${s}`, grip, h.hands[s]); off(`foot ${s}`, puppet.joint(`foot_${s}`), h.feet[s]);
        }
      }
      // whoever looks ahead through their own eyes on two wheels has the hands in the picture and not their own neck: it ends 42 degrees below the middle
      if (within) {
        const down = (at: Vector3) => MathUtils.radToDeg(Math.atan2(h.sat.eye.y - at.y, at.z - h.sat.eye.z)), edge = MathUtils.radToDeg(LOOKS[kind as KerbRide]) + 42.5, neck = puppet.joint('neck_01').applyMatrix4(new Matrix4().copy(frame).invert());
        for (const s of ['l', 'r'] as const) if (down(h.hands[s]) > edge + 2) unseen.push(`${id} ${kind} hand ${s}: ${down(h.hands[s]).toFixed(0)} > ${edge.toFixed(0)}`);
        if (down(neck) < edge + 5) unseen.push(`${id} ${kind} neck: ${down(neck).toFixed(0)}`);
      }
    }
    expect(unseen).toEqual([]);
    const bad = Object.entries(worst).filter(([k, d]) => d > (k.endsWith('hip') ? 0.005 : 0.03)).map(([k, d]) => `${k}: ${(d * 100).toFixed(1)} cm`);
    expect(bad).toEqual([]);
  });

  it('on two wheels there is a grip in each hand, a lever within reach of the fingers, and a screen that looks at the rider', () => {
    for (const kind of KERB_RIDES) {
      const body = new BoxGeometry(0.2, 1, 1, 4, 1, 12).translate(0, 0.62, 0), { wheel: [, y, z], r } = postOf(kind)!, all = cockpit(kind, body), at = (g: BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
      for (const x of [r, -r]) { const hand = new Vector3(x, y, z); expect(all.some(({ shape }) => at(shape).containsPoint(hand))).toBe(true); expect(all.filter(({ shape }) => { const d = at(shape).distanceToPoint(hand); return d > 0.03 && d < 0.09; }).length).toBeGreaterThan(0); }
      const screen = all.find(({ shape }) => shape.attributes.aGlow.getX(0) === GLOWS.dial)!.shape, n = screen.attributes.normal; expect(n.getY(0)).toBeGreaterThan(0.6); expect(n.getZ(0)).toBeLessThan(-0.3); expect(at(screen).min.y).toBeGreaterThan(Math.max(y, 1.1) - 0.02);
      for (const { turns } of all) { expect(turns).toBeGreaterThanOrEqual(0); expect(turns).toBeLessThanOrEqual(1); }
    }
  });

  it('a brake lever is pulled towards the grip and never through it, and says so next to the speed', () => {
    for (const kind of KERB_RIDES) {
      const { wheel: [, , z] } = postOf(kind)!, levers = cockpit(kind, new BoxGeometry(0.2, 1, 1).translate(0, 0.62, 0)).filter((p) => p.joint); expect(levers).toHaveLength(2);
      for (const { shape, joint } of levers) {
        const p = shape.attributes.position; let most = 0, least = 9; for (let i = 0; i < p.count; i++) { const way = 0.16 * Math.max(0, Math.abs(p.getX(i)) - joint!); most = Math.max(most, way); least = Math.min(least, p.getZ(i) - way - z); }
        expect(most).toBeGreaterThan(0.02); expect(least).toBeGreaterThan(0.019);
      }
      for (const [brake, speed] of [[0, 0], [0.5, 5], [1, 99]]) { const said = gauge({ kind, brake, speed }); expect(Math.floor(said / 10) / 20).toBeCloseTo(brake, 5); expect((said % 10) - 2).toBeCloseTo(Math.min(1, speed / DRIVES[kind].turbo), 5); }
    }
  });
});
