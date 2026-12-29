import type { Play } from '@/game/animation/Animator';
import type { SfxId } from '@/game/audio/sfx';
import { Rng } from '@/utils/random';
import type { Crowd, Person } from '../people/crowd';
import type { Extra } from '../WorldSession';
import { calm, fights, skillOf, trait, veiled } from './passerby';

/** What of the crowd a fight in the street needs. */
export type Mob = Pick<Crowd, 'people' | 'rage' | 'blow' | 'shove' | 'fell' | 'panic' | 'calmDown' | 'raging'>;
export interface BrawlHost {
  /** something lies over the world, or the player cannot fight now */
  busy(): boolean;
  shows(p: Person): boolean;
  sound(id: SfxId, gain?: number): void;
  /** somebody who has fought back lies on the ground; `tough`: one who had only looked harmless */
  won(tough: boolean): void;
  lost(): void;
  /** the player has been hit */
  hurt(): void;
  /** nobody fights here */
  hushed(): void;
}
interface Place {
  readonly mover: { x: number; y: number; z: number; heading: number; grounded: boolean };
  readonly camera: { perspective: string; yaw: number };
  readonly ground: { sweep(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, r: number): number };
}
interface Foe { own: number; hp: number; readonly most: number; readonly tough: boolean; /** seconds until they strike again */ cool: number; /** seconds into a blow, below 0 while there is none */ swing: number }

/** One after the other as long as the player goes on: frames until it lands, that it lasts and until the next, what it takes, and whether it reaches everybody in front. */
const BLOWS = [
  { clip: 'jab', s: 6, a: 3, r: 11, hurt: 14, wide: false, sound: 'hitLight' }, { clip: 'cross', s: 8, a: 3, r: 13, hurt: 18, wide: false, sound: 'hitHeavy' }, { clip: 'roundhouse', s: 13, a: 4, r: 19, hurt: 30, wide: true, sound: 'hitHeavy' },
] as const;
/** The player: strength, how much of it is back after a defeat, how much comes back a second, and after how many seconds without a hit. */
export const LIFE = { most: 100, again: 60, heals: 9, after: 5 } as const;
/** Metres: how far a blow reaches, from where one steps up to somebody, who sees it and runs, who comes to help, and when it is over. */
const REACH = 1.6, STEP_UP = 2.6, SEEN = 11, HELP = 6, LOST = 20;
/** Seconds: a row of blows stays one, a foe needs until theirs lands, between two of theirs, and somebody lies on the ground. */
const ROW = 0.75, LANDS = 0.26, COOL = [1.1, 2.1] as const, FLOOR = 9, KNOCKED = 2.6;
/** How many fight against one at most, and what share of those near come to help. */
const MOST = 3, HELPS = 0.35, ABOVE = 1.6;

/** A fight in the middle of the street: nobody is asked, nothing is loaded. Whoever is hit hits back or runs. */
export class Brawl implements Extra {
  hp: number = LIFE.most;
  /** who was hit last, for the bar */
  last: { hp: number; readonly most: number; readonly tough: boolean } | null = null;
  private readonly foes = new Map<Person, Foe>();
  private readonly rng: Rng;
  private blow = -1; private t = 0; private landed = false; private wants = false; private row = -1; private pause = 0;
  private target: Person | null = null;
  private since: number = LIFE.after; private floor = 0; private shown = 0;

  constructor(private readonly world: Place, private readonly crowd: Mob, private readonly host: BrawlHost, seed = 1) { this.rng = new Rng(seed); }

  /** Somebody still fights back. */
  get active(): boolean { return this.foes.size > 0 || this.floor > 0; }
  /** The bar is to be seen. */
  get visible(): boolean { return this.active || this.hp < LIFE.most || this.shown > 0; }
  /** The player does not walk now. */
  get holds(): boolean { return this.blow >= 0 || this.floor > 0; }
  /** What the body of the player does instead of walking. */
  get act(): Play | null {
    if (this.floor > 0) return { clip: 'fallen', frame: (KNOCKED - this.floor) * 60 };
    if (this.blow < 0) return null;
    const { clip, s, a, r } = BLOWS[this.blow]; return { clip, frame: this.t * 60, attack: { s, a, r, T: s + a + r } };
  }

  /** The button. During a blow it asks for the next one. */
  strike(): void {
    const { mover } = this.world;
    if (this.host.busy() || this.floor > 0 || !mover.grounded) return;
    if (calm(mover.x, mover.z)) { this.host.hushed(); return; }
    if (this.blow >= 0) { this.wants = true; return; }
    this.begin();
  }

  private begin() {
    const { mover, camera } = this.world;
    this.blow = this.row = this.pause > 0 ? (this.row + 1) % BLOWS.length : 0; this.t = 0; this.landed = this.wants = false;
    if (camera.perspective === 'first') mover.heading = camera.yaw;
    // the body turns to whoever is meant
    const p = this.target = this.front(STEP_UP, 0.1)[0] ?? null;
    if (p) mover.heading = Math.atan2(p.x - mover.x, p.z - mover.z);
    this.host.sound('whoosh', 0.6);
  }
  /** Who stands in front of the player, the nearest one first. */
  private front(reach: number, wide: number): Person[] {
    const { mover: m } = this.world, s = Math.sin(m.heading), c = Math.cos(m.heading), far = (p: Person) => Math.hypot(p.x - m.x, p.z - m.z);
    return this.crowd.people.filter((p) => { const d = far(p); return p.there > 0.6 && p.tilt < 0.2 && d < reach && Math.abs(p.y - m.y) < ABOVE && (p.x - m.x) * s + (p.z - m.z) * c >= d * wide && this.host.shows(p) && !calm(p.x, p.z); }).sort((a, b) => far(a) - far(b));
  }

  update(dt: number, x: number, z: number): void {
    const { crowd, host, world: { mover, ground } } = this;
    this.since += dt; this.pause -= dt; this.shown -= dt;
    if (this.since > LIFE.after && this.floor <= 0) this.hp = Math.min(LIFE.most, this.hp + LIFE.heals * dt);
    if (this.floor > 0 && (this.floor -= dt) <= 0) { this.floor = 0; this.hp = LIFE.again; }
    if (host.busy() || calm(x, z)) { this.stop(); return; }
    if (this.blow >= 0) {
      const b = BLOWS[this.blow], p = this.target; this.t += dt;
      if (p && this.t < b.s / 60) {
        const dx = p.x - mover.x, dz = p.z - mover.z, d = Math.hypot(dx, dz), way = Math.min(d - 1, 7 * dt);
        if (way > 0) { const go = Math.min(way, ground.sweep(mover.x, mover.y + 1, mover.z, dx / d, 0, dz / d, way, 0.3)); mover.x += (dx / d) * go; mover.z += (dz / d) * go; }
      }
      if (!this.landed && this.t >= b.s / 60) { this.landed = true; this.land(b); }
      if (this.t >= (b.s + b.a + b.r) / 60) { this.blow = -1; this.pause = ROW; if (this.wants) this.begin(); }
    }
    for (const [p, f] of this.foes) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (p.own !== f.own || !crowd.raging(p) || d > LOST) { this.foes.delete(p); crowd.calmDown(p); continue; }
      if (this.floor > 0) continue;
      f.cool -= dt;
      if (f.swing >= 0) {
        const before = f.swing; f.swing += dt;
        if (before < LANDS && f.swing >= LANDS && d < REACH + 0.1 && Math.abs(p.y - mover.y) < ABOVE) this.suffer(f);
        if (f.swing > 0.5) f.swing = -1;
      } else if (f.cool <= 0 && d < REACH - 0.15) { f.swing = 0; f.cool = this.rng.range(...COOL) * (f.tough ? 0.7 : 1); crowd.blow(p); host.sound('whoosh', 0.35); }
    }
  }

  private land(b: (typeof BLOWS)[number]) {
    const { world: { mover }, crowd, host } = this, all = this.front(REACH, 0.35), hit = b.wide ? all : all.slice(0, 1);
    for (const p of hit) {
      let f = this.foes.get(p); const first = !f || f.own !== p.own, tough = veiled(p.own);
      if (first) {
        f = { own: p.own, hp: tough ? 150 : 38 + skillOf(p.own) * 45, most: 0, tough, cool: this.rng.range(0.5, 1), swing: -1 }; f = { ...f, most: f.hp };
        if (fights(p) && this.foes.size < MOST) { this.foes.set(p, f); crowd.rage(p); this.help(p); }
        crowd.panic(mover.x, mover.z, SEEN);
      }
      const foe = f!, back = this.foes.has(p);
      foe.hp -= b.hurt; this.last = foe; this.shown = 3;
      const dx = p.x - mover.x, dz = p.z - mover.z, l = Math.hypot(dx, dz) || 1;
      // a strong one does not lose a blow of their own so easily
      if (!foe.tough || b.wide) foe.swing = -1;
      if (foe.hp <= 0 || (!back && b.wide)) { this.foes.delete(p); crowd.fell(p, FLOOR); host.sound('fall'); if (back) host.won(foe.tough); } else crowd.shove(p, dx / l, dz / l);
    }
    if (hit.length) host.sound(b.sound);
  }
  /** Some of those who stand near do not leave them alone. */
  private help(who: Person) {
    for (const p of this.crowd.people) {
      if (this.foes.size >= MOST) return;
      if (p === who || this.foes.has(p) || p.there < 0.9 || p.tilt > 0 || Math.hypot(p.x - who.x, p.z - who.z) > HELP || !fights(p) || trait(p.own, 15) > HELPS || !this.host.shows(p) || calm(p.x, p.z)) continue;
      const hp = 38 + skillOf(p.own) * 45; this.foes.set(p, { own: p.own, hp, most: hp, tough: false, cool: this.rng.range(1, 2), swing: -1 }); this.crowd.rage(p);
    }
  }
  private suffer(f: Foe) {
    const { host } = this; this.hp -= f.tough ? 16 : 8; this.since = 0; host.sound('hitLight'); host.hurt();
    if (this.hp > 0) return;
    this.hp = 0; this.blow = -1; this.floor = KNOCKED; host.sound('fall'); host.lost();
    for (const p of this.foes.keys()) this.crowd.calmDown(p);
    this.foes.clear();
  }
  /** Everybody goes their way. */
  stop(): void { this.blow = -1; this.wants = false; this.target = null; for (const p of this.foes.keys()) this.crowd.calmDown(p); this.foes.clear(); }
}
