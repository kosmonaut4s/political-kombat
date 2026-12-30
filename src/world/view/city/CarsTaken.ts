import type { Solid } from '../../core/chunk';
import { DRIVES } from '../../play/drive';
import { type CarRide, type Driven, isCar, type Moved, type Moving, type Ride } from '../../play/seat';

/** One that can be taken: out of the traffic above (`flies`), or where somebody has left it. */
export interface Offer<K extends Ride = CarRide> extends Driven<K> { flies: boolean; /** metres a second, where that counts */ pace?: number }
/** Cars that a driver has got out of for somebody. Which one it was says its number and the run of the traffic, for everybody in the same way: there it is missing from now on. */
export class Taken {
  /** by number and run; `x` and `z` of a Moved are these two. Without `at` somebody drives it. */
  private away = new Map<string, Moved>();
  private mine: string | null = null;
  onMove: ((m: Moving) => void) | null = null;
  /** called when others are missing than before */
  constructor(private readonly changed: () => void) {}
  /** What the server says about all of them. */
  moved(all: readonly Moved[]) {
    const own = this.mine === null ? undefined : this.away.get(this.mine); this.away = new Map(all.filter((m) => isCar(m.kind)).map((m) => [`${m.x} ${m.z}`, m]));
    if (this.mine !== null && own) this.away.set(this.mine, own);
    this.changed();
  }
  has(car: number, era: number): boolean { return this.away.has(`${car} ${era}`); }
  take(o: Offer, era: number): boolean {
    if (this.mine !== null) return false;
    const key = [...this.away].find(([, m]) => !o.flies && m.at && m.x === o.car && Math.hypot(m.at[0] - o.x, m.at[2] - o.z) < 0.1)?.[0] ?? `${o.car} ${era}`, m = this.away.get(key) ?? { kind: o.kind, x: o.car, z: era, at: null };
    m.at = null; this.away.set(key, m); this.mine = key; this.changed(); this.onMove?.({ do: 'take', kind: m.kind, x: m.x, z: m.z }); return true;
  }
  /** Leaves it there, or gives it back to the traffic. Without `at` it goes back. */
  leave(at: Float32Array | null) {
    const { mine } = this, m = mine === null ? undefined : this.away.get(mine); if (!m || mine === null) return;
    if (at) { m.at = at; this.away.delete(mine); this.away.set(mine, m); } else this.away.delete(mine);
    this.mine = null; this.onMove?.({ do: 'leave', at: at && Array.from(at.subarray(0, 4)) });
    if (!this.onMove && this.away.size > 12) this.away.delete([...this.away.keys()][0]);
    this.changed();
  }
  /** Those that stand somewhere. */
  *parked(): Generator<Offer> { for (const { kind, x: car, at } of this.away.values()) if (at) yield { kind: kind as CarRide, car, x: at[0], y: at[1] + DRIVES[kind].float, z: at[2], yaw: at[3], pitch: 0, bank: 0, solid: 1, brake: 0, turn: 0, burn: 0, flies: false }; }
  /** They are in the way of whoever walks or drives there. */
  solids(x: number, z: number, others: readonly Driven[]): Solid[] {
    const out: Solid[] = [];
    for (const list of [this.parked(), others]) for (const p of list) {
      if (p.mine || Math.hypot(p.x - x, p.z - z) > 40) continue;
      const d = DRIVES[p.kind], s = Math.sin(p.yaw), c = Math.cos(p.yaw), l = d.long + d.wide, w = d.wide, y = p.y - d.float, at = (a: number, b: number) => [p.x + c * a + s * b, p.z - s * a + c * b];
      out.push({ ring: [...at(-w, -l), ...at(w, -l), ...at(w, l), ...at(-w, l)], base: y - 0.2, top: y + d.high, thin: true });
    }
    return out;
  }
}
