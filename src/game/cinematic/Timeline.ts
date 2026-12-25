/** Something that happens at a moment, or that goes on for a while and is told how far it has got. */
export interface Cue {
  /** seconds from the beginning */
  at: number;
  /** seconds it lasts; without it `run` is called once */
  for?: number;
  /** `u` runs from 0 to 1 and always ends with exactly 1; `t` is the time since `at` */
  run: (u: number, t: number) => void;
  /** left out when the rest is skipped: sounds, blows and other things that mean nothing without the time around them */
  passing?: boolean;
}

/**
 * A scene written down as a list of moments. It can be stopped, and it can be skipped: then everything that has a lasting effect still
 * happens at once and in the right order, so that the stage looks the same afterwards however the scene has ended.
 */
export class Timeline {
  t = 0;
  paused = false;
  private open: Cue[];
  private live: Cue[] = [];
  private over = false;
  private length: number;
  private end?: () => void;

  constructor(cues: readonly Cue[], length: number, end?: () => void) {
    this.open = cues.map((c, i) => ({ c, i })).sort((a, b) => a.c.at - b.c.at || a.i - b.i).map((x) => x.c);
    this.length = length; this.end = end;
  }
  get done(): boolean { return this.over; }

  update(dt: number) {
    if (this.over || this.paused) return;
    this.t += dt;
    while (this.open.length && this.open[0].at <= this.t) { const c = this.open.shift()!; if (c.for) this.live.push(c); else c.run(1, 0); if (this.over) return; }
    for (const c of this.live) { const t = this.t - c.at; c.run(Math.min(1, t / c.for!), t); }
    this.live = this.live.filter((c) => this.t - c.at < c.for!);
    if (this.t >= this.length) this.finish();
  }
  skip() {
    if (this.over) return;
    for (const c of [...this.live, ...this.open]) if (!c.passing) c.run(1, c.for ?? 0);
    this.finish();
  }
  private finish() { if (this.over) return; this.over = true; this.live = []; this.open = []; this.end?.(); }
}

/** Slow at both ends. */
export const ease = (u: number): number => u * u * (3 - 2 * u);
