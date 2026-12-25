import { beforeAll, describe, expect, it } from 'vitest';
import { ARENAS } from '@/game/arenas';
import { SFX } from '@/game/audio/sfx';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { Steps } from '@/game/cinematic/Steps';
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
