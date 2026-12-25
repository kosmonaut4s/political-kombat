/**
 * The rhythm in which a scene is drawn that nobody plays: the menu and the films. An even rhythm looks smooth, a changing one stutters, however many
 * pictures a second there are. So this class first finds out how often the screen shows a new picture at all, and then keeps to every one, every
 * second or every third of them. Thirty even pictures are all right, whether the game has decided for them or the device, which allows no more to save
 * its battery. Only what is uneven or really slow costs something: first pixels, then the pace, then figures, and the scene itself only at the very end.
 */
export interface Relief {
  /** lowest share of the full resolution that still looks good */
  readonly least: number;
  resize(scale: number): void;
  /** Leaves something out. False when there is nothing left that could go. */
  spare(): boolean;
  /** Even what is left is far too much for this device. */
  giveUp(): void;
}

/** Milliseconds between two pictures: closer than that they are of no use here, the least at the calm pace, and what is too slow whatever it is compared to. */
const CLOSEST = 12.7, CALM = 26.4, SLOW = 42, HOPELESS = 75;
/** Pictures after which a judgement is made, or milliseconds. How many of them may come late: in one judgement, in two running, and in the long run. */
const WINDOW = 60, PATIENCE = 2500, LATE = [0.12, 0.045, 0.02] as const;
/** Share of the time from which on it is the processor that is too slow, and not the number of pixels: in the middle of all pictures, and in the one that was late. */
const BUSY = 0.6, HEAVY = 0.8;
/** Resolution below which the calm pace is the better way out. */
const SHARP = 0.7;
/** Seconds without trouble after which more is tried again: twice, then no more. */
const AGAIN = [15, 60];

export class Pace {
  calm = false;
  /** share of the full resolution */
  scale = 1;
  /** how long the screen shows a picture, in milliseconds */
  screen = 1000 / 60;
  private measured = false;
  private raw: number[] = [];
  private work: number[] = [];
  private asked = 0;
  private drawn = 0;
  private late = 0;
  /** late by a hair: that is a chip with a few pixels too many, a long gap is something that has been loaded */
  private close = 0;
  /** late because the processor was not done with the last picture; how long it took for that one */
  private held = 0;
  private took = 0;
  private sum = 0;
  private n = 0;
  /** judgements in which too many were late, one after the other; the share of those late by a hair in the long run */
  private bad = 0;
  private drift = 0;
  /** seconds without trouble, and since the resolution was changed */
  private rested = 0;
  private since = 0;
  /** highest resolution that has not failed yet */
  private top = 1;
  private triedPace = 0;
  private triedTop = 0;
  /** what the screen seemed to show before a try with fewer pixels; 0 = none is running, -1 = has been tried */
  private before = 0;
  /** judgements that are left out, because something has just been changed */
  private wait = 1;

  /** Time between two pictures at the present pace, about a sixtieth of a second or a thirtieth. */
  get plan(): number { return this.screen * Math.ceil((this.calm ? CALM : CLOSEST) / this.screen); }

  /**
   * To be asked with every picture of the screen: milliseconds since the last one that was drawn, or 0 when this one is to be left out.
   * `rest`: nobody is watching closely, one picture in this many milliseconds is enough.
   */
  due(now: number, rest = 0): number {
    const gap = now - this.asked;
    this.asked = now;
    if (gap > 0 && gap < 250) {
      this.raw.push(gap);
      // The shortest of them are those nothing has held up. A screen does not become slower: if it seems so, the chip is behind.
      if (this.raw.length >= 30) { const short = Math.max(4, this.raw.sort((a, b) => a - b)[5]); this.screen = this.measured ? Math.min(this.screen, short) : short; this.measured = true; this.raw = []; }
    }
    const past = now - this.drawn, plan = Math.max(this.plan, rest);
    if (this.drawn && past < plan - Math.min(3, this.screen * 0.5)) return 0;
    if (this.drawn && past < 400 && !rest) { this.n++; this.sum += past; if (past > plan * 1.2) { this.late++; if (this.took > plan * HEAVY) this.held++; else if (past < plan * 2.2) this.close++; } }
    this.drawn = now;
    return past;
  }

  /** The picture is finished. `ms`: how long the processor has worked on it. */
  done(ms: number, r: Relief): void {
    this.work.push(this.took = ms);
    if (this.n < WINDOW && (this.sum < PATIENCE || this.n < 10)) { if (this.work.length > WINDOW) this.work.shift(); return; }
    const avg = this.sum / this.n, late = this.late / this.n, close = this.close / this.n, held = this.held * 2 > this.late, work = this.work.sort((a, b) => a - b)[this.work.length >> 1], { plan } = this, seconds = this.sum / 1000;
    this.clear();
    if (this.wait > 0) { this.wait--; return; }
    if (this.before > 0) {
      const wrong = this.screen < this.before * 0.8;
      this.before = -1;
      // with fewer pixels there are no more pictures either: it is the device that allows no more, and what was given up for nothing comes back
      if (!wrong) { this.set(r, 1); return; }
    }
    this.drift += (close - this.drift) * 0.2;
    const pixels = work < plan * BUSY && !held;
    if (late <= LATE[1] && avg < SLOW) {
      this.bad = 0;
      // a single late picture every now and then: a few pixels less, but nothing more for that
      if (this.drift > LATE[2] && pixels && this.scale > SHARP + 0.01) this.lower(r, 0.1); else this.well(work, seconds, r);
      return;
    }
    if (++this.bad < 2 && late < LATE[0] && avg < SLOW) return;
    this.bad = this.rested = 0;
    if (!this.calm && plan < CALM) {
      if (pixels && this.scale > SHARP + 0.01) { this.lower(r, avg > plan * 1.5 ? 0.2 : 0.1); return; }
      this.calm = true; this.top = 1; this.set(r, 1);
      return;
    }
    if (pixels && this.scale > r.least + 0.01) { this.lower(r, 0.2); return; }
    this.wait = 1;
    for (let i = avg > HOPELESS ? 3 : 1; i > 0; i--) if (!r.spare()) { if (avg > HOPELESS) r.giveUp(); return; }
  }

  /** Something big has been loaded or changed: what the last pictures took says nothing. */
  forgive(): void { this.wait = Math.max(this.wait, 1); this.clear(); }

  private clear() { this.n = this.sum = this.late = this.close = this.held = 0; this.work = []; }
  private set(r: Relief, scale: number) { this.wait = 1; this.since = this.drift = 0; if (scale !== this.scale) r.resize(this.scale = scale); }
  private lower(r: Relief, by: number) {
    // at the calm pace there is room to look for the lowest that is needed, at the quick one it is known
    this.top = Math.max(r.least, this.scale - 0.1);
    this.set(r, Math.max(this.calm ? r.least : SHARP, this.scale - by));
  }

  private well(work: number, seconds: number, r: Relief) {
    this.rested += seconds; this.since += seconds;
    // even, but only every second picture of an ordinary screen: would it be all of them with fewer pixels?
    if (!this.calm && !this.before && this.screen > 20 && this.scale > SHARP + 0.01 && work < 10) { this.before = this.screen; this.set(r, SHARP); return; }
    if (this.scale < this.top - 0.01) { if (this.since > 8) this.set(r, Math.min(this.top, this.scale + 0.1)); return; }
    if (this.top < 1) { if (this.triedTop < AGAIN.length && this.rested > AGAIN[this.triedTop] * 2) { this.triedTop++; this.rested = 0; this.top = 1; } return; }
    if (this.calm && this.triedPace < AGAIN.length && this.rested > AGAIN[this.triedPace] && work < this.screen * Math.ceil(CLOSEST / this.screen) * 0.45) { this.triedPace++; this.rested = 0; this.calm = false; this.set(r, 1); }
  }
}
