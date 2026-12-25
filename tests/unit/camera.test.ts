import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type Body, FightCamera, type Shot } from '@/game/camera/FightCamera';
import { STAGE_HALF } from '@/game/combat/constants';

const at = (x: number, y = 0, height = 1.8, top?: number): Body => ({ x, y, height, top });
const p = new Vector3();
/** Farthest that head, feet or sides of the two are from the middle of the picture: 1 is its edge. `floor`: lowest place on it. */
function edges(c: FightCamera, ...who: Body[]) {
  let most = 0, floor = 1;
  for (const b of who) for (const side of [-0.3, 0.3]) for (const y of [b.y, b.top ?? b.y + b.height]) { p.set(b.x + side, y, 0).project(c.cam); most = Math.max(most, Math.abs(p.x), Math.abs(p.y)); floor = Math.min(floor, p.y); }
  return { most, floor };
}
const rest = (c: FightCamera, a: Body, b: Body, aspect: number, n = 240) => { for (let i = 0; i < n; i++) c.update(a, b, aspect, 1 / 60); };
const SCREENS: [string, number][] = [['phone upright', 412 / 892], ['tablet upright', 3 / 4], ['square', 1], ['tablet', 4 / 3], ['desktop', 16 / 9], ['phone', 892 / 412], ['wide', 21 / 9]];

describe('fight camera', () => {
  it.each(SCREENS)('keeps both in the picture on a %s', (_, aspect) => {
    for (const gap of [0.6, 1.2, 2.7, 5.4]) for (const mid of [-STAGE_HALF + gap / 2, 0, STAGE_HALF - gap / 2]) {
      const c = new FightCamera(), a = at(mid - gap / 2), b = at(mid + gap / 2, 0, 1.95);
      c.update(a, b, aspect, 1 / 60, true); expect(edges(c, a, b).most, `gap ${gap} at ${mid}`).toBeLessThan(0.98);
      rest(c, a, b, aspect); expect(edges(c, a, b).most, `gap ${gap} at ${mid}, later`).toBeLessThan(0.98);
    }
  });

  it.each(SCREENS)('follows somebody who is held up high or flies through the air on a %s', (_, aspect) => {
    const c = new FightCamera(), a = at(-0.4);
    rest(c, a, at(0.4), aspect);
    // lifted above the head within a third of a second, then thrown four metres away
    for (let i = 0; i < 20; i++) { const b = at(0.1, 0, 1.8, 1.8 + i * 0.045); c.update(a, b, aspect, 1 / 60); expect(edges(c, a, b).most, `lifted ${i}`).toBeLessThan(1.06); }
    for (let i = 0; i < 26; i++) { const y = 0.1 * i - 0.0039 * i * i, b = at(0.1 + i * 0.13, y, 1.8, y + 1.2); c.update(a, b, aspect, 1 / 60); expect(edges(c, a, b).most, `thrown ${i}`).toBeLessThan(1.06); }
  });

  it('moves back when a shot would lose one of the two, but only when it is asked to', () => {
    const a = at(-0.5), b = at(3.4), shot = (both: boolean): Shot => ({ position: new Vector3(0, 1.1, 3), target: new Vector3(0, 1, 0), fov: 35, both });
    const free = new FightCamera(), held = new FightCamera();
    for (const [c, both] of [[free, false], [held, true]] as const) { c.update(a, b, 16 / 9, 1 / 60, true); c.setShot(shot(both), true); rest(c, a, b, 16 / 9); }
    expect(edges(free, b).most).toBeGreaterThan(1.2); expect(edges(held, a, b).most).toBeLessThan(0.98);
  });

  it('shows the fight above the buttons of an upright screen', () => {
    const c = new FightCamera(), a = at(-1.35), b = at(1.35);
    for (const cover of [0, 0.27, 0.4]) {
      c.cover = cover; c.update(a, b, 412 / 892, 1 / 60, true); rest(c, a, b, 412 / 892, 60);
      // -1 is the lower edge, +1 the upper one
      expect(edges(c, a, b).floor, `cover ${cover}`).toBeGreaterThan(-1 + 2 * cover); expect(edges(c, a, b).most).toBeLessThan(0.98);
    }
    c.cover = 0; c.update(a, b, 16 / 9, 1 / 60, true); expect(c.cam.view?.enabled ?? false).toBe(false);
  });

  it('never jumps: neither when somebody runs, nor when the view leans in or a shot ends', () => {
    const c = new FightCamera(), was = new Vector3(), shot: Shot = { position: new Vector3(-1, 0.7, 3), target: new Vector3(0, 1, 0), fov: 34, both: true };
    let x = 1.35, most = 0;
    rest(c, at(-1.35), at(x), 16 / 9); was.copy(c.cam.position);
    for (let i = 0; i < 400; i++) {
      x += i < 60 ? 0.05 : i < 120 ? -0.06 : 0;
      if (i > 150 && i < 200) c.focus(-1.35, 1);
      if (i === 230) c.setShot(shot);
      if (i === 300) c.setShot(null);
      c.update(at(-1.35), at(x), 16 / 9, 1 / 60); most = Math.max(most, c.cam.position.distanceTo(was)); was.copy(c.cam.position);
    }
    expect(most).toBeLessThan(0.16);
  });

  it('gives way to a heavy blow and comes to rest again; without shaking it stays where it is', () => {
    for (const shake of [1, 0]) {
      const c = new FightCamera(); c.calm = true; c.feel = { shake, punch: 1, distance: 1 };
      const a = at(-0.6), b = at(0.6); rest(c, a, b, 16 / 9); const x = c.cam.position.x; let far = 0;
      c.kick(1, 1); c.shake(0.36);
      for (let i = 0; i < 90; i++) { c.update(a, b, 16 / 9, 1 / 60); far = Math.max(far, Math.abs(c.cam.position.x - x)); }
      if (shake) { expect(far).toBeGreaterThan(0.02); expect(far).toBeLessThan(0.14); } else expect(far).toBeLessThan(1e-3);
      expect(Math.abs(c.cam.position.x - x)).toBeLessThan(2e-3);
    }
  });
});
