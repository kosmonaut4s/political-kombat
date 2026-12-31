import { Euler, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import type { Climb } from './climb';
import type { Bearing } from './drive';
import { type CarRide, CARS, hasDoor, hasPillion, type HullRide, HULLS, isHull, type KerbRide, type Ride, type Pillion } from './seat';

type Three = readonly [x: number, y: number, z: number];
/** Where somebody sits in or on something, in metres from its middle and from its lowest point; x to the left, z ahead. Everything else is measured from here: the seat, the wheel and the pedals are built where hips, hands and feet are. */
export interface Post {
  /** the joint of the hips */ hip: Three; /** degrees the back leans to the back; on two wheels to the front, so below 0 */ back: number;
  /** middle of the wheel, its radius and degrees its upper edge leans ahead; or both ends of the bars, r is then half their width */ wheel: Three; r: number; tilt: number;
  /** both feet: the one that steps on the gas and the brake, and the one that rests */ gas: Three; rest: Three;
  /** what is above the head; Infinity in the open */ roof: number;
  /** sits beside the driver, or behind them: no wheel, no pedals, hands in the lap */ guest?: true;
}

/** What is behind the glass: metres to the dashboard and to the back, height of floor and roof; half the width, and where the driver sits, those behind (0: nobody), and how far to the side. */
export const CABINS: readonly (readonly [front: number, back: number, floor: number, roof: number, half: number, driver: number, behind: number, side: number])[] = [
  [1.55, -1.5, 0.55, 2.3, 0.95, 0.6, -0.8, 0.42], [0.75, -1.35, 0.4, 1.36, 0.72, -0.1, -0.85, 0.34], [1.3, -0.5, 0.35, 1.3, 0.55, 0.3, 0, 0], [2, 0.3, 0.8, 2.3, 0.98, 0.95, 0, 0.45], [1.05, -1.9, 0.42, 1.4, 0.74, 0.2, -1.1, 0.34], [0.95, -0.95, 0.3, 1.2, 0.78, -0.05, 0, 0.38],
  [5.05, 3, 1, 2.25, 1.15, 4.1, 0, 0.6], [0.58, -1.35, 0.4, 1.42, 0.68, -0.18, -0.92, 0.32], [1.9, 0.4, 0.6, 2.2, 0.95, 1, 0, 0.42], [2.2, 0.6, 0.55, 1.8, 0.95, 1.3, 0, 0.42],
];
const inCar = ([front, , floor, roof, , driver, , side]: (typeof CABINS)[number]): Post => {
  // where there is room one sits upright, in a flat car nearly on the floor with the legs ahead
  const high = Math.min(1, Math.max(0, (roof - floor - 1) / 0.6)), hip: Three = [side, floor + 0.2 + 0.26 * high, driver - 0.1];
  return { hip, back: 24 - 14 * high, wheel: [side, hip[1] + 0.34 + 0.09 * high, driver + 0.36], r: 0.17, tilt: 24 + 14 * high, gas: [side - 0.1, floor + 0.13, Math.min(front - 0.1, driver + 0.78 - 0.16 * high)], rest: [side + 0.13, floor + 0.1, Math.min(front - 0.14, driver + 0.72 - 0.16 * high)], roof: roof - 0.03 };
};
/** Bars, seat and rests as they are in cars.glb. */
const KERBS: Readonly<Record<KerbRide, Post>> = {
  scooter: { hip: [0, 1.03, -0.13], back: -7, wheel: [0, 1.15, 0.25], r: 0.215, tilt: 0, gas: [-0.05, 0.24, -0.25], rest: [0.05, 0.24, 0.08], roof: Infinity },
  bike: { hip: [0, 1.06, -0.27], back: -16, wheel: [0, 1.06, 0.2], r: 0.29, tilt: 0, gas: [-0.12, 0.28, -0.04], rest: [0.12, 0.44, 0.1], roof: Infinity },
  moto: { hip: [0, 0.99, -0.46], back: -30, wheel: [0, 1.02, 0.19], r: 0.31, tilt: 0, gas: [-0.25, 0.46, -0.3], rest: [0.25, 0.46, -0.3], roof: Infinity },
  hover: { hip: [0, 1.03, -0.44], back: -27, wheel: [0, 1.01, 0.155], r: 0.37, tilt: 0, gas: [-0.27, 0.5, -0.3], rest: [0.27, 0.5, -0.3], roof: Infinity },
};
/** The same for the front and the rear car of the tram and for both boats, in the order of RIDE in view/city/RidesPlan.ts. */
export const HULL_ROOMS: readonly (readonly [front: number, back: number, floor: number, roof: number, half: number])[] = [[10.28, 0.32, 0.68, 2.74, 1.22], [-0.32, -10.28, 0.68, 2.74, 1.22], [0.72, -1.28, 0.9, 2.5, 0.96], [0.8, -1.12, 1, 2.46, 0.74]];
/** The door in the wall behind the cabin of both boats: half its width, from where to where in height, and between where along the boat that wall is. */
export const HATCHES: readonly (readonly [half: number, low: number, high: number, z0: number, z1: number])[] = [[0.36, 0.92, 2.42, -1.62, -1.28], [0.34, 1.23, 2.42, -1.36, -1.02]];
/** The doors on both sides of the tram behind its cab: half the width, from where to where in height, their middle along it, the wall they are in, and the step below that comes out: how high, and how far out. */
export const TRAM_DOOR = { half: 0.42, low: 0.7, high: 2.62, z: 7.7, side: 1.22, step: 0.36, out: 1.72 } as const;
/** The wall behind the driver of the tram, half the width of the door in it, and how high the floor behind that is. */
export const TRAM_CAB = { z: 8.58, half: 0.4, floor: 0.8 } as const;
/** At the helm of a boat, and in the cab of a tram: that has a lever for each hand instead of a wheel, r metres from the middle. High enough to look out of the windows of the model. */
const HELMS: Readonly<Record<HullRide, Post>> = {
  'boat-taxi': { hip: [0, 1.36, -0.24], back: 8, wheel: [0, 1.62, 0.18], r: 0.19, tilt: 30, gas: [-0.12, 1.02, 0.36], rest: [0.12, 1.02, 0.36], roof: 2.47 },
  'boat-police': { hip: [0, 1.47, -0.18], back: 8, wheel: [0, 1.73, 0.24], r: 0.19, tilt: 30, gas: [-0.12, 1.12, 0.42], rest: [0.12, 1.12, 0.42], roof: 2.43 },
  tram: { hip: [0, 1.32, 9.2], back: 8, wheel: [0, 1.52, 9.58], r: 0.24, tilt: 0, gas: [-0.13, 0.9, 9.82], rest: [0.13, 0.9, 9.82], roof: 2.7 },
};
/** In the hover car that flies high over the streets. tools/sky/glider.py builds seat, wheel and pedals where these numbers are. */
const GLIDER: Post = { hip: [0.37, 0.6, -0.1], back: 20, wheel: [0.37, 0.95, 0.36], r: 0.17, tilt: 24, gas: [0.27, 0.5, 0.78], rest: [0.5, 0.47, 0.72], roof: 1.42 };
/** What is around them there, as in HULL_ROOMS. */
export const GLIDER_ROOM: (typeof HULL_ROOMS)[number] = [0.95, -1.4, 0.37, 1.45, 0.8];
/** On the bridge of the airship: tools/sky/airship.py builds seat, wheel and rests where these numbers are. */
const BRIDGE: Post = { hip: [0, 1.86, 17.1], back: 8, wheel: [0, 2.12, 17.52], r: 0.2, tilt: 30, gas: [-0.12, 1.51, 17.7], rest: [0.12, 1.51, 17.7], roof: 3.5 };
/** What is around them there, as in HULL_ROOMS. */
export const BRIDGE_ROOM: (typeof HULL_ROOMS)[number] = [18.6, 14.75, 1.21, 3.6, 1.6];
/** How many the lounge of the airship takes along: two on every sofa, the first near the bridge. The server counts them too (seatsOf in server/src/validate.js). */
export const LOUNGE = 16;
/** On one of its sofas, seen from there: they look out of the window, to z. tools/sky/airship.py builds the sofas where these numbers are. */
const SOFA: Post = { guest: true, hip: [0, 1.46, -0.09], back: 15, wheel: [0, 1.7, 0.4], r: 0.2, tilt: 0, gas: [-0.1, 1.05, 0.42], rest: [0.11, 1.05, 0.36], roof: 3.5 };
const sofa = (n: number): { x: number; z: number; turn: number } => { const s = n % 2 ? -1 : 1, i = n >> 1; return { x: s * 1.08, z: 1.3 + 2.95 * (3 - (i % 4)) + (i < 4 ? 0.39 : -0.39), turn: (s * Math.PI) / 2 }; };
/** Metres a lever of the tram goes ahead for the power and back for the brake. */
const LEVER = 0.07;
/** Metres in front of the middle from which on everything of what stands at the kerb turns with its bars. */
export const BARS: Readonly<Record<KerbRide, number>> = { hover: 0.36, moto: 0.36, bike: 0.12, scooter: 0.2 };
/** Radians somebody on it looks down when it stands, through their own eyes: to where the hands and the instruments are in the picture. The faster it goes, the further ahead they look. */
export const LOOKS: Readonly<Record<KerbRide, number>> = { hover: 0.66, moto: 0.62, bike: 0.64, scooter: 0.6 };
/** Radians the bars turn at most; the shader of the props turns them by as much. */
export const BAR_TURN = 0.42;
/** How much of what is at this place turns with the bars, 0 to 1: the fork, and the grips behind it. */
export const steers = (kind: KerbRide, x: number, y: number, z: number): number => { const k = Math.min(1, Math.max(0, (z - BARS[kind]) / 0.16)), g = y > 0.9 && z > 0.08 ? Math.min(1, Math.max(0, (Math.abs(x) - 0.08) / 0.08)) : 0, m = Math.max(k, g); return m * m * (3 - 2 * m); };

const CAR_POSTS = new Map<Ride, Post>(CARS.map((k: CarRide, i) => [k, inCar(CABINS[i])]));
/** Where its driver sits; null where nobody has built that yet, and the driver stays unseen. */
export const postOf = (kind: Ride): Post | null => CAR_POSTS.get(kind) ?? (kind === 'sky-car' ? GLIDER : kind === 'sky-ship' ? BRIDGE : isHull(kind) ? HELMS[kind] : kind in KERBS ? KERBS[kind as KerbRide] : null);

/** Behind whoever steers, a little higher and upright, with the hands at their waist: that is what the wheel is here. */
const PILLIONS: Readonly<Record<Pillion, Post>> = {
  moto: { guest: true, hip: [0, 1.1, -0.79], back: -15, wheel: [0, 1.13, -0.38], r: 0.175, tilt: 0, gas: [-0.24, 0.5, -0.66], rest: [0.24, 0.5, -0.66], roof: Infinity },
  hover: { guest: true, hip: [0, 1.12, -0.77], back: -15, wheel: [0, 1.17, -0.3], r: 0.175, tilt: 0, gas: [-0.27, 0.53, -0.64], rest: [0.27, 0.53, -0.64], roof: Infinity },
};
/** How many a boat and a tram take along. The server counts them too (seatsOf in server/src/validate.js). */
export const BERTHS: Readonly<Record<HullRide, number>> = { 'boat-taxi': 2, 'boat-police': 2, tram: 14 };
/** On one of the benches behind the helm, or on a seat at the aisle of the front car of the tram, the first behind its door; they look ahead. view/city/Helms.ts builds benches and seats where these numbers are. */
const berth = (kind: HullRide, n: number): Post => {
  const tram = kind === 'tram', [, back, floor, roof, half] = HULL_ROOMS[tram ? 0 : HULLS.indexOf(kind) + 2], s = n % 2 ? -1 : 1, x = s * (tram ? 0.48 : half - 0.2), y = floor + (tram ? 0.55 : 0.51), z = tram ? 6.39 - 0.92 * (n >> 1) : back + 0.44;
  return { guest: true, hip: [x, y, z], back: 8, wheel: [x, y + 0.25, z + 0.4], r: 0.2, tilt: 0, gas: [x - 0.1, floor + 0.1, z + 0.42], rest: [x + 0.1, floor + 0.1, z + 0.42], roof: roof - 0.03 };
};
/** Where somebody sits beside the driver of a car or of a hover car, behind them on two wheels, or on which `seat` of a boat or a tram; null where there is no such seat. */
export const guestOf = (kind: Ride, seat = 0): Post | null => {
  if (kind === 'sky-ship') return SOFA; if (isHull(kind)) return berth(kind, seat); if (hasPillion(kind)) return PILLIONS[kind]; const p = hasDoor(kind) ? postOf(kind) : null; if (!p?.hip[0]) return null;
  const [x, y, z] = p.hip, [, fy, fz] = p.rest; return { ...p, guest: true, hip: [-x, y, z], back: p.back + 3, gas: [-x - 0.1, fy, fz], rest: [-x + 0.1, fy, fz] };
};

/** Radians the wheel of a car is turned at most: as far as both hands can stay on it. */
export const WHEEL_TURN = 1.15;
const V = new Vector3(), Q = new Quaternion(), E = new Euler();
/** How the wheel stands: leaning, and turned by the steering. */
export const wheelTurn = (p: Post, wheel: number, out: Quaternion): Quaternion => out.setFromEuler(E.set((p.tilt * Math.PI) / 180, 0, 0)).multiply(Q.setFromAxisAngle(V.set(0, 0, 1), wheel * WHEEL_TURN));
/** Where a vehicle is and how it lies, in the same order as in the shader of the cars. */
export const frameOf = (o: { x: number; y: number; z: number; yaw: number; pitch: number; bank: number }, out: Matrix4): Matrix4 => out.makeRotationFromEuler(E.set(-o.pitch, o.yaw, -o.bank, 'YXZ')).setPosition(o.x, o.y, o.z);
/** The same for something that is turned and put into its place by its shader already: only how it lies. */
export const lay = (o: { x: number; y: number; z: number; yaw: number; pitch: number; bank: number }, to: Object3D): void => { to.quaternion.setFromEuler(E.set(-o.pitch, o.yaw, -o.bank, 'YXZ')).multiply(Q.setFromAxisAngle(V.set(0, 1, 0), -o.yaw)); to.position.set(o.x, o.y, o.z).sub(V.set(o.x, o.y, o.z).applyQuaternion(to.quaternion)); };

/** The places a body is held at, in the space of the vehicle, or in that of its sofa, which stands turned in there at `place`. The numbers are its own: hands and feet move on the wheel, the bars and the pedals. */
export interface Held { readonly post: Post; readonly kind: Ride; readonly place: Matrix4 | null; readonly turn: number; /** they are just getting in or out, and how far their door is open, 0 to 1 */ climb: Climb | null; door: number; readonly hip: Vector3; readonly hands: { readonly l: Vector3; readonly r: Vector3 }; readonly feet: { readonly l: Vector3; readonly r: Vector3 }; /** which way the bars or the wheel are, -1 to 1 */ wheel: number; /** where the hips have really come to rest and how far the back leans, for the seat below them: whoever is tall sits lower */ readonly sat: { readonly hip: Vector3; back: number; /** metres the wheel is drawn towards whoever has short arms */ pull: number; /** between the eyes, in the space of the vehicle */ readonly eye: Vector3 } }
export const held = (kind: Ride, guest = false, seat = 0): Held | null => { const post = guest ? guestOf(kind, seat) : postOf(kind), at = guest && kind === 'sky-ship' ? sofa(seat) : null; return post && { post, kind, place: at && new Matrix4().makeRotationY(at.turn).setPosition(at.x, 0, at.z), turn: at?.turn ?? 0, climb: null, door: 0, hip: new Vector3(...post.hip), hands: { l: new Vector3(), r: new Vector3() }, feet: { l: new Vector3(), r: new Vector3() }, wheel: 0, sat: { hip: new Vector3(...post.hip), back: post.back, pull: 0, eye: new Vector3(...post.hip).add(V.set(0, 0.68, 0.1)) } }; };
/** Where that space is, for something that lies like this. */
export const seatIn = (h: Held, o: Parameters<typeof frameOf>[0], out: Matrix4): Matrix4 => { frameOf(o, out); return h.place ? out.multiply(h.place) : out; };
/** Puts hands and feet where the driving has them in this picture. */
export function hold(h: Held, kind: Ride, b: Bearing | null): Held {
  const { post: p, hands, feet } = h, w = (h.wheel = b?.wheel ?? 0);
  if (p.guest) { if (hasPillion(kind)) for (const s of ['l', 'r'] as const) hands[s].set(s === 'l' ? p.r : -p.r, p.wheel[1], p.wheel[2]); else for (const s of ['l', 'r'] as const) hands[s].copy(h.sat.hip).add(V.set(s === 'l' ? 0.11 : -0.11, 0.13, 0.27)); feet.l.set(...p.rest); feet.r.set(...p.gas); return h; }
  for (const s of ['l', 'r'] as const) {
    const side = s === 'l' ? 1 : -1, at = hands[s];
    if (kind === 'tram') at.set(side * p.r, p.wheel[1], p.wheel[2] + LEVER * (s === 'l' ? Math.min(1, Math.max(0, b?.gain ?? 0)) : -Math.min(1, Math.max(0, -(b?.gain ?? 0) / 2))));
    else if (hasDoor(kind) || isHull(kind) || kind === 'sky-ship') at.set(side * p.r, 0.02, 0).applyQuaternion(wheelTurn(p, w, Q2)).add(V.set(p.wheel[0], p.wheel[1], p.wheel[2] - h.sat.pull));
    else {
      const [x, y, z] = [side * p.r, p.wheel[1], p.wheel[2]], from = BARS[kind as KerbRide], a = -w * BAR_TURN * steers(kind as KerbRide, x, y, z), c = Math.cos(a), t = Math.sin(a), d = z - from;
      at.set(x * c + d * t, y, from + d * c - x * t);
    }
  }
  feet.l.set(...p.rest); feet.r.set(...p.gas);
  // the right foot goes over to the brake, and down on whichever it is on
  if (hasDoor(kind) && b) { feet.r.x += 0.13 * b.brake; feet.r.z += 0.035 * Math.max(b.brake, Math.min(1, Math.max(0, b.gain) / 6)); }
  return h;
}
const Q2 = new Quaternion();
