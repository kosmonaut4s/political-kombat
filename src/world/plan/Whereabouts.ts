import type { Plan } from '../city/source';

/** Metres from the middle of a street within which somebody is in it. A square is wider than the lines in it, and between the few paths of the park there is nothing else that has a name. */
const isSquare = (name: string) => /[Pp]latz\b/.test(name), reachOf = (name: string) => (/Tiergarten$/.test(name) ? 250 : /(steig|[Ww]eg)$/.test(name) ? 125 : isSquare(name) ? 90 : 45);
/** Metres by which a square counts as nearer: the streets that run into it have their lines there as well. */
const SQUARE = 30;
/** Another name has to be nearer by so many metres, on a way of so many: whoever only crosses a street stays in their own. */
const LEAD = 5, WAY = 12;

/** Says in which street or square somebody is. */
export class Whereabouts {
  name: string | null = null;
  private rival: string | null = null;
  private from = [0, 0];
  constructor(private readonly streets: Plan['streets']) {}

  at(x: number, z: number): string | null {
    let near: string | null = null, least = Infinity, here = Infinity;
    for (const [name, lines] of Object.entries(this.streets)) {
      let d = Infinity;
      for (const l of lines) for (let i = 2; i < l.length; i += 2) {
        const ax = l[i - 2], az = l[i - 1], dx = l[i] - ax, dz = l[i + 1] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        d = Math.min(d, Math.hypot(ax + dx * u - x, az + dz * u - z));
      }
      if (d > reachOf(name)) continue;
      if (isSquare(name)) d -= SQUARE;
      if (name === this.name) here = d;
      if (d < least) { least = d; near = name; }
    }
    if (here === Infinity) { this.name = near; this.rival = null; }
    else if (least > here - LEAD) this.rival = null;
    else if (near !== this.rival) { this.rival = near; this.from = [x, z]; }
    else if (Math.hypot(x - this.from[0], z - this.from[1]) > WAY) { this.name = near; this.rival = null; }
    return this.name;
  }
}
