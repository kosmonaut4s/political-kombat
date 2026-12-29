import { OctahedronGeometry } from 'three';
import type { Ground } from '../core/Ground';
import type { Duty } from '../guide/duties';
import type { Stop } from '../guide/jobs';
import type { Extra } from '../WorldSession';
import { Columns } from './Columns';

/** The missions of other players somebody is on. Whether a place has been reached the server says, not this. */
export class Duties implements Extra {
  private readonly columns: Columns;
  private readonly rank = new Map<Stop, number>();
  constructor(all: readonly Duty[], ground: Ground) {
    this.columns = new Columns(['#ff5fd2', '#ffd76a'], new OctahedronGeometry(0.55), ground);
    for (const { stops, inOrder } of all) stops.forEach((s, i) => { this.rank.set(s, inOrder ? i : 0); this.columns.add(s, s.r); });
  }
  get group() { return this.columns.group; }
  update(dt: number, x: number, z: number) { this.columns.update(dt, x, z, (s) => this.rank.get(s) ?? 0); }
  dispose() { this.columns.dispose(); }
}
