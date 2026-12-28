import { cloneState, hashState, step } from '@/game/combat/sim';
import type { MatchState, SimEnv } from '@/game/combat/types';
import { REDUNDANCY } from './protocol';

/** How far a side may run ahead of the last confirmed input of the other one. */
export const MAX_ROLLBACK = 10;
export const RING = 32;
/** The side that is ahead plays this much slower for every frame of its lead, and never more than `most` slower. */
const PACE = { free: 0.5, per: 0.03, most: 0.1 };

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
  /** the other side has been heard of: its match has been loaded, too */
  met = false;
  /** nobody is there any more, or nobody is needed: what is left is played without the other side */
  solo = false;
  /** frames this side is ahead of the other one, smoothed; below 0 when it is behind */
  lead = 0;
  /** statistics */
  rewinds = 0;
  /** masks of the newest simulated frame, for the input display */
  last: [number, number] = [0, 0];
  /** which of the two fighters is played on this machine */
  readonly side: 0 | 1;
  private env: SimEnv;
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
  private guess(f: number): number { return this.remote.get(f) ?? (this.solo ? 0 : this.remote.get(this.confirmed) ?? 0); }
  private run(f: number) {
    this.saved[f % RING] = cloneState(this.state);
    const theirs = this.guess(f), mine = this.local.get(f) ?? 0;
    this.used.set(f, theirs);
    this.last = this.side === 0 ? [mine, theirs] : [theirs, mine];
    step(this.state, this.last, this.env);
  }

  /** False while the other side is too far behind; the caller then skips a frame. */
  get ready(): boolean { return this.solo || this.frame - this.confirmed <= MAX_ROLLBACK; }

  /** Speed at which this side should play so that both see the same moment: 1, or a little less for the one that is ahead. */
  get pace(): number { return this.solo ? 1 : 1 - Math.min(PACE.most, Math.max(0, this.lead - PACE.free) * PACE.per); }

  /** The match before and after frame `f`, one of the last `RING`. What happened in it is in the events of the second. */
  before(f: number): MatchState { return f === this.frame ? this.state : this.saved[f % RING]!; }
  after(f: number): MatchState { return this.before(f + 1); }
  /** The match as far as nothing can change it any more. */
  get sure(): MatchState { return this.before(Math.min(this.confirmed + 1, this.frame)); }

  /** Simulates one frame with the current local input. */
  advance(input: number): boolean {
    if (!this.ready) return false;
    this.local.set(this.frame + this.delay, input);
    this.run(this.frame++);
    if (this.solo) this.confirmed = this.frame - 1;
    const old = this.frame - RING;
    this.local.delete(old); this.remote.delete(old); this.used.delete(old);
    return true;
  }

  /** The newest local inputs, ready to be sent. */
  packet(): { from: number; masks: number[] } {
    const last = this.frame + this.delay - 1, from = Math.max(0, last - REDUNDANCY + 1);
    return { from, masks: Array.from({ length: last - from + 1 }, (_, i) => this.local.get(from + i) ?? 0) };
  }

  /** Accepts inputs in any order and repairs the past where the prediction was wrong. `ack`: the last input of this side the other one knew when it sent them. */
  receive(from: number, masks: readonly number[], ack?: number) {
    // a straggler of the match before this one says nothing about this one
    const theirs = from + masks.length - this.delay;
    if (this.solo || Math.abs(theirs - this.frame) > RING * 2) return;
    this.met = true;
    // each side sees the other one later than it is; the difference of both views is the real lead
    if (ack !== undefined) this.lead += ((this.frame - theirs - (theirs - (ack - this.delay + 1))) / 2 - this.lead) * 0.1;
    for (const [i, m] of masks.entries()) { const f = from + i; if (f > this.confirmed && f < this.frame + RING && !this.remote.has(f)) this.remote.set(f, m); }
    let wrong = -1;
    while (this.remote.has(this.confirmed + 1)) {
      const f = ++this.confirmed;
      if (wrong < 0 && f < this.frame && this.used.get(f) !== this.remote.get(f)) wrong = f;
    }
    // Everything after the last confirmed input was predicted from an older one, so it is redone as well.
    if (wrong < 0) for (let f = this.confirmed + 1; f < this.frame; f++) if (this.used.get(f) !== this.guess(f)) { wrong = f; break; }
    if (wrong >= 0) {
      this.rewinds++;
      this.state = this.saved[wrong % RING]!;
      for (let f = wrong; f < this.frame; f++) this.run(f);
    }
    // nothing that is pressed after the end changes the match
    if (this.sure.phase === 'over') this.alone();
  }

  /** Goes on without the other side: it is gone, or the match is over and what it still does no longer matters. */
  alone() { this.solo = true; this.confirmed = Math.max(this.confirmed, this.frame - 1); }

  /** Checksum of a frame both sides have confirmed; different values mean the machines have drifted apart. */
  checksum(frame: number): number | null {
    if (this.solo || frame > this.confirmed + 1 || frame <= this.frame - RING || frame > this.frame) return null;
    return hashState(this.before(frame));
  }
}
