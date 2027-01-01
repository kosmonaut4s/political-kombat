import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, MeshBasicMaterial, Object3D } from 'three';
import type { Plan } from '../city/source';
import type { Ground } from '../core/Ground';
import { calm } from '../fight/passerby';
import { pointAt, type Route, ROUTE, spotOn, StreetNet, type Turn } from '../plan/route';
import type { Extra } from '../WorldSession';
import { NET, type Roads, square } from './city/CarsRoads';
import { uStill } from './city/shared';

export interface Goal { x: number; z: number; name: string }
/** What there is to say on the way: `left` metres to the goal, the next turn in `ahead` metres, and by how much one looks to the left of the way. */
export interface Hint { left: number; turn: Turn | null; ahead: number; aside: number }
/** What somebody drives: where it looks, null for whoever walks; and the lanes of the traffic, null until they are found. */
export interface Wheel { heading(): number | null; roads(): Roads | null }

/** Metres beside the way, and seconds of that, after which there is a new one; and metres from the goal at which one is there. */
const OFF = 30, PATIENCE = 1.5, THERE = 12, SQUARE = 40;
/** Signs on the ground: how many, and metres between two of them. */
const SIGNS = 10, GAP = 4;
/** Milliseconds of one picture for tying the net, and seconds between two looks at where somebody is. */
const SHARE = 2, LOOK = 0.1;
/** Metres to the right of the middle of a street where nothing is known of its lanes, and metres within which a lane is looked for. */
const RIGHT = 1.95, SIDE = 24;

/** Shows the way over the streets to a place somebody has chosen: the line for the maps, the next turn, and signs of light on the ground. */
export class Navi implements Extra {
  goal: Goal | null = null; route: Route | null = null;
  /** metres of the way that lie behind */
  at = 0;
  onArrive: (goal: Goal) => void = () => undefined;
  /** the goal is another one, or none any more */
  onChange: () => void = () => undefined;
  readonly group: InstancedMesh;
  private readonly net: StreetNet; private readonly one = new Object3D(); private readonly colour = new Color(); private readonly light = new Color(ROUTE);
  private lost = 0; /** how far somebody has come on it */ private most = 0; private look = 0; private time = 0;

  /** the route is one for a car, and the search for the next one, a little in every picture */
  private drives = false; private job: Generator<void, Route> | null = null;
  /** where the signs lie in the lanes, for as long as these and the route stay the same */
  private readonly spots = new Map<number, [number, number]>(); private roads: Roads | null = null;

  constructor(streets: Plan['streets'], private readonly ground: Ground, rules = '', private readonly wheel: Wheel = { heading: () => null, roads: () => null }) {
    this.net = new StreetNet(streets, rules, calm);
    // an arrow without a shaft that lies flat and points along +z
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([0, 0, 0.55, 0.7, 0, -0.15, 0.7, 0, -0.5, 0, 0, 0.2, -0.7, 0, -0.5, -0.7, 0, -0.15], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
    this.group = new InstancedMesh(g, new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), SIGNS);
    this.group.frustumCulled = false; this.group.renderOrder = 2; this.group.userData.layer = true; this.group.visible = false;
    for (let i = 0; i < SIGNS; i++) this.group.setColorAt(i, this.colour.setScalar(0));
  }

  /** The way there from here, without going it: by the rules of the road for whoever drives. */
  plan(x: number, z: number, to: { x: number; z: number }): Route { const h = this.wheel.heading(); if (h === null) return this.net.route(x, z, to.x, to.z); const job = this.net.drive(x, z, to.x, to.z, h); for (;;) { const r = job.next(); if (r.done) return r.value; } }
  /** The way on foot; null as long as the net is not tied. */
  walk(x: number, z: number, to: { x: number; z: number }): Route | null { return this.net.work(0) ? this.net.route(x, z, to.x, to.z) : null; }
  start(goal: Goal, x: number, z: number) { this.goal = goal; this.route = this.job = null; this.anew(x, z, goal); this.onChange(); }
  private take(r: Route) { this.route = r; this.job = null; this.at = this.lost = this.most = 0; this.spots.clear(); }
  /** Another way from here. That for a car takes longer to find, and until then the old one stays. */
  private anew(x: number, z: number, { x: tx, z: tz }: Goal) { const h = this.wheel.heading(); this.drives = h !== null; this.lost = 0; if (h === null) this.take(this.net.route(x, z, tx, tz)); else this.job = this.net.drive(x, z, tx, tz, h); }
  stop() { this.goal = this.route = this.job = null; this.group.visible = false; this.onChange(); }

  hint(heading: number): Hint | null {
    const { route: r, at } = this; if (!r) return null;
    const turn = r.turns.find((u) => u.at > at - 3) ?? null, way = pointAt(r, Math.min(r.length, at + 8))[2] - heading;
    return { left: r.length - at, turn, ahead: turn ? Math.max(0, turn.at - at) : 0, aside: Math.atan2(Math.sin(way), Math.cos(way)) };
  }

  update(dt: number, x: number, z: number) {
    const { goal } = this; if (!goal) { this.net.work(SHARE); return; }
    if (this.job) { const until = performance.now() + SHARE; let r = this.job.next(); while (!r.done && performance.now() < until) r = this.job.next(); if (r.done) this.take(r.value); }
    if (!this.route) return;
    if ((this.look -= dt) <= 0) {
      this.look = LOOK;
      const r = this.route, s = spotOn(r, x, z, this.at);
      // the middle of a large building is no place to stand: beside it is there as well
      if (Math.hypot(goal.x - x, goal.z - z) < Math.max(THERE, Math.min(SQUARE, (r.length - r.ends[r.to]) / 2))) { this.stop(); this.onArrive(goal); return; }
      this.most = Math.max(this.most, s.at);
      if (this.drives !== (this.wheel.heading() !== null)) this.anew(x, z, goal);
      // whoever drives back on it has left it as well: the way on may be another one from there
      else if (s.off < OFF && !(this.drives && s.at < this.most - OFF)) { this.at = s.at; this.lost = 0; } else if (!this.job && (this.lost += LOOK) > PATIENCE) this.anew(x, z, goal);
    }
    this.time += dt * (uStill.value ? 0 : 1); this.draw(this.route, x, z);
  }

  /** Where a sign lies for whoever drives: in the nearest lane that leads the same way. */
  private lane(at: number, x: number, z: number, heading: number): [number, number] {
    let p = this.spots.get(at); if (p) return p;
    const s = Math.sin(heading), c = Math.cos(heading), n = Math.ceil(SIDE / NET); let least = SIDE * SIDE; p = [x - c * RIGHT, z + s * RIGHT];
    if (this.roads) for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const code of this.roads.net.get(square(x + i * NET, z + j * NET)) ?? []) {
      const { p: q } = this.roads.tracks[code >> 12], k = (code & 4095) * 2, b = Math.min(k, q.length - 4), ux = q[b + 2] - q[b], uz = q[b + 3] - q[b + 1], d = (q[k] - x) ** 2 + (q[k + 1] - z) ** 2;
      if (d < least && ux * s + uz * c > 0.85 * Math.hypot(ux, uz)) { least = d; p = [q[k], q[k + 1]]; }
    }
    this.spots.set(at, p); return p;
  }

  private draw(r: Route, x: number, z: number) {
    const { group, one } = this, first = Math.ceil((this.at + 3) / GAP);
    group.visible = !calm(x, z);
    const roads = this.drives ? this.wheel.roads() ?? this.roads : null; if (roads !== this.roads) { this.roads = roads; this.spots.clear(); }
    for (let i = 0; i < SIGNS && group.visible; i++) {
      // each of them stays where it is while somebody walks past
      const at = (first + i) * GAP, [mx, mz, heading] = pointAt(r, at), [px, pz] = this.drives && at > r.ends[r.from] && at < r.ends[r.to] ? this.lane(at, mx, mz, heading) : [mx, mz], y = at < r.length && !calm(px, pz) ? this.ground.height(px, pz) : null;
      one.position.set(px, (y ?? 0) + 0.07, pz); one.rotation.y = heading; one.scale.setScalar(y === null ? 0 : 1); one.updateMatrix(); group.setMatrixAt(i, one.matrix);
      group.setColorAt(i, this.colour.copy(this.light).multiplyScalar((1 - i / SIGNS) * (0.4 + 0.35 * Math.max(0, Math.sin(at * 0.35 - this.time * 5)))));
    }
    group.instanceMatrix.needsUpdate = true; group.instanceColor!.needsUpdate = true;
  }

  dispose() { this.group.removeFromParent(); this.group.geometry.dispose(); (this.group.material as MeshBasicMaterial).dispose(); this.group.dispose(); }
}
