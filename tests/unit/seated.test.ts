import { Group, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { ROSTER } from '@/game/characters/roster';
import type { FighterFrame, FighterView } from '@/game/rendering/FighterView';
import { Walker } from '@/world/actor/Walker';
import { frameOf, held, hold } from '@/world/play/cabin';
import { Bearing } from '@/world/play/drive';
import { CARS, HULLS, isShut, KERB_RIDES } from '@/world/play/seat';
import { openFigure } from './figure';
import { envOf } from './helpers';
import { Double, Puppet, readMotion } from './stage';

beforeAll(() => { readMotion(); });
/** The smallest, the tallest and somebody in between. */
const people = () => { const by = ROSTER.map((c) => ({ id: c.id, h: openFigure(c).height })).sort((a, b) => a.h - b.h); return [by[0], by[by.length >> 1], by[by.length - 1]].map((c) => c.id); };

describe('whoever drives is part of what they drive', () => {
  it('hips, hands and feet keep their place in every vehicle, whatever it does and however tall they are', { timeout: 60_000 }, () => {
    const worst: Record<string, number> = {}, frame = new Matrix4(), out = new Vector3(), grip = new Vector3(), turn = new Quaternion();
    for (const id of people()) for (const kind of [...CARS, ...KERB_RIDES, ...HULLS]) {
      const env = envOf(id, id === 'merkel' ? 'merz' : 'merkel'), puppet = new Puppet(id); puppet.enter(env, /* other players are loaded facing the other way */ 1);
      const plain = new Double(puppet, env.def[0]), world = new Group(), walker = new Walker(Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (i: FighterFrame) => { Double.prototype.update.call(plain, i); } }) as unknown as FighterView).addTo(world);
      const h = held(kind)!, b = new Bearing(kind), { rig } = puppet.figure;
      for (let i = 0; i < 40; i++) {
        // thrown about: leaps to the side, half turns, hits from below, everything from one picture to the next
        const jolt = i % 9 === 0 ? 3 : 0, o = { x: 300 + i * 0.5 + jolt, y: 34 + Math.abs(Math.sin(i * 0.8)) * 2, z: -200 + Math.cos(i) * jolt, yaw: i * 0.13 + (i > 20 ? 2.5 : 0), pitch: Math.sin(i * 0.9) * 0.4, bank: Math.cos(i * 0.7) * 0.5 };
        b.wheel = Math.sin(i * 0.5); b.brake = i % 7 < 3 ? 1 : 0; b.gain = i % 5; hold(h, kind, b); frameOf(o, frame);
        walker.update(1 / 60, i / 60, { ...o, floor: o.y, heading: o.yaw, speed: 20, rise: 0, grounded: true, lean: b, held: h, frame }, true, { clip: isShut(kind) ? 'car' : kind, frame: 10 + b.wheel * 10 }, true);
        world.updateMatrixWorld(true);
        const off = (what: string, at: Vector3, want: Vector3) => { const d = at.distanceTo(out.copy(want).applyMatrix4(frame)), key = `${kind} ${what}`; if (i > 1 || what === 'hip') worst[key] = Math.max(worst[key] ?? 0, d); };
        off('hip', puppet.joint('pelvis'), h.sat.hip);
        for (const s of ['l', 'r'] as const) {
          turn.setFromRotationMatrix(puppet.turned.matrixWorld).multiply(rig.turn(`hand_${s}`, new Quaternion()));
          grip.fromArray(rig.arms.fingers.rest(s).hold as number[]).multiplyScalar(puppet.turned.getWorldScale(new Vector3()).x).applyQuaternion(turn).add(puppet.joint(`hand_${s}`));
          off(`hand ${s}`, grip, h.hands[s]); off(`foot ${s}`, puppet.joint(`foot_${s}`), h.feet[s]);
        }
      }
    }
    const bad = Object.entries(worst).filter(([k, d]) => d > (k.endsWith('hip') ? 0.005 : 0.03)).map(([k, d]) => `${k}: ${(d * 100).toFixed(1)} cm`);
    expect(bad).toEqual([]);
  });
});
