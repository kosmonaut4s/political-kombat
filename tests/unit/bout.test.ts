import { describe, expect, it } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import { createFighter } from '@/game/combat/sim';
import { between, foeOf, rowOf, sceneOf, spotRow } from '@/world/online/Bout';
import { actMessage, readCity } from '@/world/online/cityNet';
import { wordsOf } from '@/world/view/Moods';

const def = buildFighterDef(getCharacter('scholz')), knows = (m: string) => !!def.moves[m];
describe('a fight of somebody else', () => {
  it('comes through the line as it was, and nothing else does', () => {
    const f = [createFighter(def, 0), createFighter(def, 1)], now = { at: spotRow({ x: 1, y: 0, z: 2, yaw: 0.5, tilt: 0 }), f: f.map(rowOf), m: ['lp1', ''], s: [null, sceneOf({ clip: 'cheer', frame: 3 })], foe: 'scholz' };
    expect(readCity(JSON.stringify({ t: 'bout', from: 2, ...now }))).toEqual({ t: 'bout', from: 2, now });
    expect(readCity('{"t":"bout","from":2,"at":null}')).toEqual({ t: 'bout', from: 2, now: null });
    for (const bad of [{ f: [[], []] }, { m: ['<', ''] }, { s: [1, null] }, { at: [1] }]) expect(readCity(JSON.stringify({ t: 'bout', from: 2, ...now, ...bad }))).toBeNull();
    const act = { play: { clip: 'jab', frame: 4, attack: { s: 5, a: 3, r: 9, T: 17 } }, runs: true };
    expect(readCity(JSON.stringify({ ...actMessage(act), from: 2 }))).toEqual({ t: 'act', from: 2, act }); expect(readCity(JSON.stringify({ ...actMessage(null), from: 2 }))).toEqual({ t: 'act', from: 2, act: null });
    // the longest one still fits into a message
    expect(JSON.stringify({ t: 'bout', ...now, f: [Array(16).fill(-1234.567), Array(16).fill(-1234.567)], foe: JSON.stringify({ a: 'x'.repeat(380) }), who: 9 }).length).toBeLessThan(1024);
  });
  it('a blow goes on evenly between two messages, and an unknown one is left out', () => {
    const f = createFighter(def, 0), a = rowOf({ ...f, state: 'ATTACKING', move: 'lp1', sf: 2, mf: 2, x: 0 }), b = rowOf({ ...f, state: 'ATTACKING', move: 'lp1', sf: 6, mf: 6, x: 1 });
    expect(between({ ...f }, a, b, 'lp1', 'lp1', 0.5, 4, knows)).toMatchObject({ state: 'ATTACKING', move: 'lp1', mf: 4, x: 0.5, hp: f.maxHp });
    // the next one is another blow: this one runs on until then
    expect(between({ ...f }, b, rowOf({ ...f, sf: 1 }), 'lp1', '', 0.5, 4, knows).mf).toBe(8);
    expect(between({ ...f }, a, null, 'nonsense', '', 0, 4, knows)).toMatchObject({ state: 'IDLE', move: null });
  });
  it('knows the opponent, whoever it is', () => {
    expect(foeOf('scholz')?.id).toBe('scholz'); expect(foeOf('__proto__')).toBeNull(); expect(foeOf('{"hero":"viktoria"}')).toBeTruthy(); expect(foeOf('{broken')).toBeTruthy();
  });
});
it('the reactions to a place: the most frequent first, none that nobody gave', () => {
  expect(wordsOf({ place: 'p:0:0', x: 0, z: 0, faces: [['👍', 2], ['👎', 0], ['🔥', 1200]] })).toBe('🔥 1k  👍 2');
});
