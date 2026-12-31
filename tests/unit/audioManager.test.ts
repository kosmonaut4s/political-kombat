import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '@/game/audio/AudioManager';
import { CHANNELS, ROUTE } from '@/game/audio/routing';
import { compile, TrackPlayer } from '@/game/audio/Sequencer';
import { SFX_IDS } from '@/game/audio/sfx';
import { TRACKS } from '@/game/audio/tracks';

/** A sound card that only counts. */
class Param { value = 0; at = 0; setValueAtTime(v: number) { this.value = v; } linearRampToValueAtTime(v: number) { this.value = v; } exponentialRampToValueAtTime(v: number) { this.value = v; } setTargetAtTime(v: number, t: number) { this.value = v; this.at = t; } setValueCurveAtTime() { } cancelScheduledValues() { } }
class Node { gain = new Param(); pan = new Param(); delayTime = new Param(); frequency = new Param(); Q = new Param(); threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param(); playbackRate = new Param(); detune = new Param(); to: Node[] = []; connect(n: Node) { this.to.push(n); return n; } disconnect() { this.to = []; } }
class Source extends Node { buffer: unknown; begin = Infinity; end = Infinity; onended: (() => void) | null = null; start(t = 0) { this.begin = t; } stop(t = 0) { this.end = t; } }
class Card {
  static last: Card; state = 'running'; currentTime = 10; sampleRate = 44100; destination = new Node(); made: Source[] = [];
  constructor() { Card.last = this; return new Proxy(this, { get: (o, k: string) => (k in o ? o[k as keyof Card] : k.startsWith('create') ? () => new Node() : undefined) }); }
  createBufferSource() { const s = new Source(); this.made.push(s); return s; }
  createBuffer() { return {}; }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
}
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); await new Promise((r) => setTimeout(r)); };
const sounds = () => Card.last.made.filter((s) => s.begin === 0 && s.buffer && (s.buffer as { duration?: number }).duration);

describe('the manager of all sounds', () => {
  let audio: AudioManager;
  beforeEach(async () => {
    vi.stubGlobal('AudioContext', Card); vi.stubGlobal('OfflineAudioContext', class { decodeAudioData() { return Promise.reject(new Error('no file')); } });
    vi.stubGlobal('document', { hidden: false, addEventListener() { }, baseURI: 'http://localhost/' }); vi.stubGlobal('addEventListener', () => undefined); vi.stubGlobal('setInterval', () => 0);
    audio = new AudioManager(); await audio.unlock();
    const cut = { buffer: { duration: 1, sampleRate: 44100 } as AudioBuffer, from: 0, seconds: 1 };
    // every sound is there at once
    (audio as unknown as { fetch: unknown }).fetch = (_k: string, _r: unknown, _m: unknown, take: (c: unknown) => void) => { take(cut); return Promise.resolve(); };
    (audio as unknown as { takes: Map<string, unknown> }).takes.clear();
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('knows a way and a rank for every effect', () => { expect(Object.keys(ROUTE).sort()).toEqual([...SFX_IDS].sort()); });
  it('lets a step go for a blow, and never the last blow for a step', async () => {
    const ids = SFX_IDS.filter((i) => ROUTE[i][1] === 2);
    for (const id of ids) { audio.play(id); Card.last.currentTime += 0.03; } await settle();
    const full = audio.report.voices; expect(full).toBe(18);
    audio.play('stepStone'); await settle(); expect(audio.report.voices).toBe(full); expect(sounds()).toHaveLength(ids.length);
    audio.play('ko'); await settle(); expect(audio.report.voices).toBe(full); expect(sounds()).toHaveLength(ids.length + 1);
  });
  it('plays at most four of the same at once, and gives every voice back', async () => {
    for (let i = 0; i < 9; i++) { audio.play('hitLight'); await settle(); Card.last.currentTime += 0.03; }
    expect(audio.report.voices).toBe(4); for (const s of sounds()) s.onended?.(); expect(audio.report.voices).toBe(0);
  });
  it('is content with half the voices when it has to save', async () => {
    audio.setVolumes({ lean: 'ON' }); for (const id of SFX_IDS.filter((i) => ROUTE[i][1] === 2)) { audio.play(id); Card.last.currentTime += 0.03; } await settle(); expect(audio.report.voices).toBe(9);
  });
  it('moves one slider and no other, and comes back from silence as it was', () => {
    const mixer = (audio as unknown as { mixer: { levels: Record<string, { gain: Param }[]>; master: { gain: Param } } }).mixer, all = () => Object.fromEntries(CHANNELS.map((c) => [c, mixer.levels[c][0].gain.value]));
    for (const c of CHANNELS) { const was = all(); audio.setVolumes({ [c]: 0.123 }); const now = all(); expect(now[c]).toBeCloseTo(0.123 ** 1.6); for (const o of CHANNELS) if (o !== c) expect(now[o]).toBe(was[o]); }
    const loud = mixer.master.gain.value, was = all(); audio.setVolumes({ muted: true }); expect(mixer.master.gain.value).toBe(0); expect(all()).toEqual(was); audio.setVolumes({ muted: false }); expect(mixer.master.gain.value).toBeCloseTo(0.85 ** 1.6); expect(loud).toBeGreaterThan(0);
  });
  it('goes on with the music of a screen that comes back, and does not touch it when the next screen has the same', async () => {
    audio.music('menu'); await settle(); expect(audio.report.music).toBe('menu'); const first = (audio as unknown as { player: unknown }).player;
    Card.last.currentTime += 21; audio.music('menu'); await settle(); expect((audio as unknown as { player: unknown }).player).toBe(first);
    const at = audio.report.bar; expect(at).toBeGreaterThan(15); audio.music('select'); await settle(); expect(audio.report.music).toBe('select');
    Card.last.currentTime += 5; audio.music('menu'); await settle(); expect(audio.report.bar).toBeGreaterThanOrEqual(at - 3); expect(audio.report.bar).toBeLessThan(at + 6);
  });
});

describe('a track', () => {
  it('begins in the middle on a bar line, and says where the next one is', () => {
    const ctx = new Card() as unknown as BaseAudioContext, score = compile(TRACKS.menu), bar = 240 / TRACKS.menu.bpm, p = new TrackPlayer(ctx, score, new Map(), new Node() as unknown as AudioNode, new Node() as unknown as AudioNode);
    p.start(10, bar * 5); expect(p.bar).toBeCloseTo(bar * 5); Card.last.currentTime = 10 + bar * 1.5; expect(p.bar).toBeCloseTo(bar * 6); expect(p.nextBar).toBeCloseTo(10 + bar * 2);
    // over the end of the loop and back
    Card.last.currentTime = 10 + score.loopEnd - bar * 5 + bar * 0.5; p.pump(Card.last.currentTime + 0.5); expect(p.bar).toBeCloseTo(score.loopStart); expect(p.nextBar - Card.last.currentTime).toBeLessThanOrEqual(bar);
  });
});
