import { Group } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFighterDef } from '@/game/characters/derive';
import { avatarConfig, DEFAULT_AVATAR } from '@/game/characters/storyAvatar';
import type { CharacterConfig } from '@/game/characters/types';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { PROFILES } from '@/game/rendering/quality';
import { Ground } from '@/world/core/Ground';
import { type Command, WorldInput } from '@/world/input/WorldInput';
import { Chunks } from '@/world/stream/Chunks';
import { WorldSession } from '@/world/WorldSession';

/** Somebody else goes on in the open world: only the last wish counts, and nobody is left behind in memory. */
const who = (hero?: string) => avatarConfig({ ...DEFAULT_AVATAR, hero });
interface Double { model: string; there(): void; fails(e: Error): void; dispose: ReturnType<typeof vi.fn>; group: Group }
let asked: Double[] = [], upload: ReturnType<typeof vi.fn>, world: Group;
const settle = () => new Promise<void>((r) => { setTimeout(r); });
/** A world in which the first figure is there already; every further one comes when the test says so. */
async function open(hero: CharacterConfig | Promise<CharacterConfig> = who('elfe')) {
  const o = { hero, start: { x: 3, z: 4, heading: 1 }, source: () => Promise.reject(new Error('unused')), view: () => ({ world, sight: { LOW: 200 }, dispose: () => undefined }), onFigure: vi.fn() } as unknown as Parameters<typeof WorldSession.open>[1];
  const s = WorldSession.open({ quality: PROFILES.LOW, upload } as unknown as GameRenderer, o);
  // whoever expects it to fail looks at it a moment later
  s.catch(() => undefined);
  await settle();
  return { s, o };
}
const ready = async () => { const { s, o } = await open(); asked[0].there(); return { s: await s, o, first: asked[0] }; };

beforeEach(() => {
  asked = []; world = new Group(); upload = vi.fn(() => Promise.resolve());
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  vi.spyOn(Chunks.prototype, 'first').mockResolvedValue(undefined); vi.spyOn(Ground.prototype, 'height').mockReturnValue(0);
  vi.spyOn(FighterView, 'load').mockImplementation((c) => new Promise((there, fails) => {
    const group = new Group(), dispose = vi.fn(() => { group.parent?.removeFromParent(); });
    const view = { group, dispose, def: buildFighterDef(c), model: { textures: [] }, addTo: (to: Group) => { to.add(group); } };
    asked.push({ model: c.model, group, dispose, fails, there: () => { there(view as unknown as FighterView); } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('another figure in the open world', () => {
  it('takes the place of the old one, which stays until the new one is there', async () => {
    const { s, first } = await ready(), at = { ...s.mover }, change = s.dress(who('drache'));
    await settle(); expect(asked[1].model).toBe('assets/heroes/drache.glb'); expect(first.dispose).not.toHaveBeenCalled(); expect(world.children).toHaveLength(1);
    asked[1].there(); expect(await change).toBe(true);
    expect(upload).toHaveBeenCalledTimes(1); expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(world.children).toEqual([asked[1].group.parent]); expect(asked[1].group.parent!.visible).toBe(true); expect({ ...s.mover }).toEqual(at);
  });
  it('is the last one that was chosen, in whatever order they come', async () => {
    const { s, first } = await ready(), one = s.dress(who('drache')), two = s.dress(who('baer'));
    await settle(); asked[2].there(); expect(await two).toBe(true); asked[1].there(); expect(await one).toBe(false);
    expect(first.dispose).toHaveBeenCalledTimes(1); expect(asked[1].dispose).toHaveBeenCalledTimes(1); expect(asked[2].dispose).not.toHaveBeenCalled();
    expect(world.children).toEqual([asked[2].group.parent]);
  });
  it.each([['leaves', (s: WorldSession) => { s.dispose(); }], ['closes the choice', (s: WorldSession) => { s.listen(true); }], ['opens the map', (s: WorldSession) => { s.hold(true); }]])('does not come any more when somebody %s meanwhile', async (_, act) => {
    const { s, first } = await ready(), change = s.dress(who('cyborg'));
    await settle(); act(s); const left = first.dispose.mock.calls.length; asked[1].there();
    expect(await change).toBe(false); expect(asked[1].dispose).toHaveBeenCalledTimes(1); expect(first.dispose).toHaveBeenCalledTimes(left);
  });
  it('leaves everything as it was when it cannot be loaded', async () => {
    const { s, first } = await ready(), change = s.dress(who('vampir'));
    await settle(); asked[1].fails(new Error('no network'));
    await expect(change).rejects.toThrow('no network'); expect(first.dispose).not.toHaveBeenCalled(); expect(world.children[0].visible).toBe(true);
  });
});

describe('a world that waits for the first answer', () => {
  it('gets everything else in the meantime', async () => {
    let answer!: (c: CharacterConfig) => void; const { s } = await open(new Promise((r) => { answer = r; }));
    expect(Chunks.prototype.first).toHaveBeenCalled(); expect(asked).toHaveLength(0);
    answer(who('viktoria')); await settle(); expect(asked[0].model).toBe('assets/heroes/viktoria.glb'); asked[0].there(); await expect(s).resolves.toBeInstanceOf(WorldSession);
  });
  it('is not opened when nobody answers', async () => {
    const { s } = await open(Promise.reject(new Error('left'))); await expect(s).rejects.toThrow('left'); expect(asked).toHaveLength(0);
  });
});

it('asks for the choice with C and with a button of a controller, but not somebody who flies', async () => {
  const page = new EventTarget(), pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 5, value: i === 5 ? 1 : 0 })) }, said: Command[] = [];
  let pads: unknown[] = []; vi.stubGlobal('navigator', { getGamepads: () => pads }); vi.stubGlobal('innerWidth', 1000); vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent'] as const) vi.stubGlobal(k, page[k].bind(page));
  const input = new WorldInput(new EventTarget() as unknown as HTMLElement); input.onCommand = (c) => { said.push(c); };
  page.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyC', key: 'c' })); pads = [pad]; input.poll(0.1); input.poll(0.1); input.dispose();
  expect(said).toEqual(['figure', 'figure']);
  const { s, o } = await ready(), order = (s as unknown as { command(c: Command): void }).command.bind(s);
  order('figure'); s.cheats.fly = true; order('figure'); expect(o.onFigure).toHaveBeenCalledTimes(1);
});
