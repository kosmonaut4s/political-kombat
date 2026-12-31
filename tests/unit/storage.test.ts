import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { imprintLines, mailIn } from '@/app/imprint';
import { Btn } from '@/game/combat/types';
import { ACTIONS } from '@/game/input/actions';
import { InputManager } from '@/game/input/InputManager';
import { DEFAULT_TOUCH, TOUCH_IDS, TOUCH_SIZE } from '@/game/input/touchLayout';
import { toLocal, toUtc } from '@/services/localTime';
import { dropVisitorToken, eraseAll } from '@/services/storage';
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
    expect(s.touch.spots.lp).toEqual({ x: 200, y: 4000 });
  });
  it('takes the one slider for effects over to everything it was for, and a master at 0 as silence', () => {
    expect(sanitizeSettings({ audio: { master: 0.4, music: 0.1, sfx: 0.3, voice: 0.6 } }).audio).toMatchObject({ master: 0.4, music: 0.1, ui: 0.3, combat: 0.3, special: 0.3, ambience: 0.3, voice: 0.6, muted: false });
    expect(sanitizeSettings({ audio: { master: 0, sfx: 0.3 } }).audio).toMatchObject({ master: 0.85, muted: true, combat: 0.3 });
    expect(sanitizeSettings({ audio: { master: 0, muted: false, ui: 0.2, sfx: 0.9 } }).audio).toMatchObject({ master: 0, muted: false, ui: 0.2 });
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
  it('touch buttons that an older version stored on the other half of the screen belong to the corner there', () => {
    const wide = 844, spots = (f: (x: number) => object) => Object.fromEntries(TOUCH_IDS.map((id) => [id, { ...f(DEFAULT_TOUCH[id].x), y: DEFAULT_TOUCH[id].y }]));
    // the left hand has the buttons: all of them counted from the edge that is far away
    const old = sanitizeSettings({ touch: { scale: 1, spots: spots((x) => ({ x: wide - x })) } }, wide).touch.spots;
    for (const id of TOUCH_IDS) expect(old[id], id).toEqual({ ...DEFAULT_TOUCH[id], left: id !== 'pad' });
    // stored again they stay as they are, on whatever screen
    for (const w of [390, 667, 1366]) expect(sanitizeSettings({ touch: { spots: old } }, w).touch.spots).toEqual(old);
    // the usual places never move, however large the buttons are and however small the screen, nor does what was only shifted a little
    for (const w of [0, 480, 568, 844]) for (const scale of [0.7, 1, 1.4]) expect(sanitizeSettings({ touch: { scale, spots: spots((x) => ({ x })) } }, w).touch.spots).toEqual(DEFAULT_TOUCH);
    expect(sanitizeSettings({ touch: { spots: { block: { x: 260, y: 80 } } } }, wide).touch.spots.block).toEqual({ x: 260, y: 80 });
  });
  it('gives the new places to whoever has never moved a button, and leaves the others alone', () => {
    const before = { pad: [92, 96], lp: [154, 118], hp: [92, 142], lk: [130, 52], hk: [64, 74], block: [214, 78], special: [42, 206], ultimate: [174, 192], grab: [218, 144], dodge: [192, 24], up: [108, 206] };
    const spots = Object.fromEntries(Object.entries(before).map(([id, [x, y]]) => [id, { x, y }])), touch = (own: object, opacity = 0.62) => sanitizeSettings({ touch: { scale: 1, opacity, spots: { ...spots, ...own } } }, 844).touch;
    expect(touch({})).toMatchObject({ spots: DEFAULT_TOUCH, jump: false, opacity: 0.85 }); expect(touch({}, 0.4).opacity).toBe(0.4);
    const own = touch({ grab: { x: 230, y: 150 } });
    expect(own).toMatchObject({ jump: true, opacity: 0.62 }); expect(own.spots).toEqual({ ...spots, grab: { x: 230, y: 150 } });
    // and it stays so the next time
    expect(sanitizeSettings({ touch: own }, 844).touch).toEqual(own); expect(sanitizeSettings({ touch: touch({}) }, 844).touch).toEqual(touch({}));
  });
  it('lays no touch button on another one', () => {
    for (const a of TOUCH_IDS) for (const b of TOUCH_IDS) if (a < b && a !== 'pad' && b !== 'pad') expect(Math.hypot(DEFAULT_TOUCH[a].x - DEFAULT_TOUCH[b].x, DEFAULT_TOUCH[a].y - DEFAULT_TOUCH[b].y), `${a}, ${b}`).toBeGreaterThan((TOUCH_SIZE[a] + TOUCH_SIZE[b]) / 2);
  });
  it('has a place for every touch button', () => { expect(Object.keys(defaultSettings().touch.spots).sort()).toEqual([...TOUCH_IDS].sort()); });
});

describe('keys that share a button of the simulation', () => {
  let bus: EventTarget, m: InputManager;
  const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => bus.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code, repeat, ctrlKey: false, metaKey: false }));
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
  it('while a fight waits for the other side a controller can open the pause, once for every press, and no other press is lost', () => {
    const up = { pressed: false, value: 0 }, on = { pressed: true, value: 1 }, buttons = Array.from({ length: 17 }, () => up);
    vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, id: 'Test', axes: [0, 0], buttons }, null, null, null] });
    let paused = 0; m.onPause = () => { paused++; };
    const [start] = m.pad.pause, [strike] = m.pad.lp;
    for (let i = 0; i < 3; i++) m.wait();
    expect(paused).toBe(0);
    buttons[start] = on; for (let i = 0; i < 3; i++) m.wait(); expect(paused).toBe(1);
    buttons[start] = up; m.wait(); buttons[start] = on; m.wait(); expect(paused).toBe(2); expect(m.poll()).toEqual([0, 0]); expect(paused, 'the fight goes on with the button still down').toBe(2);
    // what is pressed during the wait belongs to the first picture afterwards
    buttons[start] = up; buttons[strike] = on; key('keydown', 'KeyL'); for (let i = 0; i < 3; i++) m.wait();
    expect(m.poll()[0]).toBe(Btn.LP | Btn.BLOCK);
    // even one that is over before the fight goes on
    key('keyup', 'KeyL'); buttons[strike] = up; m.poll(); buttons[strike] = on; m.wait(); buttons[strike] = up; m.wait();
    expect(m.poll()[0]).toBe(Btn.LP); expect(m.poll()[0]).toBe(0);
    m.listening = false; buttons[start] = on; m.wait(); expect(paused, 'the menu has it now').toBe(2);
  });
  it('the button that closes the menu does not strike as well, while a direction and the block that are held go on', () => {
    const up = { pressed: false, value: 0 }, on = { pressed: true, value: 1 }, buttons = Array.from({ length: 17 }, () => up), axes = [0, 0];
    vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, id: 'Test', axes, buttons }, null, null, null] });
    const [kick] = m.pad.hk, [strike] = m.pad.lp, [guard] = m.pad.block;
    m.listening = false; buttons[kick] = buttons[guard] = on; axes[0] = -1; m.listening = true;
    for (let i = 0; i < 3; i++) expect(m.poll()[0]).toBe(Btn.LEFT | Btn.BLOCK);
    // everything else counts at once, and the button itself as soon as it has been let go
    buttons[guard] = up; buttons[strike] = on; expect(m.poll()[0]).toBe(Btn.LEFT | Btn.LP); buttons[strike] = up;
    buttons[kick] = up; expect(m.poll()[0]).toBe(Btn.LEFT); buttons[kick] = on; expect(m.poll()[0]).toBe(Btn.LEFT | Btn.HK);
  });
  it('the key of the pause only counts when it goes down, not while it is held', () => {
    let paused = 0; m.onPause = () => { paused++; };
    // Escape has just closed the menu and is still down
    m.listening = false; m.listening = true; key('keydown', 'Escape', true); key('keydown', 'Escape', true); expect(paused).toBe(0);
    key('keyup', 'Escape'); key('keydown', 'Escape'); expect(paused).toBe(1);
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
  it('the token older versions have given every visitor goes by itself, and nothing else with it', () => {
    const local = box({ 'pk-visitor': 'x', 'pk-feedback-receipts': '[]', 'political-kombat/progress/1': '{}' }), session = box({ 'pk-visit': '1', 'pk-admin': 'x' });
    vi.stubGlobal('localStorage', local); vi.stubGlobal('sessionStorage', session);
    dropVisitorToken();
    expect([...local.m.keys()]).toEqual(['pk-feedback-receipts', 'political-kombat/progress/1']); expect([...session.m.keys()]).toEqual(['pk-admin']);
  });
  it('does no harm where storage is denied', () => {
    vi.stubGlobal('localStorage', undefined); vi.stubGlobal('sessionStorage', undefined);
    expect(eraseAll).not.toThrow(); expect(dropVisitorToken).not.toThrow();
  });
});

describe('the imprint that is handed in with the build', () => {
  it('is taken line by line, however it was typed, and without it the notice stays that it is missing', () => {
    expect(imprintLines('  Erika Mustermann\r\n\r\nMusterweg 1 | Hof\n12345 Musterstadt\nE-Mail: kontakt@example.org\n')).toEqual(['Erika Mustermann', 'Musterweg 1 | Hof', '12345 Musterstadt', 'E-Mail: kontakt@example.org']);
    for (const none of [undefined, '', ' \n ', 7]) expect(imprintLines(none)).toEqual([]);
  });
  it('finds the address to write to', () => {
    expect(mailIn('E-Mail: kontakt@example.org')).toBe('kontakt@example.org'); expect(mailIn('erika.m+spiel@mail.example.org.')).toBe('erika.m+spiel@mail.example.org');
    for (const none of ['Musterweg 1', 'c/o @home', '12345 Musterstadt']) expect(mailIn(none)).toBeUndefined();
  });
});

describe('the imprint of the public page', () => {
  it('has name, street, town and an address to write to, and goes to nobody else who builds this project', () => {
    const lines = imprintLines(new TextDecoder().decode(Uint8Array.from(atob(readFileSync('.github/impressum.b64', 'utf8').trim()), (c) => c.charCodeAt(0))));
    expect(lines).toHaveLength(4); expect(lines[0]).toMatch(/^\p{L}+ \p{L}+/u); expect(lines[1]).toMatch(/^\p{L}.* \d+/u); expect(lines[2]).toMatch(/^\d{5} \p{L}/u); expect(mailIn(lines[3])).toBe(lines[3]);
    const uses = readFileSync('.github/workflows/deploy.yml', 'utf8').split('\n').filter((l) => !l.trim().startsWith('#') && l.includes('impressum.b64'));
    expect(uses).toHaveLength(1); expect(uses[0]).toContain('[ "$GITHUB_REPOSITORY" = kosmonaut4s/political-kombat ]');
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
