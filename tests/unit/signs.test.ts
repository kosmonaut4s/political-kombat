import { Texture } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Disposer } from '@/game/arenas/kit';
import { ARENAS, loadArena } from '@/game/arenas';
import { THINGS, Workshop } from '@/game/cinematic/things';
import type { PropId } from '@/game/combat/types';
import { createProp, disposeProps } from '@/game/effects/props';
import { PROFILES } from '@/game/rendering/quality';
import { setLanguage } from '@/i18n';

/*
 * What is written on things in the 3D world is painted onto a canvas, so no screen shows whether a word has been forgotten. Here every thing that
 * carries writing is made in English, and the canvas remembers what was written on it.
 */
const wrote = vi.hoisted(() => ({ without: new Set<string>(), drawn: new Set<string>(), /** what has come out of the dictionary already and may go through it once more */ done: new Set<string>() }));
vi.mock('@/game/engine/assets', async (original) => ({ ...(await original<typeof import('@/game/engine/assets')>()), loadTexture: async () => new Texture(), releaseTexture: () => {} }));
vi.mock('@/game/arenas/kit', async (original) => ({ ...(await original<typeof import('@/game/arenas/kit')>()), bakeEnvironment: () => new Texture() }));
vi.mock('@/i18n', async (original) => {
  const m = await original<typeof import('@/i18n')>();
  return { ...m, tr: (text: string, values?: Record<string, string | number>) => { const out = m.tr(text, values); if (m.translate(text, 'en') !== text) wrote.done.add(out); else if (!wrote.done.has(text)) wrote.without.add(text); return out; } };
});

/** Words that are the same in English, names, and what stands on a real building. */
const SAME = new Set(['TV', 'PK', 'LIVE', 'ON AIR', 'RADIO', 'TALK', 'DEM DEUTSCHEN VOLKE', 'GOLD', 'ART. 1', '1', '2', '3', '+', '€', 'N', 'S', 'Reform']);
/** German at a glance: umlauts, or one of the small words that no line of it does without. */
const GERMAN = /[äöüÄÖÜß]|\b(der|die|das|und|nicht|bitte|kein|keine|von|zum|zur|mit|ohne|ist|sind|im|am)\b/i;

/** A canvas that paints nothing: every call does nothing, whatever is asked for is a number, a pattern or once more itself. */
function canvas() {
  const image = (w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h });
  const ink: object = new Proxy({} as Record<string | symbol, unknown>, {
    get: (own, k) => k in own ? own[k] : k === 'measureText' ? (s: string) => ({ width: s.length * 12, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 })
      : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => image(w, h) : k === 'createImageData' ? image
        : k === 'fillText' || k === 'strokeText' ? (s: string) => { if (s.length > 1) wrote.drawn.add(s); } : () => ({ addColorStop() {}, setTransform() {} }),
    set: (own, k, v) => { own[k] = v; return true; },
  });
  return { width: 1, height: 1, style: {}, getContext: () => ink, toDataURL: () => '' };
}

describe('writing in the 3D world, in English', () => {
  beforeAll(() => { vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas, baseURI: 'http://localhost/' }); setLanguage('en'); });
  afterAll(() => { setLanguage('de'); disposeProps(); vi.unstubAllGlobals(); });
  /** Nothing without a translation, and nothing German that has been written without asking for one. */
  const read = (what: string) => {
    const without = [...wrote.without].filter((t) => /[a-zäöü]{2}/i.test(t) && !SAME.has(t)), drawn = [...wrote.drawn].filter((t) => GERMAN.test(t) && !SAME.has(t));
    wrote.without.clear(); wrote.drawn.clear();
    expect(without, `${what}: no translation`).toEqual([]);
    expect(drawn, `${what}: still German`).toEqual([]);
  };
  it('things of the story scenes', async () => {
    const shop = await Workshop.open(PROFILES.LOW);
    for (const [id, make] of Object.entries(THINGS)) { make(shop).set?.(1); read(id); }
    shop.dispose();
  });
  it('things that are thrown in a fight', () => {
    for (const id of ['chart', 'passport', 'files', 'crate', 'brake', 'heatpump', 'mic', 'shield', 'speech', 'barrier', 'longtable', 'coin', 'salt', 'goldbar', 'puck', 'turbine'] as PropId[]) { createProp(id, '#ff4040'); read(id); }
  });
  it.each(ARENAS.map((a) => a.id))('arena %s', async (id) => {
    vi.spyOn(Disposer.prototype, 'env').mockResolvedValue(new Texture());
    await loadArena(id, { renderer: { capabilities: {}, getContext: () => ({}) } as never, q: PROFILES.LOW, reflection: null });
    read(id);
  });
});
