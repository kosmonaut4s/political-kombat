import { DECK, HALL, railAt, STATIONS, TRACK, TRAINS, type Train, trainAt } from '../city/hochbahn';
import type { Mover } from '../core/mover';

/** Metres around a sign in which one can ask for the train, and those one may stroll while it is on its way. */
const REACH = 5, STROLL = 30;
/** Metres above the rails at which a passenger is, and those below which the camera does not sink, so that it looks over the roof. */
const SEAT = 0.55; export const OVER = 4.3;
const LAST = STATIONS.length - 1;

/** Rides on the elevated railway: from the sign in the street onto the next train, and off again at a station. Where the train is follows from the time of the city. */
export class Passenger {
  /** the train one sits in, or -1; whether one waits for the next, and wants to get off at the next station */
  private train = -1; waits = false; out = false; private from = 0;
  private readonly t: Train = { u: 0, speed: 0, dir: 1, at: -1 };
  get aboard(): boolean { return this.train >= 0; }
  /** The station whose sign is within reach. */
  sign(x: number, z: number): number { return STATIONS.findIndex(({ door }) => Math.hypot(door.x - x, door.z - z) < REACH); }
  ask(station: number) { this.from = station; this.waits = true; this.out = false; }
  quit() { this.train = -1; this.waits = this.out = false; }
  /** The station at which a train lets people on and off. That of the hall does so at its mouth, where one still sees something. */
  private stop({ u, at, dir }: Train): number { return at > 0 ? at : u < HALL + 40 && (dir < 0 || u > HALL + 8) ? 0 : -1; }
  /** Takes whoever sits in it along. Says at which station they get off now, or -1; `free` is false for whoever is busy with something else. */
  update(time: number, m: Mover, free: boolean): number {
    const { t } = this;
    if (this.waits) {
      const { door } = STATIONS[this.from]; if (Math.hypot(door.x - m.x, door.z - m.z) > STROLL) { this.quit(); return -1; }
      // nobody travels beyond the last sign, and none begins its way at the end of it
      if (free) for (let k = 0; k < TRAINS && this.waits; k++) { trainAt(time, k, t); if (this.stop(t) === this.from && !(this.from === LAST && t.dir > 0) && !(this.from === 0 && t.dir < 0)) { this.train = k; this.waits = false; } }
    }
    if (!this.aboard) return -1;
    trainAt(time, this.train, t); const o = railAt(t.u, t.dir * TRACK), yaw = t.dir > 0 ? o.yaw : o.yaw + Math.PI;
    Object.assign(m, { x: o.x, y: o.y + SEAT, z: o.z, vx: 0, vy: 0, vz: 0, heading: Math.atan2(Math.sin(yaw), Math.cos(yaw)), grounded: true });
    // whoever has looked at the map for so long that the last station is behind them gets off there as well
    if (t.u > STATIONS[LAST].u + DECK) return LAST;
    const at = this.stop(t); if (at < 0) { this.from = -1; return -1; }
    return at !== this.from && (this.out || (at === 0 && t.dir < 0) || (at === LAST && t.dir > 0)) ? at : -1;
  }
}
