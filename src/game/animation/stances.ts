import type { CharacterConfig } from '@/game/characters/types';
import { makePose, P, patch, type Pose, type PosePatch } from './pose';

/** The four schools of fighting, and the stance every figure has made out of its own. */
export type StanceId = 'guard' | 'palm' | 'loose' | 'low';

/** what a stance of one's own may do with hips, shoulders and ribs, taken back for poses that have nothing to do with it */
export const NEUTRAL: PosePatch = { hipX: 0, hipR: 0, spR: 0, hdR: 0, lsUp: 0, lsFw: 0, rsUp: 0, rsFw: 0, chP: 0, chYaw: 0, chR: 0 };

const GUARD: PosePatch = {
  hipY: -0.075, hipP: 4, hipYaw: -40, spP: 9, spYaw: 6, hdP: 7, hdYaw: -4,
  lhX: 0.08, lhY: -0.1, lhZ: 0.38, lEl: 0.2, lRoll: 25, lFist: 1,
  rhX: -0.21, rhY: -0.06, rhZ: 0.18, rEl: 0.12, rRoll: 25, rFist: 1,
  lfX: 0.08, lfZ: 0.3, lfYaw: 4, lKn: 0.05, rfX: -0.13, rfZ: -0.29, rfP: 14, rfYaw: -48, rKn: 0.15,
};
/** open leading hand held out, rear fist at the cheek */
const PALM: PosePatch = { ...GUARD, lhX: 0.06, lhY: -0.14, lhZ: 0.45, lEl: 0.1, lRoll: -10, lWr: -58, lFist: 0.12, rhX: -0.21, rhY: -0.04, rhZ: 0.18, rEl: 0.15 };
const LOOSE: PosePatch = { ...GUARD, hipY: -0.05, spP: 5, lhX: 0.12, lhY: -0.24, lhZ: 0.36, lFist: 0.7, rhX: -0.2, rhY: -0.14, rhZ: 0.2, rFist: 0.8, lfZ: 0.25, rfZ: -0.25 };
const LOW: PosePatch = { ...GUARD, hipY: -0.13, spP: 16, hipYaw: -46, lhZ: 0.38, lhY: -0.06, rhX: -0.2, rhY: -0.05, rhZ: 0.2, lfZ: 0.34, rfZ: -0.33, lKn: 0.15 };

/** How a figure keeps moving while it waits for an opening. */
interface Rhythm {
  /** the bounce on the balls of the feet: seconds for one, metres it goes down */
  beat: number; dip: number;
  /** the weight goes from one leg to the other: metres to each side, seconds there and back */
  sway: number; turn: number;
  /** feels for the distance with small steps: metres, seconds from one to the next */
  step: number; every: number;
  /** a habit nobody else has */
  own?: (p: Pose, t: number, k: number) => void;
}
interface Own { pose: PosePatch; rhythm: Rhythm }

const TAU = Math.PI * 2, ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** 0..1..0 between `from` and `to` seconds of a period */
const now = (t: number, period: number, from: number, to: number, soft = 0.35) => { const u = ((t % period) + period) % period; return ease((u - from) / soft) * ease((to - u) / soft); };

const OWN: Record<string, Own> = {
  // stands upright and calm, the hands form their diamond even here
  merkel: {
    pose: { ...PALM, hipY: -0.01, hipP: 1, hipYaw: -24, spP: 3, spYaw: 4, hdP: 5, lhX: 0.052, lhY: -0.319, lhZ: 0.22, lEl: 0.16, lRoll: 26, lWr: -26, lFist: 0.05, rhX: -0.149, rhY: -0.317, rhZ: 0.18, rEl: 0.21, rRoll: 26, rWr: -23, rFist: 0.05, lfX: 0.1, lfZ: 0.14, lfYaw: 8, rfX: -0.12, rfZ: -0.15, rfP: 5, rfYaw: -36, rKn: 0.05, lSide: -34, rSide: -34 },
    rhythm: { beat: 2.6, dip: 0.012, sway: 0.016, turn: 5.2, step: 0.05, every: 3.4, own: (p, t, k) => { const a = Math.sin(t * 1.1) * k; p[P.lhY] += 0.008 * a; p[P.rhY] += 0.008 * a; p[P.lRoll] += 3 * a; p[P.rRoll] += 3 * a; p[P.hdR] += 2.4 * Math.sin(t * 0.53) * k; } },
  },
  // shut like a file cabinet: shoulders up, fists at the chin, no movement too many
  scholz: {
    pose: { ...GUARD, hipY: -0.055, hipYaw: -28, spP: 10, hdP: 10, lhX: 0.075, lhY: -0.05, lhZ: 0.27, lEl: 0.05, rhX: -0.1, rhY: -0.05, rhZ: 0.22, rEl: 0.05, lsUp: 4, rsUp: 4, lsFw: 4, rsFw: 4, lfX: 0.12, lfZ: 0.19, lfYaw: 6, rfX: -0.15, rfZ: -0.2, rfP: 6, rfYaw: -34 },
    rhythm: { beat: 1.5, dip: 0.012, sway: 0.012, turn: 3, step: 0.06, every: 2.6, own: (p, t, k) => { const n = Math.floor(t / 2.1), h = ((n * 7) % 5) / 2 - 1, g = ((n * 7 + 28) % 5) / 2 - 1; p[P.hdYaw] += 5 * k * (g + (h - g) * ease(((t % 2.1) + 2.1) % 2.1 / 0.16)); } },
  },
  // tall and long, measures with the leading hand
  merz: {
    pose: { ...GUARD, hipY: -0.035, hipYaw: -47, spP: 5, hdP: 2, lhX: 0.07, lhY: -0.07, lhZ: 0.43, lEl: 0.08, rhX: -0.2, rhY: -0.03, rhZ: 0.17, chP: -3, lfZ: 0.27, rfX: -0.14, rfZ: -0.24, rfP: 18, rEl: 0.05 },
    rhythm: { beat: 0.66, dip: 0.016, sway: 0.018, turn: 2.6, step: 0.08, every: 2.3, own: (p, t, k) => { const j = now(t, 3.7, 1.2, 1.62, 0.13) * k; p[P.lhZ] += 0.11 * j; p[P.lsFw] += 10 * j; p[P.hipYaw] -= 7 * j; p[P.spYaw] -= 4 * j; } },
  },
  // swings from one leg to the other with low open hands
  habeck: {
    pose: { ...LOOSE, hipY: -0.055, hipYaw: -32, spP: 5, hdP: 4, lhX: 0.17, lhY: -0.27, lhZ: 0.36, lEl: 0.15, lRoll: 12, lFist: 0.28, rhX: -0.2, rhY: -0.21, rhZ: 0.24, rEl: 0.15, rRoll: 12, rFist: 0.3, lfX: 0.13, lfZ: 0.23, lfYaw: 10, rfX: -0.18, rfZ: -0.24, rfP: 16, rfYaw: -40, lWr: -12, rWr: -12 },
    rhythm: { beat: 1.24, dip: 0.02, sway: 0.052, turn: 2.48, step: 0.07, every: 2.48, own: (p, t, k) => { const a = Math.sin((t / 2.48) * TAU - 0.5) * k; p[P.lhZ] -= 0.055 * a; p[P.lhY] += 0.045 * a; p[P.rhZ] += 0.06 * a; p[P.rhY] -= 0.03 * a; p[P.spYaw] += 7 * a; p[P.hdR] -= 3 * a; } },
  },
  // broad as a doorway, chest out, the arms ready to grab
  soeder: {
    pose: { ...PALM, hipY: -0.07, hipYaw: -26, spP: 9, chP: -7, hdP: 3, lhX: 0.2, lhY: -0.15, lhZ: 0.38, lEl: 0.12, lRoll: 20, lWr: 0, lFist: 0.8, rhX: -0.25, rhY: -0.12, rhZ: 0.27, rEl: 0.14, rRoll: 20, rFist: 0.8, lfX: 0.18, lfZ: 0.23, lfYaw: 16, lKn: 0.3, rfX: -0.21, rfZ: -0.21, rfP: 6, rfYaw: -40, rKn: 0.3 },
    rhythm: { beat: 0.95, dip: 0.018, sway: 0.04, turn: 2.2, step: 0.08, every: 2.9, own: (p, t, k) => { const a = Math.sin((t / 2.2) * TAU) * k; p[P.lsUp] += 5 * a; p[P.rsUp] -= 5 * a; p[P.lhY] += 0.025 * a; p[P.rhY] -= 0.025 * a; } },
  },
  // turned sideways like for a kata, one hand low, one at the ribs
  weidel: {
    pose: { ...PALM, hipY: -0.085, hipYaw: -66, spP: 3, spYaw: -4, hdP: 4, hdYaw: -2, lhX: 0.03, lhY: -0.21, lhZ: 0.44, lEl: 0.12, lRoll: 5, lWr: -12, lFist: 0, rhX: -0.11, rhY: -0.24, rhZ: 0.18, rEl: 0.05, rRoll: 70, rFist: 1, lfX: 0.03, lfZ: 0.33, lfYaw: -8, rfX: -0.08, rfZ: -0.33, rfP: 4, rfYaw: -78, rKn: 0.1 },
    rhythm: { beat: 2.1, dip: 0.012, sway: 0.01, turn: 4.4, step: 0.07, every: 3.1, own: (p, t, k) => { const a = t * 1.9; p[P.lhY] += 0.02 * Math.sin(a) * k; p[P.lhX] += 0.014 * Math.cos(a) * k; } },
  },
  // never quite on the ground
  baerbock: {
    pose: { ...LOOSE, hipY: -0.035, hipYaw: -38, spP: 6, lhX: 0.13, lhY: -0.13, lhZ: 0.35, lFist: 0.7, rhX: -0.18, rhY: -0.09, rhZ: 0.2, rFist: 0.8, lfX: 0.08, lfZ: 0.21, lfP: 8, rfX: -0.12, rfZ: -0.22, rfP: 24, rfYaw: -40, rEl: 0.06 },
    rhythm: { beat: 0.47, dip: 0.03, sway: 0.022, turn: 1.88, step: 0.09, every: 1.88, own: (p, t, k) => { const a = Math.sin((t / 0.47) * TAU - 0.9) * k; p[P.lhY] += 0.014 * a; p[P.rhY] += 0.014 * a; p[P.lsUp] += 2.5 * a; p[P.rsUp] += 2.5 * a; } },
  },
  // the leading arm is the blade, the other hand waits in front of the belly
  lindner: {
    pose: { ...GUARD, hipY: -0.075, hipYaw: -62, spP: 2, spYaw: -4, hdP: 3, hdYaw: 0, lhX: 0.05, lhY: -0.16, lhZ: 0.47, lEl: 0.15, lRoll: 10, lFist: 0.75, rhX: -0.19, rhY: -0.2, rhZ: 0.1, rEl: 0.12, rRoll: 10, rFist: 0.4, rsFw: 0, lfX: 0.03, lfZ: 0.31, lfYaw: 0, rfX: -0.07, rfZ: -0.25, rfP: 3, rfYaw: -84, lKn: 0.1, rKn: 0.1 },
    rhythm: { beat: 0.78, dip: 0.014, sway: 0.008, turn: 3.1, step: 0.11, every: 1.56, own: (p, t, k) => { const a = t * 6.1; p[P.lhY] += 0.016 * Math.sin(a) * k; p[P.lhX] += 0.012 * Math.cos(a) * k; p[P.rhY] += 0.02 * Math.sin(t * 2) * k; } },
  },
  // straight as a post, both fists turned up and rolling round each other like a prizefighter of old
  pistorius: {
    pose: { ...GUARD, hipY: -0.02, hipP: 1, hipYaw: -34, spP: 1, chP: -4, hdP: 2, lhX: 0.09, lhY: -0.1, lhZ: 0.41, lEl: 0, lRoll: 80, rhX: -0.1, rhY: -0.17, rhZ: 0.27, rEl: 0, rRoll: 80, lfX: 0.09, lfZ: 0.2, lfYaw: 6, rfX: -0.13, rfZ: -0.19, rfP: 4, rfYaw: -46 },
    rhythm: { beat: 0.9, dip: 0.01, sway: 0.014, turn: 2.7, step: 0.06, every: 2.7, own: (p, t, k) => { const a = (t / 0.9) * TAU; p[P.lhY] += 0.022 * Math.sin(a) * k; p[P.lhZ] += 0.022 * Math.cos(a) * k; p[P.rhY] -= 0.022 * Math.sin(a) * k; p[P.rhZ] -= 0.022 * Math.cos(a) * k; } },
  },
  // both hands in front, chin up, waits for the others to make a mistake
  wagenknecht: {
    pose: { ...LOOSE, hipY: -0.008, hipX: -0.03, hipP: -1, hipR: -3, hipYaw: -34, spP: 1, spR: 4, hdP: -2, lhX: 0.11, lhY: -0.19, lhZ: 0.37, lEl: 0.12, lRoll: 8, lFist: 0.2, rhX: -0.16, rhY: -0.25, rhZ: 0.21, rEl: 0.12, rRoll: 8, rFist: 0.34, lfX: 0.1, lfZ: 0.17, lfYaw: 12, rfX: -0.1, rfZ: -0.14, rfP: 0, rfYaw: -40, rKn: 0, lWr: -14 },
    rhythm: { beat: 3.1, dip: 0.008, sway: 0.02, turn: 6.2, step: 0.05, every: 3.7, own: (p, t, k) => { const a = Math.sin(t * 1.01) * k; p[P.hdR] += 2.6 * a; p[P.lhY] += 0.016 * a; p[P.lWr] -= 8 * Math.max(0, a); } },
  },
  // small, ducks and weaves, talks with both hands
  gysi: {
    pose: { ...LOW, hipY: -0.09, spP: 15, hdP: 0, lhX: 0.13, lhY: -0.11, lhZ: 0.34, lRoll: 25, lFist: 0.45, rhX: -0.16, rhY: -0.13, rhZ: 0.25, rRoll: 25, rFist: 0.45, lfX: 0.13, lfZ: 0.25, lfYaw: 10, rfX: -0.16, rfZ: -0.25, rfP: 18 },
    rhythm: { beat: 0.8, dip: 0.028, sway: 0.045, turn: 1.6, step: 0.07, every: 2.4, own: (p, t, k) => { const a = Math.sin(t * 5.2) * k; p[P.lhY] += 0.03 * a; p[P.rhY] -= 0.03 * a; p[P.lRoll] += 14 * a; p[P.rRoll] -= 14 * a; } },
  },
  // bends forward to have a closer look, a warning finger in the air
  lauterbach: {
    pose: { ...LOOSE, hipY: -0.055, hipYaw: -34, spP: 14, hdP: 6, hdR: 4, lhX: 0.17, lhY: -0.09, lhZ: 0.37, lEl: 0.08, lRoll: 5, lFist: 2, rhX: -0.13, rhY: -0.16, rhZ: 0.22, rEl: 0.05, rRoll: 10, rFist: 0.6, lfX: 0.09, lfZ: 0.23, rfX: -0.13, rfZ: -0.23, rfP: 12, rfYaw: -40 },
    rhythm: { beat: 0.56, dip: 0.014, sway: 0.016, turn: 2.24, step: 0.06, every: 2.24, own: (p, t, k) => { const w = now(t, 4.1, 0.4, 2, 0.25) * k, a = Math.sin(t * 13); p[P.lhX] += 0.022 * a * w; p[P.lRoll] += 9 * a * w; p[P.hdYaw] -= 3 * w; p[P.spP] += 3 * w; } },
  },
  // low, quick, always half a step away
  zelensky: {
    pose: { ...LOOSE, hipY: -0.085, hipYaw: -50, spP: 13, hdP: 4, lhX: 0.11, lhY: -0.21, lhZ: 0.41, lFist: 0.85, rhX: -0.2, rhY: -0.1, rhZ: 0.2, rFist: 0.95, lfX: 0.09, lfZ: 0.32, rfX: -0.15, rfZ: -0.31, rfP: 22, lKn: 0.15 },
    rhythm: { beat: 0.52, dip: 0.022, sway: 0.028, turn: 1.56, step: 0.12, every: 1.3, own: (p, t, k) => { const j = now(t, 2.9, 0.7, 1.05, 0.11) * k; p[P.lhZ] += 0.08 * j; p[P.hipZ] += 0.03 * j; p[P.spP] += 4 * j; } },
  },
  // square and quiet like before a throw, both hands open, the eyes from below
  putin: {
    pose: { ...PALM, hipY: -0.07, hipYaw: -20, spP: 12, hdP: 9, lhX: 0.17, lhY: -0.18, lhZ: 0.38, lEl: 0.12, lRoll: 0, lWr: -26, lFist: 0.18, rhX: -0.17, rhY: -0.22, rhZ: 0.31, rEl: 0.12, rRoll: 0, rWr: -26, rFist: 0.18, lfX: 0.15, lfZ: 0.19, lfYaw: 14, lKn: 0.2, rfX: -0.17, rfZ: -0.17, rfP: 0, rfYaw: -32, rKn: 0.2 },
    rhythm: { beat: 1.9, dip: 0.012, sway: 0.03, turn: 3.8, step: 0.06, every: 3, own: (p, t, k) => { const a = Math.sin(t * 1.9) * k; p[P.lhZ] += 0.03 * a; p[P.rhZ] -= 0.03 * a; p[P.lhY] -= 0.015 * a; p[P.rhY] += 0.015 * a; } },
  },
  // leans forward out of the hips, chin up, and plays the accordion that nobody else can see
  trump: {
    pose: { ...PALM, hipY: -0.03, hipZ: -0.02, hipP: 8, hipYaw: -22, spP: 3, hdP: -4, lhX: 0.19, lhY: -0.27, lhZ: 0.36, lEl: 0.12, lRoll: 6, lWr: -6, lFist: 0.12, rhX: -0.19, rhY: -0.25, rhZ: 0.33, rEl: 0.12, rRoll: 6, rWr: -6, rFist: 0.12, lfX: 0.15, lfZ: 0.17, lfYaw: 14, lKn: 0.15, rfX: -0.17, rfZ: -0.16, rfP: 4, rfYaw: -34, rKn: 0.15 },
    rhythm: { beat: 1.05, dip: 0.014, sway: 0.032, turn: 2.1, step: 0.06, every: 2.8, own: (p, t, k) => { const w = (0.25 + 0.75 * now(t, 5.3, 0.5, 3.4, 0.4)) * k, a = Math.sin(t * 6.4) * w; p[P.lhX] += 0.062 * a; p[P.rhX] -= 0.062 * a; p[P.lhY] += 0.012 * a; p[P.rhY] += 0.012 * a; p[P.hdYaw] += 4 * Math.sin(t * 1.1) * k; p[P.hdR] += 3 * Math.sin(t * 1.7) * k; } },
  },
};

export const STANCES: Record<string, Pose> = {
  guard: makePose(GUARD), palm: makePose(PALM), loose: makePose(LOOSE), low: makePose(LOW),
  ...Object.fromEntries(Object.entries(OWN).map(([id, o]) => [id, makePose(o.pose)])),
};
/** The same stances with straight wrists: hands that are held at a slant for a lozenge are not in a fist, a guard or a fall. */
const STRAIGHT: Record<string, Pose> = Object.fromEntries(Object.entries(STANCES).map(([id, p]) => [id, patch(p, { lSide: 0, rSide: 0 })]));
/** What a clip is drawn on: what it leaves out stays as it is in the stance. */
export const basis = (stance: string, id = ''): Pose => (id === 'raute' ? STANCES : STRAIGHT)[stance];
/** Name of the stance a figure fights in: its own, or the one of its school. */
export const stanceOf = (c: Pick<CharacterConfig, 'id' | 'stance'>): string => (c.id in OWN ? c.id : c.stance);

const PLAIN: Rhythm = { beat: 0.8, dip: 0.014, sway: 0.02, turn: 2.6, step: 0.07, every: 2.4 };
/** where the n-th step leads, -1..1: always somewhere else than the one before */
const place = (n: number): number => { const h = Math.sin(n * 12.9898 + 4.1) * 43758.5453, u = h - Math.floor(h); return (n % 2 ? 0.25 + 0.75 * u : -0.25 - 0.75 * u); };

/**
 * The movement a figure has of its own while it stands in front of the opponent, on top of the recorded layers of life.ts. `gain` 1 is
 * the open stance; `room` 0..1 is how much space there is for small steps.
 */
export function rhythm(p: Pose, id: string, t: number, gain: number, room: number): void {
  const r = OWN[id]?.rhythm ?? PLAIN, b = (t / r.beat) * TAU, down = (0.5 - 0.5 * Math.cos(b)) * r.dip * gain, late = (0.5 - 0.5 * Math.cos(b - 0.9)) * r.dip * gain, w = (t / r.turn) * TAU, s = Math.sin(w) * r.sway * gain;
  // the knees give way, the heels come up as the body does, the hands follow a little later and the head stays where it is
  p[P.hipY] -= down; p[P.spP] += 55 * down; p[P.hdP] -= 20 * down; p[P.rfP] += 260 * (r.dip * gain * 0.5 - down); p[P.lfP] = Math.max(0, p[P.lfP] + 120 * (r.dip * gain * 0.4 - down));
  p[P.lhY] += 0.55 * (down - late) - 0.3 * late; p[P.rhY] += 0.55 * (down - late) - 0.3 * late;
  // hips over one leg, the trunk stays above both
  p[P.hipX] += s; p[P.hipY] -= 0.22 * Math.abs(s); p[P.hipR] -= 62 * s; p[P.spR] += 74 * s; p[P.hipYaw] += 45 * Math.cos(w) * r.sway * gain; p[P.spYaw] -= 40 * Math.cos(w) * r.sway * gain;
  if (room > 0 && r.step > 0) {
    const n = Math.floor(t / r.every), u = t - n * r.every, a = place(n - 1), z = place(n), d = z - a, far = r.step * room, go = (wait: number) => far * (a + d * ease((u - wait) / 0.26));
    // the foot in the direction of the step goes first, the hips are taken along, the other foot follows
    p[P.lfZ] += go(d > 0 ? 0 : 0.17); p[P.rfZ] += go(d > 0 ? 0.17 : 0); p[P.hipZ] += go(0.05);
  }
  r.own?.(p, t, gain);
}
