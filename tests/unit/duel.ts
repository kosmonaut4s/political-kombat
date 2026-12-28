import { vi } from 'vitest';
import { AiController } from '@/game/ai/AiController';
import { createMatch, step } from '@/game/combat/sim';
import type { SimEvent } from '@/game/combat/types';
import { FightSession } from '@/game/core/FightSession';
import { createBufferedTransport, type NetTransport } from '@/game/net/transport';
import { Rng } from '@/utils/random';

/** Two machines and the line between them, all on one clock that only goes as fast as it is told. */
export interface Line {
  /** milliseconds one way, and how much that varies */
  latency: number; jitter?: number;
  /** pictures per second on both machines */
  hz?: [number, number];
  /** milliseconds the second one takes longer to load */
  late?: number;
  seed?: number; chars?: [string, string];
  /** ends the run early */
  until?(sides: [Side, Side], now: number): boolean;
}
export interface Told { frame: number; e: SimEvent }
export interface Side {
  session: FightSession; /** what picture and sound were told, with the frame it was at */ told: Told[]; /** what was final */ sure: Told[];
  met: number; stalls: boolean[]; desync: number; version: number; over: boolean; masks: Map<number, number>; net: NetTransport; gone: boolean;
}

interface Clock { now: number; frame: ((t: number) => void) | null }
/** Has to be called once per file: pictures and time come from the test. */
export function fakeClock(): Clock {
  const clock: Clock = { now: 0, frame: null };
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => { clock.frame = f; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { });
  vi.spyOn(performance, 'now').mockImplementation(() => clock.now);
  return clock;
}
/** What the buttons of the machine that is running say. */
export const hands: { poll: () => [number, number]; polls: number; /** how often they were asked while the fight stood still */ pauses: number } = { poll: () => [0, 0], polls: 0, pauses: 0 };

/** Lets both play until the match is over. The computer sits at both machines and only sees what its own one shows. */
export async function duel(clock: Clock, { latency, jitter = 0, hz = [60, 60], late = 0, seed = 1, chars = ['merkel', 'lindner'], until }: Line) {
  clock.now = 0;
  const r = new Rng(seed * 7919 + 13), wire: { at: number; to: 0 | 1; go(net: NetTransport): void }[] = [], last = [0, 0], next = [0, late], frames: (((t: number) => void) | null)[] = [null, null];
  const sides = ([0, 1] as const).map((i) => {
    const send = (go: (net: NetTransport) => void) => { const at = Math.max(clock.now + Math.max(1, latency + (r.next() * 2 - 1) * jitter), last[i]); last[i] = at; wire.push({ at, to: (1 - i) as 0 | 1, go }); };
    const masks = new Map<number, number>(), side = { told: [], sure: [], met: -1, stalls: [], desync: 0, version: 0, over: false, masks, gone: false } as unknown as Side;
    side.net = createBufferedTransport((from, m, ack) => { m.forEach((v, k) => masks.set(from + k, v)); send((n) => n.receiveInput(from, m, ack)); }, (f, h) => send((n) => n.receiveCheck(f, h)));
    side.session = new FightSession({ tick() { }, aspect: 1.7, onResize: null } as never, {
      arena: 'bundestag', seed, rules: { roundsToWin: 2, time: 99, finishers: true },
      players: [{ id: chars[0], outfit: 0, control: i === 0 ? 'human' : 'remote', skill: 0 }, { id: chars[1], outfit: 0, control: i === 1 ? 'human' : 'remote', skill: 0 }],
      online: { side: i, transport: side.net, onMeet: () => { side.met = clock.now; }, onStall: (s) => side.stalls.push(s), onDesync: () => { side.desync++; }, onVersion: () => { side.version++; } },
    });
    side.session.observer = {
      onFrame: (s, events, sure = []) => { for (const e of events) side.told.push({ frame: s.frame, e }); for (const q of sure) for (const e of q.events) side.sure.push({ frame: q.state.frame, e }); },
      onOver: () => { side.over = true; },
    };
    return side;
  }) as [Side, Side];
  const { env } = sides[0].session, ai = ([0, 1] as const).map((i) => new AiController(env.def[i], 0.8, seed * 31 + i)), begun = [false, false];
  const buttons = (i: 0 | 1): number => {
    const s = sides[i].session.state;
    if (s.phase === 'intro') return i === 0 && s.pf === 30 ? 16 : 0;
    // whoever has won waits a moment and then has the last word
    if (s.phase === 'finish' && s.winner === i) return s.pf > 60 && s.pf % 20 === 0 ? 1024 : s.pf % 20 > 10 ? 0 : ai[i].next(s, i, env) & 15;
    return ai[i].next(s, i, env);
  };
  while (clock.now < 400_000 && !(sides[0].over && sides[1].over) && !until?.(sides, clock.now)) {
    const i = (next[0] <= next[1] ? 0 : 1) as 0 | 1;
    let q = -1;
    for (const [k, m] of wire.entries()) if (m.at <= next[i] && (q < 0 || m.at < wire[q].at)) q = k;
    if (q >= 0) { const [m] = wire.splice(q, 1); clock.now = Math.max(clock.now, m.at); if (!sides[m.to].gone) m.go(sides[m.to].net); continue; }
    clock.now = next[i];
    next[i] += 1000 / hz[i] + (r.next() - 0.5) * 0.6;
    if (sides[i].gone) continue;
    hands.poll = () => [buttons(i), 0];
    clock.frame = frames[i];
    if (!begun[i]) { begun[i] = true; await sides[i].session.load({ feel: { shake: 1, punch: 1, distance: 1 }, reducedMotion: false }); sides[i].session.start(); }
    else { const f = clock.frame!; clock.frame = null; f(clock.now); }
    frames[i] = clock.frame;
  }
  // the match as it really was: the buttons both have sent, played once without any line
  const n = Math.min(...sides.map((s) => s.session.state.frame)), truth: Told[] = [], s = createMatch(env, 'intro');
  for (let f = 0; f < n; f++) { step(s, [sides[0].masks.get(f) ?? 0, sides[1].masks.get(f) ?? 0], env); for (const e of s.events) truth.push({ frame: s.frame, e }); }
  return { sides, truth, frames: n, winner: s.winner };
}
