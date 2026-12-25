import { Vector3 } from 'three';
import { BUND } from './bund';
import { CLASSICS } from './classics';
import { WORLD_MOVES, type WorldMove, type WorldMoveId, type WorldStyle } from './moves';
import { PLENUM } from './plenum';
import { clamp, type Dice, dice, ease, mix, type Moment, type Painter, type WorldKit } from './WorldKit';

const PAINTERS: Record<WorldMoveId, Painter> = { ...CLASSICS, ...BUND, ...PLENUM };
/** Where the small parts of a move fly; the numbers come from the lab. */
const SEEDS: Record<WorldMoveId, number> = {
  kanzlerblock: 33, gruenerWirbel: 72, schwarzfelsSchlag: 189, kanzlerKonter: 86, aktenlawine: 129, schuldenbremse: 150, ampelkrise: 198, zweitstimme: 224, torDerEinheit: 282, bundesadler: 401,
  misstrauensvotum: 257, bundestagsbeben: 609, sondervermoegen: 755, koalitionsbruch: 807, neuwahlen: 156, artikelEins: 1,
};

/** The places on the two bodies an effect hangs on. */
export interface Anchorage { hand: Vector3; off: Vector3; source: Vector3; target: Vector3 }
/** seconds in which an interrupted effect goes out */
const CUT = 0.16;
export type WorldPhase = 'idle' | 'start' | 'contact' | 'end';
/** Seconds of contact and fading away when somebody wants to look at them for longer or shorter than usual. */
export interface Lengths { contact: number; end: number }

/**
 * Clock of one effect with the phases of the lab: preparation, contact, fading away. The preparation goes by the frames of the attack, contact
 * and end run by themselves because a shock wave does not care what the fighters do next. Places on the bodies are read anew for every picture.
 */
export class Sequence implements Moment {
  id: WorldMoveId = 'kanzlerblock';
  move: WorldMove = WORLD_MOVES.kanzlerblock;
  phase: WorldPhase = 'idle';
  p = 0; t = 0; start = true; fade = 1; size = 1; motion = 1; gap = 2;
  dice: readonly Dice[] = [];
  style: WorldStyle | undefined;
  readonly hand = new Vector3(); readonly off = new Vector3(); readonly source = new Vector3(); readonly target = new Vector3();
  readonly aim = new Vector3(1, 0, 0); readonly at = new Vector3(); readonly mid = new Vector3();
  /** progress inside the phase */
  u = 0;
  /** other lengths than those of the move (skill lab) */
  lengths: Lengths | null = null;
  private endAt = 0;
  /** seconds the fading away takes */
  private out = 1;
  private met = false;
  private placed = false;

  begin(id: WorldMoveId, size = 1, motion = 1, style?: WorldStyle) {
    this.id = id; this.move = WORLD_MOVES[id]; this.phase = 'start'; this.u = this.t = this.endAt = 0; this.met = this.placed = false; this.size = size; this.motion = motion; this.style = style; this.dice = dice(SEEDS[id]);
  }
  /** How far the preparation has got, 0..1. */
  prepare(u: number) { if (this.phase === 'start') this.u = clamp(u); }
  /** The blow has met a body, a guard or a shield. Only the first contact counts. */
  contact(x: number, y: number, z: number): boolean {
    if (this.phase !== 'start') return false;
    this.at.set(x, y, z); this.phase = 'contact'; this.met = true; this.u = 0; return true;
  }
  /** The attack is over without having met anybody: what has gathered fades away. What has broken loose runs on. */
  end() { if (this.phase === 'start') this.leave(this.lasts('end')); }
  /** Lets go of a contact before it is over. */
  release() { if (this.phase === 'contact') this.leave(this.lasts('end')); }
  private lasts(p: 'contact' | 'end'): number { return this.lengths?.[p] ?? this.move[p]; }
  /** The attack was interrupted: the same, but at once. */
  cut() { if (this.phase === 'start' || (this.phase === 'end' && !this.met)) this.leave(CUT); }
  private leave(seconds: number) { if (this.phase !== 'end') { this.endAt = this.u; this.phase = 'end'; this.u = 0; } this.out = seconds; }
  reset() { this.phase = 'idle'; }
  get busy(): boolean { return this.phase !== 'idle'; }

  advance(dt: number) {
    if (!this.busy) return;
    this.t += dt; if (this.phase === 'start') return;
    this.u += dt / (this.phase === 'contact' ? this.lasts('contact') : this.out);
    if (this.u >= 1) { if (this.phase === 'contact') { this.u = 1; this.leave(this.lasts('end')); } else this.reset(); }
  }

  paint(k: WorldKit, a: Anchorage) {
    if (!this.busy) return;
    this.hand.copy(a.hand); this.off.copy(a.off); this.source.copy(a.source); this.target.copy(a.target);
    this.aim.subVectors(a.target, a.source).setY(0); if (this.aim.lengthSq() < 0.0001) this.aim.set(1, 0, 0); else this.aim.normalize();
    if (!this.placed || this.phase === 'start') {
      // while it is prepared the props follow slowly, afterwards they stay where they are
      const x = (a.source.x + a.target.x) / 2, w = this.placed ? 0.12 : 1; this.mid.set(mix(this.mid.x, x, w), 0, mix(this.mid.z, (a.source.z + a.target.z) / 2, w)); if (!this.placed) this.gap = Math.abs(a.target.x - a.source.x); this.placed = true;
    }
    this.start = !this.met; this.fade = this.phase === 'end' ? (1 - this.u) ** 1.46 : 1;
    this.p = this.phase === 'end' ? (this.met ? mix(this.endAt * 0.64, 1, this.u) : this.endAt) : this.met ? this.u * 0.64 : this.u;
    k.style = this.style; PAINTERS[this.id](k, this);
  }

  /** Brightness of the scene, 1 = as usual. Only the great moves darken it. */
  get dim(): number {
    if (!this.busy || !(this.move.ultimate || this.id === 'kanzlerKonter')) return 1;
    return this.phase === 'start' ? 1 - 0.51 * ease(this.u) : this.phase === 'contact' ? 0.49 + 0.43 * this.u : 0.92 + 0.08 * this.u;
  }
  /** How far the camera is thrown at the moment, in metres. */
  jolt(out: { x: number; y: number }) {
    if (this.phase !== 'contact') return;
    const j = (1 - this.u) ** 3 * this.motion * this.move.shake; out.x += Math.sin(this.u * 42) * j; out.y += Math.sin(this.u * 59) * j * 0.54;
  }
}
