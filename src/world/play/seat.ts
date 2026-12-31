import type { Object3D } from 'three';
import type { Held } from './cabin';
import type { Bearing } from './drive';

/** What stands at the kerb and can be ridden. */
export const KERB_RIDES = ['scooter', 'bike', 'moto', 'hover'] as const;
export type KerbRide = typeof KERB_RIDES[number];
/** What flies above the streets and can be stopped and taken, in the order of KIND in view/city/CarsTraffic.ts. */
export const CARS = ['car-taxi', 'car-sedan', 'car-racer', 'car-van', 'car-limo', 'car-patrol', 'car-bus', 'car-retro', 'car-sweeper', 'car-stage'] as const;
export type CarRide = typeof CARS[number];
/** What keeps to a timetable on the water and on rails, see view/city/RidesPlan.ts: in a message they come after the cars, in this order. */
export const HULLS = ['boat-taxi', 'boat-police', 'tram'] as const;
export type HullRide = typeof HULLS[number];
/** What flies high over the city: a hover car, a drone with a parcel on which one sits, the airship. In a message they come after the hulls. */
export const SKIES = ['sky-car', 'sky-parcel', 'sky-ship'] as const;
export type SkyRide = typeof SKIES[number];
export const isSky = (k: string | null | undefined): k is SkyRide => !!k && k.startsWith('sky-');
/** What somebody can sit down on, or ride. How it drives says drive.ts. */
export type Ride = KerbRide | CarRide | HullRide | SkyRide;
export const isHull = (k: string | null | undefined): k is HullRide => (HULLS as readonly unknown[]).includes(k);
/** Whoever drives it sits inside, where nobody sees them. */
export const isShut = (k: string | null | undefined): k is CarRide | HullRide | 'sky-car' | 'sky-ship' => isCar(k) || isHull(k) || (isSky(k) && k !== 'sky-parcel');
/** One gets into it from the bank, over its deck. */
export const isBoat = (k: string | null | undefined): k is 'boat-taxi' | 'boat-police' => k === 'boat-taxi' || k === 'boat-police';
export const isCar = (k: string | null | undefined): k is CarRide => !!k && k.startsWith('car-');
/** One gets into it from the ground, through a door beside the seat. */
export type DoorRide = CarRide | 'sky-car';
export const hasDoor = (k: string | null | undefined): k is DoorRide => isCar(k) || k === 'sky-car';
/** Two wheels, or none, with room for somebody behind whoever steers. */
export type Pillion = 'moto' | 'hover';
export const hasPillion = (k: string | null | undefined): k is Pillion => k === 'moto' || k === 'hover';
/** Somebody else can be taken along in it: beside the driver, behind them, on the benches of a boat, the seats of a tram, or on the sofas of the airship, up to which its light takes them. */
export type GuestRide = DoorRide | Pillion | HullRide | 'sky-ship';
export const takesGuests = (k: string | null | undefined): k is GuestRide => hasDoor(k) || hasPillion(k) || isHull(k) || k === 'sky-ship';
/** How far the doors of a boat or a tram stand open for whoever is taken along, 0 to 1, on the left and on the right. */
export type Gates = readonly [left: number, right: number];
export type Seat = Ride | 'bench';
/** What somebody else rides: where it is, and that it is not needed any more. */
export interface Lent { readonly kind: Ride; lead(x: number, y: number, z: number, turn: number, lean: (o: Object3D) => void, b: Bearing, /** where all of it looks, while `turn` is that of the figure */ heading: number, /** who sits in it */ held?: Held | null, /** and beside them */ guest?: { gate: number; within: boolean; mine: boolean; gates?: Gates }): void; end(): void; /** how a boat or a tram lies since the last lead */ readonly lies?: Lies | null }
/** Where the body of something is, and how it lies. */
export interface Lies { x: number; y: number; z: number; yaw: number; pitch: number; bank: number }
/** A vehicle that is not where it belongs, which is at `x`, `z`. `at`: where it stands, as in Things; null while somebody rides it. */
export interface Moved { kind: Ride; x: number; z: number; at: Float32Array | null }
/** What a player does with one. */
export type Moving = { do: 'take'; kind: Ride; x: number; z: number } | { do: 'leave'; /** x, y, z and turn; null: back to its place */ at: number[] | null };
/** One that has left its timetable: `n` is its number there. `at`: x, y, z and turn where it lies; for a tram and the airship the turn is the second of the city in which it was left. Null while somebody drives it. */
export interface Adrift { kind: HullRide | SkyRide; n: number; at: readonly number[] | null }
/** A taxi in the air; `solid` is how much of it is there. */
export interface Cab { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; solid: number; /** how far its parts have come from the robot */ morph: number }
/** A car that somebody drives, or that stands somewhere; `car` is its number in the traffic and says which colours it has. `burn`: the turbo, 0 to 1. */
export interface Driven<K extends Ride = CarRide> { kind: K; car: number; x: number; y: number; z: number; yaw: number; pitch: number; bank: number; solid: number; brake: number; turn: number; burn: number; /** how its wheels turn, how it hangs in its springs and what is bent; nothing of it while it only stands */ b?: Bearing; /** somebody is seen sitting in it */ held?: Held | null; /** and the player looks out of it through their eyes */ within?: boolean; /** the same for the doors of a boat or a tram */ gates?: Gates; /** how far the door on the right is open, 0 to 1 */ gate?: number; /** the player rides along in it: it is not in their way */ mine?: boolean; gear?: number; revs?: number }
/** Where a car with its driver is in this picture. `y` is the ground below it, `lies` is its body. */
export interface Pose { readonly kind: GuestRide; readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly speed: number; readonly b: Bearing; readonly lies: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly pitch: number; readonly bank: number }; /** its driver is just getting out */ readonly out: boolean }
/** Somebody else who takes the player along. */
export interface Host {
  readonly kind: GuestRide; /** which of the seats it is, as soon as it is the player's */ readonly seat: number; /** null as soon as nobody drives it any more */ pose(dt: number): Pose | null;
  /** the seat has been asked for, is the player's, was not to be had, or is lost */ readonly state: 'free' | 'asked' | 'ours' | 'no' | 'gone';
  ask(): void; leave(): void;
  /** told by the player, for the picture of the car; below 0 for a door on the right of a boat or a tram */ door: number; within: boolean; sits: boolean;
}
/** Where one of them stands, and which way it looks. */
export interface Place { kind: Seat; x: number; y: number; z: number; turn: number }
