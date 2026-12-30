import type { Air } from '@/game/cinematic/airs';
import type { Moment, Placing, Role, Shot, V3 } from '@/game/cinematic/Cutscene';

/** Short words for what the scenes of Berlin are written in, see Moment. The angle is wider than in the story, so that the camera stays on the ground that `findSpot` has looked at. */
export const cam = (at: V3, yaw: number, pitch: number, wide: number, high: number, more: Partial<Shot> = {}): Shot => ({ at, yaw, pitch, wide, high, fov: 38, ...more });
/** For the Gate: with a wide angle its columns stand behind the figures, and the camera stands before the bench there. A phone shows more of the ground, so it looks over it. */
export const GRAND: Partial<Shot> = { fov: 60, up: { pitch: 7 } };
/** Shows a shot, rides from one to another, or goes on from wherever the camera is. */
export const still = (at: number, shot: Shot): Moment => ({ at, do: 'camera', shot });
export const ride = (at: number, seconds: number, shot: Shot, to: Shot, cut = true): Moment => ({ at, do: 'camera', shot, to, for: seconds, cut });
/** The same at an even pace: for a shot the camera is already moving in when it is cut to, and still moving when it is cut away. */
export const glide = (at: number, seconds: number, shot: Shot, to: Shot, cut = true): Moment => ({ at, do: 'camera', shot, to, for: seconds, cut, even: true });
export const thing = (at: number, id: string, to: Placing, seconds?: number, how?: 'soft' | 'even' | 'fall' | 'bounce' | 'out'): Moment => ({ at, do: 'thing', id, to, for: seconds, how });
export const walk = (at: number, who: Role, path: (readonly [number, number])[], heading: number, more: { arms?: string; pace?: number } = {}): Moment => ({ at, do: 'walk', who, path, heading, ...more });
export const act = (at: number, who: Role, id: string, more: { seconds?: number; rounds?: number; from?: number } = {}): Moment => ({ at, do: 'act', who, id, ...more });
export const rest = (at: number, who: Role, id: string): Moment => ({ at, do: 'rest', who, id });
export const turn = (at: number, who: Role, heading: number): Moment => ({ at, do: 'turn', who, heading });
export const look = (at: number, who: Role, to: Role | 'camera' | V3 | null): Moment => ({ at, do: 'look', who, to });
export const smile = (at: number, who: Role, k = 1): Moment => ({ at, do: 'face', who, mood: { smile: k, angry: 0 } });
export const sound = (at: number, id: Extract<Moment, { do: 'sound' }>['id'], gain = 1, pan = 0): Moment => ({ at, do: 'sound', id, gain, pan });
export const air = (at: number, a: Air, x: number, z: number, seconds?: number, k = 1): Moment => ({ at, do: 'air', air: a, x, z, for: seconds, k });
export const flash = (at: number, power: number, colour?: V3): Moment => ({ at, do: 'flash', power, colour });
/** Everything but the camera runs at a part of its pace for some seconds. */
export const slow = (at: number, seconds: number, to = 0.3): Moment[] => [{ at, do: 'slow', to, for: 0.12 }, { at: at + seconds, do: 'slow', to: 1, for: 0.35 }];
export const shake = (at: number, power: number): Moment => ({ at, do: 'shake', power });

/** Where both stand when the fight begins, half the way between them. */
export const PLACE = 1.5;
