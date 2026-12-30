import type { Moment } from '@/game/cinematic/Cutscene';
import { CLOCK, STAGES } from '../city/life';
import type { Spot } from '../fight/spot';
import type { CityScene } from './CityFilm';
import { cam, glide, ride, sound } from './shots';

/** The World Clock, where the wave of light starts, with the camera to the north of it: to the south there is a house. The height is that of the ground; a test compares it with the map. */
export const AWAKENING_SPOT: Spot = { x: CLOCK.x, y: 2.61, z: CLOCK.z, yaw: Math.PI, tilt: 0 };
/** Seconds into each part at which the change begins. It is a `rule`, whose thousands are the stage. */
const WAKES = 1.7;

const near = (at: number, yaw: number): Moment => glide(at, 2.7, cam([0, 4.6, 0], yaw, -5, 11, 6.4, { fov: 46, up: { wide: 7.5 } }), cam([0, 5, 0], yaw - 9, -3, 12.5, 7.3, { fov: 46, up: { wide: 8.5 } }));
/** Up and round, as fast as the light runs over the square. */
const wide = (at: number, seconds: number, from: number, to: number, high = 14, far = 96): Moment => ride(at, seconds, cam([0, 5, 0], from, 5, 22, 13, { fov: 52, up: { wide: 14 } }), cam([0, 6, 4], to, high, far, far * 0.56, { fov: 52, up: { wide: far * 0.5 } }));
const low = (at: number, seconds: number, x: number, z: number, yaw: number): Moment => glide(at, seconds, cam([x, 2.4, z], yaw, 3, 24, 13.5, { fov: 54, up: { wide: 14 } }), cam([x, 2.7, z], yaw - 14, 4, 27, 15.2, { fov: 54, up: { wide: 16 } }));
const hits = (at: number, k: number): Moment[] => [sound(at + WAKES - 0.5, 'whoosh', 0.5), sound(at + WAKES, 'gong', 0.35 + k * 0.1), sound(at + WAKES + 1.6, 'buff', 0.35), { at: at + WAKES, do: 'rule', pf: k * 1000 }];

const line = (stage: number): string => `${STAGES[stage].name}. ${STAGES[stage].text}`;
/** A district has reached another stage: from the clock out over the whole square, while it changes. */
export const awakening = (stage: number): CityScene => ({
  text: [line(stage)], plan: { beats: [{ say: 0.5, rest: 1.2, cues: [near(0, 24), wide(2.7, 5.6, 34, stage % 2 ? -28 : 60), ...hits(0, stage)] }] },
});
/** From dark to alive in one film. Each part begins where the light has just come from. */
export const AWAKENING: CityScene = {
  text: [line(0), line(1), line(2), line(3)],
  plan: { beats: [
    { say: 0.6, rest: 0.4, cues: [{ at: 0, do: 'rule', pf: 0 }, wide(0, 5.2, 60, 18, 9, 60), sound(0.2, 'hitWind', 0.3)] },
    { say: 1.8, cues: [near(0, 24), wide(2.7, 4.8, 30, -24), ...hits(0, 1)] },
    { say: 1.8, cues: [low(0, 3.2, -23, 66, 24), wide(3.2, 4.3, -30, -58), ...hits(0, 2)] },
    { say: 1.8, rest: 1.4, cues: [low(0, 3, 10, 64, 196), wide(3, 6, 52, 8, 18, 108), ...hits(0, 3)] },
  ] },
};
