import { describe, expect, it } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import { DEFAULT_AVATAR, STORY_HERO, STREET_FOE } from '@/game/characters/storyAvatar';
import type { SimEnv } from '@/game/combat/types';
import { createMatch, hashState, step } from '@/game/combat/sim';
import { useStoryAvatar } from '@/store/storyAvatar';
import { useStyle } from '@/store/style';
import { rivalPlayer } from '@/world/fight/passerby';
import { readCity } from '@/world/online/cityNet';

const PLAYERS = [{ avatar: { ...DEFAULT_AVATAR, name: 'Anna', body: 'female' as const }, style: 'merkel' }, { avatar: { ...DEFAULT_AVATAR, hero: 'viktoria' }, style: 'alle' }];
/** What the machine of player `i` calculates with. */
function machine(i: 0 | 1): SimEnv {
  const me = PLAYERS[i], foe = PLAYERS[i ? 0 : 1];
  useStoryAvatar.setState({ avatar: me.avatar }); useStyle.getState().setStyle(me.style);
  rivalPlayer(JSON.stringify({ ...foe.avatar, style: foe.style }));
  const mine = buildFighterDef(getCharacter(STORY_HERO)), theirs = buildFighterDef(getCharacter(STREET_FOE));
  return { def: i ? [theirs, mine] : [mine, theirs], rules: { roundsToWin: 1, time: 99, finishers: true } };
}

describe('two players who fight in the city', () => {
  it('are calculated the same on both machines, although each of them is the own figure on one and the other one on the other', () => {
    const envs = [machine(0), machine(1)], states = envs.map((e) => createMatch(e, 'announce'));
    let hits = 0;
    for (let f = 0, r = 7; f < 5000; f++) {
      r = (r * 1103515245 + 12345) & 0x7fffffff;
      // both run at each other and press everything there is
      const masks = [f % 40 < 20 ? 8 : (r >> 8) & 4095, f % 40 < 20 ? 4 : (r >> 14) & 4095] as [number, number];
      states.forEach((s, i) => step(s, masks, envs[i]));
      hits += states[0].events.filter((e) => e.t === 'hit').length;
      if (f % 50 === 0) expect(hashState(states[1]), `frame ${f}`).toBe(hashState(states[0]));
    }
    expect(hits).toBeGreaterThan(5);
  });
  it('get along with whatever comes as a look', () => {
    for (const look of ['', 'null', '[]', '{"style":"__proto__","hero":5}', '{"style":"streetfoe"}']) { rivalPlayer(look); expect(getCharacter(STREET_FOE).id).toBe(STREET_FOE); expect(buildFighterDef(getCharacter(STREET_FOE))).toBeTruthy(); }
  });
  it('believe only messages that are whole', () => {
    expect(readCity('{"t":"duel","from":3,"say":"ask"}')).toEqual({ t: 'duel', from: 3, say: 'ask' });
    expect(readCity('{"t":"match","seed":4294967295,"side":1,"foe":2,"look":"{}"}')).toEqual({ t: 'match', seed: 4294967295, side: 1, foe: 2, look: '{}' });
    expect(readCity('{"t":"input","from":0,"masks":[1],"ack":-1}')).toEqual({ t: 'input', from: 0, masks: [1], ack: -1 });
    expect(readCity('{"t":"peer-left"}')).toEqual({ t: 'peer-left' });
    for (const bad of ['{"t":"duel","from":0,"say":"ask"}', '{"t":"duel","from":1,"say":"yes"}', '{"t":"match","seed":-1,"side":0,"foe":1,"look":"{}"}', '{"t":"match","seed":1,"side":2,"foe":1,"look":"{}"}', '{"t":"match","seed":1,"side":0,"foe":1}', '{"t":"input","from":0,"masks":[99999],"ack":0}', '{"t":"room"}']) expect(readCity(bad), bad).toBeNull();
  });
});
