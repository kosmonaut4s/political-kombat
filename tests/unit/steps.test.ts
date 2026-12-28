import { beforeAll, describe, expect, it } from 'vitest';
import { ARENAS } from '@/game/arenas';
import { SFX } from '@/game/audio/sfx';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { Steps } from '@/game/cinematic/Steps';
import { Btn } from '@/game/combat/types';
import { Double, endings, Puppet, readMotion, REELS, Stage } from './stage';

interface Step { frame: number; gain: number; rate: number }

/** Which steps of the first figure are heard in a reel. */
function heard(id: string, reel: string, foe = 'lindner'): Step[] {
  const [, gap, mine, theirs, last] = [...REELS, ...endings(id)].find((r) => r[0] === reel)!, st = new Stage(new Puppet(id), new Puppet(foe), gap, undefined, last), out: Step[] = [];
  const who = new Double(st.p[0], st.env.def[0]), a = mine.flatMap(([m, n]) => Array<number>(n).fill(m)), b = (theirs ?? []).flatMap(([m, n]) => Array<number>(n).fill(m));
  let frame = 0;
  const steps = new Steps('stepStone', (_, gain = 1, __, rate = 1) => out.push({ frame, gain, rate }));
  for (; frame < Math.max(a.length, b.length); frame++) { st.tick(a[frame] ?? 0, b[frame] ?? 0); steps.hear(who.view); }
  return out;
}

describe('steps are heard', () => {
  beforeAll(() => { readMotion(); });

  it('on every floor, with a sound of its own', () => {
    for (const a of ARENAS) expect(SFX[a.step], a.id).toBeDefined();
    expect(new Set(ARENAS.map((a) => a.step)).size).toBe(3);
  });

  it('with the feet of whoever walks and runs, and not from somebody who stands', () => {
    expect(heard('merkel', 'idle')).toEqual([]);
    const walk = heard('merkel', 'walk'), run = heard('merkel', 'run');
    expect(walk.length).toBeGreaterThan(8);
    // a run gets on in long steps: there are two in the three quarters of a second this one lasts
    expect(run.length).toBeGreaterThan(1);
    // whoever runs steps harder
    expect(Math.max(...run.map((s) => s.gain))).toBeGreaterThan(1.2 * Math.max(...walk.map((s) => s.gain)));
  });

  it('once for every step: no foot flutters on the ground', () => {
    for (const id of ['merkel', 'soeder', 'trump']) for (const reel of ['walk', 'run', 'string', 'intro', 'ko light']) {
      const s = heard(id, reel);
      // two feet may come down shortly after each other, three may not
      for (let i = 2; i < s.length; i++) expect(s[i].frame - s[i - 2].frame, `${id} ${reel} ${s[i].frame}`).toBeGreaterThan(5);
    }
  });

  it('heavier and lower the heavier the body is', () => {
    const shoes = new Map(CHARACTER_IDS.map((id) => { const p = new Puppet(id); return [id, Steps.shoe({ model: { rig: p.figure.rig }, height: p.figure.height } as never)] as const; }));
    for (const s of shoes.values()) { expect(s.gain).toBeGreaterThan(0.7); expect(s.gain).toBeLessThan(1.35); expect(s.rate).toBeGreaterThan(0.8); expect(s.rate).toBeLessThan(1.25); }
    expect(shoes.get('trump')!.rate).toBeLessThan(shoes.get('wagenknecht')!.rate);
    expect(shoes.get('soeder')!.gain).toBeGreaterThan(shoes.get('baerbock')!.gain);
  });

  it('less from far away, and not at all from the back of the square', () => {
    const p = new Puppet('merkel'), got: number[] = [], steps = new Steps('stepWet', (_, gain = 1) => got.push(gain)), v = { model: { rig: p.figure.rig }, height: p.figure.height, body: { feet: { footfall: () => 0.5 } } } as never;
    for (const near of [1, 0.4, 0.05]) steps.hear(v, near);
    expect(got).toHaveLength(2);
    expect(got[1]).toBeCloseTo(got[0] * 0.4);
  });
});

/** Centimetres the hips dip after somebody has let go of the stick: below where they were in the last picture of the gait and below where they stay afterwards. */
function dip(id: string, foe: string, gap: number, script: [number, number][]): number {
  const p = new Puppet(id), st = new Stage(p, new Puppet(foe), gap), a = script.flatMap(([m, n]) => Array<number>(n).fill(m)), h: number[] = [];
  for (let i = 0; i < a.length + 70; i++) { st.tick(a[i] ?? 0, 0); h.push(p.joint('pelvis').y * 100); }
  const n = a.length, up = Math.min(h[n - 1], ...h.slice(n + 38));
  return up - Math.min(...h.slice(n, n + 36));
}

/** Stops in which the hips went down farthest before they were carried on over the front foot. */
const STOPS: [string, string, number, [number, number][]][] = [
  ['lindner', 'putin', 5.3, [[0, 25], [Btn.RIGHT, 2], [0, 3], [Btn.RIGHT, 28]]],
  ['weidel', 'putin', 5.2, [[0, 25], [Btn.RIGHT, 23]]],
  ['lauterbach', 'putin', 5.2, [[0, 25], [Btn.RIGHT, 32]]],
  ['lindner', 'putin', 4.6, [[0, 25], [Btn.RIGHT, 12], [Btn.LEFT, 12], [Btn.RIGHT, 14]]],
];

describe('whoever stops', () => {
  beforeAll(() => { readMotion(); });

  // the foot that has just come down far ahead waits for the other one: the hips have to go on over it, not down to it
  it('does not go down on the knees for the foot that stands ahead', () => {
    for (const [id, foe, gap, script] of STOPS) expect(dip(id, foe, gap, script), `${id} ${script.length > 2 ? 'run' : 'walk'} ${script.at(-1)![1]}`).toBeLessThan(3.6);
  });
});
