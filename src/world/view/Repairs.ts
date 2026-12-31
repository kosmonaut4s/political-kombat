import { DISTRICTS, type District, openIn, type Spot, type Told } from '../city/life';
import type { Ground } from '../core/Ground';
import type { Stop } from '../guide/jobs';
import type { Extra } from '../WorldSession';
import { repairThing } from './checkThings';
import { Columns } from './Columns';

/** Metres from which one can reach something that is broken, and from which its light is seen. */
const REACH = 3, SEEN = 110;
/** What is left for this player in the round that is on; `n`: how often they have done it there already. */
export const openSpots = (own: readonly Told[]): { district: District; spot: Spot; n: number }[] => own.flatMap((d) => { const district = DISTRICTS.find((e) => e.id === d.id)!; return openIn(district, d.lit).map((spot) => ({ district, spot, n: d.lit[spot.id] ?? 0 })); });

/** Golden light over everything in the streets that is waiting for somebody who feels responsible. */
export class Repairs implements Extra {
  private readonly columns: Columns; private readonly spots: (ReturnType<typeof openSpots>[number] & { stop: Stop })[];
  /** seconds in which nothing is to be done, because there is something to see */
  wait = 0;
 
  constructor(open: ReturnType<typeof openSpots>, ground: Ground) {
    this.columns = new Columns(['#ffb02e', '#4fe3ff'], repairThing, ground, { slim: 0.62, tall: 26 }); // there are many of them on one square
    this.spots = open.map((o) => ({ ...o, stop: { x: o.spot.x, z: o.spot.z } })); for (const { stop } of this.spots) this.columns.add(stop);
  }
  get group() { return this.columns.group; }
  nearest(x: number, z: number) { return this.wait ? null : this.spots.find(({ spot: s }) => Math.hypot(s.x - x, s.z - z) < REACH) ?? null; }
  update(dt: number, x: number, z: number) { this.wait = Math.max(0, this.wait - dt); this.columns.update(dt, x, z, (s) => (!this.wait && Math.hypot(s.x - x, s.z - z) < SEEN ? 0 : 2)); }
  dispose() { this.columns.dispose(); }
}
