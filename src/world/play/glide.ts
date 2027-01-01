import { STEP_SECONDS } from '../core/mover';

/** Metres from the middle of the line of light in the kerb within which somebody runs on it, and where that lies, seen from the edge of the road. */
const WIDE = 0.65, TUBE = -0.15;
/** Seconds until somebody has gathered all the light they can hold, and until it is gone again; and how much faster they are with all of it. */
const FILL = 1, EMPTY = 1.6, GAIN = 0.45;
/** Power below which the line is dark: it only carries somebody where the light has come back. */
export const LIT = 0.35;

/** Whether a place that is so far from the kerb is on its line. */
export const onLine = (kerb: number | null): boolean => kerb !== null && Math.abs(kerb - TUBE) < WIDE;
/** The light somebody has after one more step, 0 to 1. */
export const glide = (light: number, on: boolean): number => Math.min(1, Math.max(0, light + STEP_SECONDS / (on ? FILL : -EMPTY)));
/** How many times as fast they run with it. */
export const lifted = (light: number): number => 1 + GAIN * light;
