import { TorusGeometry } from 'three';
import { DISTRICTS, type District, type Spot, type Told } from '../city/life';
import type { Ground } from '../core/Ground';
import type { Stop } from '../guide/jobs';
import type { Extra } from '../WorldSession';
import { Columns } from './Columns';

/** Metres from which one can reach something that is broken, and from which its light is seen. */
const REACH = 3, SEEN = 110;
/** What is still dark for this player, `own`. Once nothing is, what they can do again this week for all of Berlin, `all`. */
export const openSpots = (own: readonly Told[], all: readonly Told[] = []): { district: District; spot: Spot }[] => own.flatMap((d) => {
  const district = DISTRICTS.find((e) => e.id === d.id)!, city = all.find((e) => e.id === d.id), dark = district.spots.filter((s) => !d.lit[s.id]);
  return (dark.length ? dark : district.spots.filter((s) => city?.done && !city.done.includes(s.id) && (city.levels[s.cat] < 1 || !city.own?.includes(s.id)))).map((spot) => ({ district, spot }));
});

/** Golden light over everything in the streets that is waiting for somebody who feels responsible. */
export class Repairs implements Extra {
  private readonly columns: Columns; private readonly spots: { stop: Stop; district: District; spot: Spot }[];
 
  constructor(open: ReturnType<typeof openSpots>, ground: Ground) {
    this.columns = new Columns(['#ffb02e', '#4fe3ff'], new TorusGeometry(0.3, 0.13, 6, 6), ground);
    this.spots = open.map((o) => ({ ...o, stop: { x: o.spot.x, z: o.spot.z } })); for (const { stop } of this.spots) this.columns.add(stop);
    // a thin line of light: there are many of them on one square
    for (const g of this.group.children) g.children[0].scale.set(0.4, 1, 0.4);
  }
  get group() { return this.columns.group; }
  nearest(x: number, z: number) { return this.spots.find(({ spot: s }) => Math.hypot(s.x - x, s.z - z) < REACH) ?? null; }
  update(dt: number, x: number, z: number) { this.columns.update(dt, x, z, (s) => (Math.hypot(s.x - x, s.z - z) < SEEN ? 0 : 2)); }
  dispose() { this.columns.dispose(); }
}
