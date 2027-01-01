import { MathUtils, type Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityId, QualityProfile } from '@/game/rendering/quality';
import { type Frame, type Shared, uStill } from './shared';
import { ALL_ROWS, FIGURES, rehearse, ROWS } from './ShowFigures';
import { Swarm } from './Swarm';

/** Over the southern edge of the lawn before the Reichstag, high enough to be seen over the Brandenburg Gate. */
const STAGE = { x: -322, y: 134, z: 200 };
const CREW: Readonly<Record<QualityId, number>> = { LOW: 400, MEDIUM: 900, HIGH: 1600, ULTRA: 2000 };
/** Seconds for the flight from one figure to the next. */
const FLIGHT = 4.6;
interface Beat { row: number; move: number; stay: number; flight: number; turn: number }
const PLAN: readonly Beat[] = FIGURES.flatMap(({ beats, turn = 0 }, k) => beats.map(([frame, move, stay], i) => ({ row: ROWS[k] + frame, move: i ? move : FLIGHT, stay: i ? stay : stay + move, flight: i ? 0 : 1 + (k % 3), turn })));

/** A swarm of drones that dances over the Reichstag. Here is only counted which figure it is. */
export class ShowDrones extends Swarm {
  private i = 0; private since = 0; private turn = 0; private last = 0;

  constructor(d: Disposer, s: Shared) { super(d, s, 2); this.mesh.position.set(STAGE.x, STAGE.y, STAGE.z); this.mesh.rotation.order = 'YXZ'; }

  /** Another number of them needs other places. Until those are found the old ones go on. */
  quality(q: QualityProfile) {
    const n = CREW[q.id];
    if (n === (this.next?.n ?? this.crew.value)) return;
    const data = new Float32Array(n * ALL_ROWS * 4); this.next = n === this.crew.value ? null : { n, data, work: rehearse(n, data) };
  }

  update({ time, dt, lens }: Frame) {
    const { mesh, beat, way } = this;
    // the time of everybody may begin anew
    if (this.prepared() && (!mesh.visible || time < this.since)) { mesh.visible = true; this.since = time; this.face(lens.position, 10); }
    if (!mesh.visible) return;
    this.face(lens.position, dt);
    let b = PLAN[this.i];
    // whoever wants it calm sees one figure that stays
    while (!uStill.value && time - this.since > b.move + b.stay) { this.since += b.move + b.stay; this.last = b.row; this.i = (this.i + 1) % PLAN.length; b = PLAN[this.i]; }
    const t = time - this.since, round = b.turn ? MathUtils.clamp((t - b.move - 0.8) / b.turn, 0, 1) : 0;
    beat.value[0] = this.last; beat.value[1] = b.row; beat.value[2] = t; beat.value[3] = b.move; way.value[0] = b.flight; way.value[1] = round * round * (3 - 2 * round) * Math.PI * 2;
  }
  /** The figures are flat. So that they can be read from the gate as well as from the lawn, the whole swarm turns slowly towards whoever looks. */
  private face(eye: Vector3, dt: number) {
    const x = eye.x - STAGE.x, z = eye.z - STAGE.z, far = Math.hypot(x, z), to = Math.atan2(x, z), off = MathUtils.euclideanModulo(to - this.turn + Math.PI, Math.PI * 2) - Math.PI, most = 0.5 * dt * Math.min(1, far / 60);
    this.turn += MathUtils.clamp(off * Math.min(1, dt * 1.6), -most, most); this.mesh.rotation.y = this.turn; this.mesh.rotation.x = Math.min(0.5, 0.45 * Math.atan2(STAGE.y - eye.y, Math.max(far, 40)));
  }
}
