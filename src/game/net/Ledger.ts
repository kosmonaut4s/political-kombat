import type { MatchState, Phase, SimEvent } from '@/game/combat/types';
import { RING, type Rollback } from './Rollback';

/** A frame nothing can change any more: what happened in it, and how the match stood afterwards. */
export interface Settled { state: MatchState; events: SimEvent[] }

/** So many frames an event may move when the past is corrected and still be the same one. */
const SHIFT = 12;

/**
 * What ends a round is only told once it is certain: nobody wants to read that they have lost and then go on fighting. The same goes for
 * the finisher of the other side: which of the three it is depends on the direction held in one frame, and its scene cannot be exchanged.
 */
function grave(e: SimEvent, before: Phase): boolean {
  if (e.t === 'phase') return e.phase === 'ko' || e.phase === 'finish' || e.phase === 'finisher' || (e.phase === 'over' && before === 'finish');
  return e.t === 'ko' || e.t === 'fury' || e.t === 'finisher';
}

/** Two events with the same name are the same one, even if place, damage or the number of a projectile have changed. */
function nameOf(e: SimEvent, s: MatchState): string {
  switch (e.t) {
    case 'hit': case 'block': return `${e.t}/${e.by}/${e.move}`;
    case 'spawn': { const p = s.proj.find((q) => q.id === e.id); return `spawn/${p?.owner}/${p?.move}`; }
    case 'expire': return 'expire';
    case 'phase': return `phase/${e.phase}/${e.round}`;
    case 'finisher': return `finisher/${e.by}`;
    case 'tech': return 'tech';
    case 'combo': return `combo/${e.who}/${e.name}`;
    case 'move': case 'special': case 'ultimate': return `${e.t}/${e.who}/${e.id}`;
    default: return `${e.t}/${e.who}`;
  }
}

/**
 * What picture, sound and display have been told about a match whose past can still change. When a late input of the other
 * side rewrites the last frames, blows appear in frames that have already been shown; without this they would never be seen
 * or heard, on one of the two machines only.
 */
export class Ledger {
  /** last frame that has become final */
  private settled = -1;
  private told = new Map<number, string[]>();
  /** told, but no longer true: the correction has moved or removed them */
  private lost: { f: number; name: string }[] = [];

  /** To be asked after every step: what nobody has been told yet, and the frames that have become final since the last time. */
  read(rb: Rollback): { news: SimEvent[]; sure: Settled[] } {
    const news: SimEvent[] = [], sure: Settled[] = [], open: { f: number; e: SimEvent; name: string }[] = [], end = Math.min(rb.confirmed, rb.frame - 1);
    this.lost = this.lost.filter((l) => l.f > rb.frame - RING);
    for (let f = this.settled + 1; f < rb.frame; f++) {
      const s = rb.after(f), gone = [...(this.told.get(f) ?? [])], still: string[] = [];
      // after the knock-out only the winner's buttons count: where they are pressed on this machine, the finisher is certain at once and need not wait for the line
      const own = s.finisher?.by === rb.side && rb.sure.phase === 'finish';
      for (const e of s.events) {
        if (f > end && !own && grave(e, rb.before(f).phase)) continue;
        const name = nameOf(e, s), i = gone.indexOf(name);
        if (i < 0) open.push({ f, e, name }); else { gone.splice(i, 1); still.push(name); }
      }
      for (const name of gone) this.lost.push({ f, name });
      this.told.set(f, still);
    }
    for (const { f, e, name } of open) {
      const i = this.lost.findIndex((l) => l.name === name && Math.abs(l.f - f) <= SHIFT);
      if (i < 0) news.push(e); else this.lost.splice(i, 1);
      this.told.get(f)!.push(name);
    }
    while (this.settled < end) { const state = rb.after(++this.settled); sure.push({ state, events: state.events }); this.told.delete(this.settled); }
    return { news, sure };
  }
}
