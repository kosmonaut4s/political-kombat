import { Vector3 } from 'three';
import type { Rng } from '@/utils/random';
import type { Performer } from './Performer';

interface Mind { settle: number; fidget: number; glance: number; last: string; met: boolean }

/**
 * Keeps figures alive who have nothing to do: every now and then somebody shifts into another way of standing, straightens a tie or
 * looks at somebody else. Never do two of them the same thing at the same time, and only a few move their arms at once.
 */
export class IdleController {
  private minds = new Map<Performer, Mind>();
  private rng: Rng;
  /** where the eyes of the audience are: some look at them now and then */
  readonly audience = new Vector3(0, 1.5, 6);
  /** the moment something was last shown, so that a gesture does not come back at once */
  private shown = new Map<string, number>();
  /** 1 as usual, 0 nobody fidgets */
  zest = 1;

  constructor(rng: Rng) { this.rng = rng; }

  private mind(p: Performer, t: number): Mind {
    let m = this.minds.get(p);
    if (!m) { const r = this.rng; this.minds.set(p, m = { settle: t + r.range(4, 16), fidget: t + r.range(1.5, 11), glance: t + r.range(0, 2.5), last: '', met: false }); }
    return m;
  }
  forget(p: Performer) { this.minds.delete(p); }

  /** The clip nobody else shows at the moment and that was not seen for a while; undefined when there is none. Everybody just stands in a way of their own. */
  private pick(list: readonly string[], all: readonly Performer[], me: Performer, t: number, rest: number): string | undefined {
    const free = list.filter((c) => c !== me.rest && (c === 'stand' || !all.some((q) => q !== me && (q.playing ?? q.rest) === c)) && t - (this.shown.get(c) ?? -99) > rest);
    return free.length ? this.rng.pick(free) : undefined;
  }

  /** `calm` ones are part of something else and only look about. */
  update(all: readonly Performer[], t: number, calm: ReadonlySet<Performer>) {
    const r = this.rng, busy = all.filter((p) => p.playing).length, most = Math.max(1, Math.round(all.length * 0.34));
    let gestures = busy;
    for (const p of all) {
      if (p.engaged || !p.visible) continue;
      const m = this.mind(p, t);
      if (t > m.glance) { p.gaze = this.regard(p, all); m.glance = t + (p.gaze ? r.range(1.6, 5.5) : r.range(1, 2.6)); }
      if (calm.has(p) || !p.free || p.guard) { if (t > m.fidget) m.fidget = t + r.range(2, 5); continue; }
      // two who come together with their arms crossed: one of them has another way of standing
      if (!m.met) { m.met = true; if (p.rest !== 'stand' && all.some((q) => q !== p && q.visible && (q.playing ?? q.rest) === p.rest)) m.settle = t; }
      if (t > m.settle) { const c = this.pick(p.rests, all, p, t, 0); if (c) p.settle(c); m.settle = t + r.range(9, 22); }
      if (t > m.fidget) {
        m.fidget = t + r.range(6, 15) / Math.max(0.2, this.zest);
        const c = gestures < most && r.chance(this.zest) ? this.pick(p.manner.fidget, all, p, t, 9) : undefined;
        if (c && c !== m.last) { m.last = c; this.shown.set(c, t); p.play(c); gestures++; }
      }
    }
  }

  /** What somebody looks at next: movement and noise first, neighbours, the audience, or nothing. */
  private regard(p: Performer, all: readonly Performer[]): Performer | Vector3 | null {
    const r = this.rng;
    let sum = 0.9 + 1.4;
    const w = all.map((q) => {
      if (q === p || !q.visible) return 0;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), ahead = Math.cos(Math.atan2(dx, dz) - p.heading);
      // nobody twists their neck to look at somebody behind them
      return ahead < 0.05 ? 0 : ((q.engaged ? 3 : q.walking ? 2 : q.playing ? 1.4 : 0.7) * (0.35 + 0.65 * ahead)) / (0.6 + d * 0.35);
    });
    for (const x of w) sum += x;
    let u = r.next() * sum;
    for (const [i, x] of w.entries()) { u -= x; if (u < 0) return all[i]; }
    const toCamera = Math.cos(Math.atan2(this.audience.x - p.x, this.audience.z - p.z) - p.heading);
    return u < 1.4 && toCamera > 0.3 ? this.audience : null;
  }
}
