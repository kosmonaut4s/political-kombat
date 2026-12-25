import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { throwOf } from '@/game/animation/throws';
import { CHARACTER_IDS } from '@/game/characters/roster';
import { DODGE_INVULN, THROW_HIT } from '@/game/combat/constants';
import { cloneState, hashState, step } from '@/game/combat/sim';
import { Btn } from '@/game/combat/types';
import { envOf, fight, play } from './helpers';
import { Puppet, readMotion, Stage } from './stage';

/** Two bodies that act together: the side step that lets a blow pass, and the throws in which one of them carries the other. */
const { UP, DOWN, LEFT, RIGHT, HP, DODGE, GRAB } = Btn;
const p = new Vector3(), q = new Vector3();

describe('side step', () => {
  it.each([['up', UP, -1], ['down', DOWN, 1]])('dodging with %s goes to the side on the same line and does not jump', (_n, key, side) => {
    const env = envOf(), s = fight(env, 1.2), x = s.f[0].x;
    play(s, env, [[DODGE | key, 3]]);
    expect(s.f[0].state).toBe('DODGING'); expect(s.f[0].side).toBe(side); expect(s.f[0].x).toBe(x);
    // the key is still down: that is no jump and no crouch as long as the step lasts
    play(s, env, [[key, 14]]);
    expect(s.f[0].state).toBe('DODGING'); expect(s.f[0].y).toBe(0);
    play(s, env, [[0, 30]]);
    expect(s.f[0].state).toBe('IDLE'); expect(s.f[0].side).toBe(0); expect(s.f[0].x).toBe(x);
  });

  it('takes the direction a moment after the button, and forwards or backwards wins over up and down', () => {
    const env = envOf(), late = fight(env, 1.2), ahead = fight(env, 2);
    play(late, env, [[DODGE, 2], [DODGE | DOWN, 2]]); expect(late.f[0].side).toBe(1);
    play(ahead, env, [[DODGE | UP | RIGHT, 3]]); expect(ahead.f[0].side).toBe(0); expect(ahead.f[0].dir).toBeGreaterThan(0);
    const back = fight(env, 2); play(back, env, [[DODGE | DOWN | LEFT, 3]]); expect(back.f[0].side).toBe(0); expect(back.f[0].dir).toBeLessThan(0);
  });

  it('lets a blow pass that would have hit, and is part of the state that is copied and compared', () => {
    const env = envOf(), hit = fight(env, 0.95), free = fight(env, 0.95), at = 12 - DODGE_INVULN[0] - 3;
    play(hit, env, [[0, 20]], [[HP, 3]]); expect(hit.f[0].hp).toBeLessThan(hit.f[0].maxHp);
    play(free, env, [[0, at], [DODGE | UP, 3]], [[HP, 3]], 30); expect(free.f[0].hp).toBe(free.f[0].maxHp);
    const s = fight(env, 1.2), other = fight(env, 1.2);
    play(s, env, [[DODGE | UP, 3]]); play(other, env, [[DODGE | DOWN, 3]]);
    expect(cloneState(s).f[0].side).toBe(-1); expect(hashState(s)).not.toBe(hashState(other));
    const c = cloneState(s); for (let i = 0; i < 40; i++) { step(s, [0, 0], env); step(c, [0, 0], env); }
    expect(hashState(c)).toBe(hashState(s));
  });

  it('is seen: the body leaves the line of the fist and comes back to it', () => {
    readMotion();
    for (const [key, side] of [[UP, -1], [DOWN, 1]] as const) {
      const a = new Puppet('merz'), b = new Puppet('trump'), st = new Stage(a, b, 1.1);
      let far = 0, last = 0;
      for (let i = 0; i < 70; i++) { st.tick(i < 3 ? DODGE | key : 0, 0); last = a.body.z; far = Math.max(far, last * side); }
      expect(far).toBeGreaterThan(0.4); expect(Math.abs(last)).toBeLessThan(0.2);
    }
  });
});

describe('throws', () => {
  beforeAll(() => { readMotion(); });
  const PAIRS: [string, string][] = [['trump', 'gysi'], ['putin', 'habeck'], ['habeck', 'soeder'], ['soeder', 'merkel'], ['wagenknecht', 'trump'], ['lauterbach', 'pistorius'], ['baerbock', 'weidel'], ['pistorius', 'scholz']];

  it('every figure has one, and all five are in use', () => {
    expect(new Set(CHARACTER_IDS.map(throwOf)).size).toBe(5);
  });

  it.each(PAIRS)('%s throws %s: both move as one and neither jumps', (one, two) => {
    for (const turned of [false, true]) {
      const a = new Puppet(one), b = new Puppet(two), st = new Stage(a, b, 0.95, turned ? (s) => { const x = s.f[0].x; s.f[0].x = s.f[1].x; s.f[1].x = x; s.f[0].facing = -1; s.f[1].facing = 1; } : undefined), before = [new Vector3(), new Vector3()];
      let held = 0, holds = 0, near = 9, jump = 0, flew = false, thrown = 0;
      for (let i = 0; i < 110; i++) {
        const { s, events } = st.tick(i > 2 && i < 6 ? GRAB : 0, 0);
        for (const e of events) if (e.t === 'hit' && e.by === 0) thrown++;
        for (const k of [0, 1] as const) {
          const hips = st.p[k].joint('pelvis', p);
          // a body that is thrown is quick, but it does not get anywhere from one picture to the next
          if (i > 3) jump = Math.max(jump, hips.distanceTo(before[k]));
          before[k].copy(hips);
        }
        if (s.f[1].state === 'LAUNCHED' && b.joint('pelvis', p).y > 0.25) flew = true;
        if (s.f[1].state !== 'GRABBED' || s.f[0].mf < 10 || s.f[0].mf > THROW_HIT - 6) continue;
        held++;
        const gap = Math.min(...(['l', 'r'] as const).map((h) => b.body.solid(a.joint(`hand_${h}`, q).clone(), 0.05)), ...(['l', 'r'] as const).map((h) => a.joint(`hand_${h}`, p).distanceTo(b.joint('hand_l', q)) - 0.1), ...(['l', 'r'] as const).map((h) => a.joint(`hand_${h}`, p).distanceTo(b.joint('hand_r', q)) - 0.1));
        if (gap < 0.09) holds++;
        near = Math.min(near, a.joint('pelvis', p).distanceTo(b.joint('pelvis', q)));
      }
      expect(thrown, 'the throw lands once').toBe(1);
      expect(held).toBeGreaterThan(24);
      expect(holds / held, `share of the pictures in which a hand has hold of ${two}`).toBeGreaterThan(0.6);
      expect(near, 'hips, metres apart').toBeGreaterThan(0.2);
      expect(jump, 'hips, metres per picture').toBeLessThan(0.2);
      expect(flew).toBe(true);
    }
  });
});
