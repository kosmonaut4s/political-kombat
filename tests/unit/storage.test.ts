import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Btn } from '@/game/combat/types';
import { ACTIONS } from '@/game/input/actions';
import { InputManager } from '@/game/input/InputManager';
import { TOUCH_IDS } from '@/game/input/touchLayout';
import { toLocal, toUtc } from '@/services/localTime';
import { eraseAll } from '@/services/storage';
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
  it('settings from before the ultimates get its key, unless the player has given that key to something else', () => {
    const old = JSON.parse(JSON.stringify(defaultSettings().controls)) as { keys: Record<string, string[]>[]; pad: Record<string, number[]> };
    for (const m of [...old.keys, old.pad]) delete m.ultimate;
    const same = sanitizeSettings({ controls: old }).controls;
    expect(same).toEqual(defaultSettings().controls);
    old.keys[0].grab = ['KeyE']; old.pad.grab = [11];
    const own = sanitizeSettings({ controls: old }).controls;
    expect(own.keys[0].grab).toEqual(['KeyE']); expect(own.keys[0].ultimate, 'the key stays with what the player has chosen').toEqual([]);
    expect(own.pad.grab).toEqual([11]); expect(own.pad.ultimate).toEqual([]);
    expect(own.keys[1].ultimate).toEqual(['Numpad9']);
  });
  it('a key somebody has taken away from the ultimate stays away', () => {
    const c = defaultSettings().controls; c.keys[0].ultimate = [];
    expect(sanitizeSettings({ controls: JSON.parse(JSON.stringify(c)) }).controls.keys[0].ultimate).toEqual([]);
  });
  it('has a place for every touch button', () => { expect(Object.keys(defaultSettings().touch.spots).sort()).toEqual([...TOUCH_IDS].sort()); });
});

describe('keys that share a button of the simulation', () => {
  let bus: EventTarget, m: InputManager;
  const key = (type: 'keydown' | 'keyup', code: string) => bus.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, ctrlKey: false, metaKey: false }));
  beforeEach(() => {
    bus = new EventTarget();
    vi.stubGlobal('addEventListener', bus.addEventListener.bind(bus)); vi.stubGlobal('removeEventListener', bus.removeEventListener.bind(bus));
    vi.stubGlobal('HTMLInputElement', class {}); vi.stubGlobal('HTMLSelectElement', class {});
    m = new InputManager(); m.start(true);
  });
  afterEach(() => { m.end(); vi.unstubAllGlobals(); });
  const U = Btn.BLOCK | Btn.SPECIAL;

  it('one key presses block and special together, for one picture even if it is only tapped', () => {
    key('keydown', 'KeyE'); expect(m.poll()).toEqual([U, 0]);
    key('keyup', 'KeyE'); expect(m.poll()).toEqual([0, 0]);
    key('keydown', 'KeyE'); key('keyup', 'KeyE'); expect(m.poll()).toEqual([U, 0]); expect(m.poll()).toEqual([0, 0]);
  });
  it('whoever blocks goes on blocking after letting go of the ultimate, and the other way round', () => {
    key('keydown', 'KeyL'); expect(m.poll()[0]).toBe(Btn.BLOCK);
    key('keydown', 'KeyE'); expect(m.poll()[0]).toBe(U);
    key('keyup', 'KeyE'); expect(m.poll()[0]).toBe(Btn.BLOCK);
    key('keydown', 'KeyE'); key('keyup', 'KeyL'); expect(m.poll()[0], 'the ultimate is still held').toBe(U); expect(m.poll()[0]).toBe(U);
    key('keyup', 'KeyE'); expect(m.poll()[0]).toBe(0);
  });
  it('the second player has a key of their own, and touch works beside it', () => {
    key('keydown', 'Numpad9'); expect(m.poll()).toEqual([0, U]); key('keyup', 'Numpad9');
    m.setTouch(Btn.BLOCK); m.poll(); m.setTouch(U); expect(m.poll()[0]).toBe(U); m.setTouch(Btn.BLOCK); expect(m.poll()[0]).toBe(Btn.BLOCK); m.setTouch(0); expect(m.poll()[0]).toBe(0);
  });
  it('a menu over the fight gets no presses through', () => { m.listening = false; key('keydown', 'KeyE'); m.listening = true; expect(m.poll()).toEqual([0, 0]); });
});

describe('erasing everything', () => {
  afterEach(() => vi.unstubAllGlobals());
  const box = (first: Record<string, string>) => { const m = new Map(Object.entries(first)); return { m, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, removeItem: (k: string) => { m.delete(k); } }; };
  it('takes out every entry of the game and nothing of anybody else', () => {
    const local = box({ 'political-kombat/settings/1': '{}', other: '1', 'political-kombat/progress/1': '{}', 'political-kombat/story-avatar/1': '{}', 'political-kombat/online-name': 'Anna', 'pk-visitor': 'x', 'pk-feedback-receipts': '[]', 'pkw-app': '1' }), session = box({ 'pk-visit': '1', 'pk-admin': 'x', 'political-kombat/reloaded': '1' });
    vi.stubGlobal('localStorage', local); vi.stubGlobal('sessionStorage', session);
    eraseAll();
    expect([...local.m.keys()]).toEqual(['other', 'pkw-app']); expect(session.m.size).toBe(0);
  });
  it('does no harm where storage is denied', () => {
    vi.stubGlobal('localStorage', undefined); vi.stubGlobal('sessionStorage', undefined);
    expect(eraseAll).not.toThrow();
  });
});

describe('times of an announcement', () => {
  it('go out in UTC and come back as they were entered, in summer and in winter', () => {
    for (const entered of ['2026-12-28T10:00', '2026-07-01T00:30']) { expect(toUtc(entered)).toBe(new Date(entered).toISOString()); expect(toLocal(toUtc(entered))).toBe(entered); }
    expect(toUtc('')).toBe(''); expect(toLocal('')).toBe('');
  });
  it('without a zone are read the way the server has always read them', () => { expect(toUtc(toLocal('2026-12-28T10:00'))).toBe('2026-12-28T10:00:00.000Z'); });
});

describe('stored progress', () => {
  it.each(JUNK.map((j) => [JSON.stringify(j), j]))('%s becomes an empty record', (_n, j) => { expect(sanitizeProgress(j)).toEqual(sanitizeProgress(null)); });
  it('keeps valid values only', () => {
    expect(sanitizeProgress({ fights: 12.7, wins: -4, story: 3, arcade: { merkel: 2, hacker: 9, merz: 'x' }, survival: { best: 5, by: 'nobody' } })).toEqual({ fights: 12, wins: 0, finishers: 0, combo: 0, tournaments: 0, story: 3, arcade: { merkel: 2 }, survival: { best: 5, by: '' } });
  });
});
