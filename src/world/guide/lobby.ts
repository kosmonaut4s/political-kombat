import { DISTRICTS, within } from '../city/life';
import type { Ground } from '../core/Ground';

/**
 * The lobby hunt: seven briefcases on short legs carry the light out of the government district. They stroll about, call out an excuse and run as soon as somebody comes near, and
 * are out of breath a few seconds later. Whoever catches one gets the light back right there, and reads what was in it. For each player on their own. Everything here is plain
 * numbers and words; view/LobbyHunt.ts shows it.
 */
export const LOBBY = DISTRICTS.find((d) => d.id === 'regierung')!;
/** One of them: where it walks about, its leather, what it calls out, and the law that somebody has written for the minister. */
export interface Bag { id: string; x: number; z: number; hue: readonly [number, number, number]; cry: string; law: string }
export const BAGS: readonly Bag[] = [
  { id: 'essen', x: -354, z: 114, hue: [1.0, 0.48, 0.20], cry: 'Ich bin nur zum Essen verabredet!', law: 'Gesetz zur Verlängerung der Mittagspause bis zum Abendessen' },
  { id: 'anregung', x: -390, z: -42, hue: [0.22, 0.62, 0.38], cry: 'Das ist kein Gesetz, das ist eine Anregung!', law: 'Gesetz zur Umbenennung von Schlaglöchern in Regenrückhaltebecken' },
  { id: 'niemand', x: -366, z: -200, hue: [0.95, 0.13, 0.15], cry: 'Ich kenne hier niemanden! Fragen Sie den Minister!', law: 'Gesetz über das Recht auf Hintertüren in öffentlichen Gebäuden' },
  { id: 'termin', x: -498, z: 66, hue: [0.20, 0.36, 0.95], cry: 'Ich habe einen Termin. Seit Jahren!', law: 'Gesetz über die Ausnahme von allen Ausnahmen, Anlage 1 bis 400' },
  { id: 'leise', x: -502, z: -150, hue: [0.30, 0.31, 0.36], cry: 'Nicht so laut, ich bin gar nicht hier!', law: 'Transparenzgesetz. Der Text ist leider geschwärzt.' },
  { id: 'register', x: -610, z: -42, hue: [1.15, 0.80, 0.25], cry: 'Ich stehe im Register! Ganz hinten!', law: 'Gesetz zur Förderung zu kurzer Drehtüren' },
  { id: 'berater', x: -238, z: -54, hue: [0.68, 0.24, 0.80], cry: 'Ich berate nur! Unverbindlich!', law: 'Gesetz über den Steuerbonus für Aktenkoffer auf Beinen' },
];
/** What they say when they cannot go on, and when they are to work again. */
export const PUFFS = ['Puh. Ledersohlen!', 'Kurze Sitzungspause …', 'Ich bin für so etwas nicht zuständig!'] as const, AGAIN = 'Mittagspause vorbei!';

/** Metres at which one notices somebody, at which it is caught, out of breath or not, around its place within which it walks, and as far as anything of it happens at all. */
export const NOTICES = 13; export const CATCH = { worn: 1.9, fresh: 1.15 } as const; const ROUND = 38, FAR = 120;
/** Metres a second while it strolls, runs and pants; the player runs 5. Seconds it can run, and needs to get its breath back. */
export const PACE = { strolls: 1.5, flees: 6.3, worn: 1.1 } as const; export const FLEES = 3.1, WORN = 4.6;
/** Seconds after the last one until all of them set out again. */
export const REST = 150;
/** Metres it looks ahead, steps in which it does, how high a step may be, and how wide it is. */
const LOOK = 6, STEP = 0.5, HIGH = 0.35, WIDE = 0.36, SIDES = 10;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

type Floor = Pick<Ground, 'height' | 'clear'>;
export type BagMood = 'strolls' | 'flees' | 'worn' | 'caught';
/** One briefcase on its way. */
export class Runner {
  mood: BagMood = 'strolls'; /** seconds in this mood */ t = 0; x: number; z: number; y = 0; yaw = 0; speed = 0; /** in this step: it has called out, got out of breath, was caught */ cried = false; puffed = false; got = false;
  /** the ground below it is known */ there = false; private want = 0; private think = 0; private to: { x: number; z: number; t: number } | null = null;
  constructor(readonly bag: Bag, private readonly ground: Floor, private readonly luck: () => number = Math.random) { this.x = bag.x; this.z = bag.z; this.yaw = this.want = luck() * 6.28; }
  is(mood: BagMood): void { this.mood = mood; this.t = 0; this.think = 0; }
  /** Metres it can go that way before a wall, a step, the river, or the end of the district. */
  private free(a: number, most: number): number {
    const { ground } = this, dx = Math.sin(a) * STEP, dz = Math.cos(a) * STEP; let { x, y, z } = this;
    for (let far = STEP; far <= most; far += STEP) { x += dx; z += dz; const h = ground.height(x, z); if (h === null || Math.abs(h - y) > HIGH || !ground.clear(x, h + 0.55, z, WIDE) || within(LOBBY, x, z) < 0.95) return far - STEP; y = h; }
    return most;
  }
  /** The way that leads best to where it wants to go: a free one before a straight one. */
  private steer(a: number): number { let best = a, most = -1; for (let i = 0; i < SIDES; i++) { const b = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (6.283 / SIDES), k = (this.free(b, LOOK) / LOOK) * (1.25 + Math.cos(b - a)); if (k > most + 1e-6) { most = k; best = b; } } return turn(best); }
  /** `me`: the player, `foot` while they walk; null while something else has the picture. */
  update(dt: number, me: { x: number; y: number; z: number; foot: boolean } | null): void {
    this.cried = this.puffed = this.got = false; const h = this.ground.height(this.x, this.z); if (h === null) { this.there = false; return; } if (!this.there) { this.y = h; this.there = true; }
    const dx = this.x - (me?.x ?? 1e9), dz = this.z - (me?.z ?? 1e9), far = Math.hypot(dx, dz), level = !!me && Math.abs(me.y - this.y) < 2.5; this.t += dt; if (this.mood === 'caught' || far > FAR) { this.speed = 0; return; }
    if (me?.foot && level && far < (this.mood === 'worn' ? CATCH.worn : CATCH.fresh)) { this.is('caught'); this.got = true; this.speed = 0; this.yaw = Math.atan2(-dx, -dz); return; }
    if (this.mood === 'strolls' && level && far < NOTICES) { this.is('flees'); this.cried = true; } else if (this.mood === 'flees' && this.t > FLEES) { this.is('worn'); this.puffed = true; } else if (this.mood === 'worn' && this.t > WORN) this.is(far < NOTICES ? 'flees' : 'strolls');
    if ((this.think -= dt) < 0) {
      this.think = this.mood === 'flees' ? 0.16 : 0.45; let a = Math.atan2(dx, dz); const { bag } = this;
      if (this.mood === 'strolls') { if (!this.to || (this.to.t -= 0.45) < 0 || Math.hypot(this.to.x - this.x, this.to.z - this.z) < 3) { const r = ROUND * Math.sqrt(this.luck()), b = this.luck() * 6.283; this.to = { x: bag.x + Math.sin(b) * r, z: bag.z + Math.cos(b) * r, t: 25 }; } a = Math.atan2(this.to.x - this.x, this.to.z - this.z); }
      this.want = this.steer(a);
    }
    const quick = this.mood === 'flees' ? 9 : 3.5, off = turn(this.want - this.yaw); this.yaw = turn(this.yaw + Math.sign(off) * Math.min(Math.abs(off), quick * dt)); this.speed += (PACE[this.mood] * (Math.abs(off) > 1.2 ? 0.35 : 1) - this.speed) * Math.min(1, dt * 6);
    // never into what it has just turned away from
    const go = this.speed * dt, nx = this.x + Math.sin(this.yaw) * go, nz = this.z + Math.cos(this.yaw) * go, to = this.ground.height(nx, nz); if (to === null || Math.abs(to - this.y) > HIGH || !this.ground.clear(nx, to + 0.55, nz, WIDE * 0.8) || within(LOBBY, nx, nz) < 0.9) { this.speed *= 0.5; this.think = 0; this.yaw = turn(this.yaw + Math.sign(off || 1) * quick * dt); return; }
    this.x = nx; this.z = nz; this.y = to;
  }
}

/** All seven. `done`: which of them this player has in this round. */
export class Hunt {
  readonly runners: readonly Runner[]; /** in this step the last one was caught; or they have all set out again */ won = false; again = false; /** seconds until they do */ rest = 0;
  constructor(ground: Floor, done: readonly string[], luck?: () => number) { this.runners = BAGS.map((b) => { const r = new Runner(b, ground, luck); if (done.includes(b.id)) r.mood = 'caught'; return r; }); if (!this.left) this.rest = REST; }
  get left(): number { return this.runners.filter((r) => r.mood !== 'caught').length; }
  get done(): string[] { return this.runners.filter((r) => r.mood === 'caught').map((r) => r.bag.id); }
  update(dt: number, me: Parameters<Runner['update']>[1]): void {
    this.won = this.again = false; for (const r of this.runners) r.update(dt, me);
    if (this.rest > 0) { if ((this.rest -= dt) <= 0) { this.again = true; for (const r of this.runners) r.is('strolls'); } } else if (!this.left) { this.won = true; this.rest = REST; }
  }
  /** The next one that still runs, as seen from there. */
  nearest(x: number, z: number): Runner | null { let best: Runner | null = null, least = Infinity; for (const r of this.runners) { const d = Math.hypot(r.x - x, r.z - z); if (r.mood !== 'caught' && d < least) { least = d; best = r; } } return best; }
}
