import type { Solid } from '../../core/chunk';
import type { Held } from '../../play/cabin';
import { type Bearing, DRIVES } from '../../play/drive';
import { type Adrift, isSky, type Lent, type SkyRide } from '../../play/seat';
import type { Offer } from './CarsTaken';
import type { Boarding } from './Rides';
import { ROUND } from './RidesPlan';

/** One of the sky that is not on its way there: somebody drives it, or it stands where it was left. `y` is where it touches the ground; `beam`: how far down its light reaches while it comes. */
export interface Flown { kind: SkyRide; n: number; x: number; y: number; z: number; yaw: number; pitch: number; bank: number; burn: number; beam?: { x: number; y: number; z: number } | null; /** who sits in it, how fast and how high over the ground it is, and whether the player looks out of it */ held?: Held | null; speed?: number; above?: number; within?: boolean; /** how far the door on the right is open, and whether the player rides along in it: then it is not in their way */ gate?: number; mine?: boolean }
/** How it lies in the air. A drone leans to where it pushes itself. */
export const lies = (kind: SkyRide, b: Bearing): Partial<Flown> => ({ pitch: kind === 'sky-parcel' ? -Math.max(-0.4, Math.min(0.4, b.speed * 0.013 + b.gain * 0.022)) : b.pitch, bank: -b.roll, burn: b.burn });
/** Seconds the airship needs back to its round. */
const HOME = 180;
const key = (kind: string, n: number) => (kind === 'sky-ship' ? -1 : n);
const fresh = (kind: SkyRide, n: number): Flown => ({ kind, n, x: 0, y: -1e4, z: 0, yaw: 0, pitch: 0, bank: 0, burn: 0 });

/** Who has which of the hover cars, drones and the airship high over the city, and where they are then. As with cars and boats: each is there once. */
export class SkyTaken {
  onMove: ((b: Boarding) => void) | null = null;
  own: Flown | null = null; readonly lent = new Set<Flown>(); private away = new Map<number, Adrift>();
  /** `kindOf`: what flies there under that number */
  constructor(private readonly kindOf: (n: number) => SkyRide | null) {}
  private known(kind: string, n: number): boolean { return kind === 'sky-ship' ? n === 0 : this.kindOf(n) === kind; }

  moved(all: readonly Adrift[]) {
    const { own } = this, mine = own && this.away.get(key(own.kind, own.n)); this.away = new Map(all.filter((h) => isSky(h.kind) && this.known(h.kind, h.n)).map((h) => [key(h.kind, h.n), h]));
    if (own && mine) this.away.set(key(own.kind, own.n), mine);
  }
  /** It is not on its way through the sky. */
  gone(n: number): boolean { return this.away.has(n); }
  /** All that somebody drives or has left on the ground. */
  *all(): Generator<Flown> {
    if (this.own) yield this.own; yield* this.lent;
    for (const { kind, n, at } of this.away.values()) if (at && isSky(kind) && kind !== 'sky-ship' && !this.driven(kind, n)) yield { ...fresh(kind, n), x: at[0], y: at[1], z: at[2], yaw: at[3] };
  }
  private driven(kind: SkyRide, n: number): Flown | null { for (const o of [this.own, ...this.lent]) if (o && key(o.kind, o.n) === key(kind, n)) return o; return null; }
  /** The airship while it is not on its round: who drives it, or on its way back to where it would be, `round`. */
  ship(time: number, round: (time: number) => Flown): Flown {
    const o = this.driven('sky-ship', 0); if (o) return o; const h = this.away.get(-1); if (!h?.at) return round(time);
    const { at } = h, age = (t: number) => { const v = (((t - at[3]) % ROUND) + ROUND) % ROUND; return v > ROUND - 60 ? 0 : v; }; if (age(time) > HOME) { this.away.delete(-1); return round(time); }
    const place = (t: number) => { const u = Math.min(1, age(t) / HOME), k = u * u * (3 - 2 * u), r = round(t); return { ...r, x: at[0] + (r.x - at[0]) * k, y: at[1] + (r.y - at[1]) * k, z: at[2] + (r.z - at[2]) * k }; };
    const a = place(time), b = place(time + 1); return { ...a, yaw: Math.hypot(b.x - a.x, b.z - a.z) > 0.05 ? Math.atan2(b.x - a.x, b.z - a.z) : a.yaw };
  }
  take({ kind, car: n, x, y, z, yaw, pitch, bank }: Offer<SkyRide>): boolean {
    const k = key(kind, n), h = this.away.get(k); if (this.own || !this.known(kind, n) || (h && !h.at)) return false;
    this.own = { ...fresh(kind, n), x, y, z, yaw, pitch, bank }; this.away.set(k, { kind, n, at: null }); this.onMove?.({ take: [kind, n] }); return true;
  }
  lead(at: Partial<Flown>) { if (this.own) Object.assign(this.own, at); }
  /** It stays where it stands, or `stay` is false: then it is back in the sky, and the airship flies back to its round. */
  leave(stay: boolean, time: number) {
    const { own } = this; if (!own) return; this.own = null; const { kind, n, x, y, z, yaw } = own, at = kind === 'sky-ship' ? [x, y, z, time] : stay ? [x, y, z, yaw] : null;
    if (at) this.away.set(key(kind, n), { kind, n, at }); else this.away.delete(key(kind, n)); this.onMove?.({ leave: at });
  }
  lose() { this.own = null; }
  /** The line was lost: the server has to hear again what the player has. */
  again() { const { own } = this; if (own) this.onMove?.({ take: [own.kind, own.n] }); }
  lend(kind: SkyRide, n: number): Lent | null {
    if (!this.known(kind, n)) return null; const o = fresh(kind, n); this.lent.add(o);
    return { kind, lead: (x, y, z, _turn, _lean, b, yaw, held, guest) => { Object.assign(o, { x, y, z, yaw, held, speed: b.speed, ...guest, ...lies(kind, b) }); }, end: () => { this.lent.delete(o); } };
  }
  /** What of them is in somebody's way. */
  solids(x: number, z: number): Solid[] {
    const out: Solid[] = []; for (const o of this.all()) {
      if (o === this.own || o.mine || o.kind === 'sky-ship' || Math.hypot(o.x - x, o.z - z) > 60) continue;
      const d = DRIVES[o.kind], s = Math.sin(o.yaw), c = Math.cos(o.yaw), l = d.long + d.wide * 0.8, w = d.wide; out.push({ ring: [[w, l], [w, -l], [-w, -l], [-w, l]].flatMap(([a, b]) => [o.x + c * a + s * b, o.z - s * a + c * b]), base: o.y, top: o.y + (o.kind === 'sky-parcel' ? 0.9 : d.high) });
    }
    return out;
  }
}
