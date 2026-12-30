import { BoxGeometry, type Group, TorusGeometry } from 'three';
import type { Ground } from '../core/Ground';
import { Job, type JobKind, type Plan } from '../guide/jobs';
import type { Extra } from '../WorldSession';
import { Columns } from './Columns';

const COLOURS: Readonly<Record<JobKind, [string, string]>> = { parcel: ['#ffb02e', '#ff4fae'], race: ['#22e6ff', '#8a5bff'], sign: ['#7dff9b', '#22cdf5'], lost: ['#ffd76a', '#ffd76a'] };

/** The job somebody is on, with a column of light and a thing that floats in it at every stop. What is lost is not shown. */
export class Errand implements Extra {
  readonly group: Group;
  readonly job: Job;
  onStop: (() => void) | null = null; onEnd: ((won: boolean) => void) | null = null;
  private readonly columns: Columns;
  /** `held`: something lies over the world, and until that is gone no time passes */
  constructor(plan: Plan, ground: Ground, private readonly held: () => boolean) {
    this.job = new Job(plan); const race = plan.kind === 'race';
    this.columns = new Columns(COLOURS[plan.kind], race ? new TorusGeometry(1.15, 0.1, 10, 40) : plan.kind === 'sign' ? new BoxGeometry(0.62, 0.86, 0.05) : new BoxGeometry(0.72, 0.56, 0.72), ground, race); this.group = this.columns.group;
    if (plan.kind !== 'lost') for (const s of this.job.left) this.columns.add(s);
  }
  update(dt: number, x: number, z: number) {
    const { job, columns } = this;
    if (job.state === 'on' && !this.held()) {
      if (job.update(dt, x, z)) { columns.keep(job.left); this.onStop?.(); }
      if ((job.state as Job['state']) !== 'on') { this.onEnd?.(job.state as Job['state'] === 'won'); return; }
    }
    // in a race the next gate and the one after it are enough
    columns.update(dt, x, z, (s) => (job.kind === 'race' ? job.left.indexOf(s) : 0));
  }
  dispose() { this.columns.dispose(); }
}
