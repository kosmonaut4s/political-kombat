import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { identityTransform } from '@/game/animation/Body';
import { motion, motionLength } from '@/game/animation/motion';
import { Btn } from '@/game/combat/types';
import { besideSoles, type Finding, measureLive, weight } from './measure';
import { Puppet, readMotion, REELS, Stage } from './stage';

/** The worst value of one measure for both figures of a reel; `seen` picks the places. */
function worst(what: string, ids: [string, string], reel: string, seen: (f: Finding) => boolean = () => true): number {
  const all = measureLive([new Puppet(ids[0]), new Puppet(ids[1])], 1e6, REELS.filter((r) => r[0] === reel));
  return Math.max(0, ...all.filter((f) => f.what === what && seen(f)).map((f) => f.value));
}

const p = new Vector3(), q = new Vector3();
/** A kick is caught by a counter and answered: how far its shin and foot get into whoever caught it, in centimetres, until the leg is back on the ground. `side` is where the one who kicks stands. */
function caught(id: string, foe: string, key: number, side: 0 | 1): { deep: number; held: boolean } {
  const a = new Puppet(id), b = new Puppet(foe), st = side ? new Stage(b, a, 0.95) : new Stage(a, b, 0.95);
  let deep = 0, limb = '', since = -1;
  for (let i = 0; i < 70; i++) {
    const f = st.s.f[side], m = f.move ? st.env.def[side].moves[f.move] : null, due = m?.hits.length && f.state === 'ATTACKING' ? f.mf - m.hits[0].at : -99, kick = i > 0 && i < 4 ? key : 0, stop = since >= 0 || due < -8 ? 0 : due < -6 ? Btn.BLOCK : Btn.BLOCK | Btn.LP;
    if ((side ? st.tick(stop, kick) : st.tick(kick, stop)).events.some((e) => e.t === 'parry')) { since = 0; limb = a.body.caught ?? ''; } else if (since >= 0) since++;
    if (!limb || since < 3) continue;
    a.joint(`calf_${limb.slice(-1)}`, p);
    for (const t of [0.3, 0.5, 0.7, 0.9]) deep = Math.max(deep, -100 * b.body.solid(q.copy(p).lerp(a.joint(limb), t), 0.045));
  }
  return { deep, held: !!limb };
}

/** Somebody runs into an uppercut: centimetres a foot of theirs moves at most from one picture to the next. `at` is the picture in which the other one strikes. */
function flung(id: string, foe: string, at: number): number {
  const a = new Puppet(id), st = new Stage(a, new Puppet(foe), 2.6), last = { l: new Vector3(), r: new Vector3() };
  let most = 0, up = false;
  for (let i = 0; i < 90; i++) {
    st.tick(up || i < 10 || (i > 11 && i < 15) ? 0 : Btn.RIGHT, i < at - 6 || i > at + 20 ? 0 : i >= at && i < at + 3 ? Btn.DOWN | Btn.HP : Btn.DOWN);
    up ||= st.s.f[0].state === 'LAUNCHED';
    for (const s of ['l', 'r'] as const) { a.joint(`foot_${s}`, p); if (up && /LAUN|KNOCK/.test(st.s.f[0].state)) most = Math.max(most, 100 * p.distanceTo(last[s])); last[s].copy(p); }
  }
  return most;
}

describe('legs in a blow', () => {
  beforeAll(() => { readMotion(); });

  // the body used to turn beside its foot, which had to run after it in small steps that were pressed flat onto the ground
  it('a sweep turns on the ball of one foot, which does not scrape', () => {
    for (const id of ['soeder', 'scholz', 'habeck', 'lauterbach']) expect(worst('foot slides', [id, 'merkel'], 'dhk'), id).toBeLessThan(3.5);
  }, 120_000);
  it('the leg of a sweep comes round without a kink', () => {
    for (const id of ['soeder', 'habeck']) expect(worst('quiver', [id, 'merkel'], 'dhk', (f) => /calf|foot/.test(f.part ?? '')), id).toBeLessThan(3);
  }, 120_000);
  // the counter used to begin with the stance although it always comes out of a guard, and the hips went there and back in two pictures
  it('hips and trunk go straight from the guard into a counter', () => {
    for (const [id, foe] of [['weidel', 'wagenknecht'], ['putin', 'merz'], ['wagenknecht', 'putin']] as const) expect(worst('quiver', [id, foe], 'parry', (f) => f.figure === foe && f.where.endsWith('counter')), foe).toBeLessThan(2);
  }, 120_000);
  // the body it lies against shakes while the picture stands still, and a bent knee makes several centimetres out of one
  it('a leg that has landed does not throw its knee about', () => {
    for (const [id, foe] of [['zelensky', 'scholz'], ['lauterbach', 'merkel']] as const) expect(worst('quiver', [id, foe], 'hits lk', (f) => f.figure === id && f.where.endsWith('lk')), id).toBeLessThan(4.3);
  }, 120_000);
  // the hand let go in the middle of the answer, with which the body came forward straight through the leg
  it('a kick that has been caught makes room for whoever answers it', () => {
    for (const [id, foe] of [['weidel', 'trump'], ['merkel', 'merz'], ['soeder', 'gysi']] as const) for (const key of [Btn.HK, Btn.LK]) for (const side of [0, 1] as const) {
      const { deep, held } = caught(id, foe, key, side), what = `${id} ${key === Btn.HK ? 'hk' : 'lk'} ${side}`;
      expect(held, what).toBe(true); expect(deep, what).toBeLessThan(13);
    }
  }, 120_000);
  // a leg that lay against the opponent used to change to their other side within one picture
  it('the feet of somebody who runs into an uppercut fly, they do not jump', () => {
    for (const [id, foe, at] of [['lauterbach', 'habeck', 20], ['merz', 'wagenknecht', 22], ['putin', 'merz', 38], ['gysi', 'trump', 28]] as const) { const d = flung(id, foe, at); expect(d, id).toBeGreaterThan(10); expect(d, id).toBeLessThan(31); }
  }, 120_000);
  // the recording leans back with the hips far in front, too far for a stage without its actor's shoes
  it('whoever yawns keeps their weight over their feet', () => {
    const m = motion('yawn')!, length = Math.round(60 * motionLength(m));
    for (const id of ['weidel', 'wagenknecht', 'baerbock', 'gysi', 'lauterbach']) {
      const a = new Puppet(id), st = new Stage(a, new Puppet('merz'), 2.7); st.tick(0, 0);
      let most = 0; const f = st.s.f[0];
      for (let i = -30; i < length; i++) {
        a.body.update({ prev: f, cur: f, alpha: 1, df: 1, dt: 1 / 60, time: 5 + i / 60, freeze: 0, target: { x: 5, eye: 1.6, z: 0 }, look: 0.4, scene: { clip: i < 0 ? 'stand' : 'yawn', frame: Math.max(0, i) }, transform: identityTransform() });
        if (i < 0 || i % 6) continue;
        a.group.updateMatrixWorld(true); a.figure.root.updateMatrixWorld(true); a.flesh.update(); weight(a, p);
        most = Math.max(most, 100 * besideSoles(a, p.x, p.z, false));
      }
      expect(most, id).toBeLessThan(1);
    }
  }, 120_000);
});
