import { type ArenaPlace, ARENAS } from '../city/arenas';
import type { Ground } from '../core/Ground';
import { fit, type Spot } from './spot';

/** Metres from the middle within which one can enter. */
const ENTER = 5;
export const arenaAt = (x: number, z: number): ArenaPlace | null => ARENAS.find((a) => Math.hypot(a.x - x, a.z - z) < ENTER) ?? null;
/** The stage of an arena lies where it is drawn, and nowhere else. Null while the ground there is not loaded. */
export function arenaSpot(g: Ground, { x, z, yaw }: ArenaPlace): Spot | null { const s = fit(g, x, z, yaw); return s && { x, z, yaw, y: s.y, tilt: s.tilt }; }
