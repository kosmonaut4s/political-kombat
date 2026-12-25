import type { Quaternion, Vector3 } from 'three';
import type { MoveDef } from '@/game/combat/types';
import type { WorldEffect } from '../world/moves';
import type { Brush, Tint, Track } from './brush';

/** Where the body of a fighter is in this picture. Filled from the skeleton after it has been posed. */
export interface Anchors {
  /** direction towards the opponent */
  dir: 1 | -1;
  /** height of the body in metres */
  tall: number;
  /** middle between the feet on the ground */
  floor: Vector3;
  /** fist that leads the attack, the other one, and the elbows that belong to them */
  hand: Vector3; off: Vector3; elbow: Vector3; offElbow: Vector3;
  chest: Vector3; head: Vector3; hips: Vector3; knee: Vector3; offKnee: Vector3; foot: Vector3; offFoot: Vector3;
  /** what hits: fist, foot or the end of a tool */
  tip: Vector3;
  /** the tool or the limb the striking point belongs to */
  held: string;
  /** points all over the body */
  all: readonly Vector3[];
}

/** An attack that is running, seen from the one who does it. */
export interface Cast {
  who: 0 | 1;
  a: Anchors; foe: Anchors; c: Tint; m: MoveDef;
  /** 0..1 wind-up, then 0..1 blow and recovery */
  p: number; s: number;
  /** frames since the start */
  mf: number;
  /** 1 while it runs, goes to 0 quickly after it is over or was interrupted */
  k: number;
  /** seconds since the start, and since it met somebody (-1 = not yet) */
  t: number; met: number;
  /** way of the striking point */
  trail: Track;
  /** middle between the feet when the attack began */
  from: Vector3;
  /** last blow the effect itself had to take: x and y on the shield (-1..1), seconds since then, strength */
  blow: [number, number, number, number];
  /** true in the first picture */
  fresh: boolean;
}
/** Something that flies. */
export interface Flight {
  id: number; who: 0 | 1;
  x: number; y: number; z: number; dir: 1 | -1; vx: number; vy: number;
  /** half extents */
  w: number; h: number;
  /** where it started */
  x0: number;
  t: number; a: Anchors; foe: Anchors; c: Tint; fresh: boolean;
  /** seconds since it came to rest on the ground, -1 = it is still in the air */
  down: number;
  /** 1 while it exists, then quickly to 0 */
  k: number;
  trail: Track;
  /** blows it has landed */
  met: number;
}
/** A finisher that is running. */
export interface Act {
  /** the winner and whoever has lost */
  a: Anchors; foe: Anchors; c: Tint; dir: 1 | -1;
  /** 0..1 while it is prepared, frames since the blow (below 0 before it) and the place where it lands */
  p: number; since: number; x: number;
  f: number; dt: number;
  /** way of the leading fist of the winner */
  trail: Track;
}
/** A contact. It stays where it happened and has a clock of its own. */
export interface Burst {
  x: number; y: number; z: number; dir: 1 | -1;
  t: number; u: number; life: number;
  /** seconds by the clock on the wall: a flash is over at once even though the blow makes the picture stand still */
  real: number;
  c: Tint; seed: number;
  /** size: 1 for a special, less for a combo, more for a finisher */
  k: number;
  /** the one who was hit, and who has hit */
  foe: Anchors; by: Anchors;
  /** where the one who was hit stood at that moment: what grows out of the ground stays there */
  foot: number;
  blocked: boolean; fresh: boolean;
  /** passed on by the attack, e.g. the shield that breaks */
  turn: Quaternion | null;
  /** end and joint of the limb that was caught */
  limb?: readonly [Vector3, Vector3];
}

/** How an attack looks. Everything is optional; what is missing falls back to the plain effects of a blow. */
export interface Look {
  /** fixed colours, otherwise the accent of the figure is used */
  tint?: Tint;
  cast?(b: Brush, c: Cast): void;
  flight?(b: Brush, f: Flight): void;
  /** an effect of the supplied lab that goes along with the attack: preparation, contact and end */
  world?: WorldEffect;
  /** `flight` replaces the prop instead of dressing it up */
  bare?: boolean;
  hit?(b: Brush, h: Burst): void;
  /** something that was dropped comes to rest on the ground without having hit anybody; `hit` when it is missing */
  land?(b: Brush, h: Burst): void;
  /** goes along with a finisher from its first to its last picture */
  act?(b: Brush, c: Act): void;
  /** seconds a contact lasts */
  life?: number;
  /** shake and jolt of the camera, darkening of the picture (0..1) while it is prepared and at contact */
  shake?: number; punch?: number; dim?: [number, number];
  /** the attack is accompanied by doubles of the figure */
  ghosts?: 'partner' | 'echo' | 'leave';
  /** the victim is spun round its axis by the hit */
  twist?: number;
}
