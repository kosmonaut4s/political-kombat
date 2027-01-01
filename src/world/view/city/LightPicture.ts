import { Euler, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { danceAt, type Job, PAD, type Port } from '../../guide/drones';
import { DRONE_FIGURES } from './DroneFigures';
import { type Shared, uStill } from './shared';
import { rehearse, rowsOf, SHEET } from './ShowFigures';
import { Swarm } from './Swarm';

/** Metres that the picture is wide, and how many lamps draw it. */
export const WIDE = 44, SIZE = WIDE / (SHEET.w * SHEET.metre), HIGH = SHEET.h * SHEET.metre * SIZE;
const CREW: Readonly<Record<QualityId, number>> = { LOW: 320, MEDIUM: 650, HIGH: 1150, ULTRA: 1500 };

/** The swarm of a port. There is only one: of several pictures in the city one sees the nearest. */
export class LightPicture extends Swarm {
  private made = -1; private comes = -1; private was: Job | null = null; private turn = 0; private readonly pad = new Vector3(); private readonly look = new Euler(0, 0, 0, 'YXZ');
  constructor(d: Disposer, private readonly s: Shared) { super(d, s, 1.7 * SIZE); this.mesh.scale.setScalar(SIZE); this.mesh.rotation.order = 'YXZ'; }
  /** `y`: height of the ground at the pad. False as long as nothing is to be seen. */
  show(p: Port, job: Job, y: number, eye: { x: number; y: number; z: number }): boolean {
    const { mesh, beat, way, home } = this, figure = DRONE_FIGURES[job.thing], { sky } = job; if (!figure || !sky) { mesh.visible = false; return false; }
    if (this.made !== job.thing && this.comes !== job.thing) { const n = CREW[this.s.q.id], data = new Float32Array(n * rowsOf([figure]) * 4); this.comes = job.thing; this.next = { n, data, work: rehearse(n, data, [figure]) }; }
    if (this.prepared()) this.made = this.comes; if (this.made !== job.thing) { mesh.visible = false; return false; }
    // flat as it is, it looks at whoever looks at it: slowly, so that one can walk around it a little
    const dx = eye.x - sky.x, dz = eye.z - sky.z, to = Math.atan2(dx, dz), off = Math.atan2(Math.sin(to - this.turn), Math.cos(to - this.turn)); if (this.was !== job) { this.was = job; this.turn = to; } else this.turn += off * 0.02 * Math.min(1, Math.hypot(dx, dz) / 12);
    mesh.visible = true; mesh.position.set(sky.x, sky.y, sky.z); this.look.set(Math.min(0.62, 0.62 * Math.atan2(sky.y - eye.y, Math.max(12, Math.hypot(dx, dz)))), this.turn, 0); mesh.rotation.copy(this.look);
    const d = danceAt(figure.beats, figure.turn ?? 0, job.age, uStill.value > 0); beat.value.set([d.from, d.to, d.since, d.move]); way.value.set([d.flight, d.turn]);
    // the whole picture turns around its middle, the pad below does not
    this.pad.set(p.x - sky.x, y + PAD.high + 0.1 - sky.y, p.z - sky.z).applyQuaternion(mesh.quaternion.clone().invert()).multiplyScalar(1 / SIZE); home.value.set([this.pad.x, this.pad.y, this.pad.z, (PAD.r * 0.85) / SIZE]); return true;
  }
  hide() { this.mesh.visible = false; }
}
