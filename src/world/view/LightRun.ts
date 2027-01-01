import type { SfxId } from '@/game/audio/sfx';
import { audio } from '@/game/audio/AudioManager';
import { type Cat, type District, openIn, roundOf, type Spot, tally, type Told } from '../city/life';
import type { Extra, WorldSession } from '../WorldSession';
import { uStill } from './city/shared';

/** Seconds in which somebody has to be at the next place so that the chain goes on. */
export const CHAIN = 40;
/** Seconds until the end of the finale, when the whole square answers. */
export const FINALE = 9;
/** Seconds after which the next round begins, once somebody has seen enough of it. */
export const AGAIN = FINALE + 3;
/** What has just been brought back. `n` of `of` places are done in this round, `stage` is one that has been reached with it, `all`: that was the last one of the round. `next`: where the light runs to. */
export interface Moment { key: number; district: District; spot: Spot; chain: number; n: number; of: number; round: number; stage: number | null; all: boolean; next: Spot | null }

/** What each part of a district sounds like when it comes back: sounds, how loud and how high. */
const SOUNDS: Readonly<Record<Cat, readonly (readonly [SfxId, number, number])[]>> = {
  strom: [['hitEnergy', 0.8, 1], ['thunder', 0.35, 1.4]], haus: [['tech', 0.7, 1.1], ['uiLegend', 0.5, 1]], natur: [['heal', 0.8, 1]], platz: [['whoosh', 0.8, 0.8], ['heal', 0.4, 1.4]],
  leute: [['cheer', 0.7, 1]], bahn: [['whoosh', 0.9, 1.2], ['teleport', 0.6, 1]], klang: [['gong', 0.7, 1.2], ['buff', 0.6, 1]],
};
const away = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** The nearest place that is left, but not the one somebody comes from. */
export const darkNext = (d: District, own: Told, from: { x: number; z: number }, but?: Spot): Spot | null => openIn(d, own.lit).filter((s) => s !== but).reduce<Spot | null>((a, s) => (a && away(a, from) <= away(s, from) ? a : s), null);

/** The light comes back from place to place: whoever is quick makes a chain, and everything that happens gets bigger with it. */
export class LightRun implements Extra {
  private chain = 0; private left = 0; private key = 0; private next: Spot | null = null; private cues: { at: number; run(): void }[] = []; private crowd = false;
  constructor(private readonly s: WorldSession, /** the chain is broken, or a new round begins */ private readonly onNext: (m: Moment | null) => void) {}

  /** `was` and `now`: the district before and with it. `mine`: this player has done it, and not somebody beside them. */
  lit(district: District, spot: Spot, was: Told, now: Told, mine = true): Moment {
    const { s } = this, { revival } = s.view, had = roundOf(district, was.lit), { n: done, of, round: next } = tally(district, now.lit), all = next > had + 1, n = all ? of : done, stage = now.stage > was.stage ? now.stage : null, still = !!uStill.value;
    if (mine) { this.chain = this.left > 0 ? this.chain + 1 : 1; this.left = CHAIN; }
    const power = still ? 1 : Math.min(5, Math.max(1, this.chain) + had), near = Math.max(0, 1 - away(spot, s.mover) / 70);
    revival?.wake(spot, spot.cat, power); for (const [id, gain, rate] of SOUNDS[spot.cat]) audio.play(id, { gain: gain * (0.3 + 0.7 * near), rate });
    if (mine) { audio.play('combo', { rate: Math.min(1.6, 0.94 + 0.08 * power) }); this.shake(0.45 + 0.12 * power); }
    if (this.next === spot || mine || (this.next && now.lit[this.next.id])) { this.next = darkNext(district, now, spot, spot); revival?.lead(null); const to = this.next; if (to) this.after(all ? AGAIN : 0.7, () => revival?.lead(spot, to)); }
    if (spot.cat === 'leute' || stage !== null || all) this.after(0.4, () => this.gather(all ? 22 : 9));
    if (all) this.finale(district, had); else if (stage !== null || (had && n % 5 === 0)) { revival?.shine(district.id, 16, false); revival?.celebrate(district.id); this.after(1, () => { this.sky(); audio.play('gong'); }); }
    const m = { key: ++this.key, district, spot, chain: this.chain, n, of, round: had + 1, stage, all, next: this.next };
    // nobody loses their chain while they look at it
    if (all) this.after(AGAIN, () => { if (!this.chain) return; this.left = CHAIN; this.onNext({ ...m, key: ++this.key, n: 0, round: had + 2, stage: null, all: false }); });
    return m;
  }
  /** Somebody else has done it where it is light already. */
  beside(spot: Spot): void { this.s.view.revival?.wake(spot, spot.cat, 1); for (const [id, gain, rate] of SOUNDS[spot.cat]) audio.play(id, { gain: gain * 0.5, rate }); }
  /** Everything there answers, one place after the other towards the middle, and then the whole square, with more fireworks each time. */
  finale(d: District, had: number) {
    const { revival } = this.s.view, { heart } = d, all = [...d.spots].sort((a, b) => away(b, heart) - away(a, heart)), step = (FINALE - 1.2) / all.length, end = FINALE;
    this.after(0.6, () => revival?.agree(d, end - 0.6));
    all.forEach((p, i) => this.after(1.2 + i * step, () => { revival?.wake(p, p.cat, 2); audio.play('buff', { gain: 0.6, rate: 0.8 + i * 0.05 }); }));
    this.after(end, () => { revival?.wake(heart, 'klang', 5); revival?.shine(d.id, 50, true); revival?.celebrate(d.id); revival?.flood(d); audio.play('ultimate'); audio.play('gong', { rate: 0.7 }); this.shake(1.1); this.sky(); });
    this.after(end + 1.5, () => { revival?.wake(heart, 'leute', 5); audio.play('cheer'); }); for (let i = 0; i < Math.min(6, 2 + had); i++) this.after(end + 7 + i * 7 / (1 + had), () => { this.sky(); audio.play('cheer', { gain: 0.8 }); });
  }
  private after(t: number, run: () => void) { this.cues.push({ at: t, run }); }
  private shake(k: number) { if (!uStill.value) this.s.camera.shake = Math.max(this.s.camera.shake, k); }
  private sky() { const { x, z } = this.s.mover; this.s.view.celebrate?.(x, z); }
  /** Whoever is around comes and cheers, unless they are needed for something else. */
  private gather(seconds: number) {
    const { s } = this, busy = () => !!s.brawl?.active || (s.view.life?.taxi.phase ?? 'none') !== 'none'; if (busy()) return;
    const { x, z } = s.mover; s.view.stage?.({ x, z, yaw: s.camera.yaw, r: 3.5, cheer: true }); if (this.crowd) return;
    this.crowd = true; this.after(seconds, () => { this.crowd = false; if (!busy()) s.view.stage?.(null); });
  }
  update(dt: number) {
    if (this.left > 0 && (this.left -= dt) <= 0) { this.chain = 0; this.onNext(null); }
    if (!this.cues.length) return; const due = this.cues.filter((c) => (c.at -= dt) <= 0); if (due.length) { this.cues = this.cues.filter((c) => c.at > 0); for (const c of due) c.run(); }
  }
  dispose() { this.s.view.revival?.lead(null); if (this.crowd) this.s.view.stage?.(null); }
}
