import { BoxGeometry } from 'three';
import type { Ground } from '../core/Ground';
import type { JobKind, Stop } from '../guide/jobs';
import { DESKS } from '../guide/ladder';
import type { Extra } from '../WorldSession';
import { Columns } from './Columns';

/** Metres within which somebody can take a job. */
const NEAR = 2.2;
/** Where a job can be had at any time: a column of light with its form in it. */
export class Desks implements Extra {
  private readonly columns: Columns;
  private readonly all: { kind: JobKind; at: Stop }[];
  constructor(open: readonly JobKind[], ground: Ground) {
    this.columns = new Columns(['#5dffa9', '#22cdf5'], new BoxGeometry(0.62, 0.86, 0.07), ground);
    this.all = open.map((kind) => ({ kind, at: DESKS[kind] })); for (const { at } of this.all) this.columns.add(at);
  }
  get group() { return this.columns.group; }
  nearest(x: number, z: number): JobKind | null { return this.all.find(({ at }) => Math.hypot(at.x - x, at.z - z) < NEAR)?.kind ?? null; }
  update(dt: number, x: number, z: number) { this.columns.update(dt, x, z, () => 0); }
  dispose() { this.columns.dispose(); }
}
