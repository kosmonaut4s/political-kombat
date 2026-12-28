import { describe, expect, it, vi } from 'vitest';
import type { SimEvent } from '@/game/combat/types';
import { STAMP_FRAME } from '@/game/net/protocol';
import { duel, fakeClock, hands, type Told } from './duel';

vi.mock('@/game/rendering/FightView', () => ({ FightView: class { static create() { return Promise.resolve(new this()); } meta = { ambience: '', music: '' }; finale = null; onEvents() { } render() { } dispose() { } } }));
vi.mock('@/game/audio/AudioManager', () => ({ audio: new Proxy({}, { get: () => () => { } }) }));
vi.mock('@/game/input/InputManager', () => ({ input: { poll: () => { hands.polls++; return hands.poll(); }, wait: () => { hands.pauses++; }, start() { }, end() { }, release() { }, rumble() { } } }));
vi.mock('@/game/core/SkillLab', () => ({ SkillLab: class { }, lend: () => 0, giveBack: () => { } }));

const clock = fakeClock();
const name = (e: SimEvent) => `${e.t}/${'by' in e ? e.by : 'who' in e ? e.who : 'phase' in e ? `${e.phase}${e.round}` : ''}`;
/** Everything that happened and that one side was never told, and what it was told although it never happened. */
function compare(truth: readonly Told[], told: readonly Told[], within = 15) {
  const free = [...told], missing: string[] = [];
  for (const t of truth) {
    let best = -1;
    for (const [k, o] of free.entries()) if (name(o.e) === name(t.e) && Math.abs(o.frame - t.frame) <= within && (best < 0 || Math.abs(o.frame - t.frame) < Math.abs(free[best].frame - t.frame))) best = k;
    if (best < 0) missing.push(`${name(t.e)} in Bild ${t.frame}`); else free.splice(best, 1);
  }
  return { missing, invented: free.filter((o) => o.frame > 1).map((o) => o.e) };
}

describe('two machines', () => {
  it.each([[20, 0, 0, 1], [40, 5, 0, 2], [40, 5, 3000, 3], [100, 20, 0, 4], [200, 20, 1500, 5]])('%i ms one way ± %i, the second one loads %i ms longer: both see and hear the same match', async (latency, jitter, late, seed) => {
    const pairs = [['merkel', 'trump'], ['scholz', 'putin'], ['soeder', 'zelensky'], ['weidel', 'gysi'], ['merz', 'lauterbach']] as const, { sides, truth, frames } = await duel(clock, { latency, jitter, late, seed, chars: [...pairs[seed - 1]] });
    expect(frames).toBeGreaterThan(1500);
    expect(truth.filter((t) => t.e.t === 'hit').length).toBeGreaterThan(20);
    for (const [i, s] of sides.entries()) {
      const { missing, invented } = compare(truth, s.told);
      expect(missing, `Seite ${i + 1}`).toEqual([]);
      // a wrong guess can show a blow that is then blocked, but nobody is counted out by mistake
      expect(invented.filter((e) => e.t === 'ko' || e.t === 'phase' || e.t === 'finisher' || e.t === 'fury'), `Seite ${i + 1}`).toEqual([]);
      expect(invented.length).toBeLessThan(truth.length * 0.12);
      // what counts is counted from the same frames on both sides
      expect(s.sure.filter((o) => o.frame <= frames - 20)).toEqual(truth.filter((o) => o.frame <= frames - 20));
      expect(s.desync + s.version).toBe(0);
      expect(s.stalls).toEqual([]);
      expect(s.over).toBe(true);
    }
    // whoever was faster has waited
    expect(Math.abs(sides[0].met - sides[1].met)).toBeLessThanOrEqual(latency + jitter + 120);
  }, 60_000);

  it('the one that is ahead plays a little slower until both see the same moment', async () => {
    let first = 0, worst = 0;
    await duel(clock, { latency: 100, jitter: 10, late: 2000, seed: 6, until: ([a, b], now) => {
      const ahead = Math.abs(a.session.state.frame - b.session.state.frame);
      if (now < 2600) first = Math.max(first, ahead); else if (now > 6000) worst = Math.max(worst, ahead);
      return now > 20_000;
    } });
    // whoever comes last finds the other one waiting and begins at once, the other one only hears of it a moment later
    expect(first).toBeGreaterThanOrEqual(5);
    expect(worst).toBeLessThanOrEqual(3);
  }, 30_000);

  it('a match that is decided is played to its end when the other one leaves', async () => {
    let decided = -1;
    const { sides } = await duel(clock, { latency: 40, seed: 2, chars: ['scholz', 'putin'], until: ([a, b], now) => {
      const s = a.session.state;
      if (decided < 0 && s.winner >= 0 && s.pf > 30) { decided = now; b.gone = true; expect(a.session.goOnAlone()).toBe(true); }
      return a.over;
    } });
    expect(decided).toBeGreaterThan(0);
    expect(sides[0].over).toBe(true);
    expect(sides[0].stalls).toEqual([]);
  }, 30_000);

  it('one that is open is not: it stops, says so after half a second, no button that was pressed meanwhile is lost, and a controller can still open the pause', async () => {
    let left = 0, polls = 0, noted = 0, pauses = 0;
    const { sides } = await duel(clock, { latency: 40, seed: 2, until: ([a, b], now) => {
      if (!left && a.session.state.phase === 'fight' && a.session.state.pf > 100) { left = now; b.gone = true; expect(a.session.goOnAlone()).toBe(false); }
      if (left && !polls && now > left + 400) { polls = hands.polls; pauses = hands.pauses; expect(a.stalls).toEqual([]); }
      if (a.stalls.length && !noted) noted = now;
      return left > 0 && now > left + 3000;
    } });
    expect(sides[0].stalls).toEqual([true]);
    expect(noted - left).toBeGreaterThan(450);
    expect(noted - left).toBeLessThan(900);
    expect(hands.polls).toBe(polls);
    expect(hands.pauses - pauses, 'once in every picture').toBeGreaterThan(140);
  }, 30_000);

  it('whoever waits for the other one to load can leave with a controller as well', async () => {
    hands.pauses = 0; let before = 0;
    await duel(clock, { latency: 20, late: 2000, seed: 1, until: ([a], now) => { if (a.met < 0) before = hands.pauses; return now > 2500; } });
    expect(before).toBeGreaterThan(100);
    expect(hands.pauses - before, 'not any more once both are there').toBeLessThan(10);
  }, 30_000);

  it('notices at once when the other side calculates with other values', async () => {
    const { sides } = await duel(clock, { latency: 20, seed: 1, until: ([a], now) => { if (now < 40) a.net.receiveCheck(STAMP_FRAME, 1); return now > 500; } });
    expect(sides[0].version).toBeGreaterThan(0);
    expect(sides[1].version).toBe(0);
    expect(sides[0].desync).toBe(0);
  });
});
