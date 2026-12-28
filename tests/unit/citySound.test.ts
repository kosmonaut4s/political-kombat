import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Desk } from '@/game/audio/AudioManager';
import { CITY, CITY_IDS, type CityId, PASS } from '@/game/audio/city';
import { readCity } from '@/world/city/City';
import { MEMORIAL } from '@/world/city/format';
import { CITY_START, placesIn, WAR_MEMORIAL } from '@/world/city/places';
import { STALLS } from '@/world/city/stalls';
import { type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { type Body, Surroundings } from '@/world/sound/Surroundings';
import { CitySound, type CitySoundOptions } from '@/world/sound/CitySound';

const DIR = 'public/assets/world/', list = (JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }).chunks;
const ground = new Ground(), chunks: Chunk[] = [], here = new Surroundings(ground);
beforeAll(() => { for (const file of Object.values(list)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, placesIn); chunks.push(c); ground.add(c); here.add(c); } });
const ears = (x: number, z: number, people: readonly Body[] = []) => { here.listen(x, z, people); return here; };

describe('what there is to hear in Berlin', () => {
  it('is what is really near', () => {
    const stall = STALLS.find((s) => s.kind === 'wurst')!;
    expect(ears(stall.x + Math.sin(stall.turn) * 2, stall.z + Math.cos(stall.turn) * 2).stall.level).toBeGreaterThan(0.9);
    expect(ears(-660, 420).stall.level).toBe(0);
    expect(ears(120, 300).road.level).toBeGreaterThan(0.9);
    expect(ears(110, 290).station.level).toBe(1);
    expect(ears(-82, 301).roof).toBe(1); expect(ears(CITY_START.x, CITY_START.z).roof).toBe(0);
  });
  it('has no cars on Pariser Platz, where nobody may drive', () => { expect(ears(CITY_START.x, CITY_START.z).road.level).toBeLessThan(0.15); });
  it('finds water, signs and trees where the pieces of the city have them, and the side they are on', () => {
    const c = chunks.find((e) => e.cx === chunkOf(400) && e.cz === chunkOf(-470))!, { signs } = c.city!.a, x = signs[0] / 100 + c.cx * 250, z = signs[2] / 100 + c.cz * 250;
    const at = ears(x + 5, z), all = at.neon.level + at.screen.level; expect(all).toBeGreaterThan(0.3); expect(ears(-500, 420).neon.level).toBe(0);
    const wood = chunks.find((e) => e.cx === -2 && e.cz === 1)!, { trees } = wood.city!.a; expect(ears(trees[0] / 100 - 500, trees[2] / 100 + 250).leaves).toBeGreaterThan(0.9);
    let wet = 0; for (let k = -480; k < 480; k += 2) { const { level, dx, dz } = ears(-300, k).water; if (level > 0.3 && Math.hypot(dx, dz) > 4) { wet++; expect(ears(-300 + dx, k + dz).water.level).toBeGreaterThan(level); } } expect(wet).toBeGreaterThan(3);
  });
  it('gets louder with everybody who is near', () => {
    const some = (n: number, r: number) => ears(0, 330, Array.from({ length: n }, (_, i) => ({ x: Math.sin(i) * r, z: 330 + Math.cos(i) * r }))).crowd.level;
    expect(some(0, 5)).toBe(0); expect(some(2, 5)).toBeLessThan(some(8, 5)); expect(some(8, 20)).toBeLessThan(some(8, 5)); expect(some(200, 3)).toBe(1);
  });
  it('is only wind and rain within 60 metres of the memorial, and at the Soviet one', () => {
    for (let x = MEMORIAL.x0 - 60; x <= MEMORIAL.x1 + 60; x += 15) for (const z of [MEMORIAL.z0 - 40, MEMORIAL.z0, 560, MEMORIAL.z1, MEMORIAL.z1 + 40]) if (Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)) <= 60) expect(ears(x, z).calm, `${x},${z}`).toBe(1);
    expect(ears(WAR_MEMORIAL.x, WAR_MEMORIAL.z + 60).calm).toBe(1); expect(ears(CITY_START.x, CITY_START.z).calm).toBe(0); expect(ears(-198, 1040).calm).toBe(0);
  });
  it('forgets a piece that is gone', () => { const s = new Surroundings(ground), c = chunks[0]; s.add(c); expect(s.empty).toBe(false); s.remove(keyOf(c.cx, c.cz)); expect(s.empty).toBe(true); });
});

// ------------------------------------------------ a sound card made of numbers
class Param {
  value = 0; readonly calls: [what: string, value: number, at: number][] = [];
  setValueAtTime(v: number, t: number) { this.calls.push(['set', v, t]); } linearRampToValueAtTime(v: number, t: number) { this.calls.push(['ramp', v, t]); } setTargetAtTime(v: number, t: number) { this.calls.push(['target', v, t]); }
  cancelScheduledValues(t: number) { while (this.calls.length && this.calls[this.calls.length - 1][2] >= t) this.calls.pop(); }
}
class Node { to: Node | null = null; gain = new Param(); pan = new Param(); connect(n: Node) { this.to = n; return n; } disconnect() { this.to = null; } }
class Source extends Node {
  buffer: { id: number } | null = null; loop = false; loopStart = 0; loopEnd = 0; playbackRate = new Param(); onended: (() => void) | null = null; begin = Infinity; end = Infinity;
  start(t: number, _from: number, seconds?: number) { this.begin = t; if (seconds !== undefined && !this.loop) this.end = t + seconds; } stop(t = 0) { this.end = this.loop ? t : Math.min(t, this.end); }
  get id(): string { return CITY_IDS[this.buffer!.id] ?? 'other'; }
  /** what it was told last about how loud it should be */
  get level() { const g = (this.to as Node).gain; return g.calls.length ? g.calls[g.calls.length - 1][1] : g.value; }
}
class Pcm { id = -1; constructor(readonly o: { length: number; numberOfChannels: number; sampleRate: number }) {} get numberOfChannels() { return this.o.numberOfChannels; } get sampleRate() { return this.o.sampleRate; } get duration() { return this.o.length / this.o.sampleRate; } getChannelData() { return new Float32Array(this.o.length).fill(this.id); } copyToChannel(d: Float32Array) { this.id = d[0]; } }
function card() {
  const made: Source[] = [], asked: string[] = [], ctx = { currentTime: 0, createGain: () => new Node(), createStereoPanner: () => new Node(), createBufferSource: () => { const s = new Source(); s.gain = undefined as never; made.push(s); return s; } }, out = new Node();
  const pcm = (id: number, seconds: number) => { const b = new Pcm({ length: Math.round(seconds * 100), numberOfChannels: 1, sampleRate: 100 }); b.id = id; return { buffer: b as unknown as AudioBuffer, from: 0, seconds }; };
  const desk: Desk = { ctx: ctx as unknown as BaseAudioContext, out: out as unknown as AudioNode, city: (id) => { asked.push(id); return Promise.resolve(Array.from({ length: CITY[id].variants }, () => pcm(CITY_IDS.indexOf(id), CITY[id].seconds))); }, sfx: () => [pcm(99, 0.3)] };
  return { desk, made, asked, out, ctx, /** that much later, and whatever is over by then says so */ pass(s: number) { const was = ctx.currentTime; ctx.currentTime += s; for (const m of made) if (m.end > was && m.end <= ctx.currentTime) m.onended?.(); }, on: () => made.filter((m) => m.begin <= ctx.currentTime && m.end > ctx.currentTime) };
}
const open = (o: Partial<CitySoundOptions> = {}) => { const c = card(), s = new CitySound({ ground, desk: () => c.desk, ...o }); for (const p of chunks) s.add(p); return { c, s }; };
/** Somebody stands or walks there for so many seconds, twenty pictures in each of them. */
async function stay({ c, s }: ReturnType<typeof open>, seconds: number, at: (t: number) => readonly [number, number], each?: (t: number) => void) {
  for (let i = 0; i < seconds * 20; i++) { const [x, z] = at(i / 20); each?.(i / 20); s.update(0.05, x, z, 0); c.pass(0.05); if (i % 20 < 2) await Promise.resolve(); }
}
const names = (l: Source[]) => [...new Set(l.map((m) => m.id))].sort(), START = [CITY_START.x, CITY_START.z] as const;

describe('the sounds of the city', () => {
  beforeEach(() => { let n = 7; vi.spyOn(Math, 'random').mockImplementation(() => (n = (n * 16807) % 2147483647) / 2147483647); vi.stubGlobal('AudioBuffer', Pcm); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('wait for the first touch and then begin softly, each fetched once', async () => {
    let there = false; const c = card(), s = new CitySound({ ground, desk: () => (there ? c.desk : null) }), o = { c, s }; for (const p of chunks) s.add(p);
    await stay(o, 1, () => START); expect(c.made).toEqual([]); expect(c.asked).toEqual([]);
    there = true; await stay(o, 1.5, () => START); expect(names(c.on())).toEqual(expect.arrayContaining(['rain', 'traffic', 'wind']));
    const street = c.on()[0].to!.to!; expect(street.gain.value).toBe(0); expect(street.to).toBe(c.out);
    await stay(o, 60, () => START); expect(new Set(c.asked).size).toBe(c.asked.length);
  });
  it('do not begin outside of the city', async () => { const c = card(), s = new CitySound({ ground, desk: () => c.desk }); await stay({ c, s }, 2, () => START); expect(c.made).toEqual([]); });
  it('fade by themselves as soon as nobody calls any more, give their voices back and return', async () => {
    const o = open(); await stay(o, 3, () => START);
    const street = o.c.on().find((m) => m.id === 'rain')!.to!.to!, last = street.gain.calls.at(-1)!, now = o.c.ctx.currentTime;
    expect(last[0]).toBe('target'); expect(last[1]).toBe(0); expect(last[2] - now).toBeGreaterThan(0.2); expect(last[2] - now).toBeLessThanOrEqual(0.4);
    o.c.pass(8); expect(o.c.on()).toEqual([]);
    await stay(o, 1, () => START); expect(names(o.c.on())).toEqual(expect.arrayContaining(['rain', 'wind'])); expect(street.gain.calls.some(([, v, t]) => v === 1 && t > now)).toBe(true);
  });
  it('are only wind and rain at the memorial, whoever walks, drives or celebrates there', async () => {
    const people: Body[] = Array.from({ length: 30 }, (_, i) => ({ x: -60 + Math.sin(i) * 6, z: 560 + Math.cos(i) * 6 })), o = open({ people: () => { for (const p of people) p.x += 0.13; return people; } });
    await stay(o, 60, () => [-60, 560], (t) => { if (t % 2 < 0.05) o.s.burst(300, 60); }); expect(names(o.c.made)).toEqual(['rain', 'wind']);
    // whoever comes from the Gate leaves the city behind
    const w = open({ people: () => people }); await stay(w, 40, (t) => [-60, 320 + t * 6]); expect(names(w.c.made)).toContain('traffic'); expect(names(w.c.on().filter((m) => m.level > 0)).filter((n) => !['rain', 'wind', 'leaves'].includes(n))).toEqual([]);
    // and the same is there for whoever asks for it
    const h = open(); h.s.hush(true); await stay(h, 10, () => [120, 300]); h.s.burst(200, 50); expect(names(h.c.made)).toEqual(expect.arrayContaining(['rain', 'wind'])); expect(names(h.c.made)).not.toContain('traffic');
  });
  it('never need more than fourteen voices, and no thud is lost for a car', async () => {
    const people: Body[] = Array.from({ length: 60 }, (_, i) => ({ x: STALLS[0].x + Math.sin(i * 2.4) * (2 + i * 0.4), z: STALLS[0].z + 4 + Math.cos(i * 2.4) * (2 + i * 0.4) })), o = open({ people: () => { for (const p of people) p.x += Math.sin(p.z) * 0.13; return people; } }); let most = 0, next = 0, shells = 0;
    await stay(o, 90, () => [STALLS[0].x, STALLS[0].z + 3], (t) => { if (t >= next) { next += t > 60 && t < 63 ? 0.4 : 1.4; shells++; o.s.burst(420, 60); } most = Math.max(most, o.c.made.filter((m) => m.end > o.c.ctx.currentTime).length); });
    expect(most).toBeGreaterThan(9); expect(most).toBeLessThanOrEqual(14); const thuds = o.c.made.filter((m) => m.id === 'boom' && Math.abs(m.playbackRate.value - 0.8) > 0.01).length; expect(thuds).toBeGreaterThan(shells * 0.9);
  });
  it('let a thud come as late as it is far, but not later than 1.2 seconds, and once more from the houses', async () => {
    const o = open(); await stay(o, 2, () => START); const { ctx, made } = o.c, begin = (metres: number) => { const n = made.length, t = ctx.currentTime; o.s.burst(metres, 50); return made.slice(n).filter((m) => m.id === 'boom').map((m) => m.begin - t); };
    const near = begin(170), far = begin(3000); expect(near[0]).toBeCloseTo(0.5, 5); expect(near[1]).toBeGreaterThan(0.7); expect(far[0]).toBeCloseTo(1.2, 5);
    const loud = (metres: number, size: number) => { const n = made.length; o.s.burst(metres, size); return made[n].level; }; o.c.pass(6); await stay(o, 1, () => START);
    expect(loud(100, 60)).toBeGreaterThan(loud(400, 60)); expect(loud(100, 50)).toBeGreaterThan(loud(100, 8)); expect(loud(10, 90)).toBeLessThanOrEqual(1);
  });
  it('let a car be loudest in the moment in which it is beside the listener, once, and on the right side', async () => {
    let t = 0; const fleet = { count: 3, spot(c: number, out: [number, number]) { if (c === 2) return false; out[0] = c ? 125 : 120 + (t - 6) * 11; out[1] = c ? 300 : 305; return true; } }, o = open({ cars: () => fleet });
    await stay(o, 12, () => [120, 300], (now) => { t = now; });
    const cars = o.c.made.filter((m) => m.id === 'car'); expect(cars).toHaveLength(1);
    expect(cars[0].begin + PASS / cars[0].playbackRate.value).toBeGreaterThan(5.8); expect(cars[0].begin + PASS / cars[0].playbackRate.value).toBeLessThan(6.2);
    // it comes from the west; whoever looks south has that on the right
    const pan = (cars[0].to as Node).to!.pan.calls; expect(pan[0][1]).toBeGreaterThan(0.4); expect(pan.at(-1)![1]).toBeLessThan(-0.4);
  });
  it('let the nearest of the others be heard walking, as fast as they do', async () => {
    const p = { x: 0, z: 334 }, o = open({ people: () => [p] }); await stay(o, 10, () => [0, 330], (t) => { p.x = Math.sin(t / 3) * 4; });
    let way = 0; for (let t = 0; t < 10; t += 0.05) way += Math.abs(Math.sin((t + 0.05) / 3) - Math.sin(t / 3)) * 4;
    const steps = o.c.made.filter((m) => m.id === 'other').length; expect(steps).toBeGreaterThan(way / 0.74 - 5); expect(steps).toBeLessThan(way / 0.74 + 2);
    const still = open({ people: () => [{ x: 2, z: 330 }] }); await stay(still, 6, () => [0, 330]); expect(names(still.c.made)).not.toContain('other');
  });
  it('have an audience in a fight, also while the world stands still, until it is over', async () => {
    vi.useFakeTimers(); const o = open(); o.s.cheer(true); const { c } = o; let most = 0;
    for (let i = 0; i < 60; i++) { await vi.advanceTimersByTimeAsync(500); c.pass(0.5); most = Math.max(most, c.on().length); for (const m of c.made) if (m.id === 'other') expect(m.end - m.begin).toBeLessThan(1.41); }
    expect(names(c.on())).toContain('crowd'); expect(c.made.filter((m) => m.id === 'other').length).toBeGreaterThan(2); expect(most).toBeLessThan(5);
    o.s.cheer(false); const n = c.made.length; await vi.advanceTimersByTimeAsync(5000); c.pass(5); expect(c.on()).toEqual([]); expect(c.made).toHaveLength(n); expect(vi.getTimerCount()).toBe(0);
  });
  it('leave nothing behind', async () => {
    vi.useFakeTimers(); const o = open(); await stay(o, 3, () => START); o.s.cheer(true); o.s.burst(100, 50); const n = o.c.made.length; o.s.dispose(); o.c.pass(0.1);
    expect(o.c.on()).toEqual([]); expect(vi.getTimerCount()).toBe(0); o.s.cheer(true); o.s.burst(100, 50); await stay(o, 2, () => START); expect(o.c.made).toHaveLength(n);
  });
});

it('every sound of the city says how it is played', () => { for (const id of CITY_IDS as readonly CityId[]) { const c = CITY[id]; expect(c.loop ? c.variants : 1, id).toBe(1); expect(c.level, id).toBeLessThan(c.loop ? 0.05 : 0.95); expect(c.seconds, id).toBeLessThan(9); } });
