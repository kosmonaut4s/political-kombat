import type { Object3D } from 'three';
import { round } from '../core/mover';

/** What somebody can sit down on, or ride. */
export type Ride = 'scooter' | 'bike' | 'moto' | 'hover';
export type Seat = Ride | 'bench';
/** What somebody else rides: where it is, and that it is not needed any more. */
export interface Lent { readonly kind: Ride; lead(x: number, y: number, z: number, turn: number, lean: (o: Object3D) => void): void; end(): void }
/** A vehicle that is not where it belongs, which is at `x`, `z`. `at`: where it stands, as in Things; null while somebody rides it. */
export interface Moved { kind: Ride; x: number; z: number; at: Float32Array | null }
/** What a player does with one. */
export type Moving = { do: 'take'; kind: Ride; x: number; z: number } | { do: 'leave'; /** x, y, z and turn; null: back to its place */ at: number[] | null };
/** A taxi in the air; `solid` is how much of it is there. */
export interface Cab { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; solid: number; /** how far its parts have come from the robot */ morph: number }
/** Where one of them stands, and which way it looks. */
export interface Place { kind: Seat; x: number; y: number; z: number; turn: number }

/** Metres a second with and without the button for running; metres a second squared for gaining speed and for braking; radians a second it comes round; and metres the camera is further back. */
export const DRIVE: Readonly<Record<Ride, { easy: number; fast: number; push: number; brake: number; turn: number; away: number }>> = {
  scooter: { easy: 4, fast: 7, push: 4, brake: 9, turn: 2.8, away: 0.7 },
  bike: { easy: 5, fast: 9, push: 4, brake: 9, turn: 2.5, away: 1.1 },
  moto: { easy: 8, fast: 17, push: 8, brake: 14, turn: 2.2, away: 1.9 },
  hover: { easy: 9, fast: 21, push: 9, brake: 13, turn: 2, away: 2.2 },
};
/** Metres a second it may be faster than it really gets on, before it has met a wall. */
const MET = 1.5;

/** One step of a ride: the speed it has now and the way it looks. `x`, `z`: where somebody wants to go, of length 0 to 1; `real`: metres a second it has really made. */
export function steer(kind: Ride, speed: number, heading: number, real: number, want: { x: number; z: number; run: boolean }, dt: number): { speed: number; heading: number } {
  const d = DRIVE[kind], size = Math.min(1, Math.hypot(want.x, want.z)), off = size > 0.05 ? round(Math.atan2(want.x, want.z) - heading) : 0;
  // nobody takes a sharp bend at full speed
  const aim = size > 0.05 ? (want.run ? d.fast : d.easy) * size * Math.max(0.3, Math.cos(Math.min(1.2, Math.abs(off)))) : 0, now = Math.min(speed, real + MET);
  const next = now + Math.max(-d.brake * dt, Math.min(d.push * dt, aim - now)), most = d.turn * dt * Math.min(1, next / 1.5);
  return { speed: next < 0.05 && !aim ? 0 : next, heading: round(heading + Math.max(-most, Math.min(most, off))) };
}
