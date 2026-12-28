import { describe, expect, it } from 'vitest';
import { P, type Pose } from '@/game/animation/pose';
import { stanceOf } from '@/game/animation/stances';
import { laysOf, type TouchId, TOUCHES } from '@/game/animation/touch';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { Skin } from './contact';
import { openFigure } from './figure';
import { Meeting, POSES, shownBy } from './meeting';

/** how far a fingertip may stay away from what it lies on, and how deep a hand may go into it, in millimetres; a hand hangs on the bones of the cloth below it, but the cloth itself is bent by the body: while that moves it may be a little more, nobody sees it */
const AWAY = 4, DEEP = 3, MOVING = 5;
/** The body never keeps still: a breath, the weight on the other leg, a look to the side. */
const alive = (p: Pose) => { p[P.spP] += 3; p[P.spYaw] += 4; p[P.spR] += 2; p[P.hipX] += 0.02; p[P.hipR] += 2; p[P.hdYaw] += 15; };

describe('hands that lie on something', () => {
  it('everybody can do what they are seen doing, looking to either side', () => {
    expect([...POSES].sort()).toEqual(Object.keys(TOUCHES).sort());
    for (const id of CHARACTER_IDS) for (const what of shownBy(id)) { const l = laysOf(id)[what]; expect([id, what, Object.keys(l ?? {}).length > 1, Object.keys(l?.m ?? {}).length]).toEqual([id, what, true, Object.keys(l ?? {}).length - 1]); }
  });

  it.each(CHARACTER_IDS.filter((id) => Object.keys(laysOf(id)).length))('%s', (id) => {
    const c = getCharacter(id), f = openFigure(c), meet = new Meeting(f, new Skin(f), stanceOf(c)), off: string[] = [];
    f.rig.arms.touch.lays = laysOf(id);
    for (const what of Object.keys(laysOf(id)) as TouchId[]) for (const m of [false, true]) for (const more of [undefined, alive]) {
      const { wide, deep } = meet.look(what, m, undefined, more), at = `${what}${m ? ' to the left' : ''}${more ? ' while moving' : ''}`;
      if (wide.mm > AWAY) off.push(`${at}: ${wide.at} is ${wide.mm.toFixed(1)} mm away`);
      if (deep.mm > (more ? MOVING : DEEP)) off.push(`${at}: ${deep.at} by ${deep.mm.toFixed(1)} mm`);
    }
    expect(off).toEqual([]);
  }, 60_000);
});
