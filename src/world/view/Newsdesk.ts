import { type Deed, type Flash, Newsroom, STORIES } from '../guide/headlines';
import type { Heard } from '../guide/poll';
import type { Law } from '../guide/vote';
import type { Spot } from '../fight/spot';
import { locate } from '../plan/locate';
import type { Extra, WorldSession } from '../WorldSession';
import { cameraman } from './press';

/** Hears what the player does and has the walls of the city report it. Places of silence are never in the news, and nobody is there. */
export class Newsdesk implements Extra {
  private readonly room = new Newsroom(); private clock = 0; private tried = 0;
  /** where the one who plays the player in a film stands: the press looks at them then */
  film: Spot | null = null;
  /** who else wants to know what the player has done, above the city and below it */
  readonly ears = new Set<(what: Heard) => void>();
  heard(what: Heard) { for (const ear of this.ears) ear(what); }
  constructor(private readonly s: WorldSession, private readonly street: () => string | null, private readonly free: () => boolean, /** `film`: with the film or without it, whether somebody has seen it or not */ private readonly onAir: (flash: Flash, film?: boolean) => void) {}

  report(deed: Deed, law?: Law) { const { mover: { x, z, heading }, ground, under } = this.s; if (under.on) { this.heard(deed); return; } const at = locate(ground, x, z, heading, this.street()); if (at.calm) return; this.heard(deed); this.room.report(deed, this.clock, at.title, law); }
  /** One after the other, at once: for the admin. */
  preview(film: boolean) { const { mover: { x, z, heading }, ground } = this.s, all = Object.keys(STORIES) as Deed[], deed = all[this.tried++ % all.length], [head, more] = STORIES[deed][0]; this.onAir({ deed, head, more, place: locate(ground, x, z, heading, this.street()).title }, film); }
  update(dt: number, x: number, z: number) { this.clock += dt; if (!this.room.waits) return; const flash = this.room.air(this.clock, !this.s.under.on && this.free() && !locate(this.s.ground, x, z, 0, null).calm); if (flash) this.onAir(flash); }
  /** The walls break off what they show. */
  show(flash: Flash) { const { s } = this; s.view.report?.(flash, cameraman(s.ground, () => (this.film ? { x: this.film.x, y: this.film.y + 1.6, z: this.film.z, heading: this.film.yaw + Math.PI, far: 1 } : s.face))); }
}
