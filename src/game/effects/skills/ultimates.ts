import { Vector3 } from 'three';
import type { WorldEffect } from '../world/moves';
import { type Brush, clamp, ease, smooth, tint, type Tint } from './brush';
import { FLOOR } from './kit';
import type { Burst, Cast, Look } from './look';

const at = new Vector3(), foot = new Vector3();

/** Both hands draw light along while the body releases what it has gathered. */
function release(b: Brush, c: Cast) {
  const w = c.k * smooth(0.55, 0.8, c.p) * (1 - smooth(0.05, 0.3, c.s));
  if (w < 0.01) return;
  b.trail(c.trail, 'streak', 0.12, c.c.main, w, 0.24); b.kit.glow(c.a.hand, 0.15 + 0.12 * c.p, c.c.main, w * 0.5, 0.25 * w); b.kit.glow(c.a.off, 0.13 + 0.1 * c.p, c.c.main, w * 0.4, 0.15 * w);
}
/** Every blow after the first runs through the opponent as a surge; the last one tears a ring open that throws them out of the effect. */
function surge(b: Brush, h: Burst) {
  const { kit } = b, v = h.c, big = h.k > 0.8, a = (1 - h.u) ** 1.4; at.set(h.x, h.y, 0.2); foot.set(h.x, 0.035, 0);
  kit.glow(at, big ? 0.62 : 0.34, v.main, clamp(1 - h.real / (big ? 0.24 : 0.13)), 0.75 * clamp(1 - h.real / 0.07));
  b.rays(at, big ? 26 : 10, big ? 1.7 : 0.8, v, h.t / (big ? 0.42 : 0.24), big ? 0.018 : 0.012, h.seed * 90, h.dir, 1.25);
  kit.ring(foot, 0.3 + (big ? 2 : 0.9) * ease(h.u), v.main, a * (big ? 0.8 : 0.45), FLOOR, 0, 0.8, h.seed);
  if (big) { kit.ring(at, 0.2 + 1.15 * ease(h.u), v.hot, a * 0.8, kit.face, 0, 0.4, h.seed); kit.burst(at, 0.9, v.main, 0.8 * clamp(1 - h.real / 0.2), h.t / 0.26, 0, h.seed); }
  b.lamp(v.main, at, (big ? 13 : 6) * (1 - h.u) ** 3);
  if (h.fresh) b.sparks(at, big ? 34 : 12, v, { speed: big ? 7 : 4.5, up: 1.6, life: 0.6, size: 0.8 });
}

/** The eight ultimates of the effect lab, three of them once more in the colours of the bosses. */
const great = (t: Tint, world: WorldEffect, shake: number): Look => ({ tint: t, world, shake, punch: 1, life: 0.7, cast: release, hit: surge });

const UNITY = tint('#ffc25a', '#fff0c2', '#5fd8c8'), EMBER = tint('#ff8a4f', '#ffe0b0', '#ffd36a'), RED = tint('#ff4a5c', '#ffd0d0', '#8a1020'), PLENARY = tint('#5fa4ff', '#d4ecff', '#2a4fd0');
const COIN = tint('#f6c850', '#fff2c0', '#4fc79a'), SIGNAL = tint('#6fe8a8', '#f0ffc8', '#ff5a4a'), BALLOTS = tint('#66cfff', '#e0f7ff', '#2f7fd0'), PARCHMENT = tint('#ffd98a', '#fff6da', '#e0a040'), STAGE = tint('#ffd23a', '#fff4b8', '#3f8fff');

export const ULTIMATE_LOOKS = {
  torDerEinheit: great(UNITY, { id: 'torDerEinheit' }, 1), bundesadler: great(EMBER, { id: 'bundesadler' }, 0.9), misstrauensvotum: great(RED, { id: 'misstrauensvotum' }, 0.75),
  bundestagsbeben: great(PLENARY, { id: 'bundestagsbeben' }, 1.2), sondervermoegen: great(COIN, { id: 'sondervermoegen' }, 0.6), koalitionsbruch: great(SIGNAL, { id: 'koalitionsbruch' }, 1),
  neuwahlen: great(BALLOTS, { id: 'neuwahlen' }, 0.65), artikelEins: great(PARCHMENT, { id: 'artikelEins' }, 0.5),
  grosseBuehne: great(STAGE, { id: 'torDerEinheit', style: 'stage' }, 1), erdrutsch: great(RED, { id: 'misstrauensvotum', style: 'landslide' }, 0.75), dealtornado: great(COIN, { id: 'sondervermoegen', style: 'deal' }, 0.6),
} satisfies Record<string, Look>;
