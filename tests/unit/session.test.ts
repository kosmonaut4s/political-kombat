import { expect, it, vi } from 'vitest';
import { FightSession } from '@/game/core/FightSession';
import { fakeClock } from './duel';

const steps: number[] = [];
vi.mock('@/game/rendering/FightView', () => ({ FightView: class { static create() { return Promise.resolve(new this()); } meta = { ambience: '', music: '' }; onEvents() { } render(_p: unknown, _c: unknown, _a: number, _df: number, dt: number) { steps.push(dt); } } }));
vi.mock('@/game/audio/AudioManager', () => ({ audio: new Proxy({}, { get: () => () => { } }) }));
const pad = vi.hoisted(() => ({ asked: 0 }));
vi.mock('@/game/input/InputManager', () => ({ input: { poll: () => [0, 0], wait() { pad.asked++; }, start() { }, end() { }, release() { }, rumble() { } } }));
vi.mock('@/game/core/SkillLab', () => ({ SkillLab: class { }, lend: () => 0, giveBack: () => { } }));

it('time never runs backwards when a picture was announced before the fight went on', async () => {
  const clock = fakeClock(), s = new FightSession({ tick() { }, aspect: 1.7, onResize: null } as never, { arena: 'bundestag', seed: 1, rules: { roundsToWin: 2, time: 99, finishers: true }, players: [{ id: 'merkel', outfit: 0, control: 'human', skill: 0 }, { id: 'merz', outfit: 0, control: 'dummy', skill: 0 }] });
  const picture = (at: number) => { clock.now = Math.max(clock.now, at); const f = clock.frame!; clock.frame = null; f(at); };
  await s.load({ feel: { shake: 1, punch: 1, distance: 1 }, reducedMotion: false });
  s.start();
  for (let i = 1; i <= 10; i++) picture(i * 17);
  s.setPaused(true); picture(200);
  expect(pad.asked, 'Start on a controller is still heard while the fight stands still').toBe(1);
  // the graphics chip is filled again, which takes nine seconds, and the next picture still carries the time from before
  const { frame } = s.state; clock.now = 9200; s.setPaused(false); picture(217);
  for (let i = 1; i <= 10; i++) picture(9200 + i * 17);
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  expect(s.state.frame - frame).toBeGreaterThanOrEqual(9);
});
