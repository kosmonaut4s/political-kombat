import { BoxGeometry, type Group, TorusGeometry } from 'three';
import type { Ground } from '../core/Ground';
import { type Drives, Job, type JobKind, type Plan } from '../guide/jobs';
import type { Extra } from '../WorldSession';
import { uStill } from './city/shared';
import { Columns } from './Columns';
import { Kit } from './EggKit';
import { drone, guest } from './EggShapes';

const COLOURS: Readonly<Record<JobKind, [string, string]>> = { parcel: ['#ffb02e', '#ff4fae'], race: ['#22e6ff', '#8a5bff'], sign: ['#7dff9b', '#22cdf5'], lost: ['#ffd76a', '#ffd76a'], rally: ['#ffd23c', '#ff5a14'], drift: ['#ff4fae', '#ff4fae'], taxi: ['#ffd23c', '#7dff9b'], photo: ['#ffffff', '#22cdf5'], drone: ['#8fd8ff', '#8fd8ff'], clues: ['#ffd76a', '#ffd76a'] };
/** Metres above the ground at which the drone flies. */
const HIGH = 2.7;

/** The job somebody is on, with a column of light and a thing that floats in it at every stop. What has to be found out is not shown. */
export class Errand implements Extra {
  readonly group: Group;
  readonly job: Job;
  /** a stop was reached and there are more */ onStop: (() => void) | null = null; onEnd: ((won: boolean) => void) | null = null;
  private readonly columns: Columns;
  private readonly kit: Kit | null = null; private readonly figure: ((time: number, turn: number, warn: number) => void) | null = null; private time = 0; private y: number | null = null;
  /** `held`: something lies over the world, and until that is gone no time passes. `rides`: what the player drives */
  constructor(plan: Plan, private readonly ground: Ground, private readonly held: () => boolean, private readonly rides: () => Drives | null = () => null, fine = true) {
    const { kind } = plan, gate = kind === 'race' || kind === 'rally'; this.job = new Job(plan);
    this.columns = new Columns(COLOURS[kind], kind === 'rally' ? new TorusGeometry(3, 0.16, 10, 48).translate(0, 1.4, 0) : gate ? new TorusGeometry(1.15, 0.1, 10, 40) : kind === 'sign' ? new BoxGeometry(0.62, 0.86, 0.05) : new BoxGeometry(0.72, 0.56, 0.72), ground, gate); this.group = this.columns.group;
    if (kind === 'taxi' || kind === 'photo') for (const s of this.job.left) this.columns.add(s, kind === 'taxi' ? 2.4 : 1.4); else if (kind !== 'lost' && kind !== 'clues' && kind !== 'drone') for (const s of this.job.left) this.columns.add(s);
    if (kind === 'taxi' || kind === 'drone') { this.kit = new Kit(fine); this.figure = kind === 'taxi' ? guest(this.kit) : drone(this.kit); this.group.add(this.kit.group); if (kind === 'drone') this.kit.group.scale.setScalar(1.7); }
  }
  /** Something has changed that did not come from walking. */
  look() { const { job } = this; this.columns.keep(job.left); if (job.state === 'on') this.onStop?.(); else this.onEnd?.(job.state === 'won'); }
  update(dt: number, x: number, z: number) {
    const { job, columns, kit } = this;
    if (job.state === 'on' && !this.held()) {
      if (job.update(dt, x, z, this.rides())) { columns.keep(job.left); if (job.left.length) this.onStop?.(); }
      if ((job.state as Job['state']) !== 'on') { this.onEnd?.(job.state as Job['state'] === 'won'); return; }
    }
    // in a race the next gate and the one after it are enough, and a passenger has one place at a time
    columns.update(dt, x, z, (s) => (job.kind === 'race' || job.kind === 'rally' ? job.left.indexOf(s) : job.kind === 'taxi' ? job.left.indexOf(s) * 2 : 0));
    if (!kit) return;
    const at = job.kind === 'drone' ? job.fly : job.left[0]; this.time += dt * (uStill.value ? 0.3 : 1); kit.time.value = this.time;
    // whoever is on board is not outside any more
    kit.group.visible = job.kind === 'drone' || job.left.length === 2; const y = this.ground.height(at.x, at.z) ?? 1; this.y = this.y === null ? y : this.y + (y - this.y) * Math.min(1, dt * 3);
    kit.group.position.set(at.x, job.kind === 'drone' ? this.y + HIGH + Math.sin(this.time * 1.4) * 0.18 : y, at.z); this.figure!(this.time, job.kind === 'drone' ? job.fly.turn : Math.atan2(x - at.x, z - at.z), job.doubt > 0 ? 1 : 0);
  }
  dispose() { this.kit?.dispose(); this.columns.dispose(); }
}
