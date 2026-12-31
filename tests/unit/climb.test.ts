import { Group, Matrix4, type Object3D, Vector3 } from 'three';
import { beforeAll, expect, it } from 'vitest';
import type { FighterFrame, FighterView } from '@/game/rendering/FighterView';
import { ROSTER } from '@/game/characters/roster';
import { Walker } from '@/world/actor/Walker';
import { CABINS, frameOf, GLIDER_ROOM, guestOf, HATCHES, held, hold, HULL_ROOMS, TRAM_CAB, TRAM_DOOR } from '@/world/play/cabin';
import { ashore, atDoor, beside, type Climb, climbOn, climbTime, doorAt, DOORS, during, gateAt, platform } from '@/world/play/climb';
import { Bearing, DRIVES } from '@/world/play/drive';
import { CARS, hasDoor, isCar, KERB_RIDES } from '@/world/play/seat';
import { openFigure } from './figure';
import { envOf } from './helpers';
import { Double, Puppet, readMotion } from './stage';

beforeAll(() => { readMotion(); });

it('whoever gets in or out moves without a jump, stays out of the roof and ends where they sit', { timeout: 90_000 }, () => {
  const tall = ROSTER.map((c) => ({ id: c.id, h: openFigure(c).height })).sort((a, b) => b.h - a.h), bad: string[] = [], frame = new Matrix4(), back = new Matrix4(), at = new Vector3();
  for (const { id } of [tall[0], tall[tall.length - 1]]) for (const kind of [...CARS, 'sky-car', ...KERB_RIDES] as const) for (const guest of guestOf(kind) ? [false, true] : [false]) for (const out of [false, true]) {
    const env = envOf(id, id === 'merkel' ? 'merz' : 'merkel'), puppet = new Puppet(id); puppet.enter(env, 0);
    const plain = new Double(puppet, env.def[0]), world = new Group(), walker = new Walker(Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (i: FighterFrame) => { Double.prototype.update.call(plain, i); } }) as unknown as FighterView).addTo(world);
    const h = held(kind, guest)!, b = new Bearing(kind), [a, l] = beside(kind, guest), low = isCar(kind) ? -DRIVES[kind].float : 0; let climb: Climb | null = { k: out ? 1 : 0, out, from: new Vector3(a, low, l), yaw: out ? 0 : -1.2 };
    const o = { x: 100, y: 34, z: -50, yaw: 0.7, pitch: 0, bank: 0 }, was = new Map<string, Vector3>(), worst = new Map<string, number>(); let deep = Infinity;
    for (let i = 0; i < Math.ceil(climbTime(kind) * 60) + 8; i++) {
      hold(h, kind, b); if (climb && climbOn(climb, kind, 1 / 60, h.post)) climb = null; if (out && !climb) break; during(h, climb); frameOf(o, frame); back.copy(frame).invert();
      walker.update(1 / 60, i / 60, { ...o, floor: o.y, heading: o.yaw, speed: 0, rise: 0, grounded: true, lean: b, held: h, frame }, true, { clip: hasDoor(kind) || guest ? 'car' : kind, frame: 10 }, true); world.updateMatrixWorld(true);
      for (const j of ['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'] as const) { at.copy(puppet.joint(j)).applyMatrix4(back); const w = was.get(j); if (w && i > 2) worst.set(j, Math.max(worst.get(j) ?? 0, w.distanceTo(at) * 60)); was.set(j, at.clone()); if (j.startsWith('foot')) deep = Math.min(deep, at.y - low); }
      // the crown of the head below the roof, as soon as it is below it at all
      if (hasDoor(kind)) { const [, , , roof, half] = isCar(kind) ? CABINS[CARS.indexOf(kind)] : GLIDER_ROOM, head = was.get('head')!; if (Math.abs(head.x) < half * 0.8 && head.y + 0.1 > roof) bad.push(`${id} ${kind}${guest ? ' guest' : ''} ${out ? 'out' : 'in'} head ${(head.y - roof).toFixed(2)} at ${climb?.k.toFixed(2)}`); }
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

it('from the bank somebody jumps onto the deck of a boat, walks through its door and sits down at the helm or on a bench, and the same way back', { timeout: 180_000 }, () => {
  const tall = ROSTER.map((c) => ({ id: c.id, h: openFigure(c).height })).sort((a, b) => b.h - a.h), bad: string[] = [], frame = new Matrix4(), back = new Matrix4(), at = new Vector3();
  for (const { id } of [tall[0], tall[tall.length - 1]]) for (const [i, kind] of (['boat-taxi', 'boat-police'] as const).entries()) for (const from of [new Vector3(2.4, 2.1, 0.2), new Vector3(-2.9, 3.4, -1)]) for (const seat of [null, 0, 1]) for (const out of [false, true]) {
    const env = envOf(id, id === 'merkel' ? 'merz' : 'merkel'), puppet = new Puppet(id); puppet.enter(env, 0);
    const plain = new Double(puppet, env.def[0]), world = new Group(), walker = new Walker(Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (f: FighterFrame) => { Double.prototype.update.call(plain, f); } }) as unknown as FighterView).addTo(world);
    const h = held(kind, seat !== null, seat ?? 0)!, b = new Bearing(kind), who = `${id} ${kind} ${seat ?? 'helm'} ${from.x} ${out ? 'out' : 'in'}`, o = { x: 100, y: 34, z: -50, yaw: 0.7, pitch: 0, bank: 0 }, was = new Map<string, Vector3>(), worst = new Map<string, number>(), [half, low, high, z0, z1] = HATCHES[i], [, end, floor, roof] = HULL_ROOMS[i + 2];
    let climb: Climb | null = { k: out ? 1 : 0, out, from, yaw: -1.2 }, head = 0, wide = 0, under = 0, shut = 1;
    for (let n = 0; n < Math.ceil(climbTime(kind, h.post) * 60) + 8; n++) {
      hold(h, kind, b); if (climb && climbOn(climb, kind, 1 / 60, h.post)) climb = null; if (out && !climb) break; during(h, climb); frameOf(o, frame); back.copy(frame).invert();
      walker.update(1 / 60, n / 60, { ...o, floor: o.y, heading: o.yaw, speed: 0, rise: 0, grounded: true, lean: b, held: h, frame }, true, { clip: 'car', frame: 10 }, true); world.updateMatrixWorld(true);
      for (const j of ['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'] as const) {
        at.copy(puppet.joint(j)).applyMatrix4(back); const w = was.get(j); if (w && n > 2) worst.set(j, Math.max(worst.get(j) ?? 0, w.distanceTo(at) * 60)); was.set(j, at.clone());
        // on board: before that they are still in the air beside it
        if ((climb?.k ?? 1) < 0.2) continue;
        if (at.z > z0 && at.z < z1) { wide = Math.max(wide, Math.abs(at.x) - half); if (at.y > high) head = Math.max(head, at.y - high); if (j === 'pelvis') shut = Math.min(shut, h.door); if (j.startsWith('foot')) under = Math.max(under, low - at.y); }
        if (at.z > end) { if (j === 'head') head = Math.max(head, at.y + 0.1 - roof); if (j.startsWith('foot')) under = Math.max(under, floor - at.y); }
      }
    }
    for (const [j, v] of worst) if (v > (j.startsWith('hand') ? 13.5 : 11)) bad.push(`${who} ${j} ${v.toFixed(1)} m/s`);
    if (head > 0.03) bad.push(`${who} head ${head.toFixed(2)} through the roof`); if (wide > 0.01) bad.push(`${who} ${wide.toFixed(2)} through the wall beside the door`); if (under > 0) bad.push(`${who} foot ${under.toFixed(2)} below the floor`); if (shut < 0.95) bad.push(`${who} door only open by ${shut.toFixed(2)}`);
  }
  expect(bad).toEqual([]);
});

it('nobody jumps onto a boat from too far away or too high up', () => {
  const boat = { x: 10, y: 30, z: 5, yaw: Math.PI / 2 }, near = ashore(boat, { x: 10, y: 31, z: 7.5 })!;
  expect(near.x).toBeCloseTo(-2.5); expect(near.z).toBeCloseTo(0); expect(near.y).toBeCloseTo(1.8);
  expect(ashore(boat, { x: 10, y: 31, z: 14 })).toBeNull(); expect(ashore(boat, { x: 10, y: 35, z: 7.5 })).toBeNull();
});

it('somebody steps up into a tram, goes through both doors and sits down in the cab, or goes along the aisle to a seat, and the same way back', { timeout: 240_000 }, () => {
  const tall = ROSTER.map((c) => ({ id: c.id, h: openFigure(c).height })).sort((a, b) => b.h - a.h), bad: string[] = [], frame = new Matrix4(), back = new Matrix4(), at = new Vector3(), { half, low, high, z, side, step, out: edge } = TRAM_DOOR, kind = 'tram';
  for (const { id } of [tall[0], tall[tall.length - 1]]) for (const from of [new Vector3(2.2, 0, z), new Vector3(-2.4, 0.15, z + 0.4)]) for (const seat of [null, 0, 1, 13]) for (const out of [false, true]) {
    const env = envOf(id, id === 'merkel' ? 'merz' : 'merkel'), puppet = new Puppet(id); puppet.enter(env, 0);
    const plain = new Double(puppet, env.def[0]), world = new Group(), walker = new Walker(Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (f: FighterFrame) => { Double.prototype.update.call(plain, f); } }) as unknown as FighterView).addTo(world);
    const h = held(kind, seat !== null, seat ?? 0)!, b = new Bearing(kind), who = `${id} ${seat ?? 'cab'} ${from.x} ${out ? 'out' : 'in'}`, o = { x: 100, y: 34, z: -50, yaw: 0.7, pitch: 0, bank: 0 }, was = new Map<string, Vector3>(), most = new Map<string, number>(), note = (what: string, v: number) => most.set(what, Math.max(most.get(what) ?? 0, v));
    let climb: Climb | null = { k: out ? 1 : 0, out, from, yaw: -1.2 };
    for (let n = 0; n < Math.ceil(climbTime(kind, h.post) * 60) + 8; n++) {
      hold(h, kind, b); if (climb && climbOn(climb, kind, 1 / 60, h.post)) climb = null; if (out && !climb) break; during(h, climb); frameOf(o, frame); back.copy(frame).invert();
      walker.update(1 / 60, n / 60, { ...o, floor: o.y, heading: o.yaw, speed: 0, rise: 0, grounded: true, lean: b, held: h, frame }, true, { clip: 'car', frame: 10 }, true); world.updateMatrixWorld(true);
      for (const j of ['pelvis', 'head', 'hand_l', 'hand_r', 'foot_l', 'foot_r'] as const) {
        at.copy(puppet.joint(j)).applyMatrix4(back); const w = was.get(j), x = Math.abs(at.x); if (w && n > 2) note(`${j} m/s over`, w.distanceTo(at) * 60 - (j.startsWith('hand') ? 13.5 : 11)); was.set(j, at.clone());
        if (x > side - 0.12 && x < side + 0.12) { note(`${j} beside the side door`, Math.abs(at.z - z) - half); if (j === 'head') note('head at the lintel', at.y + 0.1 - high); if (j === 'pelvis') note('side door shut', 0.95 - h.door); }
        if (Math.abs(at.z - TRAM_CAB.z) < 0.06) { note(`${j} beside the inner door`, x - TRAM_CAB.half); if (j === 'pelvis') note('inner door shut', 0.95 - gateAt(climb)); }
        if (j === 'head' && x < side) note('head in the roof', at.y + 0.1 - HULL_ROOMS[0][3]);
        if (j.startsWith('foot')) note(`${j} in the floor`, (x < side ? (at.z > TRAM_CAB.z + 0.1 ? TRAM_CAB.floor : low - 0.02) : x < edge - 0.1 ? step : from.y) - at.y);
      }
    }
    for (const [what, v] of most) if (v > 0.03) bad.push(`${who} ${what} ${v.toFixed(2)}`);
  }
  expect(bad).toEqual([]);
});

it('a tram is entered on the side where somebody stands, and on the other one where there is no room', () => {
  const tram = { x: 10, y: 30, z: 5, yaw: Math.PI / 2 }, flat = (x: number, z: number) => ({ x, y: 30.1, z });
  const south = platform(tram, { x: 18, z: 9 }, flat)!, north = platform(tram, { x: 18, z: 1 }, flat)!; expect(south.z).toBeGreaterThan(6.9); expect(north.z).toBeLessThan(3.1); expect(south.x).toBeCloseTo(17.7);
  expect(platform(tram, { x: 18, z: 9 }, (x, z) => (z > 5 ? null : flat(x, z)))!.z).toBeLessThan(3.1); expect(platform(tram, null, () => null)).toBeNull();
  expect(atDoor(tram, { x: 10, y: 30, z: 7.2 })).toBeNull(); expect(atDoor(tram, { ...south, y: 32 })).toBeNull();
});
