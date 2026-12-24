import { describe, expect, it } from 'vitest';
import { ACTIONS } from '@/game/input/actions';
import { TOUCH_IDS } from '@/game/input/touchLayout';
import { sanitizeProgress } from '@/store/progress';
import { defaultSettings, sanitizeSettings, useSettings } from '@/store/settings';

const JUNK: unknown[] = [null, undefined, 0, 'text', [], [1, 2], { graphics: 3, audio: [], controls: 'x', touch: null, game: 7 }, { controls: { keys: [null, 5], pad: { lp: 'x' } }, touch: { spots: 9, scale: 'big' } }];

describe('stored settings', () => {
  it.each(JUNK.map((j) => [JSON.stringify(j), j]))('%s becomes complete defaults', (_n, j) => { expect(sanitizeSettings(j)).toEqual(defaultSettings()); });
  it('keeps valid values and limits the others', () => {
    const s = sanitizeSettings({ graphics: { quality: 'HIGH', shake: 9 }, audio: { master: -2, music: 0.2 }, game: { rounds: 7, time: 45, difficulty: Number.NaN }, touch: { scale: 50, spots: { lp: { x: 200, y: 1e9 } } } });
    expect(s.graphics).toMatchObject({ quality: 'HIGH', shake: 1 });
    expect(s.audio).toMatchObject({ master: 0, music: 0.2 });
    expect(s.game).toMatchObject({ rounds: 2, time: 45, difficulty: defaultSettings().game.difficulty });
    expect(s.touch.scale).toBe(1.4);
    expect(s.touch.spots.lp).toEqual({ x: 200, y: 600 });
  });
  it('drops unknown fields', () => { expect(JSON.stringify(sanitizeSettings({ evil: 1, game: { cheat: true } }))).not.toMatch(/evil|cheat/); });
  it('survives a round trip', () => { const s = defaultSettings(); expect(sanitizeSettings(JSON.parse(JSON.stringify(s)))).toEqual(s); });
});

describe('key bindings', () => {
  it('every action has a key, no key is used twice', () => {
    const [a, b] = defaultSettings().controls.keys, used = [...ACTIONS.flatMap((x) => a[x]), ...ACTIONS.flatMap((x) => b[x])];
    for (const x of ACTIONS) { expect(a[x].length, x).toBeGreaterThan(0); if (x !== 'pause') expect(b[x].length, x).toBeGreaterThan(0); }
    expect(new Set(used).size).toBe(used.length);
  });
  it('a rebound key is taken away from its old action', () => {
    useSettings.getState().bindKey(0, 'special', 'KeyJ');
    const k = useSettings.getState().controls.keys[0];
    expect(k.special).toEqual(['KeyJ']);
    expect(k.lp).toEqual([]);
    useSettings.getState().reset('controls');
    expect(useSettings.getState().controls.keys[0].lp).toEqual(['KeyJ']);
  });
  it('has a place for every touch button', () => { expect(Object.keys(defaultSettings().touch.spots).sort()).toEqual([...TOUCH_IDS].sort()); });
});

describe('stored progress', () => {
  it.each(JUNK.map((j) => [JSON.stringify(j), j]))('%s becomes an empty record', (_n, j) => { expect(sanitizeProgress(j)).toEqual(sanitizeProgress(null)); });
  it('keeps valid values only', () => {
    expect(sanitizeProgress({ fights: 12.7, wins: -4, story: 3, arcade: { merkel: 2, hacker: 9, merz: 'x' }, survival: { best: 5, by: 'nobody' } })).toEqual({ fights: 12, wins: 0, finishers: 0, combo: 0, tournaments: 0, story: 3, arcade: { merkel: 2 }, survival: { best: 5, by: '' } });
  });
});
