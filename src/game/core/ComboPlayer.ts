import { STAGE_HALF } from '@/game/combat/constants';
import { isActionable } from '@/game/combat/stateMachine';
import { Btn, type FighterDef, type MatchState, type Token } from '@/game/combat/types';

const BUTTON: Record<Token, number> = {
  LP: Btn.LP, HP: Btn.HP, LK: Btn.LK, HK: Btn.HK, dLP: Btn.LP, dHP: Btn.HP, dLK: Btn.LK, dHK: Btn.HK, jP: Btn.HP, jK: Btn.HK,
  SP: Btn.SPECIAL, GR: Btn.GRAB, CT: Btn.LP, UL: Btn.SPECIAL,
};
/** Metres between the two at the first blow. Closer is not possible, and from farther away the last blow of some sequences falls short. */
const NEAR = 0.86;
/** The same for a grip that follows an answer: whoever has been struck is still being pushed back. */
const GRIP = 1.05;
/** The kick in the middle pushes so far that the blow after it only reaches somebody who has the edge of the stage behind them. */
const AT_THE_EDGE = ['LP,LK,LP,HP', 'HP,LK,HP'];
/** On the way down from a jump: the blow meets the head and the feet are back on the ground while the opponent still reels. */
const LOW = 1.1;
/** Frames without any progress after which it gives up: before the first blow (somebody lies on the ground, nobody strikes into the counter) and in the middle. */
const PATIENCE = 600, BROKEN = 80;

/**
 * Presses the buttons of a combo as a human player would: goes near, begins, and gives each further button as soon as the blow before it has landed.
 * It goes by what it sees in the fight, so slow motion and hit-stop do not disturb it. A combo that begins with a counter needs an opponent who strikes.
 */
export class ComboPlayer {
  private at = 0;
  private idle = 0;
  /** energy it needs to come to the end */
  private cost: number;

  constructor(def: FighterDef, private seq: readonly Token[]) {
    this.cost = seq.reduce((sum, x) => sum + (x === 'SP' ? def.moves.sp0.cost ?? 0 : x === 'UL' ? def.moves.ult?.cost ?? 0 : 0), 0);
  }

  /** Buttons for the next frame, null when the last blow is on its way or nothing comes of it any more. */
  next(s: MatchState, who: 0 | 1): number | null {
    if (s.phase === 'intro' || s.phase === 'announce') return 0;
    if (s.phase !== 'fight') return null;
    const f = s.f[who], o = s.f[who ? 0 : 1];
    // the caught blow starts the answer by itself, everything else is a move that has been asked for; what happened before the first call is not its own
    if (this.idle && s.events.some((e) => (this.seq[this.at] === 'CT' ? e.t === 'parry' : e.t === 'move') && 'who' in e && e.who === who)) { this.at++; this.idle = 0; }
    const token = this.seq[this.at];
    if (!token || (this.at === 0 && f.energy < this.cost) || ++this.idle > (this.at ? BROKEN : PATIENCE)) return null;

    // a button only counts when it is pressed anew
    const tap = (b: number) => (f.prevInput & b ? 0 : b), free = isActionable(f.state) && f.lag === 0;
    // towards the opponent, running after the second tap
    const way = o.x > f.x ? Btn.RIGHT : Btn.LEFT, go = f.dash ? way : tap(way), gap = Math.abs(o.x - f.x);
    if (token === 'CT' && free && o.state === 'ATTACKING' && o.contact === 0) return Btn.BLOCK | tap(Btn.LP);
    if (this.at === 0 && f.y <= 0) {
      if (!free || f.chainTimer > 0 || o.y > 0 || !(isActionable(o.state) || o.state === 'ATTACKING')) return 0;
      if (gap > NEAR || (AT_THE_EDGE.includes(this.seq.join()) && Math.abs(o.x) < STAGE_HALF - 0.05)) return go;
    }
    if (token === 'CT') return 0;
    if (token[0] === 'j') return f.y > 0 ? (f.vy < 0 && f.y < LOW ? tap(BUTTON[token]) : 0) : free ? tap(Btn.UP) : 0;
    if (this.at > 0 && token === 'GR') return !free ? 0 : gap > GRIP ? way : tap(BUTTON.GR);
    if (this.at > 0 && !free && !(f.contact > 0 && f.y <= 0)) return 0;
    return (token[0] === 'd' ? Btn.DOWN : token === 'UL' ? Btn.BLOCK : 0) | tap(BUTTON[token]);
  }
}
