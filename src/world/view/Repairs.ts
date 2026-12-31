import { DISTRICTS, type District, type Spot, type Told } from '../city/life';
import type { Ground } from '../core/Ground';
import type { Stop } from '../guide/jobs';
import type { Extra } from '../WorldSession';
import { repairThing } from './checkThings';
import { Columns } from './Columns';

/** Metres from which one can reach something that is broken, and from which its light is seen. */
const REACH = 3, SEEN = 110;
/** What of a district is still to be repaired by this player. */
export const openSpots = (all: readonly Told[]): { district: District; spot: Spot }[] => all.flatMap((d) => { const district = DISTRICTS.find((e) => e.id === d.id)!; return district.spots.filter((s) => d.levels[s.cat] < 1 && !d.done?.includes(s.id)).map((spot) => ({ district, spot })); });

/** Golden light over everything in the streets that is waiting for somebody who feels responsible. */
export class Repairs implements Extra {
  private readonly columns: Columns; private readonly spots: { stop: Stop; district: District; spot: Spot }[];
 
  constructor(all: readonly Told[], ground: Ground) {
    this.columns = new Columns(['#ffb02e', '#4fe3ff'], repairThing, ground, { slim: 0.62, tall: 26 }); // there are many of them on one square
    this.spots = openSpots(all).map((o) => ({ ...o, stop: { x: o.spot.x, z: o.spot.z } })); for (const { stop } of this.spots) this.columns.add(stop);
  }
  get group() { return this.columns.group; }
  nearest(x: number, z: number) { return this.spots.find(({ spot: s }) => Math.hypot(s.x - x, s.z - z) < REACH) ?? null; }
  update(dt: number, x: number, z: number) { this.columns.update(dt, x, z, (s) => (Math.hypot(s.x - x, s.z - z) < SEEN ? 0 : 2)); }
  dispose() { this.columns.dispose(); }
}
