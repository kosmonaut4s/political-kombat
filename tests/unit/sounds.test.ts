import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inventory } from '@/game/audio/inventory';
import { packOf, Stock } from '@/game/audio/Stock';
import table from '@/game/audio/stock.json';
import { effortPitch } from '@/game/audio/voice';
import { ROSTER } from '@/game/characters/roster';
import { compile } from '@/game/audio/Sequencer';
import { TRACKS } from '@/game/audio/tracks';
import { piecesOf, TRIALS } from '@/components/site/SiteSounds';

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
    const recipes = ['sfx', 'recipes/layers', 'recipes/interface', 'recipes/combat', 'recipes/effects', 'recipes/scene', 'recipes/signatures', 'instruments', 'ambience', 'city', 'speech', 'voice', 'synth', 'tracks', 'theory'].map((n) => readFileSync(file(`src/game/audio/${n}.ts`), 'utf8')).join('\n');
    expect(createHash('sha256').update(recipes).digest('hex').slice(0, 16)).toBe(table.recipes);
  });
  it('keeps silence between two sounds, so that none is heard in the next', () => {
    for (const [name, p] of packs) {
      let end = p.click;
      for (const [key, [from, length]] of Object.entries(p.sounds)) { expect(from - end, `${name}: ${key}`).toBeGreaterThan(0.05 * p.rate); expect(length, key).toBeGreaterThan(0.02 * p.rate); end = from + length; }
    }
  });
});

describe('sounds with a recording in them', () => {
  const real = packs.filter(([, p]) => (p as { real?: number }).real).flatMap(([, p]) => Object.keys(p.sounds));
  it('can all be compared with what they were, on the building site', () => {
    const shown = TRIALS.flatMap(([, sounds]) => Object.keys(sounds)).map((id) => piecesOf(id, pieces).map((p) => p.key));
    expect(shown.filter((keys) => !keys.length)).toEqual([]);
    expect(shown.flat().sort()).toEqual(real.sort());
  });
  it('have a source with a name and an author for every recording the recipes take', () => {
    const sources = JSON.parse(readFileSync(file('tools/recordings/sources.json'), 'utf8')) as Record<string, { title: string; by: string }>;
    const taken = ['combat', 'interface', 'city', 'vehicles', 'light'].flatMap((n) => [...readFileSync(file(`tools/recordings/${n}.py`), 'utf8').matchAll(/(?<![\w.])(?:[cz]\d{7,9}|\d{4,6})(?![\d.])/g)].map(([id]) => id)).filter((id) => id in sources || !(+id <= 12000 || ['22050', '32000', '44100'].includes(id))); // those are rates
    expect(taken.length).toBeGreaterThan(100);
    expect([...new Set(taken)].filter((id) => !(sources[id]?.title && sources[id].by))).toEqual([]);
    expect(Object.keys(sources).filter((id) => !taken.includes(id))).toEqual([]);
  });
});

describe('scores', () => {
  it.each(Object.entries(TRACKS))('%s: every note has a pitch, a length and a strength', (_, track) => {
    const { events, loopStart, loopEnd } = compile(track);
    expect(events.filter((e) => ![e.t, e.note, e.dur, e.vel].every(Number.isFinite) || e.dur <= 0 || e.vel <= 0 || e.vel > 1)).toEqual([]);
    expect(events.some((e) => e.t >= loopStart && e.t < loopEnd)).toBe(true);
    // a section that a part names but the track does not have would never be heard
    for (const p of track.parts) for (const name of Object.keys(p.play)) expect(track.form, p.inst).toContain(name);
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

describe('notes of the music', () => {
  afterEach(() => vi.unstubAllGlobals());
  const DELAY = 37;
  class Buffer {
    readonly data: Float32Array[]; readonly sampleRate: number; readonly length: number; readonly numberOfChannels: number;
    constructor({ length, numberOfChannels = 1, sampleRate }: { length: number; numberOfChannels?: number; sampleRate: number }) { this.length = length; this.numberOfChannels = numberOfChannels; this.sampleRate = sampleRate; this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length)); }
    get duration() { return this.length / this.sampleRate; }
    getChannelData(c: number) { return this.data[c]; }
    copyToChannel(from: Float32Array, c: number) { this.data[c].set(from); }
  }
  /** A decoder that hands out the same noise every time, 37 samples late. */
  const listen = () => {
    const read: string[] = [];
    vi.stubGlobal('document', { baseURI: 'http://localhost/' });
    vi.stubGlobal('AudioBuffer', Buffer);
    vi.stubGlobal('fetch', (url: string) => { const name = /(\w+)[^/]*\.mp3/.exec(url)![1]; read.push(name); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(name) }); });
    vi.stubGlobal('OfflineAudioContext', class { decodeAudioData(name: string) { return Promise.resolve(recording(name)); } });
    return read;
  };
  const recording = (name: string) => {
    const p = (table.packs as unknown as Record<string, { rate: number; channels: number; click: number; sounds: Record<string, number[]> }>)[name], length = Math.max(...Object.values(p.sounds).map(([from, n]) => from + n)) + 2000;
    const b = new Buffer({ length, numberOfChannels: p.channels, sampleRate: p.rate });
    b.data.forEach((d, c) => { for (let i = 0; i < length; i++) d[i] = 0.3 * Math.sin(i * 0.37 + c); d[p.click + DELAY] = 0.9; });
    return b;
  };
  const keysPack = packs.find(([name]) => name === 'music_keysfm')![1], keys = Object.keys(keysPack.sounds), size = (b: AudioBuffer) => b.length * b.numberOfChannels * 4;

  it('are played to the sample as they lie in the file, and the rest of it is given back', async () => {
    listen();
    const stock = new Stock(), whole = recording('music_keysfm');
    for (const key of [keys[0], keys[3]]) {
      const cut = (await stock.get(key))!, [from, length] = keysPack.sounds[key], at = Math.round(cut.from * cut.buffer.sampleRate);
      expect(cut.seconds).toBe(length / keysPack.rate);
      // what is mixed in at the two ends when it is played at another speed is there as well
      for (let c = 0; c < whole.numberOfChannels; c++) expect(cut.buffer.getChannelData(c).slice(at - 2, at + length + 2)).toEqual(whole.getChannelData(c).slice(from + DELAY - 2, from + DELAY + length + 2));
      expect(size(cut.buffer)).toBeLessThan(size(whole as unknown as AudioBuffer) / keys.length * 1.2);
    }
  });
  it('that follow later are kept when the file is read, so that it is read only once', async () => {
    const read = listen(), later = new Set(keys.slice(0, 5)), stock = new Stock((key) => later.has(key)), all = await Promise.all([stock.get(keys[0]), stock.get(keys[1])]);
    for (const key of later) expect(await stock.get(key)).not.toBeNull();
    expect(read).toEqual(['music_keysfm']);
    // one nobody thought of costs a second look into the file, and those that are there stay the same
    expect(await stock.get(keys[7])).not.toBeNull();
    expect(read).toHaveLength(2);
    expect(await stock.get(keys[0])).toBe(all[0]);
    stock.trim((key) => key === keys[1]);
    expect(await stock.get(keys[1])).toBe(all[1]);
    expect(read).toHaveLength(2);
    expect(await stock.get(keys[0])).not.toBe(all[0]);
    expect(read).toHaveLength(3);
  });
});
