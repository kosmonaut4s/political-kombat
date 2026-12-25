import { type Texture, Vector3 } from 'three';
import type { QualityProfile } from '@/game/rendering/quality';
import type { Fx } from '../Fx';
import type { Kit } from '../skills/kit';
import type { Anchors } from '../skills/look';
import type { WorldEffect, WorldMoveId } from './moves';
import { type Anchorage, type Lengths, Sequence } from './Sequence';
import { WorldKit } from './WorldKit';

/** One running effect of the lab and the places on the bodies it hangs on. */
export interface Staged {
  readonly s: Sequence;
  who: 0 | 1;
  /** it gathers at the head of a tool instead of at the fist */
  tip: boolean;
  /** place that takes over from hand and target: a projectile that is on its way */
  pin: Vector3 | null;
  /** metres above the head, instead of at the fist */
  over: number | null;
  /** size it was made for, before anybody turns a knob */
  size: number;
  readonly a: Anchorage;
}
/** What can be turned while the effects run (skill lab): size and shaking as shares of the usual ones, the others as they are. */
export interface Tuning extends Lengths { size: number; motion: number; shake: number }
/** Both fighters can prepare something while effects from before still fade away. */
const MOST = 7;

/** Runs the effects that came with the lab. Several can be seen at once; each keeps its own clock, all share one drawing kit. */
export class WorldStage {
  readonly kit: WorldKit;
  /** how much the picture is darkened, 0..1, and how far the camera is thrown (metres) */
  dim = 0;
  readonly jolt = { x: 0, y: 0 };
  /** 1, or less when the player asked for less movement */
  readonly motion: number;
  private knobs: Tuning | null = null;
  private all: Staged[] = Array.from({ length: MOST }, () => ({ s: new Sequence(), who: 0, tip: false, pin: null, over: null, size: 1, a: { hand: new Vector3(), off: new Vector3(), source: new Vector3(), target: new Vector3() } }));

  constructor(kit: Kit, fx: Fx, q: QualityProfile, motion: number) { this.kit = new WorldKit(kit, fx, q); this.motion = motion; }

  /** Starts an effect in the first free place, or in the one that has been running for the longest time. */
  take(who: 0 | 1, w: WorldEffect, size = w.size ?? 1): Staged {
    const h = this.all.find((x) => !x.s.busy) ?? this.all.reduce((a, b) => (b.s.t > a.s.t ? b : a));
    h.who = who; h.tip = !!w.tip; h.pin = null; h.over = w.over ?? null; h.size = size; h.s.begin(w.id, size, this.motion, w.style); this.turn(h); return h;
  }
  /** `null`: everything as in a fight. */
  tune(t: Tuning | null) { this.knobs = t; for (const h of this.all) this.turn(h); }
  private turn(h: Staged) { const t = this.knobs; h.s.lengths = t; h.s.size = h.size * (t?.size ?? 1); h.s.motion = t?.motion ?? this.motion; }
  /** Lets go of every contact that is still running. */
  release() { for (const h of this.all) h.s.release(); }
  /** The effect of a move that has met somebody. */
  met(id: WorldMoveId): Sequence | undefined { return this.all.find((h) => h.s.id === id && h.s.phase === 'contact')?.s; }
  update(dt: number, at: readonly [Anchors, Anchors]) {
    this.kit.begin(); this.dim = this.jolt.x = this.jolt.y = 0;
    for (const h of this.all) {
      if (!h.s.busy) continue;
      const me = at[h.who], foe = at[h.who ? 0 : 1], { a } = h;
      if (h.over !== null && !h.pin) a.hand.copy(me.head).y += h.over; else a.hand.copy(h.pin ?? (h.tip ? me.tip : me.hand));
      a.off.copy(me.off); a.source.copy(me.chest); a.target.copy(h.pin ?? foe.chest);
      h.s.paint(this.kit, a); this.dim = Math.max(this.dim, 1 - h.s.dim); h.s.jolt(this.jolt); h.s.advance(dt);
    }
    if (this.knobs) { this.jolt.x *= this.knobs.shake; this.jolt.y *= this.knobs.shake; }
    this.kit.finish();
  }
  get busy(): boolean { return this.all.some((h) => h.s.busy); }
  get textures(): Iterable<Texture> { return this.kit.textures; }
  clear() { for (const h of this.all) h.s.reset(); this.dim = this.jolt.x = this.jolt.y = 0; }
  dispose() { this.kit.dispose(); }
}
