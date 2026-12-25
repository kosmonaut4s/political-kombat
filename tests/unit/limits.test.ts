import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { judge, SITUATIONS } from './limits';
import type { Finding } from './measure';

const found = (what: string, where: string, value: number): Finding => ({ figure: 'merkel', what, where, value, frame: 7 });
const over = (l: Finding[]) => judge(l).flatMap(({ situation, verdicts }) => verdicts.flatMap((v) => v.over.map((f) => `${SITUATIONS.indexOf(situation) + 1}: ${f.what} ${f.where}`)));

describe('Grenzwerte der Bewegungsprüfung', () => {
  it('deckt alle elf Situationen mit Messwerten oder einem eigenen Test ab', () => {
    expect(SITUATIONS).toHaveLength(11);
    for (const s of SITUATIONS) { expect(s.rules.length > 0 || !!s.test, s.name).toBe(true); if (s.test) expect(existsSync(s.test), s.test).toBe(true); }
  });
  it('meldet nur, was über der Grenze liegt, und zwar bei der richtigen Situation', () => {
    expect(over([found('hand in trunk', 'move lp1 jab', 5.4), found('sole under floor', 'scene getup', 2.9)])).toEqual([]);
    expect(over([found('hand in trunk', 'move lp1 jab', 8.1), found('sole under floor', 'scene getup', 15.9), found('leans over', 'hits hk: HITSTUN', 40)])).toEqual(['2: hand in trunk move lp1 jab', '4: sole under floor scene getup', '11: leans over hits hk: HITSTUN']);
  });
  it('misst im Stehen und Gehen strenger als im Rückstoß', () => {
    expect(over([found('foot slides', 'hits hk: HITSTUN', 5), found('foot slides', 'walk: WALKING', 5)])).toEqual(['6: foot slides walk: WALKING']);
    expect(over([found('jolt', 'hits sp1: ATTACKING sp1', 60), found('jolt', 'hits sp1: IDLE', 60)])).toEqual(['7: jolt hits sp1: IDLE']);
    expect(over([found('hips jolt', 'jump: JUMPING', 22), found('hips jolt', 'dodge: DODGING', 22), found('quiver', 'hits sp0: ATTACKING sp0', 11), found('quiver', 'dizzy: DIZZY', 11)])).toEqual(['7: hips jolt dodge: DODGING', '7: quiver dizzy: DIZZY']);
  });
});
