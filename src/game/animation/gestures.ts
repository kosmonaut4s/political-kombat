import { P, type Pose } from './pose';

const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** 1 between `from` and `to`, with soft edges. */
const span = (t: number, from: number, to: number, soft: number) => ease((t - from) / soft) * ease((to - t) / soft);
/** A stroke of the hand at `at`: quickly down, slowly back. The wrist and the fingers are asked a moment later and come after. */
const stroke = (t: number, at: number) => ease((t - at) / 0.17) * ease((at + 0.72 - t) / 0.52);
const strokes = (t: number, at: readonly number[]) => at.reduce((a, x) => a + stroke(t, x), 0);

/**
 * What the hands do of somebody who talks without a word being heard. People do not wave their hands about all the time: a hand comes up, beats
 * two or three times with what is said, opens for a moment and sinks back, then nothing happens for a while. Each of these is added to the
 * last pose of the drawn scene with the same name, `t` seconds after that has been reached. None of them lets a hand touch anything, and
 * no hand ever gets higher than the chest.
 */
export const GESTURES: Readonly<Record<string, (p: Pose, t: number) => void>> = {
  /** one hand makes the points, the other arm has nothing to do with it */
  converse(p, t) {
    const u = t % 8.6, up = span(u, 0.2, 5.6, 0.8), open = span(u, 2.7, 4.9, 0.6), at = [0.9, 1.62, 3.15, 4.25], b = strokes(u, at), late = strokes(u - 0.09, at);
    p[P.rhY] += 0.075 * up - 0.036 * b; p[P.rhZ] += 0.03 * up + 0.018 * b; p[P.rhX] += 0.03 * up - 0.075 * open; p[P.rRoll] += 26 * open - 10 * up; p[P.rWr] += -7 * up + 11 * late;
    p[P.rFist] -= 0.1 * up; p[P.rOpen] += 0.22 * open; p[P.rFan] += 0.16 * open; p[P.rsUp] += 1.5 * up; p[P.rsFw] += 2 * up;
    p[P.hdP] += 2.2 * late - 1.5 * open; p[P.hdYaw] += 4 * span(u, 2.2, 6.6, 1.1) - 2; p[P.hdR] += 1.8 * open; p[P.chYaw] += 2.4 * up - 1.6 * open; p[P.spP] += 0.5 * b;
  },
  /** both hands before the belly, apart and together again like somebody who plays the accordion; now and then they stop */
  accordion(p, t) {
    const u = t % 7.4, w = 0.14 + 0.86 * span(u, 0.4, 5, 0.7), a = Math.sin(t * 4.3) * w, a2 = Math.sin(t * 4.3 - 0.22) * w, late = Math.sin(t * 4.3 - 0.75) * w;
    p[P.lhX] += 0.05 * a + 0.02 * w; p[P.rhX] -= 0.054 * a2 + 0.02 * w; p[P.lhY] += 0.03 * w + 0.01 * a; p[P.rhY] += 0.036 * w + 0.012 * a2; p[P.lhZ] += 0.012 * a; p[P.rhZ] += 0.01 * a2;
    p[P.lRoll] += 7 * late; p[P.rRoll] += 8 * late; p[P.lWr] -= 5 * late; p[P.rWr] -= 6 * late; p[P.lSide] += 3 * late; p[P.rSide] += 3 * late;
    p[P.lsUp] += 1.6 * w; p[P.rsUp] += 1.6 * w; p[P.hdR] += 1.6 * Math.sin(t * 1.9) * w; p[P.hdP] += 1.2 * Math.sin(t * 2.15) * w; p[P.hipYaw] += 1.2 * Math.sin(t * 1.08); p[P.spYaw] -= 0.8 * Math.sin(t * 1.08);
  },
  /** thumb and forefinger hold the thought, then both hands open: that is how it is */
  expound(p, t) {
    const u = t % 9.8, hold = span(u, 0.2, 3.9, 0.7), both = span(u, 3.7, 6.6, 0.75), at = [0.95, 1.75, 2.65], b = strokes(u, at), late = strokes(u - 0.09, at);
    p[P.rhY] += 0.085 * hold - 0.03 * b + 0.02 * both; p[P.rhZ] += 0.02 * hold + 0.022 * b; p[P.rhX] += 0.025 * hold - 0.085 * both; p[P.rPinch] += 0.8 * hold; p[P.rRoll] += 40 * both - 8 * hold; p[P.rWr] += 8 * late - 6 * both; p[P.rFist] -= 0.12 * both; p[P.rOpen] += 0.2 * both; p[P.rFan] += 0.2 * both;
    p[P.lhX] += 0.075 * both; p[P.lhY] += 0.035 * both; p[P.lhZ] += 0.02 * both; p[P.lRoll] += 24 * both; p[P.lWr] -= 6 * both; p[P.lFist] -= 0.1 * both; p[P.lOpen] += 0.16 * both; p[P.lFan] += 0.16 * both;
    p[P.lsUp] += 3.5 * both; p[P.rsUp] += 3.5 * both + hold; p[P.hdR] += 4 * both - 2 * hold; p[P.hdP] += 2 * late - 2 * both; p[P.hdYaw] -= 3 * span(u, 1.2, 6, 1); p[P.chP] -= 1.2 * both;
  },
  /** the eyes on the floor, a hand that turns a thought over, and a look up when it is worth something */
  ponder(p, t) {
    const u = t % 11.5, up = span(u, 5.6, 8.9, 0.9), turn = 0.5 - 0.5 * Math.cos(t * 1.35), weigh = span(u, 0.4, 5.2, 1);
    p[P.lRoll] += (24 * turn - 6) * weigh + 14 * up; p[P.lhY] += 0.014 * Math.sin(t * 1.35 - 0.6) * weigh + 0.03 * up; p[P.lhX] += 0.014 * turn * weigh + 0.02 * up; p[P.lWr] += (7 * Math.sin(t * 1.35 - 1) - 2) * weigh - 5 * up; p[P.lFist] += (0.1 - 0.16 * turn) * weigh - 0.12 * up; p[P.lOpen] += 0.12 * up;
    p[P.hdP] -= 11 * up; p[P.hdYaw] -= 13 * up; p[P.hdR] += 4 * up + 1.2 * Math.sin(t * 0.7); p[P.spP] -= 1.5 * up; p[P.chP] -= 1.5 * up;
  },
};
