import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { ROSTER } from '@/game/characters/roster';
import { playFightSounds } from '@/game/audio/fightAudio';
import { PARTS, SIGNATURES } from '@/game/audio/recipes/signatures';
import type { MatchState, SimEvent } from '@/game/combat/types';

const heard = vi.hoisted(() => [] as string[]);
vi.mock('@/game/audio/AudioManager', () => ({ audio: { play: (id: string) => heard.push(id), signature: (id: string, part: string) => heard.push(`${id}:${part}`), effort: () => 0, duck: () => 0, music: (id: string) => heard.push(`music:${id}`) } }));

const def = [buildFighterDef(ROSTER[0]), buildFighterDef(ROSTER[1])] as const, state = { f: [{ x: 0, hitMask: 0 }, { x: 1, hitMask: 0 }], phase: 'fight', timer: 0, freeze: 0, winner: -1 } as unknown as MatchState;
const sounds = (...events: SimEvent[]) => { heard.length = 0; vi.spyOn(Math, 'random').mockReturnValue(0.99); playFightSounds(events, state, { hz: [100, 200], def: [def[0], def[1]] }); return [...heard]; };
const hit = (move: string, o: Partial<Extract<SimEvent, { t: 'hit' }>> = {}): SimEvent => ({ t: 'hit', by: 0, move, x: 0, y: 1, fx: 'light', dmg: 30, heavy: false, level: 'mid', ...o });

describe('what a fight sounds like', () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  it('tells a punch from a kick, light from heavy, and a very hard one from all others', () => {
    expect(sounds(hit('lp1'))).toEqual(['hitLight']);
    expect(sounds(hit('lk'))).toEqual(['hitKick']);
    expect(sounds(hit('hp', { heavy: true, fx: 'heavy' }))).toEqual(['hitHeavy']);
    expect(sounds(hit('hk', { heavy: true, fx: 'heavy' }))).toEqual(['hitKickHeavy']);
    expect(sounds(hit('hp', { heavy: true, fx: 'heavy', dmg: 120 }))).toEqual(['hitHeavy', 'hitCrush']);
    expect(sounds(hit('lp1', { counter: true }))).toEqual(['hitLight', 'counter']);
  });
  it('throws down whoever was hit hard, and lets the others fall', () => {
    expect(sounds(hit('hp', { heavy: true, fx: 'heavy' }), { t: 'fall', who: 1 })).toContain('knockdown');
    expect(sounds({ t: 'fall', who: 1 })).toEqual(['fall']);
  });
  it('knows defence, and a kick into the air', () => {
    expect(sounds({ t: 'block', by: 0, move: 'lp1', x: 0, y: 1, fx: 'light' })).toEqual(['block']);
    expect(sounds({ t: 'block', by: 0, move: 'hp', x: 0, y: 1, fx: 'heavy' })).toEqual(['blockHeavy']);
    expect(sounds({ t: 'parry', who: 0 }, { t: 'dodge', who: 0 }, { t: 'whiff', who: 0, heavy: true, kick: true })).toEqual(['parry', 'dodge', 'whiffKick']);
  });
  it('gives every technique the sound of its owner', () => {
    for (const [i, id] of (['sp0', 'sp1', 'sp2'] as const).entries()) expect(sounds({ t: 'special', who: 1, id })).toContain(`${ROSTER[1].id}:cast${i}`);
    expect(sounds({ t: 'ultimate', who: 0, id: 'ult' })).toContain(`${ROSTER[0].id}:ult`);
    expect(sounds(hit('sp0', { fx: 'energy' }))).toEqual(['hitEnergy', `${ROSTER[0].id}:hit`]);
  });
  it('has a complete signature for every fighter, and none twice', () => {
    for (const c of ROSTER) expect(Object.keys(SIGNATURES[c.id] ?? {}).sort(), c.id).toEqual([...PARTS, 'pick'].sort());
    const all = Object.values(SIGNATURES).flatMap((s) => Object.values(s).map(String)); expect(new Set(all).size).toBe(all.length);
  });
});
