import type { Object3D } from 'three';
import type { Bearing } from './drive';

/** What stands at the kerb and can be ridden. */
export const KERB_RIDES = ['scooter', 'bike', 'moto', 'hover'] as const;
export type KerbRide = typeof KERB_RIDES[number];
/** What flies above the streets and can be stopped and taken, in the order of KIND in view/city/CarsTraffic.ts. */
export const CARS = ['car-taxi', 'car-sedan', 'car-racer', 'car-van', 'car-limo', 'car-patrol', 'car-bus', 'car-retro', 'car-sweeper', 'car-stage'] as const;
export type CarRide = typeof CARS[number];
/** What somebody can sit down on, or ride. How it drives says drive.ts. */
export type Ride = KerbRide | CarRide;
export const isCar = (k: string | null | undefined): k is CarRide => !!k && k.startsWith('car-');
export type Seat = Ride | 'bench';
/** What somebody else rides: where it is, and that it is not needed any more. */
export interface Lent { readonly kind: Ride; lead(x: number, y: number, z: number, turn: number, lean: (o: Object3D) => void, b: Bearing): void; end(): void }
/** A vehicle that is not where it belongs, which is at `x`, `z`. `at`: where it stands, as in Things; null while somebody rides it. */
export interface Moved { kind: Ride; x: number; z: number; at: Float32Array | null }
/** What a player does with one. */
export type Moving = { do: 'take'; kind: Ride; x: number; z: number } | { do: 'leave'; /** x, y, z and turn; null: back to its place */ at: number[] | null };
/** A taxi in the air; `solid` is how much of it is there. */
export interface Cab { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; solid: number; /** how far its parts have come from the robot */ morph: number }
/** A car that somebody drives, or that stands somewhere; `car` is its number in the traffic and says which colours it has. `burn`: the turbo, 0 to 1. */
export interface Driven { kind: CarRide; car: number; x: number; y: number; z: number; yaw: number; pitch: number; bank: number; solid: number; brake: number; turn: number; burn: number; /** how its wheels turn, how it hangs in its springs and what is bent; nothing of it while it only stands */ b?: Bearing }
/** Where one of them stands, and which way it looks. */
export interface Place { kind: Seat; x: number; y: number; z: number; turn: number }
