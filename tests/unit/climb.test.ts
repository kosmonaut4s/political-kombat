import { Group, Matrix4, type Object3D, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import type { FighterFrame, FighterView } from '@/game/rendering/FighterView';
import { ROSTER } from '@/game/characters/roster';
import { Walker } from '@/world/actor/Walker';
import { CABINS, frameOf, guestOf, held, hold } from '@/world/play/cabin';
import { beside, type Climb, climbOn, climbTime, doorAt, DOORS, during } from '@/world/play/climb';
import { Bearing, DRIVES } from '@/world/play/drive';
import { CARS, isCar, KERB_RIDES } from '@/world/play/seat';
import { openFigure } from './figure';
import { envOf } from './helpers';
import { Double, Puppet, readMotion } from './stage';

beforeAll(() => { readMotion(); });

it('whoever gets in or out moves without a jump, stays out of the roof and ends where they sit', { timeout: 90_000 }, () => {
  const tall = ROSTER.map((c) => ({ id: c.id, h: openFigure(c).height })).sort((a, b) => b.h - a.h), bad: string[] = [], frame = new Matrix4(), back = new Matrix4(), at = new Vector3();
  for (const { id } of [tall[0], tall[tall.length - 1]]) for (const kind of [...CARS, ...KERB_RIDES]) for (const guest of guestOf(kind) ? [false, true] : [false]) for (const out of [false, true]) {
    const env = envOf(id, id === 'merkel' ? 'merz' : 'merkel'), puppet = new Puppet(id); puppet.enter(env, 0);
    const plain = new Double(puppet, env.def[0]), world = new Group(), walker = new Walker(Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (i: FighterFrame) => { Double.prototype.update.call(plain, i); } }) as unknown as FighterView).addTo(world);
    const h = held(kind, guest)!, b = new Bearing(kind), [a, l] = beside(kind, guest), low = isCar(kind) ? -DRIVES[kind].float : 0; let climb: Climb | null = { k: out ? 1 : 0, out, from: new Vector3(a, low, l), yaw: out ? 0 : -1.2 };
    const o = { x: 100, y: 34, z: -50, yaw: 0.7, pitch: 0, bank: 0 }, was = new Map<string, Vector3>(), worst = new Map<string, number>(); let deep = Infinity;
    for (let i = 0; i < Math.ceil(climbTime(kind) * 60) + 8; i++) {
      hold(h, kind, b); if (climb && climbOn(climb, kind, 1 / 60)) climb = null; if (out && !climb) break; during(h, climb); frameOf(o, frame); back.copy(frame).invert();
      walker.update(1 / 60, i / 60, { ...o, floor: o.y, heading: o.yaw, speed: 0, rise: 0, grounded: true, lean: b, held: h, frame }, true, { clip: isCar(kind) ? 'car' : kind, frame: 10 }, true); world.updateMatrixWorld(true);
      for (const j of ['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'] as const) { at.copy(puppet.joint(j)).applyMatrix4(back); const w = was.get(j); if (w && i > 2) worst.set(j, Math.max(worst.get(j) ?? 0, w.distanceTo(at) * 60)); was.set(j, at.clone()); if (j.startsWith('foot')) deep = Math.min(deep, at.y - low); }
      // the crown of the head below the roof, as soon as it is below it at all
      if (isCar(kind)) { const k = CARS.indexOf(kind), head = was.get('head')!; if (Math.abs(head.x) < CABINS[k][4] * 0.8 && head.y + 0.1 > CABINS[k][3]) bad.push(`${id} ${kind}${guest ? ' guest' : ''} ${out ? 'out' : 'in'} head ${(head.y - CABINS[k][3]).toFixed(2)} at ${climb?.k.toFixed(2)}`); }
    }
    for (const [j, v] of worst) if (v > (j.startsWith('hand') ? 13.5 : 9)) bad.push(`${id} ${kind}${guest ? ' guest' : ''} ${out ? 'out' : 'in'} ${j} ${v.toFixed(1)} m/s`);
    if (deep < 0) bad.push(`${id} ${kind} foot ${deep.toFixed(2)} below the ground`);
  }
  expect(bad).toEqual([]);
});

it('the door is open while somebody goes through it and shut before and after', () => {
  expect([doorAt(0), doorAt(1)]).toEqual([0, 0]); for (let k = 0.3; k < 0.78; k += 0.02) expect(doorAt(k)).toBeGreaterThan(0.95);
  for (const [i, [z0, z1, y0, y1, half]] of DOORS.entries()) { expect(z1 - z0, CARS[i]).toBeGreaterThan(0.8); expect(y1 - y0, CARS[i]).toBeGreaterThan(0.5); expect(half).toBeGreaterThan(0.5); }
});
