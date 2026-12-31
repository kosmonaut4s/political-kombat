import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { PROFILES } from '@/game/rendering/quality';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import { WorldInput } from '@/world/input/WorldInput';
import { WorldSession } from '@/world/WorldSession';

const page = new EventTarget(), area = Object.assign(new EventTarget(), { requestPointerLock: () => undefined });
let pads: unknown[] = [], input: WorldInput;
const send = (to: EventTarget, type: string, more: object = {}) => { const e = Object.assign(new Event(type, { cancelable: true }), more); to.dispatchEvent(e); return e; };
const key = (type: 'keydown' | 'keyup', code: string, more: object = {}) => send(page, type, { code, key: code, ...more });
const pad = (mapping: string, axes: number[], pressed: number[] = []) => ({ connected: true, mapping, axes, id: 'pad', index: 0, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });

beforeEach(() => {
  for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) vi.stubGlobal(k, page[k].bind(page));
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false, pointerLockElement: null })); vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('cancelAnimationFrame', () => undefined);
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  pads = []; input = new WorldInput(area as unknown as HTMLElement);
});
afterEach(() => { input.dispose(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('input in the open world', () => {
  it('lets go of a key whatever else is held, and of all of them when the page loses the focus', () => {
    key('keydown', 'KeyW'); expect(input.intent().ahead).toBe(1);
    key('keyup', 'KeyW', { ctrlKey: true }); expect(input.intent().ahead).toBe(0);
    key('keydown', 'KeyD'); key('keydown', 'ShiftLeft'); expect(input.intent()).toMatchObject({ right: 1, run: true });
    send(page, 'blur'); expect(input.intent()).toMatchObject({ right: 0, run: false });
    expect(key('keydown', 'KeyS', { ctrlKey: true }).defaultPrevented).toBe(false); expect(input.intent().ahead).toBe(0);
  });
  it('jumps once for every press', () => {
    key('keydown', 'Space'); key('keydown', 'Space', { repeat: true }); expect(input.intent().jump).toBe(true); expect(input.intent().jump).toBe(false);
  });
  it('rises and sinks for as long as a key, a button of a controller or a finger is down', () => {
    key('keydown', 'Space'); input.intent(); expect(input.intent()).toMatchObject({ up: 1, jump: false }); key('keyup', 'Space'); expect(input.intent().up).toBe(0);
    key('keydown', 'KeyC'); expect(input.intent().up).toBe(-1); key('keyup', 'KeyC');
    pads = [pad('standard', [0, 0, 0, 0], [1])]; input.poll(0.1); expect(input.intent().up).toBe(-1); pads = []; input.poll(0.1); expect(input.intent().up).toBe(0);
    // another finger that is lifted changes nothing
    input.climb(1, 7); send(page, 'pointerup', { pointerType: 'touch', pointerId: 8 }); expect(input.intent().up).toBe(1); send(page, 'pointerup', { pointerType: 'touch', pointerId: 7 }); expect(input.intent().up).toBe(0);
  });
  it('has no menu of the browser over the game', () => { expect(send(area, 'contextmenu').defaultPrevented).toBe(true); });
  it('looks around with the right stick, but not with the pedals of a device that nobody knows', () => {
    pads = [pad('standard', [0, -1, 0.9, 0])]; expect(input.poll(0.1).yaw).toBeLessThan(-0.1); expect(input.intent().ahead).toBeGreaterThan(0.9);
    pads = [pad('standard', [0, 0, 0, 0])]; expect(Math.abs(input.poll(0.1).yaw)).toBe(0);
    pads = [pad('', [0, -1, 0, -1, -1, 0])]; expect(Math.abs(input.poll(0.1).pitch)).toBe(0); expect(input.intent().ahead).toBeGreaterThan(0.9);
  });
  it('asks for the map with M and with the button of a controller, once for every press', () => {
    const asked = vi.fn(); input.onCommand = asked;
    key('keydown', 'KeyM'); key('keydown', 'KeyM', { repeat: true }); expect(asked.mock.calls).toEqual([['map']]);
    pads = [pad('standard', [0, 0, 0, 0], [8])]; input.poll(0.1); input.poll(0.1); expect(asked.mock.calls).toEqual([['map'], ['map']]);
    pads = [pad('standard', [0, 0, 0, 0], [4])]; input.poll(0.1); input.poll(0.1); expect(asked.mock.calls.slice(2)).toEqual([['cheats']]);
  });
  it('gives the mouse free while the city is seen from above, and catches it again afterwards', () => {
    const asked = vi.fn(), caught = vi.fn(), free = vi.fn(), page = document as unknown as { pointerLockElement: unknown; exitPointerLock(): void }; input.onCommand = asked; page.exitPointerLock = free; const { requestPointerLock } = area; area.requestPointerLock = caught;
    page.pointerLockElement = area; input.overlook(true); expect(free).toHaveBeenCalledTimes(1); page.pointerLockElement = null;
    send(area, 'pointerdown', { pointerType: 'mouse', button: 0 }); expect(caught).not.toHaveBeenCalled(); expect(asked).not.toHaveBeenCalled();
    pads = [pad('standard', [0, 0, 0, 0], [5])]; input.poll(0.1); expect(asked.mock.calls).toEqual([['plan']]); pads = []; input.poll(0.1);
    input.overlook(false); expect(caught).toHaveBeenCalledTimes(1);
    // something lies over the city when the camera comes down: the mouse is caught as soon as that is gone
    page.pointerLockElement = area; input.overlook(true); page.pointerLockElement = null; input.mute(true); input.overlook(false); expect(caught).toHaveBeenCalledTimes(1); input.mute(false); expect(caught).toHaveBeenCalledTimes(2);
    area.requestPointerLock = requestPointerLock;
  });
  it('leaves everything to the map that lies over the city, except for walking, getting in and the way out', () => {
    const asked = vi.fn(); input.onCommand = asked; key('keydown', 'ArrowUp'); input.overlook(true); expect(input.intent().ahead).toBe(0);
    key('keydown', 'ArrowUp'); expect(input.intent().ahead).toBe(0); key('keydown', 'KeyW'); expect(input.intent().ahead).toBe(1); key('keyup', 'KeyW');
    // A picks a place, X asks for the way, Y goes home, and the triggers zoom
    pads = [pad('standard', [0, -1, 0, 0], [0, 1, 2, 3, 6, 7])]; input.poll(0.1); expect(input.intent()).toMatchObject({ ahead: 1, up: 0, jump: false, run: false }); expect(asked.mock.calls).toEqual([]);
    pads = [pad('standard', [0, 0, 0, 0], [4, 8])]; input.poll(0.1); expect(asked.mock.calls).toEqual([['use'], ['map']]); pads = []; input.poll(0.1);
    input.overlook(false); key('keydown', 'ArrowUp'); expect(input.intent().ahead).toBe(1); key('keyup', 'ArrowUp');
  });
  it('leaves the space bar to a button in a panel that lies over the world', () => {
    const space = (type: string, panel: boolean) => { const e = Object.assign(new Event(type, { cancelable: true }), { code: 'Space', key: ' ' }); Object.defineProperty(e, 'target', { value: { closest: () => (panel ? {} : null) } }); page.dispatchEvent(e); return e.defaultPrevented; };
    // browsers press a button when the key is let go
    expect([space('keydown', true), space('keyup', true)]).toEqual([false, false]); expect(input.intent()).toMatchObject({ jump: false, up: 0 });
    expect(space('keydown', false)).toBe(true); expect(input.intent()).toMatchObject({ jump: true, up: 1 });
    // and one that was held before the panel got the focus is let go as well
    space('keyup', true); expect(input.intent().up).toBe(0);
  });
  it('steers nothing while the map is open, and starts afterwards with nothing held', () => {
    const asked = vi.fn(); input.onCommand = asked;
    key('keydown', 'KeyW'); key('keydown', 'Space'); send(area, 'pointerdown', { pointerType: 'mouse', button: 0, pointerId: 1 }); send(page, 'pointermove', { pointerType: 'mouse', pointerId: 1, movementX: 40, movementY: 9 });
    input.mute(true); expect(input.intent()).toEqual({ right: 0, ahead: 0, up: 0, jump: false, run: false });
    pads = [pad('standard', [0, -1, 1, 0], [1, 7])];
    expect(key('keydown', 'KeyD').defaultPrevented).toBe(false); key('keydown', 'Escape'); send(page, 'pointermove', { pointerType: 'mouse', pointerId: 1, movementX: 40, movementY: 9 });
    expect(input.poll(0.1)).toEqual({ yaw: 0, pitch: 0 }); expect(input.intent()).toEqual({ right: 0, ahead: 0, up: 0, jump: false, run: false });
    // the button that has closed the map is still held and must not leave the world as well
    pads = [pad('standard', [0, 0, 0, 0], [1])]; input.mute(false); expect(Math.abs(input.poll(0.1).yaw)).toBe(0); expect(asked).not.toHaveBeenCalled(); expect(input.intent().ahead).toBe(0);
    key('keydown', 'KeyW'); expect(input.intent().ahead).toBe(1);
  });
  it('gives the pointer of the mouse free with the wheel and catches it again', () => {
    const doc = document as unknown as { pointerLockElement: unknown; exitPointerLock(): void }; doc.exitPointerLock = () => { doc.pointerLockElement = null; };
    const wheel = () => send(area, 'pointerdown', { button: 1, pointerType: 'mouse' }), ask = vi.spyOn(area, 'requestPointerLock');
    doc.pointerLockElement = area; wheel(); expect([doc.pointerLockElement, input.freed]).toEqual([null, true]);
    wheel(); expect(ask).toHaveBeenCalledOnce(); expect(input.freed).toBe(false); expect(send(area, 'mousedown', { button: 1 }).defaultPrevented).toBe(true);
  });
  it('leaves the letters to a field somebody writes in', () => {
    const e = Object.assign(new Event('keydown', { cancelable: true }), { code: 'KeyW', key: 'w' }); Object.defineProperty(e, 'target', { value: { closest: () => ({}) } }); page.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false); expect(input.intent().ahead).toBe(0);
  });
  it('is gone when it is put away', () => { input.dispose(); expect(key('keydown', 'KeyW').defaultPrevented).toBe(false); expect(input.intent().ahead).toBe(0); });
});

describe('flying with the key for jumping', () => {
  const world = (more: object = {}) => {
    const s = Object.assign(Object.create(WorldSession.prototype), { cheats: { fly: false }, rail: { aboard: false }, view: {}, taps: 0, tapped: -Infinity, onFly: vi.fn((on: boolean) => { s.cheats.fly = on; }), ...more });
    let now = 1000; input.onTap = (at) => s.tap(at);
    return { s, press: (wait = 150) => { now += wait; const e = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Space', key: ' ' }); Object.defineProperty(e, 'timeStamp', { value: now }); page.dispatchEvent(e); key('keydown', 'Space', { repeat: true }); key('keyup', 'Space'); return s.cheats.fly as boolean; } };
  };
  it('begins with three quick presses and ends with two', () => {
    const { press } = world(); expect([press(), press(), press()]).toEqual([false, false, true]);
    expect([press(), press()]).toEqual([true, false]); expect([press(), press(), press()]).toEqual([false, false, true]);
    // rising again and again is no wish to fall
    expect([press(600), press(600), press(600)]).toEqual([true, true, true]);
  });
  it('is not begun by slow jumps, by anybody but an admin, nor in a seat or a fight', () => {
    const slow = world(); for (let i = 0; i < 5; i++) expect(slow.press(500)).toBe(false);
    for (const more of [{ onFly: null }, { seat: {} }, { rail: { aboard: true } }, { brawl: { active: true } }]) { const { press } = world(more); for (let i = 0; i < 4; i++) expect(press()).toBe(false); }
  });
  it('ends with two quick touches of the button for rising as well', () => {
    const { s } = world({ cheats: { fly: true } }); input.climb(1, 1); input.climb(1, 2); expect(s.onFly).toHaveBeenCalledWith(false);
  });
});

describe('a world that cannot be opened', () => {
  it('gives the figure back, whether it came before or after the failure', async () => {
    for (const [figure, chunk] of [[0, 20], [20, 0]]) {
      const dispose = vi.fn(), after = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
      vi.spyOn(FighterView, 'load').mockImplementation(async () => { await after(figure); return { dispose, def: buildFighterDef(getCharacter('merz')), addTo: () => undefined } as unknown as FighterView; });
      const o = { hero: getCharacter('merz'), start: { x: 0, z: 0, heading: 0 }, source: async () => { await after(chunk); throw new Error('no network'); }, view: () => ({ world: { add: () => undefined }, sight: { LOW: 200 }, dispose: () => undefined }) } as unknown as Parameters<typeof WorldSession.open>[1];
      await expect(WorldSession.open({ quality: PROFILES.LOW } as unknown as GameRenderer, o)).rejects.toThrow('no network');
      await after(40); expect(dispose).toHaveBeenCalledTimes(1);
    }
  });
});
