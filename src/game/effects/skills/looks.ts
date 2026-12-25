import type { FighterState, LookId, MoveDef } from '@/game/combat/types';
import { type Brush, clamp, ease, smooth, tint, type Tint } from './brush';
import { torch } from './elements';
import { FIGURES } from './figures';
import { AZURE, block, riposte, rock, spiral } from './given';
import { FLOOR } from './kit';
import type { Anchors, Look } from './look';
import { ULTIMATE_LOOKS } from './ultimates';
import { Quaternion, Vector3 } from 'three';

export const LOOKS: Record<LookId, Look> = { block, spiral, rock, riposte, ...FIGURES, ...ULTIMATE_LOOKS };
export const lookOf = (m: Pick<MoveDef, 'look'> | undefined): Look | undefined => (m?.look ? LOOKS[m.look] : undefined);
/** The blow a counter ends in, also when the skill lab has lent it to somebody else. */
export const isAnswer = (m: Pick<MoveDef, 'id'>): boolean => m.id.endsWith('answer');

const mid = new Vector3(), at = new Vector3(), way = new Vector3(), Z = new Vector3(0, 0, 1), turn = new Quaternion(), RAGE = tint('#ff3a22', '#ffd0a0', '#7a0a18');

/** Attacks without a look of their own: the air that a fist or a foot drags along, more of it when the blow is heavy. */
export const plain: Look = {
  cast(b, c) {
    const heavy = c.m.kind !== 'light', w = c.k * smooth(0.45, 0.9, c.p) * (1 - smooth(0.12, 0.4, c.s));
    if (w > 0.01) b.trail(c.trail, 'sweep', heavy ? 0.085 : 0.05, c.c.main, w * (heavy ? 0.4 : 0.2), heavy ? 0.16 : 0.11, 0.2);
  },
};
/** Where an ordinary blow lands: a flash that is over at once and streaks in its direction. A heavy one also drives a thin pressure wave out at right angles to the arm. */
export const blow: Look = {
  life: 0.4,
  hit(b, h) {
    const { kit } = b, v = h.c, heavy = h.k > 0.8, a = (1 - h.u) ** 1.5; mid.set(h.x, h.y, 0.2);
    kit.glow(mid, heavy ? 0.42 : 0.25, v.main, clamp(1 - h.real / (heavy ? 0.2 : 0.12)), 0.7 * clamp(1 - h.real / 0.06));
    b.rays(mid, heavy ? 15 : 7, heavy ? 1.15 : 0.6, v, h.t / (heavy ? 0.3 : 0.2), heavy ? 0.015 : 0.011, h.seed * 90, h.dir, 1.2);
    if (heavy) { kit.ring(mid, 0.14 + 0.62 * ease(h.u), v.main, a * 0.7, kit.gate(h.dir, 30, turn), 0, 0.35, h.seed); kit.burst(mid, 0.62, v.main, 0.75 * clamp(1 - h.real / 0.17), h.t / 0.22, 0, h.seed); }
    b.lamp(v.main, mid, (heavy ? 5 : 2.5) * (1 - h.u) ** 3);
  },
};
/** A counter has caught a blow: its force runs off in thin rings, and light closes round the arm that struck. */
export const caught: Look = {
  life: 0.8,
  hit(b, h) {
    const { kit } = b, v = h.c, a = (1 - h.u) ** 1.3; mid.set(h.x, h.y, 0.2);
    if (h.fresh) h.limb = nearest(h.foe, mid);
    const [end, joint] = h.limb!;
    kit.ring(mid, 0.12 + 0.6 * ease(h.u * 1.4), v.main, a, kit.gate(h.dir, 34, turn), 0, 0.3); kit.ring(mid, 0.1 + 0.95 * ease(h.u), v.main, a * 0.55, kit.face, 1, 0.3, 0.4);
    kit.glow(mid, 0.46, v.main, clamp(1 - h.real / 0.25), 0.7 * clamp(1 - h.real / 0.08)); b.rays(mid, 24, 1.15, v, h.t / 0.45, 0.016, 33);
    turn.setFromUnitVectors(Z, way.copy(end).sub(joint).normalize());
    for (let i = 0; i < 3; i++) { const u = 0.1 + 0.32 * i; kit.ring(at.copy(joint).lerp(end, u), 0.2 - 0.09 * ease(h.t / 0.18 - i * 0.2), v.main, a * smooth(0, 0.05, h.t), turn, 0, 0.25, i * 0.3); }
    b.lamp(v.main, mid, 11 * (1 - h.u) ** 3); if (h.fresh) { b.sparks(mid, 34, v, { speed: 5.5, life: 0.6, size: 0.8 }); b.embers(mid, 22, v, { r: 0.3, sprite: 'dot', size: 0.5, out: 1.1 }); }
  },
};
/** End and joint of the limb that is closest to a place. */
function nearest(a: Anchors, to: Vector3): [Vector3, Vector3] { return ([[a.hand, a.elbow], [a.off, a.offElbow], [a.foot, a.knee], [a.offFoot, a.offKnee]] as [Vector3, Vector3][]).reduce((m, l) => (l[0].distanceToSquared(to) < m[0].distanceToSquared(to) ? l : m)); }

/** The stamp of a boss in a rage: it climbs out of the ground, then the floor breaks as far as the blow reaches. */
export const rage: Look = {
  tint: RAGE, life: 1.1, dim: [0.32, 0.3],
  cast(b, c) {
    const { a } = c, { kit } = b, v = c.c, w = smooth(0, 0.35, c.p) * (1 - smooth(0.02, 0.25, c.s)) * c.k; if (w < 0.01) return;
    kit.crack(a.floor.x, 0, 1.25, v.main, w, 0.1 + 0.2 * c.p, 1.5 * c.p, 0.4); b.arcs(a.all, 2 + kit.layers, v.main, w * 0.9, 0.034, 3); b.crown(a.chest, 3, 0.4 + 0.7 * c.p, v.main, w * c.p, 0.035, 8);
    for (let i = 0; i < kit.layers - 1; i++) kit.ring(mid.set(a.floor.x, 0.03 + i * 0.012, a.floor.z), 0.5 + i * 0.3 + 0.3 * c.p, i % 2 ? v.hot : v.main, w * (0.8 - i * 0.18), FLOOR, 0, 1.5, i * 0.2);
    b.embers(a.floor, b.rate(70 * w), v, { r: 0.8, up: 2.2, life: 0.9 }); b.lamp(v.main, a.hips, w * (2 + 7 * c.p));
  },
  hit(b, h) {
    const { kit } = b, v = h.c, a = clamp(1 - h.t / 0.7); mid.set(h.x, 0.03, 0);
    for (let i = 0; i < kit.layers; i++) kit.ring(at.set(h.x, 0.035 + i * 0.012, 0), 0.4 + (2.6 - i * 0.35) * ease(h.t / 0.55 - i * 0.07), i % 2 ? v.hot : v.main, a ** 1.2 * (1.2 - i * 0.2), FLOOR, 0, 1.6, i * 0.27);
    kit.crack(h.x, 0.05, 2, v.main, 1, h.u, 1.5, h.seed); b.debris(mid, 44, 4, 0.12, v.main, 2.4, h.t, smooth(0.72, 1, h.u), h.seed * 100);
    kit.glow(mid, 2.4, v.main, a * 0.6, 0, 0, FLOOR); b.lamp(v.main, at.set(h.x, 0.5, 0), 18 * a ** 2);
    if (h.fresh) { b.smoke(mid, 14, '#5e4a48', { r: 0.8, out: 3.4, up: 0.8, size: 1.3, alpha: 0.32, life: 1.1 }); b.sparks(mid, 40, v, { speed: 7, up: 2.4, life: 0.7 }); }
  },
};

/** A guard that catches a blow lights up for a moment: a small shield where it was met. */
export const guard: Look = {
  tint: AZURE, life: 0.34,
  // small, and it goes back with the forearms that caught the blow: fist and guard stay visible
  hit(b, h) {
    mid.set(h.x + h.foe.floor.x - h.foot, h.y, 0.06); const a = 1 - h.u;
    b.kit.shield(mid, b.kit.gate(-h.dir, 40, turn), 0.2 * h.k, 0.27 * h.k, h.c.main, 0.6, smooth(0.05, 0.9, h.u), [0, 0, h.t, 1.4]);
    b.kit.ring(mid, (0.2 + 0.36 * h.u) * h.k, h.c.main, a * 0.7, turn, 0, 0.3); b.kit.glow(mid, 0.3 * h.k, h.c.main, a * a * 0.7, 0.5 * clamp(1 - h.real / 0.07)); b.rays(mid, 6, 0.42 * h.k, h.c, h.t / 0.2, 0.01, h.seed * 90, h.dir, 1.3);
  },
};

/** Effects that last longer than an attack: a bubble while the defence is raised, burning fists while the blows are stronger, the rage of a boss. */
export function hold(b: Brush, f: FighterState, a: Anchors, c: Tint, blow: readonly number[]): void {
  const { kit } = b;
  if (f.buffDef > 0) { const w = smooth(0, 30, f.buffDef); mid.set((a.floor.x + a.chest.x) / 2, a.floor.y + a.tall * 0.52, a.chest.z * 0.5); kit.bubble(mid, 0.8, a.tall * 0.62, c.main, 0.28 * w, 1 - w, blow); }
  if (f.buffAtk > 0) { const w = smooth(0, 40, f.buffAtk) * (0.8 + 0.2 * Math.sin(b.now * 11)); torch(b, a.hand, w * 0.5, c, 0.62, 11); torch(b, a.off, w * 0.5, c, 0.56, 12); }
  if (f.fury > 0) { const w = smooth(0, 30, f.fury); b.arcs(a.all, 1 + (kit.layers >> 1), RAGE.main, w * 0.7, 0.026, 21); b.embers(a.hips, b.rate(30 * w), RAGE, { r: 0.4, up: 1.7, life: 0.8 }); mid.set(a.floor.x, a.floor.y + 0.03, a.floor.z); kit.ring(mid, 0.55 + 0.25 * ((b.now * 1.6) % 1), RAGE.main, w * 0.6 * (1 - ((b.now * 1.6) % 1)), FLOOR, 0, 1.6); }
}
