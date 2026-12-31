import { HEROES } from '@/game/characters/heroes';
import { tr } from '@/i18n';
import { Rng } from '@/utils/random';
import type { Crowd, Person } from '../people/crowd';
import { type JobKind, JOBS } from '../guide/jobs';
import { ALARM_TEXT, ASKS, LEFT, MISSED, NO_ROOM, OFFERS, QUIPS, TAKES, THANKS, WARNS } from '../people/remarks';
import type { Extra, Near } from '../WorldSession';
import { attacks, calm, fights, foe, heroOf, NEVER, one, skillOf, veiled } from './passerby';
import { CAST } from '../people/cast';
import { type How, type Passer, type Rival } from './rivalList';
import { STREET_FOE } from '@/game/characters/storyAvatar';

export type Folk = Pick<Crowd, 'coming' | 'beside' | 'pick' | 'approach' | 'release' | 'take' | 'says' | 'stage'>;
/** What the screen knows and does. */
export interface Host {
  /** something lies over the world, or the player flies; true from the moment on in which `challenge` has said yes */
  busy(): boolean;
  /** whether people may come of their own accord */
  auto(): boolean;
  /** the hero the player is */
  mine(): string | undefined;
  shows(p: Person): boolean;
  /** the card, or with `now` the fight at once; false where there is no room for one */
  challenge(rival: Rival, passer: Passer, now: boolean): boolean;
  /** whether somebody may ask the player to do something for them, and what happens then */
  hires(): boolean;
  /** what they may ask for */
  kinds(): readonly JobKind[];
  job(kind: JobKind): void;
  /** a line for the player; `alarm`: they have to hurry */
  note(text: string, alarm: boolean): void;
}
interface Walker {
  readonly mover: { x: number; y: number; z: number; vx: number; vz: number; heading: number; grounded: boolean };
  readonly camera: { perspective: string; yaw: number };
  readonly ground: { height(x: number, z: number): number | null };
}
/** Somebody has to do with the player: says something and goes on, comes, stands there, shouts, runs, or a card or a fight is on. */
interface Errand { who: Person; own: number; does: 'quip' | 'come' | 'wait' | 'warn' | 'run' | 'held'; /** seconds of it */ t: number; how: How; masked: boolean; said: boolean; /** they do not want to fight, they want something done */ job?: JobKind }

/** Metres: who can be provoked, heard and hit; from where people come; how far a shout is to be read; when they give up; and how near an opponent of the story keeps them away. */
const REACH = 2.2, HEAR = 3, HIT = 1.8, FROM = 10, TO = 22, SHOUT = 13, BORED = 6, LOST = 25, RIVAL = 8;
/** Seconds: until the first one comes, between two, after anything that lay over the world, between two looks; and how long they take for what they do. */
const FIRST = 60, PAUSE = [90, 150] as const, PEACE = 45, LOOK = 0.5, HOLD = 0.3, QUIP = 2.5, WARN = 1.5, WAIT = 10, WALK = 20, RUN = 12, SAY = 3.5;
/** How often somebody who comes wants something done and no fight. */
const ASKING = 0.55;
/** Metres a second and metres above the ground from which on nobody is spoken to. */
const FAST = 3, ABOVE = 2;

/** Passers-by and the player: whoever is provoked fights or has an excuse, some come and ask for a duel, and now and then somebody attacks. One at a time in the whole city. */
export class Encounters implements Extra {
  private readonly rng: Rng;
  private errand: Errand | null = null;
  private time = 0;
  private next = FIRST;
  private rest = 0;
  private look = 0;
  private wild = false;
  private last = -1;
  /** the last ones who have had an excuse */
  private readonly excused: number[] = [];
  /** who is in front of the player, and since when */
  private near: Person | null = null;
  private since = 0;
  private offer: Near | null = null;
  private readonly hear: Near = { title: '', use: () => { const e = this.errand; if (e?.job) { this.host.job(e.job); this.end(() => this.say(e, THANKS, 26)); } else if (e) this.card(e, one(OFFERS, e.own, 22)); } };
  private readonly provoke: Near = { title: '', use: () => { if (this.near) this.start(this.near, 'provoked', veiled(this.near.own)); } };

  constructor(private readonly world: Walker, private readonly crowd: Folk, private readonly rivals: { nearest(x: number, z: number, reach: number): unknown }, private readonly host: Host, seed = 1) { this.rng = new Rng(seed); }

  update(dt: number, x: number, z: number): void {
    const { crowd, host } = this; let e = this.errand;
    this.time += dt; this.offer = null;
    if (host.busy()) { this.rest = this.time + PEACE; this.near = null; if (e && e.does !== 'held') this.end(); return; }
    if (e && (crowd.coming !== e.who || e.who.own !== e.own || !e.who.there)) e = this.errand = null;
    if (e) { this.near = null; this.go(e, dt, x, z); return; }
    const free = this.free(x, z);
    this.meet(free, dt);
    if ((this.look -= dt) > 0) return;
    this.look = LOOK;
    if (!free || this.time < this.next || this.time < this.rest || crowd.stage || this.rivals.nearest(x, z, RIVAL)) return;
    if (host.hires() && this.rng.chance(ASKING)) { const p = crowd.pick(FROM, TO, (p) => p.own !== this.last && this.fits(p)); if (p) this.start(p, 'offered', false, false, true); return; }
    if (!host.auto()) return;
    // never two attacks one after the other
    const p = crowd.pick(FROM, TO, (p) => fights(p) && p.own !== this.last && this.fits(p) && (!attacks(p.own) || (!this.wild && Math.hypot(p.x - x, p.z - z) < SHOUT)));
    if (p) this.start(p, attacks(p.own) ? 'attacked' : 'offered', false);
  }
  /** What the button does, if it has nothing better to do. */
  prompt(): Near | null { return this.offer; }
  /** The nearest one comes now; `mask` comes to ask, and has somebody else behind the face. For the admin and for tests. */
  send(as: 'offer' | 'attack' | 'mask' | 'job'): boolean {
    const { x, z } = this.world.mover;
    if (this.host.busy() || calm(x, z)) return false;
    this.end();
    const p = this.crowd.pick(0, 40, (p) => !NEVER.includes(CAST[p.avatar].id) && this.fits(p));
    if (p) this.start(p, as === 'attack' ? 'attacked' : as === 'mask' ? 'provoked' : 'offered', as === 'mask', true, as === 'job');
    return !!p;
  }

  private fits(p: Person): boolean { return this.host.shows(p) && !calm(p.x, p.z); }
  /** Whether the player can be spoken to. */
  private free(x: number, z: number): boolean {
    const { y, vx, vz, grounded } = this.world.mover;
    return grounded && Math.hypot(vx, vz) < FAST && y - (this.world.ground.height(x, z) ?? y) < ABOVE && !calm(x, z);
  }
  private say(e: Errand, list: readonly string[], salt: number) { this.crowd.says = { who: e.who, text: tr(one(list, e.own, salt)), left: SAY }; }
  private end(say?: () => void) { if (!this.errand) return; say?.(); this.errand = null; this.crowd.release(); }

  /** Who can be provoked: the one in front, once they have been that for a moment. */
  private meet(free: boolean, dt: number) {
    const { mover, camera } = this.world, p = free && !this.crowd.stage ? this.crowd.beside(REACH, camera.perspective === 'first' ? camera.yaw : mover.heading, (p) => !this.excused.includes(p.own) && this.fits(p)) : null;
    this.since = p === this.near ? this.since + dt : 0; this.near = p;
    if (p && this.since >= HOLD) { this.provoke.title = tr('Provozieren'); this.offer = this.provoke; }
  }

  private start(who: Person, how: How, masked: boolean, sent = false, job = false) {
    const { crowd } = this, kinds = this.host.kinds(), { own } = who, e: Errand = this.errand = { who, own, does: 'come', t: 0, how, masked, said: false, ...(job && { job: kinds[Math.floor(own * 997) % kinds.length] }) };
    this.near = null; this.offer = null;
    if (how === 'provoked' && !sent) {
      crowd.approach(who, 'stand');
      if (fights(who)) { this.card(e, one(TAKES, own, 21)); return; }
      e.does = 'quip'; this.say(e, QUIPS, 20); this.excused.push(own); if (this.excused.length > 8) this.excused.shift();
      return;
    }
    this.last = own; this.wild = how === 'attacked'; this.next = this.time + this.rng.range(...PAUSE);
    if (this.wild) { e.does = 'warn'; crowd.approach(who, 'stand'); this.say(e, WARNS, 23); this.host.note(ALARM_TEXT, true); } else crowd.approach(who, 'walk');
  }

  private go(e: Errand, dt: number, x: number, z: number) {
    const { who, does } = e, d = Math.hypot(who.x - x, who.z - z), missed = () => this.end(() => this.say(e, MISSED, 25)), left = () => this.end(() => this.say(e, LEFT, 24));
    e.t += dt;
    // the card is closed again, and they are still there
    if (does === 'held') { left(); return; }
    if (does === 'quip') { if (e.t > QUIP) this.end(); return; }
    const hush = calm(x, z) || calm(who.x, who.z);
    if (does === 'warn' || does === 'run') {
      if (hush || d > LOST) missed();
      else if (does === 'warn') { if (e.t > WARN) { e.does = 'run'; e.t = 0; this.crowd.approach(who, 'run'); } }
      else if (e.t > RUN) missed();
      else if (d < HIT && this.world.mover.grounded && Math.abs(who.y - this.world.mover.y) < ABOVE) this.card(e, one(WARNS, e.own, 23));
      return;
    }
    if (hush) { left(); return; }
    if (!e.said && d < SHOUT) { e.said = true; this.say(e, e.job ? ASKS : OFFERS, 22); }
    if (does === 'come') { if (d < REACH) { e.does = 'wait'; e.t = 0; } else if (e.t > WALK) { left(); return; } } else if (e.t > WAIT || d > BORED) { left(); return; }
    if (e.does === 'wait' && d < HEAR && this.free(x, z)) { this.hear.title = e.job ? `${tr('Auftrag annehmen')}: ${tr(JOBS[e.job].name)}` : tr('Anhören'); this.offer = this.hear; }
  }

  /** The challenge, or at once the fight. */
  private card(e: Errand, why: string) {
    const { who, own, how, masked } = e, { crowd, host } = this; let taken = false;
    foe(who, HEROES[who.guest]);
    const begin = () => {
      if (taken) return;
      taken = true; if (crowd.coming === who) crowd.take(who);
      if (masked) foe({ own, avatar: who.avatar }, heroOf(own, host.mine()));
    };
    e.does = 'held'; this.offer = null;
    if (!host.challenge({ id: STREET_FOE, x: who.x, z: who.z, heading: who.heading, why, skill: skillOf(own) }, { how, masked, begin }, how === 'attacked')) this.end(() => this.say(e, NO_ROOM, 0));
  }
}
