import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, MeshBasicMaterial, Object3D } from 'three';
import type { Plan } from '../city/source';
import type { Ground } from '../core/Ground';
import { calm } from '../fight/passerby';
import { pointAt, type Route, ROUTE, spotOn, StreetNet, type Turn } from '../plan/route';
import type { Extra } from '../WorldSession';
import { uStill } from './city/shared';

export interface Goal { x: number; z: number; name: string }
/** What there is to say on the way: `left` metres to the goal, the next turn in `ahead` metres, and by how much one looks to the left of the way. */
export interface Hint { left: number; turn: Turn | null; ahead: number; aside: number }

/** Metres beside the way, and seconds of that, after which there is a new one; and metres from the goal at which one is there. */
const OFF = 30, PATIENCE = 1.5, THERE = 12, SQUARE = 40;
/** Signs on the ground: how many, and metres between two of them. */
const SIGNS = 10, GAP = 4;
/** Milliseconds of one picture for tying the net, and seconds between two looks at where somebody is. */
const SHARE = 2, LOOK = 0.1;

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
  private lost = 0; private look = 0; private time = 0;

  constructor(streets: Plan['streets'], private readonly ground: Ground) {
    this.net = new StreetNet(streets);
    // an arrow without a shaft that lies flat and points along +z
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([0, 0, 0.55, 0.7, 0, -0.15, 0.7, 0, -0.5, 0, 0, 0.2, -0.7, 0, -0.5, -0.7, 0, -0.15], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
    this.group = new InstancedMesh(g, new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), SIGNS);
    this.group.frustumCulled = false; this.group.renderOrder = 2; this.group.userData.layer = true; this.group.visible = false;
    for (let i = 0; i < SIGNS; i++) this.group.setColorAt(i, this.colour.setScalar(0));
  }

  /** The way there from here, without going it. */
  plan(x: number, z: number, to: { x: number; z: number }): Route { return this.net.route(x, z, to.x, to.z); }
  start(goal: Goal, x: number, z: number) { this.goal = goal; this.route = this.plan(x, z, goal); this.at = this.lost = 0; this.onChange(); }
  stop() { this.goal = this.route = null; this.group.visible = false; this.onChange(); }

  hint(heading: number): Hint | null {
    const { route: r, at } = this; if (!r) return null;
    const turn = r.turns.find((u) => u.at > at - 3) ?? null, way = pointAt(r, Math.min(r.length, at + 8))[2] - heading;
    return { left: r.length - at, turn, ahead: turn ? Math.max(0, turn.at - at) : 0, aside: Math.atan2(Math.sin(way), Math.cos(way)) };
  }

  update(dt: number, x: number, z: number) {
    const { goal } = this; if (!goal || !this.route) { this.net.work(SHARE); return; }
    if ((this.look -= dt) <= 0) {
      this.look = LOOK;
      const r = this.route, s = spotOn(r, x, z, this.at);
      // the middle of a large building is no place to stand: beside it is there as well
      if (Math.hypot(goal.x - x, goal.z - z) < Math.max(THERE, Math.min(SQUARE, (r.length - r.ends[r.to]) / 2))) { this.stop(); this.onArrive(goal); return; }
      if (s.off < OFF) { this.at = s.at; this.lost = 0; } else if ((this.lost += LOOK) > PATIENCE) { this.route = this.plan(x, z, goal); this.at = this.lost = 0; }
    }
    this.time += dt * (uStill.value ? 0 : 1); this.draw(this.route, x, z);
  }

  private draw(r: Route, x: number, z: number) {
    const { group, one } = this, first = Math.ceil((this.at + 3) / GAP);
    group.visible = !calm(x, z);
    for (let i = 0; i < SIGNS && group.visible; i++) {
      // each of them stays where it is while somebody walks past
      const at = (first + i) * GAP, [px, pz, heading] = pointAt(r, at), y = at < r.length && !calm(px, pz) ? this.ground.height(px, pz) : null;
      one.position.set(px, (y ?? 0) + 0.07, pz); one.rotation.y = heading; one.scale.setScalar(y === null ? 0 : 1); one.updateMatrix(); group.setMatrixAt(i, one.matrix);
      group.setColorAt(i, this.colour.copy(this.light).multiplyScalar((1 - i / SIGNS) * (0.4 + 0.35 * Math.max(0, Math.sin(at * 0.35 - this.time * 5)))));
    }
    group.instanceMatrix.needsUpdate = true; group.instanceColor!.needsUpdate = true;
  }

  dispose() { this.group.removeFromParent(); this.group.geometry.dispose(); (this.group.material as MeshBasicMaterial).dispose(); this.group.dispose(); }
}
