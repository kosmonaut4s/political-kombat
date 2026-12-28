import { beforeAll, describe, expect, it } from 'vitest';
import { type Finding, measureLive } from './measure';
import { Puppet, readMotion, REELS } from './stage';

/** The worst value of one measure for both figures of a reel; `seen` picks the places. */
function worst(what: string, ids: [string, string], reel: string, seen: (f: Finding) => boolean = () => true): number {
  const all = measureLive([new Puppet(ids[0]), new Puppet(ids[1])], 1e6, REELS.filter((r) => r[0] === reel));
  return Math.max(0, ...all.filter((f) => f.what === what && seen(f)).map((f) => f.value));
}

describe('legs in a blow', () => {
  beforeAll(() => { readMotion(); });

  // the body used to turn beside its foot, which had to run after it in small steps that were pressed flat onto the ground
  it('a sweep turns on the ball of one foot, which does not scrape', () => {
    for (const id of ['soeder', 'scholz', 'habeck', 'lauterbach']) expect(worst('foot slides', [id, 'merkel'], 'dhk'), id).toBeLessThan(3.5);
  });
  it('the leg of a sweep comes round without a kink', () => {
    for (const id of ['soeder', 'habeck']) expect(worst('quiver', [id, 'merkel'], 'dhk', (f) => /calf|foot/.test(f.part ?? '')), id).toBeLessThan(3);
  });
  // the counter used to begin with the stance although it always comes out of a guard, and the hips went there and back in two pictures
  it('hips and trunk go straight from the guard into a counter', () => {
    for (const [id, foe] of [['weidel', 'wagenknecht'], ['putin', 'merz'], ['wagenknecht', 'putin']] as const) expect(worst('quiver', [id, foe], 'parry', (f) => f.figure === foe && f.where.endsWith('counter')), foe).toBeLessThan(2);
  });
  // the body it lies against shakes while the picture stands still, and a bent knee makes several centimetres out of one
  it('a leg that has landed does not throw its knee about', () => {
    for (const [id, foe] of [['zelensky', 'scholz'], ['lauterbach', 'merkel']] as const) expect(worst('quiver', [id, foe], 'hits lk', (f) => f.figure === id && f.where.endsWith('lk')), id).toBeLessThan(4.3);
  });
});
