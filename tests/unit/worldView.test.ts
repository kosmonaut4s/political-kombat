import { type BufferGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { FighterFrame, FighterView } from '@/game/rendering/FighterView';
import { type Placed, Walker } from '@/world/actor/Walker';
import { WorldCamera } from '@/world/camera/WorldCamera';
import { DRIVES } from '@/world/play/drive';
import { CARS } from '@/world/play/seat';
import { CHUNK, type Chunk, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { createMover, move, SPEED } from '@/world/core/mover';
import { Chunks, type Source } from '@/world/stream/Chunks';
import { TEST_START, testChunk } from '@/world/stream/testArea';
import { groundMesh, solidMesh } from '@/world/view/chunkMesh';
import { envOf } from './helpers';
import { Double, Puppet, readMotion } from './stage';
import { Rng } from '@/utils/random';

beforeAll(() => { readMotion(); });
async function area(): Promise<Ground> { const g = new Ground(); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) g.add((await testChunk(x, z))!); return g; }

/** A figure of the fight in the open world, without a picture. */
function figure() {
  const env = envOf('merz', 'merkel'), puppet = new Puppet('merz');
  puppet.enter(env, 0);
  // where the body believes to be while it is calculated: cloth, eyes and the soft shadow of the fight ask for that
  const seen = { pelvis: 0 }, plain = new Double(puppet, env.def[0]), double = Object.assign(plain, { addTo: (o: Object3D) => { o.add(puppet.group); }, update: (i: FighterFrame) => { Double.prototype.update.call(plain, i); seen.pelvis = puppet.joint('pelvis').y; } }), world = new Group(), walker = new Walker(double as unknown as FighterView).addTo(world);
  const bones: Object3D[] = [];
  puppet.figure.root.traverse((o) => bones.push(o));
  return { walker, seen, pose: () => bones.flatMap((b) => [...b.position.toArray(), ...b.quaternion.toArray()]), at: (n: string) => { world.updateMatrixWorld(true); return puppet.joint(n); } };
}
/** Stands, walks, runs, jumps and stands again. */
const speedAt = (t: number) => (t < 0.5 ? 0 : t < 2.5 ? SPEED.walk : t < 4.5 ? SPEED.run : 0);
function placed(i: number, floor: number): Placed {
  const t = i / 60, air = t > 3 && t < 3.6 ? t - 3 : 0;
  let z = 0;
  for (let k = 0; k < i; k++) z += speedAt(k / 60) / 60;
  return { x: 40, y: floor + 6 * air - 9.6 * air * air, z: 60 + z, floor, heading: 0, speed: speedAt(t), rise: air ? 6 - 19 * air : 0, grounded: !air };
}

describe('a figure of the fight in the open world', () => {
  it('moves on a hill exactly as on the floor of an arena, only higher up', () => {
    const low = figure(), high = figure();
    for (let i = 0; i < 330; i++) {
      low.walker.update(1 / 60, i / 60, placed(i, 0), true); high.walker.update(1 / 60, i / 60, placed(i, 37), true);
      const a = low.pose(), b = high.pose();
      let off = 0;
      a.forEach((v, k) => { off = Math.max(off, Math.abs(v - b[k])); });
      expect(off).toBeLessThan(1e-9); expect(a.every(Number.isFinite)).toBe(true);
      expect(high.seen.pelvis).toBeCloseTo(low.seen.pelvis, 9); expect(high.seen.pelvis).toBeLessThan(2.4);
      if (i % 10 === 0) { const p = low.at('head'), q = high.at('head'); expect(q.y - p.y).toBeCloseTo(37, 5); expect(q.x).toBeCloseTo(p.x, 5); }
    }
  });

  it('is as high in the air as it has jumped', () => {
    const f = figure();
    let stood = 0, top = 0;
    for (let i = 0; i < 230; i++) { f.walker.update(1 / 60, i / 60, placed(i, 12), true); const y = f.at('head').y; if (i === 170) stood = y; if (i > 180) top = Math.max(top, y); }
    expect(top - stood).toBeGreaterThan(0.65); expect(top - stood).toBeLessThan(1.2);
  });

  it('looks where it goes, stands on the ground and does not slide over it', () => {
    const f = figure(), was = { l: new Vector3(), r: new Vector3() };
    let slid = 0, n = 0, behind = 0;
    for (let i = 0; i < 150; i++) {
      f.walker.update(1 / 60, i / 60, placed(i, 12), true);
      const feet = { l: f.at('ball_l').clone(), r: f.at('ball_r').clone() }, low = feet.l.y < feet.r.y ? 'l' : 'r';
      expect(feet[low].y).toBeGreaterThan(11.98); expect(feet[low].y).toBeLessThan(12.13);
      if (i > 60) { slid += Math.abs(feet[low].z - was[low].z) * 60; behind += f.at('pelvis').z - feet[low].z; n++; }
      was.l = feet.l; was.r = feet.r;
    }
    expect(f.at('ball_r').z - f.at('foot_r').z).toBeGreaterThan(0.03);
    expect(slid / n).toBeLessThan(0.06);
    // with steps of a wrong length the feet hold on, and the body runs ahead of them
    expect(Math.abs(behind / n)).toBeLessThan(0.015);
  });
});

describe('the camera', () => {
  it('never gets into a wall, the ground or a roof, however somebody walks and turns', async () => {
    const g = await area(), rng = new Rng(11);
    for (const perspective of ['third', 'first'] as const) {
      const m = createMover(TEST_START.x, 0, TEST_START.z), c = new WorldCamera();
      m.y = g.height(m.x, m.z)!;
      if (perspective === 'first') c.swap();
      let wish = { x: 0, z: 0, run: false, jump: false }, turn = 0, tilt = 0;
      for (let i = 0; i < 12_000; i++) {
        if (i % 90 === 0) { const a = rng.next() * 7; wish = { x: Math.sin(a), z: Math.cos(a), run: rng.next() < 0.6, jump: rng.next() < 0.4 }; turn = (rng.next() - 0.5) * 0.09; tilt = (rng.next() - 0.5) * 0.05; }
        // now and then to a place where it is tight
        if (i % 1500 === 0) { const [x, z] = [[146, 186], [160, 119], [152, 186], [125, 118]][(i / 1500) % 4]; if (g.clear(x, g.height(x, z)! + 0.9, z, 0.3)) Object.assign(m, { x, z, y: g.height(x, z)!, vx: 0, vy: 0, vz: 0, grounded: true }); }
        move(m, wish, g); c.turn(turn, tilt);
        c.update(1 / 60, m.x, m.y, m.z, m.y, 1.65, Math.hypot(m.vx, m.vz), g);
        const p = c.lens.position;
        if (!g.clear(p.x, p.y, p.z, c.lens.near)) throw new Error(`${perspective}, step ${i}: the camera is inside something at ${p.toArray().map((v) => v.toFixed(2)).join(' ')}, the feet are at ${m.x.toFixed(2)} ${m.y.toFixed(2)} ${m.z.toFixed(2)}`);
      }
    }
  });
  it('sees no gap in the ground on a steep hill, with a picture as wide as on a phone', async () => {
    const g = await area(), corner = new Vector3();
    for (let i = 0; i < 60; i++) for (let j = 0; j < 24; j++) for (const pitch of [-1.1, -0.2, 0.6]) {
      const x = 324 + (i % 12) * 2, z = 62 + Math.floor(i / 12) * 6, y = g.height(x, z)!, c = new WorldCamera();
      c.lens.aspect = 2.17; c.lens.updateProjectionMatrix(); c.yaw = j * 0.262; c.pitch = pitch;
      c.update(1, x, y, z, y, 1.65, 0, g); c.lens.updateMatrixWorld();
      for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { corner.set(u, v, -1).unproject(c.lens); expect(corner.y - g.height(corner.x, corner.z)!, `${x} ${z} ${c.yaw} ${pitch}`).toBeGreaterThan(0); }
    }
  });
  it('does not go through a low ceiling when the picture is above the feet for a moment', () => {
    const g = new Ground(), c = new WorldCamera();
    g.add({ cx: 0, cz: 0, heights: new Float32Array(51 * 51), things: [], solids: [{ ring: [90, 90, 110, 90, 110, 110, 90, 110], base: 1.95, top: 3 }] });
    for (const own of [false, true]) { if (own) c.swap(); c.update(1 / 60, 100, 0, 100, 0.4, 1.65, 0, g); expect(c.lens.position.y).toBeLessThan(1.95 - c.lens.near); }
  });
  it('is behind a vehicle at once when somebody stops looking through their own eyes, never on its way through it', () => {
    const g = new Ground(), c = new WorldCamera(); g.add({ cx: 0, cz: 0, heights: new Float32Array(51 * 51), things: [], solids: [] });
    for (const kind of CARS) {
      c.away = DRIVES[kind].away; for (const seat of [new Vector3(100, 2, 100), undefined]) { if (c.perspective === 'first' !== !!seat) c.swap(); c.update(1 / 60, 100, 0, 100, 0, 1.65, 0, g, seat); }
      expect(100 - c.lens.position.z, kind).toBeGreaterThan(DRIVES[kind].long + 1);
    }
  });
  it('looks over the roof of a vehicle when something stands close behind it, and is never inside', () => {
    const wall = new Ground(); wall.add({ cx: 0, cz: 0, heights: new Float32Array(51 * 51), things: [], solids: [{ ring: [80, 90, 120, 90, 120, 94, 80, 94], base: 0, top: 9 }] });
    for (const kind of CARS) for (const yaw of [0, 0.5, 1.5]) for (const gap of [0.6, 1.5, 3]) {
      const d = DRIVES[kind], c = new WorldCamera(), z = 94 + d.long + gap; c.away = d.away; c.hull = { ...d, yaw: 0 }; c.yaw = yaw; c.pitch = -0.2; for (let i = 0; i < 90; i++) c.update(1 / 60, 100, 0, z, 0, 1.65, 0, wall);
      const { x: px, y: py, z: pz } = c.lens.position, inside = Math.abs(px - 100) < d.wide && Math.abs(pz - z) < d.long && py < d.high; expect(inside, `${kind} ${yaw} ${gap}`).toBe(false); expect(pz).toBeGreaterThan(94);
    }
  });
  it('rises over the city and comes back to exactly where it would have been, however often somebody changes their mind', () => {
    const g = new Ground(), was = new Vector3(), look = new Vector3(), me = new Vector3(), dt = 1 / 60;
    g.add({ cx: 0, cz: 0, heights: new Float32Array(51 * 51), things: [], solids: [{ ring: [90, 96, 110, 96, 110, 97.5, 90, 97.5], base: 0, top: 20 }] });
    for (const own of [false, true]) {
      const c = new WorldCamera(), still = new WorldCamera(); if (own) { c.swap(); still.swap(); } c.yaw = still.yaw = 0.7; c.pitch = still.pitch = -0.2; c.lens.aspect = still.lens.aspect = 16 / 9; c.sky.half = 130;
      let x = 100; const go = (n: number) => { for (let i = 0; i < n; i++) {
        for (const e of [c, still]) e.update(dt, x, 0, 100, 0, 1.6, 0, g); const { position: p } = c.lens;
        // never faster than a tenth of its height in a picture, always with the player in the middle, and never on its head
        if (was.lengthSq()) expect(p.distanceTo(was), `${own} ${x} ${i}`).toBeLessThan(0.12 * Math.max(3, was.y) + 0.1);
        was.copy(p); c.lens.updateMatrixWorld(); me.set(x, 1, 100).project(c.lens); if (c.high > 0.6) expect(Math.hypot(me.x, me.y), 'in the middle').toBeLessThan(0.02);
        expect([...p.toArray(), ...c.lens.projectionMatrix.elements].every(Number.isFinite)).toBe(true);
      } };
      was.set(0, 0, 0); go(60); c.overlook(true); go(150); expect(c.high).toBe(1); expect(c.lens.position.y).toBeGreaterThan(200); expect(c.lens.getWorldDirection(look).y).toBeLessThan(-0.999); expect(c.body).toBe(true);
      // north is up, as on every map, and it is half as high as it was told to show
      expect(Math.cos(c.facing - Math.PI)).toBeCloseTo(1, 6); c.lens.updateMatrixWorld(); const top = me.set(x, 0, 100 - 130).project(c.lens); expect(top.x).toBeCloseTo(0, 4); expect(top.y).toBeCloseTo(1, 2);
      // moved aside it looks straight down at another place, and still finds the way back
      Object.assign(c.sky, { dx: 40, dz: -25 }); for (let i = 0; i < 2; i++) for (const e of [c, still]) e.update(dt, x, 0, 100, 0, 1.6, 0, g);
      c.lens.updateMatrixWorld(); expect(me.set(x + 40, 0, 75).project(c.lens).setZ(0).length()).toBeLessThan(0.001); expect([c.aside.x, c.aside.z]).toEqual([40, -25]);
      if (own) Object.assign(c.sky, { dx: 0, dz: 0 }); else { c.overlook(false); for (let i = 0; i < 150; i++) for (const e of [c, still]) e.update(dt, x, 0, 100, 0, 1.6, 0, g); expect(c.lens.position.distanceTo(still.lens.position)).toBeLessThan(1e-6); Object.assign(c.sky, { dx: 0, dz: 0 }); c.overlook(true); for (let i = 0; i < 150; i++) for (const e of [c, still]) e.update(dt, x, 0, 100, 0, 1.6, 0, g); }
      was.set(0, 0, 0);
      for (let i = 0; i < 60; i++) { x += 0.05; go(1); }
      for (const on of [false, true, false, true, false]) { c.overlook(on); go(25); } go(150);
      expect(c.high).toBe(0); expect(c.perspective).toBe(own ? 'first' : 'third'); expect(c.lens.position.distanceTo(still.lens.position)).toBeLessThan(1e-6); expect(c.lens.quaternion.angleTo(still.lens.quaternion)).toBeLessThan(1e-6);
      expect([c.lens.fov, c.lens.near]).toEqual([still.lens.fov, still.lens.near]); x = 100;
    }
  });
  it('comes back slowly after a wall, and hides a figure it is too close to', () => {
    const g = new Ground(), c = new WorldCamera();
    g.add({ cx: 0, cz: 0, heights: new Float32Array(51 * 51), things: [], solids: [{ ring: [90, 98, 110, 98, 110, 99.2, 90, 99.2], base: 0, top: 6 }] });
    c.pitch = 0; c.update(1, 100, 0, 100, 0, 1.6, 0, g);
    expect(c.lens.position.z).toBeGreaterThan(99.4); expect(c.body).toBe(false);
    c.update(1 / 60, 100, 0, 110, 0, 1.6, 0, g); expect(110 - c.lens.position.z).toBeLessThan(1);
    for (let i = 0; i < 120; i++) c.update(1 / 60, 100, 0, 110, 0, 1.6, 0, g);
    expect(110 - c.lens.position.z).toBeGreaterThan(3.2); expect(c.body).toBe(true);
    c.swap(); c.update(1 / 60, 100, 0, 110, 0, 1.6, 0, g); expect(c.body).toBe(false); expect(c.lens.position.toArray()).toEqual([100, 1.6, 110]);
  });
});

describe('what is drawn', () => {
  const mesh = (g: BufferGeometry) => new Mesh(g, new MeshBasicMaterial()), down = new Vector3(0, -1, 0), rng = new Rng(3);
  it('is exactly the ground and the roofs that somebody can stand on', async () => {
    const g = await area(), c = (await testChunk(1, 0))!, home = (await testChunk(0, 0))!, land = mesh(groundMesh(c)), things = mesh(solidMesh(home)!);
    let steep = 0, roofs = 0;
    g.add(home);
    for (let i = 0; i < 150; i++) {
      const x = rng.next() * CHUNK, z = rng.next() * CHUNK, hit = new Raycaster(new Vector3(x, 400, z), down).intersectObject(land)[0];
      expect(hit.point.y).toBeCloseTo(g.height(CHUNK + x, z)!, 3); steep = Math.max(steep, hit.point.y);
    }
    expect(steep).toBeGreaterThan(1);
    for (const s of home.solids) {
      let x = 0, z = 0;
      s.ring.forEach((v, i) => { if (i % 2) z += v; else x += v; });
      x /= s.ring.length / 2; z /= s.ring.length / 2;
      const most = Math.max(...home.solids.map((o) => { let top = -1; g.near(x, z, 0.001, (n, e) => { if (n === o && e.d < 0) top = n.top; }); return top; }));
      if (most <= 0) continue;
      roofs++;
      expect(new Raycaster(new Vector3(x, 400, z), down).intersectObject(things)[0].point.y).toBeCloseTo(most, 3);
    }
    expect(roofs).toBeGreaterThan(10);
  });
});

describe('what is loaded', () => {
  const empty = (cx: number, cz: number): Chunk => ({ cx, cz, heights: new Float32Array(51 * 51), solids: [], things: [] });
  const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  function loader(source: Source, reach = 300) {
    const here = new Set<string>(), log: string[] = [], c = new Chunks(source, [{ add: (k) => { here.add(keyOf(k.cx, k.cz)); log.push(keyOf(k.cx, k.cz)); }, remove: (k) => here.delete(k) }], reach);
    return { c, here, log };
  }
  it('is what somebody looks at as well, and the ground under the player never goes', async () => {
    const { c, here, log } = loader(async (x, z) => empty(x, z)), home = keyOf(0, 0); await c.first(125, 125);
    for (let i = 0; i < 80; i++) { c.update(5125, 125, i * 16, 125, 125); expect(here.has(home)).toBe(true); await settle(); }
    expect(here.has(keyOf(20, 0))).toBe(true); expect(here.has(keyOf(10, 0))).toBe(false); expect(here.has(keyOf(1, 0))).toBe(false);
    // somebody who walks on meanwhile finds the next piece before the rest of what is looked at
    const n = log.length; for (let i = 0; i < 8; i++) { c.update(9125, 125, 5000 + i * 16, 240, 125); await settle(); } expect(log.slice(n, n + 2)).toContain(keyOf(1, 0));
  });
  it('is what lies around somebody, the nearest first, two at a time and one in a picture', async () => {
    let busy = 0, most = 0;
    const { c, here, log } = loader(async (x, z) => { most = Math.max(most, ++busy); await Promise.resolve(); busy--; return empty(x, z); });
    await c.first(125, 125); expect(here.size).toBe(1);
    for (let i = 0; i < 60; i++) { const n = here.size; c.update(125, 125, i * 16); expect(here.size - n).toBeLessThanOrEqual(1); await settle(); }
    expect(most).toBe(2); expect(here.size).toBe(c.count); expect(log[0]).toBe(keyOf(0, 0));
    expect(new Set(log.slice(1, 5))).toEqual(new Set([keyOf(1, 0), keyOf(-1, 0), keyOf(0, 1), keyOf(0, -1)]));
    // whoever walks up and down at a border does not load the same piece again and again
    const before = log.length;
    for (let i = 0; i < 80; i++) { c.update(125 + (i % 2) * 50, 125, 2000 + i * 16); await settle(); }
    const after = log.length;
    for (let i = 0; i < 80; i++) { c.update(125 + (i % 2) * 50, 125, 5000 + i * 16); await settle(); }
    expect(after).toBeGreaterThanOrEqual(before); expect(log.length).toBe(after);
    // and far away nothing is left of it
    for (let i = 0; i < 80; i++) { c.update(9000, 125, 9000 + i * 16); await settle(); }
    expect(here.has(keyOf(0, 0))).toBe(false); expect(here.size).toBe(c.count);
    c.dispose(); expect(here.size).toBe(0);
  });
  it('is tried again when it did not come, and nothing arrives after the end', async () => {
    let calls = 0, fail = true;
    const { c, here } = loader(async (x, z) => { calls++; await Promise.resolve(); if (fail) throw new Error('no network'); return empty(x, z); }, 10), warn = console.warn;
    console.warn = () => undefined;
    try {
      for (let i = 0; i < 50; i++) { c.update(125, 125, i * 16); await settle(); }
      expect(calls).toBe(1);
      fail = false;
      for (let i = 0; i < 5; i++) { c.update(125, 125, 4000 + i * 16); await settle(); }
      expect(calls).toBe(2); expect(here.size).toBe(1);
    } finally { console.warn = warn; }
    c.update(5125, 125, 9000); c.dispose(); await settle(); c.update(5125, 125, 9016); expect(here.size).toBe(0);
  });
  it('stays empty where the world ends, without asking again', async () => {
    let calls = 0;
    const { c, here } = loader(async () => { calls++; return null; }, 10);
    for (let i = 0; i < 40; i++) { c.update(125, 125, i * 500); await settle(); }
    expect(calls).toBe(1); expect(here.size).toBe(0); await expect(c.first(125, 125)).rejects.toThrow();
  });
});
