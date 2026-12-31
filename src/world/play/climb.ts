import { Quaternion, Vector3 } from 'three';
import { BOAT } from '../view/city/RidesPlan';
import { CABINS, GLIDER_ROOM, HATCHES, guestOf, type Held, HULL_ROOMS, type Post, postOf, TRAM_CAB, TRAM_DOOR } from './cabin';
import { DRIVES } from './drive';
import { CARS, hasDoor, HULLS, isBoat, isCar, type Ride } from './seat';

/** Somebody gets in or out: `k` is 0 beside it and 1 in the seat. Where they stand is told in the space of the vehicle, with the ground as y, and `yaw` says how they are turned there. */
export interface Climb { k: number; readonly out: boolean; readonly from: Vector3; readonly yaw: number }
/** Seconds it takes; longer for whoever has to go far back in a tram, to where they `post` themselves. */
export const climbTime = (kind: Ride, post?: Post): number => (hasDoor(kind) ? 1.75 : isBoat(kind) ? 3.4 : kind === 'tram' ? (post?.guest ? Math.max(4.2, 2.9 + (TRAM_DOOR.z - post.hip[2]) * 0.95) : 4.2) : 1.1);

/** The door of the driver, seen in the space of the car: from where to where along it and in height (that of a low car ends below its window, which is down then), and how far out its hinge is, which is at its front. */
export type Door = readonly [back: number, front: number, low: number, high: number, side: number];
export const DOORS: readonly Door[] = CARS.map((kind, i) => { const [front, , floor, roof, half] = CABINS[i], p = postOf(kind)!; return [p.hip[2] - (kind === 'car-sweeper' ? /* its hose comes down right behind */ 0.08 : 0.4), Math.min(front + 0.05, p.wheel[2] + 0.36), floor - 0.12, roof < 1.7 ? Math.min(roof - 0.45, p.wheel[1] + 0.06) + 0.03 : roof - 0.12, half] as const; });
/** The same of the hover car. */
const GLIDER: Door = [-0.52, 0.66, 0.24, 0.84, 0.98];
/** From this share of the half width on something belongs to the door. */
export const DOOR_SIDE = 0.55;
/** Radians a door opens; that of the racer and of the hover car goes up like a wing. */
export const OPENS = 1.15, WING = CARS.indexOf('car-racer');

const clamp = (v: number) => Math.min(1, Math.max(0, v)), go = (k: number, a: number, b: number) => { const t = clamp((k - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The same for the shaders: whether something of a car belongs to that door, and where it is when it stands open by so many radians. `d` is its back, front, bottom and top, `side` half the width of the car. */
export const DOOR_GLSL = /* glsl */`
bool ofDoor( vec3 p, vec4 d, float side ) { return p.x > side * ${DOOR_SIDE} && p.z > d.x && p.z < d.y && p.y > d.z && p.y < d.w; }
vec3 swung( vec3 p, float a, bool wing ) { float c = cos( a ), s = sin( a ); return wing ? vec3( p.x, c * p.y - s * p.z, s * p.y + c * p.z ) : vec3( c * p.x - s * p.z, p.y, s * p.x + c * p.z ); }`;

/** How far the door is open. It stands open while the body goes through. */
export const doorAt = (k: number): number => go(k, 0.03, 0.26) * (1 - go(k, 0.8, 0.98));

/** Where somebody waits beside it before getting in, and stands after getting out: metres to the left and ahead. A guest has the door on the right. */
export const beside = (kind: Ride, guest = false): readonly [number, number] => { const p = postOf(kind); return hasDoor(kind) && p ? [(guest ? -1 : 1) * (DRIVES[kind].wide + 0.45), p.hip[2] - 0.05] : [guest ? -0.7 : 0.7, (guest ? guestOf(kind) : p)?.hip[2] ?? 0]; };

const A = new Vector3(), B = new Vector3(), C = new Vector3(), UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, 1), ACROSS = new Vector3(1, 0, 0), Q = new Quaternion();
/** From `a` over `m` to `b`, along a bend. */
const over = (out: Vector3, a: Vector3, m: Vector3, b: Vector3, t: number) => out.set(0, 0, 0).addScaledVector(a, (1 - t) ** 2).addScaledVector(m, 2 * t * (1 - t)).addScaledVector(b, t * t);
/** The edge of the door that a hand holds, as far as it is open. */
function edge(d: Door, open: number, wing: boolean, ground: number, out: Vector3): Vector3 {
  const l = d[1] - d[0] - 0.12, a = open * OPENS, y = Math.min(d[3] - 0.03, d[2] + 0.85, ground + 1.15); return wing ? out.set(d[4] + 0.05, y + Math.sin(a) * l * 0.8, d[1] - Math.cos(a) * l) : out.set(d[4] + Math.sin(a) * l, y, d[1] - Math.cos(a) * l);
}

/** How far and how high somebody jumps from the bank onto a boat; from further away they are simply on board. */
const FAR = 5.5, HIGH = 2.6;
/** Where a boat has its lowest point, and where somebody on the bank is from there; null when that is too far for a jump. */
export function ashore(boat: { x: number; y: number; z: number; yaw: number }, at: { x: number; y: number; z: number }): Vector3 | null {
  const s = Math.sin(boat.yaw), c = Math.cos(boat.yaw), dx = at.x - boat.x, dz = at.z - boat.z, from = new Vector3(dx * c - dz * s, at.y - boat.y + BOAT.draft, dx * s + dz * c);
  return Math.hypot(from.x, from.z + 1.8) < FAR && Math.abs(from.y - 1) < HIGH ? from : null;
}
/** Metres from the middle of a tram at which somebody stands in front of its door. */
export const BESIDE_TRAM = 2.2;
/** The same for a tram, whose doors are at both sides; null for whoever does not stand in front of one. */
export function atDoor(tram: { x: number; y: number; z: number; yaw: number }, at: { x: number; y: number; z: number }): Vector3 | null {
  const s = Math.sin(tram.yaw), c = Math.cos(tram.yaw), dx = at.x - tram.x, dz = at.z - tram.z, from = new Vector3(dx * c - dz * s, at.y - tram.y, dx * s + dz * c), wide = Math.abs(from.x);
  return wide > 1.75 && wide < 2.9 && Math.abs(from.z - TRAM_DOOR.z) < 0.8 && Math.abs(from.y) < 0.5 ? from : null;
}
/** Where somebody can stand in front of a door of a tram: on the side of `near` first, or else on the other one. `find`: the nearest free place to a point. */
export function platform(tram: { x: number; y: number; z: number; yaw: number }, near: { x: number; z: number } | null, find: (x: number, z: number) => { x: number; y: number; z: number } | null): { x: number; y: number; z: number } | null {
  const s = Math.sin(tram.yaw), c = Math.cos(tram.yaw), first = near && (near.x - tram.x) * c - (near.z - tram.z) * s < 0 ? -1 : 1;
  for (const side of [first, -first]) { const at = find(tram.x + c * side * BESIDE_TRAM + s * TRAM_DOOR.z, tram.z - s * side * BESIDE_TRAM + c * TRAM_DOOR.z); if (at && atDoor(tram, at)) return at; }
  return null;
}
/** Boats: until here of the way in one jumps from the bank to the deck, and from there on one sits down. */
const LEAP = 0.2, ARRIVES = 0.76;
/** Metres of a step. */
const STEP = 0.46;
/** Into the tram: over the step, through the door at the side and the one behind the driver, past the seat. */
function carriage(post: Post, from: Vector3) {
  const { z, side, step, out } = TRAM_DOOR, s = from.x < 0 ? -1 : 1, level = (x: number, l: number) => (Math.abs(x) > out ? from.y : Math.abs(x) > side ? Math.max(from.y, step) : l > TRAM_CAB.z ? TRAM_CAB.floor : HULL_ROOMS[0][2]);
  // whoever is taken along turns the other way behind the door, and goes along the aisle
  if (post.guest) return { spots: [[from.x, from.z], [s * out, z], [s * 0.55, z], [0, z - 0.4], [0, post.hip[2] + 0.3], [Math.sign(post.hip[0]) * 0.08, post.hip[2] + 0.06]] as (readonly [number, number])[], roof: TRAM_DOOR.high, level };
  return { spots: [[from.x, from.z], [s * out, z], [s * 0.55, z], [s * 0.08, z + 0.4], [s * 0.1, TRAM_CAB.z + 0.14], [s * 0.42, 9], [s * 0.42, post.hip[2] + 0.02]] as (readonly [number, number])[], roof: TRAM_DOOR.high, level };
}
/** The way on board: where one lands on the deck behind the cabin, through the door, and beside the seat. `level`: how high the floor is there. */
function gangway(kind: Ride, post: Post, from: Vector3) {
  const tram = kind === 'tram' ? carriage(post, from) : null, i = HULLS.indexOf(kind as (typeof HULLS)[number]), [, back, floor, roof] = HULL_ROOMS[tram ? 0 : i + 2], [, low, , z0] = HATCHES[tram ? 0 : i], s = from.x < 0 ? -1 : 1, spots = tram?.spots ?? [[s * 0.12, z0 - 0.45], [0, z0 - 0.2], post.guest ? [0, back + 0.62] : [0, back + 0.4], post.guest ? [Math.sign(post.hip[0]) * 0.26, post.hip[2] + 0.22] : [s * 0.38, post.hip[2] + 0.02]] as (readonly [number, number])[];
  const far = [0]; for (let n = 1; n < spots.length; n++) far.push(far[n - 1] + Math.hypot(spots[n][0] - spots[n - 1][0], spots[n][1] - spots[n - 1][1])); const long = far[far.length - 1], inside = far[1] + 0.54;
  const spot = (d: number): [number, number] => { let n = 1; while (n < far.length - 1 && d > far[n]) n++; const t = clamp((d - far[n - 1]) / (far[n] - far[n - 1])); return [spots[n - 1][0] + (spots[n][0] - spots[n - 1][0]) * t, spots[n - 1][1] + (spots[n][1] - spots[n - 1][1]) * t]; };
  const faces = (d: number) => { const a = spot(Math.max(0, d - 0.2)), b = spot(Math.min(long, d + 0.2)); return Math.atan2(b[0] - a[0], b[1] - a[1]); };
  if (tram) {
    const level = (d: number) => tram.level(...spot(d)), near = [-0.35, -0.25, -0.15, -0.05, 0.05, 0.15, 0.25, 0.35];
    return { spots, long, leap: 0, roof: tram.roof, spot, faces, level, under: (d: number) => near.reduce((sum, u) => sum + level(Math.min(long, Math.max(0, d + u))), 0) / near.length };
  }
  const level = (d: number) => (d < inside ? low : floor);
  return { spots, long, leap: LEAP, roof, spot, faces, level, under: (d: number) => low + (floor - low) * go(d, inside - 0.6, inside) };
}
/** From the bank over the deck to the helm of a boat, on foot; the way out is the same one, but they look where they go. */
function aboard(kind: Ride, post: Post, { k, from, yaw, out }: Climb, at: Limbs, back: number, high: number, ankle: number, turn: Quaternion): number {
  const { hip, hands, feet } = at, w = gangway(kind, post, from), sat = hip.clone(), pedals = { l: feet.l.clone(), r: feet.r.clone() }, leap = w.leap ? clamp(k / w.leap) : 1, sits = go(k, ARRIVES, 0.96), s = w.long * go(k, w.leap, ARRIVES - 0.08), flip = out ? Math.PI : 0;
  const near = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t, leaps = Math.atan2(w.spots[0][0] - from.x, w.spots[0][1] - from.z), way = near(leaps, w.faces(s), w.leap ? go(k, w.leap * 0.3, w.leap) : 1) + flip, looks = near(near(out ? leaps + flip : yaw, way, go(k, 0, 0.05)), 0, go(k, ARRIVES - 0.12, ARRIVES + 0.06));
  const foot = (side: number, [x, z]: readonly [number, number], y: number, a: number, to: Vector3) => to.set(x + side * 0.1 * Math.cos(a), y + ankle, z - side * 0.1 * Math.sin(a));
  // in there it is low: whoever is tall bends the knees and the back as far as it takes
  const below = w.leap ? go(k, w.leap * 0.5, w.leap * 1.25) : go(k, 0, 0.12), dips = w.leap ? 0.14 : 0.05, least = w.roof - 0.16 - 0.45 * high;
  if (leap < 1) {
    const u = leap, up = from.y + (w.level(0) - from.y) * u + 4 * u * (1 - u) * (0.35 + Math.max(0, w.level(0) - from.y) * 0.2); hip.set(from.x + (w.spots[0][0] - from.x) * u, up + high - Math.min(0.45, Math.max(dips, w.level(0) + high - least)) * below, from.z + (w.spots[0][1] - from.z) * u);
    for (const f of ['l', 'r'] as const) { const side = f === 'l' ? 1 : -1; foot(side, [hip.x, hip.z], up + Math.sin(Math.PI * u) * (side > 0 ? 0.3 : 0.12), way, feet[f]); }
  } else {
    const [x, z] = w.spot(s), y = w.under(s), stands = new Vector3(x, y + high - Math.min(0.45, Math.max(dips, y + high - least)) * below, z), rises = B.set((x + sat.x) / 2, Math.max(stands.y, sat.y) - 0.04, (z + sat.z) / 2 + 0.05).clone(); over(hip, stands, rises, sat, sits);
    for (const f of ['l', 'r'] as const) {
      // one foot stands while the other one goes past it
      const side = f === 'l' ? 1 : -1, c = s / (2 * STEP) + (side > 0 ? 0.5 : 0), n = Math.floor(c), u = clamp((c - n - 0.5) * 2), put = (m: number) => (m <= 0 ? /* both land beside each other */ 0 : Math.min(w.long, (m + 0.25 - (side > 0 ? 0.5 : 0)) * 2 * STEP)), a = put(n), b = put(n + 1), ends = go(s, w.long - 0.4, w.long), e = u * u * (3 - 2 * u) * (1 - ends) + ends, d = a + (b - a) * e;
      foot(side, w.spot(d), w.level(a) + (w.level(b) - w.level(a)) * e + (b > a ? Math.sin(Math.PI * u) * (0.11 + Math.abs(w.level(b) - w.level(a)) * 0.6) * (1 - ends) : 0), near(w.faces(d) + flip, looks, go(k, ARRIVES - 0.12, ARRIVES - 0.06)), feet[f]);
      const stood = feet[f].clone(), t = go(k, f === (from.x < 0 ? 'l' : 'r') ? ARRIVES : ARRIVES + 0.07, f === (from.x < 0 ? 'l' : 'r') ? 0.93 : 0.99); over(feet[f], stood, C.set((stood.x + pedals[f].x) / 2, Math.max(stood.y, pedals[f].y) + 0.12, (stood.z + pedals[f].z) / 2), pedals[f], t);
    }
  }
  const bow = Math.acos(clamp((w.roof - 0.16 - hip.y) / (0.78 * high))) * below;
  // behind the driver of a tram it is narrow: the arms stay close
  const narrow = w.leap ? 0 : go(k, 0.3, 0.42) * (1 - go(k, 0.6, 0.72)), swing = leap < 1 ? 0 : Math.sin((s / STEP) * Math.PI) * 0.13 * (1 - narrow) * (1 - sits), sin = Math.sin(looks), cos = Math.cos(looks);
  for (const f of ['l', 'r'] as const) { const side = f === 'l' ? 1 : -1, x = side * (0.27 - (w.leap ? 0.16 : 0.05 + 0.14 * narrow) * below + 0.16 * Math.sin(Math.PI * leap)), z = 0.08 + side * swing + bow * 0.35, wheel = hands[f].clone(); hands[f].set(hip.x + cos * x + sin * z, hip.y - 0.02 + 0.25 * Math.sin(Math.PI * leap), hip.z - sin * x + cos * z).lerp(wheel, go(k, ARRIVES + 0.04, 0.98)); }
  turn.setFromAxisAngle(UP, looks).multiply(Q.setFromAxisAngle(ACROSS, bow)); return back * sits;
}

export interface Limbs { hip: Vector3; hands: { l: Vector3; r: Vector3 }; feet: { l: Vector3; r: Vector3 } }
/**
 * Takes the places of a seated body and puts them where they are at this moment of getting in. `high`: metres from the soles to the hips of whoever stands, `ankle` from the soles
 * to the joint of the foot. Returns degrees the back leans now; `turn` is how the whole body is turned around its hips.
 */
export function climbing(kind: Ride, post: Post, { k, from, yaw, out }: Climb, at: Limbs, back: number, high: number, ankle: number, turn: Quaternion): number {
  if (isBoat(kind) || kind === 'tram') return aboard(kind, post, { k, from, yaw, out }, at, back, high, ankle, turn);
  const car = hasDoor(kind), s = from.x < 0 ? -1 : 1, near = s > 0 ? 'l' : 'r', far = s > 0 ? 'r' : 'l', { hip, hands, feet } = at, sat = A.copy(hip).clone(), ground = from.y;
  const stands = new Vector3(from.x, ground + high, from.z), c = Math.cos(yaw), t = Math.sin(yaw), beside = (x: number, y: number, z: number) => new Vector3(from.x + c * x + t * z, y, from.z - t * x + c * z), foot = { l: beside(0.1, ground + ankle, 0), r: beside(-0.1, ground + ankle, 0) };
  // the hips: over the sill and down into the seat, or up and onto the saddle
  const m = car ? B.set(sat.x + s * 0.42, sat.y + 0.1, sat.z + 0.02) : B.set((stands.x + sat.x) / 2, Math.max(stands.y, sat.y) + 0.06, sat.z - 0.03), h = car ? go(k, 0.3, 0.74) : go(k, 0.2, 0.8); over(hip, stands, m.clone(), sat, h);
  // the leg on the inside goes first, the other one follows when the weight is in the seat
  const step = (f: Vector3, a: Vector3, high3: Vector3, u: number) => { const to = f.clone(); over(f, a, high3, to, u); };
  if (car) { const sill = Math.max(isCar(kind) ? CABINS[CARS.indexOf(kind)][2] : GLIDER_ROOM[2], ground) + 0.42; step(feet[far], foot[far], new Vector3((foot[far].x + feet[far].x) / 2, sill, Math.max(foot[far].z, feet[far].z) - 0.1), go(k, 0.22, 0.52)); step(feet[near], foot[near], new Vector3((foot[near].x + feet[near].x) / 2, sill, feet[near].z - 0.02), go(k, 0.6, 0.86)); }
  else { step(feet[far], foot[far], new Vector3(0, sat.y + 0.85, sat.z - 0.75), go(k, 0.12, 0.7)); step(feet[near], foot[near], new Vector3(foot[near].x, (foot[near].y + feet[near].y) / 2 + 0.05, feet[near].z), go(k, 0.62, 0.95)); }
  // hands: hanging down, then at the door and the wheel
  const idle = (side: number) => new Vector3(hip.x + side * 0.3, hip.y - 0.04, hip.z + 0.06), grip = (hand: Vector3, side: number, a: number, b: number) => { hand.lerpVectors(idle(side), hand, go(k, a, b)); };
  grip(hands[far], far === 'l' ? 1 : -1, car ? 0.36 : 0, car ? 0.74 : 0.36);
  if (car) {
    const door = edge(isCar(kind) ? DOORS[CARS.indexOf(kind)] : GLIDER, doorAt(k), !isCar(kind) || CARS.indexOf(kind) === WING, ground, new Vector3()), out = near === 'l' ? 1 : -1, wheel = hands[near].clone(), on = s > 0 || post.guest ? go(k, 0, 0.1) * (1 - go(k, 0.28, 0.46)) + go(k, 0.6, 0.79) * (1 - go(k, 0.86, 1)) : 0;
    door.x *= s; hands[near].lerpVectors(idle(out), wheel, go(k, 0.8, 1)).lerp(door, on);
  } else grip(hands[near], near === 'l' ? 1 : -1, 0, 0.25);
  // through the door the head goes down and in first
  const bow = car ? go(k, 0.24, 0.45) * (1 - go(k, 0.6, 0.86)) : 0, sits = go(k, car ? 0.3 : 0.1, 0.85);
  turn.setFromAxisAngle(UP, yaw * (1 - go(k, 0.05, 0.4)) + s * bow * 0.35).multiply(Q.setFromAxisAngle(AHEAD, s * bow * 0.42)); return back * sits - bow * (post.roof < 1.6 ? 40 : 14);
}

/** Moves the moment on; true when it is over. */
export function climbOn(c: Climb, kind: Ride, dt: number, post?: Post): boolean { c.k = clamp(c.k + (c.out ? -dt : dt) / climbTime(kind, post)); return c.k === (c.out ? 0 : 1); }
/** How far the door behind the driver of a tram is open. */
export const gateAt = (c: Climb | null): number => (c ? go(c.k, 0.28, 0.4) * (1 - go(c.k, 0.6, 0.72)) : 0);
/** The same as a number that says on which side: below 0 on the right. */
export const sided = (h: Held | null | undefined): number => (h?.climb ? (h.climb.from.x < 0 ? -h.door : h.door) : 0);
/** Tells whoever is held what the moment is. */
export const during = (h: Held, c: Climb | null): void => { h.climb = c; h.door = c ? (h.kind === 'tram' ? go(c.k, 0, 0.12) * (1 - go(c.k, 0.44, 0.58)) : isBoat(h.kind) ? go(c.k, 0.12, 0.26) * (1 - go(c.k, 0.62, 0.76)) : doorAt(c.k)) : 0; };
