import { describe, expect, it } from 'vitest';
import { Pace, type Relief } from '@/game/rendering/pace';

/** A device: how often its screen shows a picture, how long the processor needs for one, and how long the graphics chip at full resolution, all in milliseconds. */
interface Device { screen: number; cpu: number; gpu: number; /** what a figure costs of both */ each?: number; /** every so many pictures the processor needs that long instead */ spike?: [every: number, ms: number] }

function play(d: Device, seconds: number, figures = 8) {
  const pace = new Pace(), log = { gaps: [] as number[], scale: 1, figures, gaveUp: false }, r: Relief = {
    least: 0.6, resize(s) { log.scale = s; },
    spare() { if (log.figures <= 3) return false; log.figures--; return true; }, giveUp() { log.gaveUp = true; },
  };
  let tick = 0, through = 0, before = 0, last = 0, count = 0;
  for (let now = 0; now < seconds * 1000 && !log.gaveUp; now = tick * d.screen) {
    const share = 1 - (d.each ?? 0) * (figures - log.figures), gpu = d.gpu * share * (0.25 + 0.75 * log.scale ** 2);
    let busy = 0;
    if (pace.due(now)) {
      const cpu = (d.spike && ++count % d.spike[0] === 0 ? d.spike[1] : d.cpu) * share;
      if (last) log.gaps.push(now - last);
      last = now; pace.done(cpu, r); busy = cpu;
      // one picture may be waiting for the chip while it is still at the one before
      before = through; through = Math.max(through, now + cpu) + gpu;
    }
    const next = Math.max(now + busy, before); tick++;
    while (tick * d.screen < next - 0.01) tick++;
  }
  const end = log.gaps.slice(-120), mean = end.reduce((a, b) => a + b, 0) / end.length;
  return { ...log, pace, mean, uneven: end.filter((g) => Math.abs(g - mean) > d.screen * 0.5).length / end.length };
}

describe('pace of the menu and the films', () => {
  it('leaves everything as it is where the device keeps up', () => {
    for (const screen of [1000 / 60, 1000 / 75, 1000 / 90, 1000 / 120, 1000 / 144]) {
      const p = play({ screen, cpu: 4, gpu: 5 }, 60);
      expect(p.scale, `${screen}`).toBe(1); expect(p.figures).toBe(8); expect(p.gaveUp).toBe(false); expect(p.uneven).toBe(0);
      // no more pictures than are of any use, and never fewer than forty
      expect(p.mean).toBeGreaterThan(12.6); expect(p.mean).toBeLessThan(25);
    }
  });
  it('takes a device that shows thirty pictures to save its battery for what it is', () => {
    const p = play({ screen: 1000 / 30, cpu: 6, gpu: 8 }, 180);
    expect(p).toMatchObject({ scale: 1, figures: 8, gaveUp: false, uneven: 0 });
  });
  it('gives up a few pixels first when the graphics chip is a little too slow', () => {
    for (const gpu of [17.4, 18.5, 20]) {
      const p = play({ screen: 1000 / 60, cpu: 5, gpu }, 60);
      expect(p.pace.calm, `${gpu}`).toBe(false); expect(p.scale).toBeLessThan(1); expect(p.scale).toBeGreaterThanOrEqual(0.8); expect(p.figures).toBe(8); expect(p.mean).toBeCloseTo(1000 / 60, 1);
    }
  });
  it('draws fewer pictures, but evenly and sharp, when the chip is much too slow or the processor is', () => {
    for (const d of [{ screen: 1000 / 60, cpu: 6, gpu: 31 }, { screen: 1000 / 60, cpu: 19, gpu: 6 }, { screen: 1000 / 120, cpu: 20, gpu: 12 }, { screen: 1000 / 90, cpu: 22, gpu: 12 }]) {
      const p = play(d, 90);
      expect(p.mean, JSON.stringify(d)).toBeLessThan(34); expect(p.scale).toBe(1); expect(p.figures).toBe(8); expect(p.gaveUp).toBe(false); expect(p.uneven).toBe(0);
    }
  });
  it('does not blur the picture for a processor that is late now and then', () => {
    for (const [screen, cpu, ms] of [[1000 / 120, 9, 19], [1000 / 60, 9, 21], [1000 / 90, 10, 24]]) for (const every of [9, 14, 30, 45]) {
      const p = play({ screen, cpu, gpu: 4, spike: [every, ms] }, 120);
      expect(p, `${Math.round(1000 / screen)} Hz, every ${every}`).toMatchObject({ scale: 1, figures: 8, gaveUp: false }); expect(p.uneven).toBeLessThan(0.05);
    }
  });
  it('finds an even rhythm on every device that manages thirty pictures', () => {
    const wrong: string[] = [];
    for (const hz of [60, 90, 120]) for (let cpu = 3; cpu < 26; cpu += 2.3) for (let gpu = 3; gpu < 30; gpu += 1.7) {
      const p = play({ screen: 1000 / hz, cpu, gpu }, 60), least = Math.max(1000 / hz, cpu, gpu);
      // one picture in a hundred that is late by a hair is not seen
      if (p.uneven > 0.035 || p.gaveUp || p.figures < 8 || p.mean > Math.max(34, least * 1.4)) wrong.push(`${hz} Hz, ${cpu.toFixed(1)} + ${gpu.toFixed(1)} ms: every ${p.mean.toFixed(1)} ms, ${(p.uneven * 100).toFixed(0)} % uneven, resolution ${p.scale.toFixed(1)}, ${p.figures} figures`);
    }
    expect(wrong).toEqual([]);
  });
  it('sends figures away before it closes the scene, and keeps it while it still moves', () => {
    const p = play({ screen: 1000 / 60, cpu: 48, gpu: 10, each: 0.09 }, 120);
    expect(p.figures).toBeLessThan(8); expect(p.gaveUp).toBe(false);
    expect(play({ screen: 1000 / 60, cpu: 160, gpu: 20, each: 0.05 }, 120).gaveUp).toBe(true);
  });
  it('is not impressed by single hitches', () => {
    const pace = new Pace(), r: Relief = { least: 0.6, resize: () => { throw new Error('nothing to change'); }, spare: () => { throw new Error('nobody has to go'); }, giveUp: () => { throw new Error('no reason'); } };
    let now = 0; for (let i = 0; i < 6000; i++) { now += i % 45 === 0 ? 180 : 1000 / 60; if (pace.due(now)) pace.done(5, r); }
    expect(pace.calm).toBe(false);
  });
});
