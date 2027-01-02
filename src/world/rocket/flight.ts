/** The flight between the two games as numbers: where the ship is, what it has left, and the gates it goes through. The picture is view/FlightView.ts. Whatever somebody does or does not do, it arrives. */
export const COURSE = { /** the way, in the seconds it was once filmed in */ length: 20, /** how much of it a second brings without a hand on the lever */ rate: 0.62, /** metres to each side */ wide: 12, /** metres beside the middle of a gate that still go through */ open: 5.2 } as const;
/** When each gate comes, and how far beside the middle it stands. Each gives a permit, and with it fuel and power. */
export const GATES: readonly (readonly [at: number, side: number])[] = [[2.2, 3], [3.6, -4], [5, -9], [6.4, 1], [7.8, 8], [9.2, 2], [10.6, -7], [12, -10], [13.3, 0], [14.6, 9]];
export interface Flight { at: number; side: number; drift: number; pace: number; fuel: number; air: number; power: number; /** of each gate: not there yet, through it, or past it */ gates: (boolean | null)[] }
/** -1 to 1 each: left and right, brake and thrust. */
export interface Stick { side: number; push: number }
export const takeOff = (): Flight => ({ at: 0, side: 0, drift: 0, pace: 1, fuel: 100, air: 100, power: 80, gates: GATES.map(() => null) });
export const permits = (f: Flight): number => f.gates.filter(Boolean).length;

const within = (v: number, a: number, b: number): number => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : Math.min(b, Math.max(a, 0)));
/** Moves it on, and says what became of a gate on the way. */
export function fly(f: Flight, seconds: number, stick: Stick): 'through' | 'past' | null {
  const dt = within(seconds, 0, 0.1), side = within(stick.side, -1, 1), push = within(stick.push, -1, 1), ease = (k: number) => 1 - Math.exp(-k * dt); let said: 'through' | 'past' | null = null;
  f.pace += ((push > 0 ? 1 + (f.fuel > 0 ? 0.6 * push : 0) : 1 + 0.4 * push) - f.pace) * ease(2.5);
  f.drift += (side * (f.power > 0 ? 15 : 8) - f.drift) * ease(5); f.side += f.drift * dt; if (Math.abs(f.side) > COURSE.wide) { f.side = Math.sign(f.side) * COURSE.wide; f.drift = 0; }
  f.fuel = within(f.fuel - dt * (1.9 + 3.6 * Math.max(0, push)), 0, 100); f.air = within(f.air - dt * 1.1, 12, 100); f.power = within(f.power - dt * 5 * Math.abs(side), 0, 100); f.at = Math.min(COURSE.length, f.at + dt * COURSE.rate * f.pace);
  GATES.forEach(([at, x], i) => { if (f.gates[i] !== null || f.at < at) return; const ok = Math.abs(f.side - x) < COURSE.open; f.gates[i] = ok; said = ok ? 'through' : 'past'; if (ok) { f.fuel = within(f.fuel + 5, 0, 100); f.power = within(f.power + 14, 0, 100); } });
  return said;
}
