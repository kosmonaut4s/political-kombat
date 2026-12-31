import { LIFT } from './parliament';
import { REICHSTAG } from './places';

const s = Math.sin(REICHSTAG.turn), c = Math.cos(REICHSTAG.turn), stop = ({ a, b, y, turn }: { a: number; b: number; y: number; turn: number }) => ({ x: REICHSTAG.x + c * a + s * b, y, z: REICHSTAG.z - s * a + c * b, heading: REICHSTAG.turn + turn });
/** Both stops of the lift to the roof of the parliament in the world: beside the doors of the porch, and on the terrace with the dome before one's eyes. */
export const TERRACE = { low: stop(LIFT.low), high: stop(LIFT.high) } as const;
/** Where the lift takes somebody who stands at one of its doors. */
export function terraceLift(x: number, y: number, z: number): { up: boolean; to: (typeof TERRACE)['low'] } | null {
  for (const up of [true, false]) { const at = up ? TERRACE.low : TERRACE.high; if (Math.hypot(at.x - x, at.z - z) < 1.7 && Math.abs(at.y - y) < 1.5) return { up, to: up ? TERRACE.high : TERRACE.low }; }
  return null;
}
