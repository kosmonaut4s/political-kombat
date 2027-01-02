import { Mesh, Object3D, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { EN as en } from '@/i18n';
import { LT as lt } from '@/i18n.lt';
import { RU as ru } from '@/i18n.ru';
import { ALL, AWAY, closest, EMPTY, ENTRY, GATE, midAt, OFFICES, POSTERS, Promises, READ, SMALL } from '@/world/guide/posters';
import { inSight } from '@/world/view/PosterLook';

describe('the avenue of election posters', () => {
  const see = (p: Promises, looked: boolean, seconds: number) => { let turned = 0; for (let t = 0; t < seconds; t += 1 / 60) turned += +p.update(1 / 60, looked); return turned; };
  it('changes a promise only while nobody looks, and only one that somebody has read', () => {
    const p = new Promises(6, 2); expect(see(p, false, 20)).toBe(0); expect(p.at).toBe(2);
    expect(see(p, true, 30)).toBe(0); expect(p.at).toBe(2); expect(see(p, false, AWAY - 0.1)).toBe(0);
    // a blink is not looking away
    expect(see(p, true, 1)).toBe(0); expect(see(p, false, 20)).toBe(1); expect(p.at).toBe(3); expect(see(p, true, READ - 0.1) + see(p, false, 5)).toBe(0);
  });
  it('promises everything once, then has nothing left, and begins again', () => {
    for (const start of [0, 2, 5]) { const p = new Promises(6, start), all: number[] = []; for (let i = 0; i < 8; i++) { all.push(p.at); p.next(); } expect(new Set(all.slice(0, 6)).size).toBe(6); expect(all[6]).toBe(-1); expect(all[7]).toBe(start); }
  });
  it('has words for all of it, in two parts and short enough for a poster, in every language', () => {
    expect(ALL).toBe(48); expect(new Set(OFFICES.flatMap((o) => o.says)).size).toBe(ALL); expect(new Set(OFFICES.map((o) => o.face)).size).toBe(8);
    for (const of of [(s: string) => s, (s: string) => en[s], (s: string) => lt[s], (s: string) => ru[s]]) {
      for (const s of [...OFFICES.flatMap((o) => o.says), EMPTY]) { const [a, b, more] = (of(s) ?? '').split('|'); expect(a.length, s).toBeGreaterThan(1); expect(b?.length, s).toBeGreaterThan(5); expect(more).toBeUndefined(); expect(a.length, s).toBeLessThan(40); expect(b.length, s).toBeLessThan(46); }
      for (const s of [SMALL, ...OFFICES.map((o) => o.name)]) expect(of(s)?.length, s).toBeGreaterThan(5);
    }
  });
  it('stands on both sides of the path, clear of it, and looks at those who come', () => {
    expect(POSTERS).toHaveLength(8); let last: number = ENTRY.x;
    for (const [i, p] of POSTERS.entries()) {
      const c = Math.cos(p.turn), s = Math.sin(p.turn), side = i % 2 ? -1 : 1; expect(Math.sign(p.z - midAt(p.x))).toBe(side); expect(p.x).toBeLessThanOrEqual(last); last = p.x;
      // the path is five metres wide; what stands beside it is 3.6 metres long and 1.5 deep
      for (const [a, b] of [[-1.8, -0.75], [1.8, -0.75], [1.8, 0.75], [-1.8, 0.75]]) { const x = p.x + a * c + b * s, z = p.z - a * s + b * c; expect((z - midAt(x)) * side).toBeGreaterThan(2.5); }
      const x = p.x + 9, z = midAt(x), far = Math.hypot(x - p.x, z - p.z); expect(((x - p.x) * s + (z - p.z) * c) / far).toBeGreaterThan(0.9);
      expect(closest(p.x + 2.5 * s, p.z + 2.5 * c)).toBe(i);
    }
    expect(closest(ENTRY.x, ENTRY.z)).toBe(-1); expect(GATE.x).toBeGreaterThan(POSTERS[0].x + 4);
  });
});

describe('whether a poster is in the picture', () => {
  const sheet = new Mesh(), lens = new PerspectiveCamera(60, 16 / 9, 0.1, 500), sees = (x: number, z: number, toX: number, toZ: number, most = 40) => { lens.position.set(x, 0, z); lens.lookAt(toX, 0, toZ); lens.updateMatrixWorld(); return inSight(sheet, lens, most); };
  it('is so from both sides, and even for a part of it', () => { expect(sees(0, 8, 0, 0)).toBe(true); expect(sees(0, -8, 0, 0)).toBe(true); expect(sees(3, 5, 4.5, 0)).toBe(true); });
  it('is not so for somebody who stands right in front of it with their back to it, far away, or for a mirror', () => {
    expect(sees(0, 1.5, 0, 9)).toBe(false); expect(sees(0, 60, 0, 0)).toBe(false); const box = Object.assign(new Object3D(), { type: 'CubeCamera' }); box.add(lens); expect(sees(0, 8, 0, 0)).toBe(false); lens.removeFromParent();
  });
});
