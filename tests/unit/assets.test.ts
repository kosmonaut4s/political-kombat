import { readFileSync } from 'node:fs';
import type { Mesh, Texture } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CharacterModel } from '@/game/characters/CharacterModel';
import { getCharacter } from '@/game/characters/roster';
import { PROFILES } from '@/game/rendering/quality';

/** A picture that knows whether it has been let go of. */
class Picture { readonly width = 512; readonly height = 512; open = true; close() { this.open = false; } }
const open = (t: Texture) => (t.image as unknown as Picture).open;

/*
 * All figures share the pictures of their hands, and whoever is the last one to need them gives their memory back. One figure too few in that count,
 * and somebody else stands there with black hands.
 */
describe('shared pictures', () => {
  beforeAll(() => {
    vi.stubGlobal('document', { baseURI: 'http://localhost/' });
    vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(new URL(`../../public${new URL(url).pathname}`, import.meta.url))));
    vi.stubGlobal('createImageBitmap', async () => new Picture());
  });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('a figure that is sent away twice takes nothing from those who stay, and with the last one everything goes', async () => {
    const [guest, host] = await Promise.all(['habeck', 'merkel'].map((id) => CharacterModel.load(getCharacter(id), 0, PROFILES.LOW)));
    const hands = host.textures.filter((t) => guest.textures.includes(t)), own = guest.textures.filter((t) => !hands.includes(t));
    expect([hands.length, own.length]).toEqual([2, 2]);
    // that happens to whoever is fetched for the menu while the player is leaving it: the stage sends them away, and so does the one who has called them
    guest.dispose(); guest.dispose();
    expect(own.map(open), 'nobody needs their clothes any more').toEqual([false, false]);
    expect(hands.map(open), 'somebody else still needs the hands').toEqual([true, true]);
    host.dispose();
    expect(hands.map(open)).toEqual([false, false]);
  });

  it('no part of a figure has whole numbers for its bones: with them the picture stops when the figure is first seen', async () => {
    const m = await CharacterModel.load(getCharacter('scholz'), 0, PROFILES.HIGH), kinds = new Set<string>();
    m.root.traverse((o) => { const b = (o as Mesh).geometry?.attributes.skinIndex; if (b) kinds.add(b.array.constructor.name); });
    m.dispose(); expect([...kinds]).toEqual(['Float32Array']);
  });
});
