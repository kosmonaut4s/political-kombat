import { cloneState, hashState, step } from '@/game/combat/sim';
import type { MatchState, SimEnv } from '@/game/combat/types';
import { REDUNDANCY } from './protocol';

/** How far a side may run ahead of the last confirmed input of the other one. */
export const MAX_ROLLBACK = 10;
const RING = 32;

/**
 * Rollback core for a match between two machines. The local side never waits: the input of the other
 * side is predicted, and as soon as the real one turns out to be different, the match is rewound to
 * that frame and simulated again. Transport, matchmaking and server are not part of this.
 */
export class Rollback {
  state: MatchState;
  /** next frame to be simulated */
  frame = 0;
  /** last frame for which the input of the other side is known */
  confirmed = -1;
  /** statistics */
  rewinds = 0;
  /** masks of the newest simulated frame, for the input display */
  last: [number, number] = [0, 0];
  private env: SimEnv;
  private side: 0 | 1;
  private delay: number;
  private saved: (MatchState | null)[] = Array<MatchState | null>(RING).fill(null);
  private local = new Map<number, number>();
  private remote = new Map<number, number>();
  private used = new Map<number, number>();

  constructor(start: MatchState, env: SimEnv, side: 0 | 1, delay = 2) {
    this.state = cloneState(start); this.env = env; this.side = side; this.delay = delay;
    for (let i = 0; i < delay; i++) { this.local.set(i, 0); this.remote.set(i, 0); }
    this.confirmed = delay - 1;
  }

  /** Real input if known, otherwise the last known one: buttons are usually held for several frames. */
  private guess(f: number): number { return this.remote.get(f) ?? this.remote.get(this.confirmed) ?? 0; }
  private run(f: number) {
    this.saved[f % RING] = cloneState(this.state);
    const theirs = this.guess(f), mine = this.local.get(f) ?? 0;
    this.used.set(f, theirs);
    this.last = this.side === 0 ? [mine, theirs] : [theirs, mine];
    step(this.state, this.last, this.env);
  }

  /** False while the other side is too far behind; the caller then skips a frame. */
  get ready(): boolean { return this.frame - this.confirmed <= MAX_ROLLBACK; }

  /** Simulates one frame with the current local input. */
  advance(input: number): boolean {
    if (!this.ready) return false;
    this.local.set(this.frame + this.delay, input);
    this.run(this.frame++);
    const old = this.frame - RING;
    this.local.delete(old); this.remote.delete(old); this.used.delete(old);
    return true;
  }

  /** The newest local inputs, ready to be sent. */
  packet(): { from: number; masks: number[] } {
    const last = this.frame + this.delay - 1, from = Math.max(0, last - REDUNDANCY + 1);
    return { from, masks: Array.from({ length: last - from + 1 }, (_, i) => this.local.get(from + i) ?? 0) };
  }

  /** Accepts inputs in any order and repairs the past where the prediction was wrong. */
  receive(from: number, masks: readonly number[]) {
    for (const [i, m] of masks.entries()) { const f = from + i; if (f > this.confirmed && f < this.frame + RING && !this.remote.has(f)) this.remote.set(f, m); }
    let wrong = -1;
    while (this.remote.has(this.confirmed + 1)) {
      const f = ++this.confirmed;
      if (wrong < 0 && f < this.frame && this.used.get(f) !== this.remote.get(f)) wrong = f;
    }
    // Everything after the last confirmed input was predicted from an older one, so it is redone as well.
    if (wrong < 0) for (let f = this.confirmed + 1; f < this.frame; f++) if (this.used.get(f) !== this.guess(f)) { wrong = f; break; }
    if (wrong < 0) return;
    this.rewinds++;
    this.state = this.saved[wrong % RING]!;
    for (let f = wrong; f < this.frame; f++) this.run(f);
  }

  /** Checksum of a frame both sides have confirmed; different values mean the machines have drifted apart. */
  checksum(frame: number): number | null {
    if (frame > this.confirmed + 1 || frame <= this.frame - RING || frame > this.frame) return null;
    return hashState(frame === this.frame ? this.state : this.saved[frame % RING]!);
  }
}
