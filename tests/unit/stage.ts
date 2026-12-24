import { readFileSync } from 'node:fs';
import { Group, Vector3 } from 'three';
import { Body, identityTransform } from '@/game/animation/Body';
import { type Motion, setMotion } from '@/game/animation/motion';
import { getCharacter } from '@/game/characters/roster';
import { cloneState, createMatch, step } from '@/game/combat/sim';
import { Btn, type FighterState, type MatchState, type SimEnv, type SimEvent } from '@/game/combat/types';
import { type Figure, openFigure } from './figure';
import { Flesh, type Side } from './flesh';
import { envOf } from './helpers';

/** The recordings, read from disk. */
export function readMotion() {
  const file = (n: string) => readFileSync(new URL(`../../public/assets/motion/${n}`, import.meta.url)), raw = file('motion.bin');
  const index = JSON.parse(file('motion.json').toString()) as { scale: { length: number; angle: number }; clips: Record<string, Motion> };
  setMotion(index, new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2));
  return index;
}

/** A fighter without picture: the same movement code as in the game, driven by the same simulation. */
export class Puppet {
  readonly figure: Figure;
  readonly flesh: Flesh;
  readonly group = new Group();
  readonly turned = new Group();
  readonly id: string;
  body!: Body;
  constructor(id: string) {
    this.id = id;
    this.figure = openFigure(getCharacter(id));
    this.flesh = new Flesh(this.figure);
    this.turned.add(this.figure.root); this.group.add(this.turned);
  }
  enter(env: SimEnv, side: 0 | 1) { this.figure.rig.settle(); this.body = new Body(getCharacter(this.id), env.def[side], this.figure.rig, this.figure.height, side, this.group, this.turned); }
  joint(n: string, out = new Vector3()): Vector3 { return out.copy(this.figure.rig.joint(n)).applyMatrix4(this.turned.matrixWorld); }
}

export interface Shown { s: MatchState; prev: MatchState; events: SimEvent[]; time: number; frame: number }

/** Two puppets in a match that is played frame by frame. */
export class Stage {
  readonly env: SimEnv;
  s: MatchState;
  time = 0;
  frame = 0;
  readonly p: [Puppet, Puppet];
  constructor(a: Puppet, b: Puppet, gap: number, setup?: (s: MatchState) => void) {
    this.p = [a, b];
    this.env = envOf(a.id, b.id, { training: { infiniteEnergy: true, regen: true }, time: 0 } as Partial<SimEnv['rules']>);
    this.s = createMatch(this.env, 'fight');
    this.s.f[0].x = -gap / 2; this.s.f[1].x = gap / 2;
    setup?.(this.s);
    a.enter(this.env, 0); b.enter(this.env, 1);
  }
  tick(a: number, b: number): Shown {
    const prev = cloneState(this.s);
    step(this.s, [a, b], this.env);
    const events = this.s.events, s = this.s;
    for (const e of events) {
      if (e.t === 'hit') { this.p[e.by ? 0 : 1].body.struck(e, this.p[e.by].body); this.p[e.by].body.met(); }
      else if (e.t === 'parry') this.p[e.who].body.catches(this.p[e.who ? 0 : 1].body);
      else if (e.t === 'block') { this.p[e.by ? 0 : 1].body.blocked({ y: e.y, heavy: e.fx !== 'light' }); this.p[e.by].body.met(); }
    }
    this.time += 1 / 60; this.frame++;
    for (const i of [0, 1] as const) {
      const o = this.p[i ? 0 : 1].body;
      this.p[i].body.update({ prev: prev.f[i], cur: s.f[i], alpha: 1, df: s.freeze > 0 ? 0 : 1, dt: 1 / 60, time: this.time, freeze: s.freeze, target: { x: s.f[i ? 0 : 1].x, eye: o.eye + o.y }, foe: o, scene: null, transform: identityTransform() });
    }
    return { s, prev, events, time: this.time, frame: this.frame };
  }
}

/** Input that starts a move from neutral, facing right. */
const { LP, HP, LK, HK, DOWN, UP, RIGHT, LEFT, SPECIAL, GRAB, BLOCK, DODGE } = Btn;
export type Reel = [name: string, gap: number, mine: [mask: number, frames: number][], other?: [mask: number, frames: number][]];
const tap = (m: number, hold = 0, rest = 70): [number, number][] => [[m | hold, 3], [hold, 3], [0, rest]];
/** Everything a fighter can do, alone and against somebody. */
export const REELS: Reel[] = [
  ['idle', 3, [[0, 240]]],
  ['walk', 4.6, [[RIGHT, 50], [0, 26], [LEFT, 50], [0, 26], [RIGHT, 14], [LEFT, 14], [RIGHT, 14], [0, 30]]],
  ['run', 5.2, [[RIGHT, 2], [0, 3], [RIGHT, 46], [0, 40]]],
  ['crouch', 3, [[DOWN, 34], [0, 30]]],
  ['jump', 3.4, [[UP, 3], [0, 60], [UP | RIGHT, 6], [0, 62], [UP | LEFT, 6], [0, 60]]],
  ['dodge', 3.4, [[DODGE | RIGHT, 3], [0, 44], [DODGE | LEFT, 3], [0, 44]]],
  ['block', 3, [[BLOCK, 24], [0, 20], [BLOCK | DOWN, 24], [0, 26]]],
  ['string', 3, [[LP, 2], [0, 6], [LP, 2], [0, 8], [LP, 2], [0, 60]]],
  ['air', 3, [[UP, 3], [0, 9], [HP, 3], [0, 60], [UP, 3], [0, 9], [HK, 3], [0, 60]]],
  ...([['hp', HP], ['lk', LK], ['hk', HK], ['dlp', LP, DOWN], ['dhp', HP, DOWN], ['dlk', LK, DOWN], ['dhk', HK, DOWN], ['sp0', SPECIAL], ['sp1', SPECIAL, RIGHT], ['sp2', SPECIAL, DOWN], ['grab', GRAB], ['counter', LP, BLOCK]] as [string, number, number?][]).map(([n, m, h]): Reel => [n, 3.2, tap(m, h, 90)]),
  // against somebody
  ['hits string', 0.9, [[LP, 2], [0, 7], [LP, 2], [0, 9], [LP, 2], [0, 80]]],
  ...([['hp', HP], ['lk', LK], ['hk', HK], ['dhp', HP, DOWN], ['dlk', LK, DOWN], ['dhk', HK, DOWN], ['sp0', SPECIAL], ['sp1', SPECIAL, RIGHT], ['sp2', SPECIAL, DOWN], ['grab', GRAB]] as [string, number, number?][]).map(([n, m, h]): Reel => [`hits ${n}`, 0.9, tap(m, h, 190)]),
  ['hits block', 0.9, [[0, 10], ...tap(HP, 0, 44), ...tap(LP, 0, 30)], [[BLOCK, 120]]],
  ['hits block low', 0.9, [[0, 10], ...tap(HK, DOWN, 60)], [[BLOCK | DOWN, 90]]],
  ['parry', 0.9, [[0, 8], [HP, 3], [0, 150]], [[0, 12], [BLOCK, 2], [BLOCK | LP, 3], [0, 150]]],
  ['hits air', 1.1, [[0, 16], ...tap(HP, 0, 140)], [[0, 8], [UP, 3], [0, 150]]],
];

export type { FighterState, Side };
