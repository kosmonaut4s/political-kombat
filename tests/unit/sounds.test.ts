import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inventory } from '@/game/audio/inventory';
import { packOf, Stock } from '@/game/audio/Stock';
import table from '@/game/audio/stock.json';
import { effortPitch } from '@/game/audio/voice';
import { ROSTER } from '@/game/characters/roster';

const pieces = inventory(ROSTER.map((c) => effortPitch(c.voice))), packs = Object.entries(table.packs as Record<string, { rate: number; click: number; sounds: Record<string, number[]> }>);
const file = (p: string) => new URL(`../../${p}`, import.meta.url);

describe('sounds that lie ready as files', () => {
  it('has every sound the game can ask for, in the file it belongs to, and no other', () => {
    expect(pieces.length).toBeGreaterThan(400);
    expect(pieces.filter((p) => packOf(p.key) !== p.pack).map((p) => p.key)).toEqual([]);
    expect(packs.reduce((n, [, p]) => n + Object.keys(p.sounds).length, 0)).toBe(pieces.length);
    expect(readdirSync(file('public/assets/audio')).sort()).toEqual(packs.map(([name]) => `${name}.mp3`).sort());
  });
  it('was rendered with the recipes of today (if not: npm run assets:sounds)', () => {
    const recipes = ['sfx', 'instruments', 'ambience', 'city', 'voice', 'synth', 'tracks', 'theory'].map((n) => readFileSync(file(`src/game/audio/${n}.ts`), 'utf8')).join('\n');
    expect(createHash('sha256').update(recipes).digest('hex').slice(0, 16)).toBe(table.recipes);
  });
  it('keeps silence between two sounds, so that none is heard in the next', () => {
    for (const [name, p] of packs) {
      let end = p.click;
      for (const [key, [from, length]] of Object.entries(p.sounds)) { expect(from - end, `${name}: ${key}`).toBeGreaterThan(0.05 * p.rate); expect(length, key).toBeGreaterThan(0.02 * p.rate); end = from + length; }
    }
  });
});

describe('sounds nobody waits for yet', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('come one file after another, and one that is needed now does not stand behind them', async () => {
    const asked: string[] = [], gone = new Map<string, () => void>(), [a, b, c, d, e] = packs.map(([name, p]) => ({ name, key: Object.keys(p.sounds)[0] })), stock = new Stock();
    vi.stubGlobal('document', { baseURI: 'http://localhost/' });
    vi.stubGlobal('fetch', (url: string) => new Promise((done) => { const name = /(\w+)[^/]*\.mp3/.exec(url)![1]; asked.push(name); gone.set(name, () => done({ ok: false, status: 404 })); }));
    const settled = () => new Promise((r) => setTimeout(r)), over = (x: { name: string }) => { gone.get(x.name)!(); return settled(); };
    for (const x of [a, b, c, d]) void stock.get(x.key, true);
    await settled();
    expect(asked).toEqual([a.name]);
    const now = stock.get(c.key);
    void stock.get(e.key);
    await settled();
    expect(asked).toHaveLength(3);
    expect(asked.slice(1).sort()).toEqual([c.name, e.name].sort());
    await over(a);
    expect(asked).toHaveLength(3);
    await over(c);
    expect(asked[3]).toBe(b.name);
    await over(b);
    expect(asked[4]).toBe(d.name);
    expect(await now).toBeNull();
    // a file that could not be fetched is asked for again
    void stock.get(a.key);
    expect(asked[5]).toBe(a.name);
  });
});
