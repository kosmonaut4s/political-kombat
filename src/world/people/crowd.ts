import { tr } from '@/i18n';
import { Rng } from '@/utils/random';
import { CHANCELLERY, CITY_START, FORM, GATE, REICHSTAG, SIGNAL_TOWER } from '../city/places';
import { STALLS } from '../city/stalls';
import type { Chunk, Solid } from '../core/chunk';
import { type BlowClip, BLOWS } from './blows';
import { CAST, type Clip, MOVES } from './cast';
import { BEATEN, BUMPED, DISLIKED, FURIOUS, LIKED, REMARKS } from './remarks';
import { BODY, type Field, quiet, Routes } from './routes';
import { OWNS, type Told, wins } from './share';

/** Somebody in the street. Whoever draws them only reads this. */
export interface Person {
  /** which one of CAST */ avatar: number;
  /** a number of their own from 0 to 1, for the colour of the clothes and the like */ own: number;
  x: number; y: number; z: number; heading: number;
  /** what they are doing, and how far into it, in seconds of the clip; whoever walks gets on by the way they have covered */
  clip: Clip; at: number;
  /** what they did before, and how much of it is still to be seen, from 1 to 0 */
  from: Clip; fromAt: number; mix: number;
  /** holds an umbrella that glows, in the right hand; whatever else the arm would do */ umbrella: boolean;
  /** 0 not there, 1 there: nobody appears or goes all at once */ there: number;
  /** 1: lies on the ground or is about to get up */ tilt: number;
  /** metres a second */ speed: number;
  /** looks like this one of the HEROES and not like one of CAST; -1 for nearly everybody */ guest: number;
  /** looks like that for another player, whose passer-by this is or was */ guise: number;
  /** the light that falls on them from above, where that is not the one of their umbrella */ shine?: readonly [number, number, number];
}
/** A place that is needed for something else: nobody stands within `r` metres, and with `cheer` they come and look, in a half circle behind the two as seen from the camera, which looks along `yaw`. */
export interface Stage { x: number; z: number; yaw: number; r: number; cheer: boolean; /** it is about a robot, so they need not keep away */ robots?: boolean; /** two fight there, so the press comes */ fight?: boolean }
/** Something that somebody says in passing. */
export interface Remark { who: Person; text: string; /** seconds it is still to be read */ left: number }

type Gait = 'walk' | 'stroll' | 'hurry';
interface Seat { x: number; z: number; face: number; who: Body | null }
/** What only the crowd knows of somebody. */
interface Body extends Person {
  /** on their way, at a place of their own (alone, in a group, with a camera, in a queue, or watching a fight), out of the way of something, or sent to the player; or they fight with the player in the street, run from that, or lie on the ground; or they go over to the other side of the street */
  role: /** walks as another player says */ 'far' | 'go' | 'alone' | 'group' | 'photo' | 'queue' | 'watch' | 'flee' | 'come' | 'brawl' | 'panic' | 'down' | 'cross';
  /** seconds until they do something else, and how often they still will before they go */ left: number; turns: number;
  gait: Gait; /** how fast they like to go, want to go now: metres a second */ pace: number; go: number;
  /** where they want to go, which way they have chosen round what stands there, and how far from the kerb they like it */ course: number; aim: number; keep: number;
  /** their place, where they look there and what they do */ px: number; pz: number; face: number; act: Clip;
  /** has an umbrella; at the memorials it stays closed */ has: boolean;
  /** walks beside this one, on this side */ mate: Body | null; beside: number;
  /** the one who decides for the group, and seconds until somebody else speaks */ lead: Body | null; word: number;
  /** number of the stall they queue at, and their place in the queue; the last one eats */ stall: number; rank: number;
  /** seconds they have not got on */ stuck: number;
  /** seconds they still stumble, and the direction */ hit: number; hx: number; hz: number;
  /** seconds they still make room, and by how much */ yield: number; yx: number; yz: number;
  /** seconds of a movement of a fight they still have to finish; whether they fight on after a fall, and metres they keep from the player */ play: number; again: boolean; gap: number;
  /** how they show the player what they think of them, seconds they still do, and until they do it again */ shows: Clip; show: number; met: number;
  /** metres a second they are pushed, and for how long */ sx: number; sz: number; slide: number;
  /** how often they have changed hands between players, and which one of CAST they are for everybody, even if the figure is not there on this device */ turn: number; looks: number;
  gone: boolean;
}
/** Somebody of another player: whose, and when that was last heard. */
interface Heard extends Told { who: number; t: number }

/** Metres: where people come into being, and from where on they are forgotten. A player who gets on by more than JUMP at once is somewhere else. */
const NEAR = 45, FAR = 85, LEAVE = 97, JUMP = 25;
/** Radians a second; metres a second squared; and seconds in which one thing they do turns into the next, usually and in a fight. */
const TURN = 3.2, PUSH = 3.5, BRAKE = 6, MIX = 0.35, QUICK = 0.08;
const RUN = 3.6, STUMBLE = 0.45, START = 0.3;
/** Directions they think about, away from the one they want, and how far ahead they look in each. */
const FAN = [0, 0.3, -0.3, 0.65, -0.65, 1.05, -1.05, 1.5, -1.5], AHEAD = [0.5, 1.1, 1.9, 3];
/** What people take pictures of, and from how far away: middle, the way its front looks to. */
const VIEWS = [{ ...GATE, near: 16, far: 62 }, { ...REICHSTAG, near: 62, far: 140 }, { ...CHANCELLERY, near: 30, far: 100 }, { ...SIGNAL_TOWER, near: 7, far: 24 }, { ...FORM, near: 9, far: 30 }];
const ALONE: readonly Clip[] = ['look', 'text', 'phone', 'wait', 'idle', 'text'], PARTY: readonly Clip[] = ['dance', 'dance', 'dance', 'laugh', 'clap', 'drink'];
/** Metres from the middle of a group of so many. */
const WIDTH = [0, 0, 0.55, 0.68, 0.8];
/** Many can be at a fight, and at most this many walk past a memorial. */
const FEW = 4;
/** Metres from the player at which whoever is sent to them stops; whoever runs would never catch somebody who walks away if they slowed down that early. */
const STOP = 1.6, CATCH = 0.7;
/** Metres from the player at which whoever fights with them stands. */
const NEXT_TO = 1.15;
/** Metres round the start that everybody else leaves free, see TAKEN in routes.ts: only whoever is sent to the player goes there. */
const AROUND = 3.1;
/** At a fight: metres that the audience takes up, and between two of them, seconds until nobody is on the stage any more, and how far away somebody can still come from in time. */
const ROWS = 3.2, APART = 1.25, OUT = 2.1, RUSH = 9, COME = 45;

/** Between players: seconds after which nobody is heard of any more and in which somebody else may still say something, seconds they walk on in between, metres from their player at which somebody nearer takes them over, how near that is, and metres somebody must be nearer to be seen instead. */
const LOST = 2, WAITS = 1.5, BLIND = 0.7, ASTRAY = 75, CLOSER = 60, RATHER = 8;

/** Somebody with an opinion of the player: metres from which on they show it, how many do at once, seconds until the same one does again, metres a second across the street, and how wide that may be. */
const NOTICE = 9, SOME = 4, AGAIN = [30, 75] as const, ACROSS = 2.25, WIDEST = 26;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const nobody = (): Body => ({
  avatar: 0, own: 0, x: 0, y: 0, z: 0, heading: 0, clip: 'idle', at: 0, from: 'idle', fromAt: 0, mix: 0, umbrella: false, there: 0, tilt: 0, play: 0, again: false, gap: NEXT_TO, shows: 'wave', show: 0, met: 0, sx: 0, sz: 0, slide: 0, guest: -1, guise: -1, turn: 0, looks: 0, role: 'go', left: 0, turns: 0, gait: 'walk', pace: 1, go: 0, speed: 0, course: 0, aim: 0, keep: 0, px: 0, pz: 0, face: 0, act: 'idle',
  has: false, mate: null, beside: 1, lead: null, word: 0, stall: -1, rank: 0, stuck: 0, hit: 0, hx: 0, hz: 0, yield: 0, yx: 0, yz: 0, gone: true,
});

/** Who is in the streets around the player, and what they do. Knows nothing of pictures, so that an hour of it can be tested in a second. */
export class Crowd {
  readonly people: Person[] = [];
  /** how many there are at most */
  most = 0;
  /** how many of CAST are in use: weak devices only load the first ones */
  kinds = CAST.length;
  stage: Stage | null = null;
  says: Remark | null = null;
  private readonly routes = new Routes();
  private readonly rng: Rng;
  private get bodies() { return this.people as Body[]; }
  /** the player: place and speed; the camera */
  private x = NaN; private z = NaN; private vx = 0; private vz = 0;
  private eye = { x: 0, y: 0, z: 0 };
  /** the stage that everybody knows of, and seconds since then */
  private was: Stage | null = null;
  private since = 0;
  /** where one can watch from, the best places first */
  private readonly seats: Seat[] = [];
  /** seconds in which people may still come into being where the player looks, because the picture is new */
  private fresh = 0;
  private round = 0;
  /** seconds until somebody says something, and what they have said last */
  private silence = 12;
  private line = 0;
  private hushed = 0;
  /** what they think of the player, from -1 to 1; at 0 nobody takes notice */
  regard = 0;
  /** somebody shows it; the player has run into somebody or nearly run them over */
  onShow: ((who: Person, likes: boolean) => void) | null = null;
  onUpset: ((how: 'bumped' | 'scared') => void) | null = null;
  /** whether nothing drives past a place within so many seconds; until somebody knows nobody crosses the street */
  road: ((x: number, z: number, seconds: number) => boolean) | null = null;
  /** who is near the one who thinks */
  private readonly by: Body[] = [];
  private n = 0;
  /** the one who is sent to the player, and how */
  private comer: Body | null = null;
  private haste: 'stand' | 'walk' | 'run' = 'walk';
  /** the other players: where they are, and when each was last heard; null for whoever is alone */
  private peers: ReadonlyMap<number, { x: number; z: number }> | null = null;
  private me = 0; private clock = 0; private sort = 0; private short = 0;
  private readonly heard = new Map<number, Heard>(); private readonly spoke = new Map<number, number>();
  constructor(readonly seed = 1) { this.rng = new Rng(seed); this.line = this.rng.int(REMARKS.length); }

  add(c: Chunk): void { this.routes.add(c); }
  remove(key: string): void { this.routes.remove(key); }
  /** What stands in their way for a while, see `block` in routes.ts. */
  block(all: readonly (readonly Solid[])[]): void { this.routes.block(all); }

  /** x and z: the player; `eye`: the camera, nobody walks through it */
  update(dt: number, x: number, z: number, eye: { x: number; y: number; z: number }): void {
    const { people, bodies, routes } = this, first = !(Math.hypot(x - this.x, z - this.z) < JUMP);
    if (first) { this.vx = this.vz = 0; this.fresh = 1.5; for (const b of bodies) this.forget(b); } else if (dt > 0) { const k = 1 - Math.exp(-dt * 10); this.vx += ((x - this.x) / dt - this.vx) * k; this.vz += ((z - this.z) / dt - this.vz) * k; }
    this.x = x; this.z = z; this.eye.x = eye.x; this.eye.y = eye.y; this.eye.z = eye.z;
    while (people.length < this.most) people.push(nobody());
    while (people.length > this.most) { const b = people.pop() as Body; for (const o of bodies) { if (o.mate === b) o.mate = null; if (o.lead === b) o.lead = null; } }
    routes.spare = first ? Infinity : this.fresh > 0 ? 8 : 1;
    this.since += dt; this.fresh -= dt;
    if (this.stage !== this.was) this.gather();
    this.clock += dt; if (this.peers) this.share(dt, first);
    this.hushed = 0; for (const b of bodies) if (!b.gone && quiet(b.x, b.z)) this.hushed++;
    for (let i = this.fresh > 0 ? (first ? this.most * 40 : 20) : 3; i > 0; i--) { const b = this.vacant(); if (!b || (this.short && this.spare() <= this.short)) break; if (!this.invite(b)) this.place(b, first); }
    this.round = (this.round + 1) % 3;
    for (let i = 0; i < bodies.length; i++) { const b = bodies[i]; if (!b.gone || b.there) this.live(b, dt, i % 3 === this.round); }
    this.talk(dt);
  }

  // --- the people of the other players, see online/Others.ts. Everybody in the street belongs to one player, whose device decides what they do; all the others see the same.

  /** Who else is there: `me` is the own number. Null: nobody, and everybody who is there stays. */
  with(me: number, peers: ReadonlyMap<number, { x: number; z: number }> | null): void {
    this.me = me; if (peers || !this.peers) { this.peers = peers; return; }
    this.peers = null; this.short = 0; this.heard.clear(); this.spoke.clear(); for (const b of this.bodies) if (!b.gone) this.own(b);
  }
  /** The own people, for the others. */
  tell(): Told[] {
    return this.bodies.filter((b) => !b.gone && b.role !== 'far').map((b) => ({ own: b.own, turn: b.turn, avatar: b.looks, guise: b.guest >= 0 ? b.guest : b.guise, free: b.hit <= 0 && (b.role === 'go' || b.role === 'alone' || b.role === 'group' || b.role === 'photo'), x: b.x, z: b.z, heading: b.heading, clip: b.clip, at: b.at, speed: b.hit > 0 ? 0 : b.speed, umbrella: b.has, tilt: b.tilt > 0 }));
  }
  hear(who: number, list: readonly Told[]): void {
    if (!this.peers || who === this.me) return;
    this.spoke.set(who, this.clock); const here = new Map<number, Body>(); for (const b of this.bodies) if (!b.gone) here.set(b.own, b);
    for (const p of list) {
      const b = here.get(p.own), old = this.heard.get(p.own);
      if (b && b.role !== 'far') {
        if (!wins(p.turn, who, b.turn, this.me)) continue;
        if (this.comer === b) this.comer = null; this.free(b); b.role = 'far'; b.stuck = b.hit = b.slide = 0;
      } else if (old && old.who !== who && this.clock - old.t < LOST && !wins(p.turn, who, old.turn, old.who)) continue;
      this.heard.set(p.own, { ...p, who, t: this.clock });
      if (b) this.heed(b, p);
      // two at one place, such as two queues at a stall: one of them goes
      if (who < this.me && p.speed < 0.1) for (const o of this.bodies) if (!o.gone && (o.role === 'queue' || o.role === 'alone' || o.role === 'group' || o.role === 'photo') && o.own !== p.own && Math.hypot(o.x - p.x, o.z - p.z) < 0.4) { this.free(o); o.course = o.heading; this.leave(o); }
    }
  }
  /** What somebody else's passer-by does from now on. */
  private heed(b: Body, p: Told) {
    b.px = p.x; b.pz = p.z; b.face = p.heading; b.go = p.speed; b.left = BLIND; b.has = p.umbrella; b.turns = p.free ? 1 : 0; b.turn = p.turn; b.looks = p.avatar; b.guise = p.guise; b.tilt = p.tilt ? 1 : 0; if (p.guise < 0) b.guest = -1;
    const blow = p.clip in BLOWS; b.play = blow ? 1 : 0;
    if (p.clip !== b.clip && (b.mix <= 0 || blow)) { b.from = b.clip; b.fromAt = b.at; b.mix = 1; b.clip = p.clip; b.at = p.at; } else if (p.clip === b.clip && blow && p.at < b.at - 0.3) b.at = p.at;
  }
  /** From now on they are the player's: nobody else says what they do. */
  private own(b: Body) {
    if (b.role !== 'far') return;
    this.heard.delete(b.own); b.turn = (b.turn + 1) & 255; b.play = 0; b.stuck = b.hit = b.slide = 0; b.again = false; b.course = b.aim = b.heading;
    if (b.tilt) { b.role = 'down'; b.play = b.clip === 'rise' ? Math.max(0, this.move(b, 'rise').seconds - b.at) : 0.8; return; }
    b.gait = b.clip === 'stroll' || b.clip === 'hurry' ? b.clip : 'walk'; const m = this.move(b, b.gait); b.pace = m.metres / m.seconds;
    if (b.go > 0.3) { this.leave(b); return; }
    this.settle(b, 'alone', b.heading); b.act = b.clip in BLOWS || this.move(b, b.clip).metres ? 'idle' : b.clip; b.turns = 1 + this.rng.int(3); b.left = this.rng.range(4, 14); b.go = 0;
  }
  private spare(): number { let n = 0; for (const b of this.bodies) if (b.gone && !b.there) n++; return n; }
  /** Whether no other player is nearer who still says something. */
  private nearest(x: number, z: number): boolean { const d = Math.hypot(x - this.x, z - this.z); for (const [id, p] of this.peers!) { if (this.clock - (this.spoke.get(id) ?? -LOST) >= LOST) continue; const e = Math.hypot(x - p.x, z - p.z); if (e < d || (e === d && id < this.me)) return false; } return true; }
  /** Who is still there, who goes over to this player, and who of the others is seen. */
  private share(dt: number, first: boolean) {
    if ((this.sort -= dt) > 0 && !first) return;
    this.sort = 0.2; const { heard, clock, bodies, peers } = this, here = new Map<number, Body>(), wanted: { d: number; p: Heard }[] = []; for (const b of bodies) if (!b.gone) here.set(b.own, b);
    for (const [own, p] of heard) {
      const b = here.get(own), its = peers!.get(p.who), old = clock - p.t, silent = !its || clock - (this.spoke.get(p.who) ?? 0) > LOST, astray = silent || Math.hypot(its.x - p.x, its.z - p.z) > ASTRAY, d = Math.hypot(p.x - this.x, p.z - this.z);
      if (b && astray && d < CLOSER && (old > LOST || !silent) && this.nearest(p.x, p.z)) { this.own(b); continue; }
      if (old > LOST + (astray ? WAITS : 0)) { if (b) b.gone = true; heard.delete(own); continue; }
      if (!b && old < LOST && d < FAR && this.routes.read('y', p.x, p.z) === this.routes.read('y', p.x, p.z)) wanted.push({ d, p });
    }
    wanted.sort((a, b) => a.d - b.d); this.short = Math.min(wanted.length, this.most);
    let n = first ? this.most : 6, spare = this.spare(), soon = 0; for (const b of bodies) if (b.gone && b.there) soon++;
    for (const { d, p } of wanted) {
      if (n-- <= 0) return;
      const b = spare > 0 ? this.vacant() : null; if (b) { spare--; this.short--; this.enter(b, p, first); continue; }
      if (soon-- > 0) continue;
      // there is no room for all of them: whoever is far away makes some
      let far: Body | null = null, most = d + RATHER;
      for (const o of bodies) if (!o.gone && o !== this.comer && (o.role === 'far' || o.role === 'go' || o.role === 'alone' || o.role === 'group' || o.role === 'photo' || o.role === 'queue')) { const e = Math.hypot(o.x - this.x, o.z - this.z); if (e > most) { most = e; far = o; } }
      if (!far) { this.short = 0; return; }
      far.gone = true;
    }
  }
  private enter(b: Body, p: Heard, whole: boolean) {
    this.free(b); b.gone = false; b.role = 'far'; b.there = whole ? 1 : 1e-3; b.own = p.own; b.avatar = p.avatar < this.kinds ? p.avatar : p.avatar % this.kinds; b.guest = -1; b.x = p.x; b.z = p.z; b.y = this.routes.read('y', p.x, p.z); b.heading = b.aim = p.heading; b.speed = p.speed;
    b.clip = p.clip; b.at = p.at; b.mix = b.hit = b.stuck = b.slide = b.yield = 0; b.again = false; this.heed(b, p);
  }
  /** Goes where the other player says they are, and on for a moment when nothing is heard. */
  private follow(b: Body, dt: number) {
    if (b.left > 0) { b.px += Math.sin(b.face) * b.go * dt; b.pz += Math.cos(b.face) * b.go * dt; }
    const k = 1 - Math.exp(-dt * 6), dx = b.px - b.x, dz = b.pz - b.z; let way = Math.hypot(dx, dz);
    if (way > 6) { b.x = b.px; b.z = b.pz; b.there = 1e-3; way = 0; } else { b.x += dx * k; b.z += dz * k; way *= k; }
    b.heading = wrap(b.heading + wrap(b.face - b.heading) * k); b.aim = b.course = b.heading; b.speed = b.go; b.left -= dt;
    const y = this.routes.read('y', b.x, b.z); if (y === y) b.y = y;
    b.umbrella = b.has && !quiet(b.x, b.z); b.mix = Math.max(0, b.mix - dt / (b.play > 0 ? QUICK : MIX));
    b.at = this.on(b, b.clip, b.at, dt, way); if (b.mix) b.fromAt = this.on(b, b.from, b.fromAt, dt, way);
  }

  // --- somebody and the player, see fight/Encounters.ts. Nothing of this happens by itself.

  /** Who is on their way to the player or stands before them. */
  get coming(): Person | null { return this.comer?.role === 'come' && !this.comer.gone ? this.comer : null; }
  /** The nearest one in front of the player who has time for them. */
  beside(reach: number, heading: number, fits: (p: Person) => boolean): Person | null {
    const s = Math.sin(heading), c = Math.cos(heading); let best: Body | null = null, least = reach;
    for (const b of this.bodies) {
      const dx = b.x - this.x, dz = b.z - this.z, d = Math.hypot(dx, dz);
      if (d < least && !b.gone && b.there > 0.9 && b.hit <= 0 && (b.role === 'go' || b.role === 'alone' || b.role === 'group' || b.role === 'photo' || (b.role === 'far' && b.turns > 0)) && dx * s + dz * c > d * 0.3 && fits(b) && this.routes.sees(this.x, this.z, b.x, b.z)) { best = b; least = d; }
    }
    return best;
  }
  /** The nearest one on their own between two distances whom the camera sees; from 0 on it may look elsewhere. */
  pick(from: number, to: number, fits: (p: Person) => boolean): Person | null {
    if (this.stage) return null;
    let best: Body | null = null, least = to;
    for (const b of this.bodies) {
      const d = Math.hypot(b.x - this.x, b.z - this.z);
      if (d >= from && d < least && !b.gone && b.there === 1 && (b.role === 'alone' || (b.role === 'far' && b.turns > 0) || (b.role === 'go' && !b.mate && !this.led(b))) && fits(b) && (from ? this.seen(b.x, b.z) : this.routes.sees(this.x, this.z, b.x, b.z))) { best = b; least = d; }
    }
    return best;
  }
  /** Sends somebody to the player, one at a time, or has them stand and look at the player. */
  approach(p: Person, haste: 'stand' | 'walk' | 'run'): void {
    const b = p as Body; this.haste = haste;
    if (this.coming === p) return;
    this.own(b); this.release(); this.free(b); this.comer = b; b.role = 'come'; b.act = 'talk'; b.left = Infinity; b.stuck = 0; b.px = b.x; b.pz = b.z; b.face = b.heading;
  }
  /** They go their way. */
  release(): void { const b = this.comer; if (this.coming && b) { b.course = b.heading; this.leave(b); } this.comer = null; }
  /** They leave the street. */
  take(p: Person): void { const b = p as Body; this.own(b); if (this.comer === b) this.comer = null; b.gone = true; this.free(b); }

  // --- a fight in the street, see fight/Brawl.ts

  /** They fight with the player from now on: run to them and put up their fists. */
  rage(p: Person): void { const b = p as Body; this.own(b); if (this.comer === b) this.comer = null; this.free(b); b.role = 'brawl'; b.act = 'guard'; b.gap = NEXT_TO; b.word = 0; b.stuck = 0; b.has = b.umbrella = false; this.shout(b, FURIOUS); }
  raging(p: Person): boolean { const b = p as Body; return (b.role === 'brawl' || (b.role === 'down' && b.again)) && !b.gone; }
  /** Does something of a fight for so many seconds, from its beginning and at once. */
  play(p: Person, clip: BlowClip, seconds: number): void { const b = p as Body; this.own(b); b.from = b.clip; b.fromAt = b.at; b.mix = 1; b.clip = clip; b.at = 0; b.play = seconds; b.hit = 0; b.go = b.speed = 0; b.has = b.umbrella = false; }
  /** Is pushed, metres a second. */
  push(p: Person, x: number, z: number, seconds: number): void { const b = p as Body; this.own(b); b.sx = x; b.sz = z; b.slide = seconds; }
  /** How far from the player somebody who fights stands. */
  near(p: Person, metres: number): void { (p as Body).gap = metres; }
  /** Somebody who does not fight has been hit, and runs as soon as they can. */
  startle(p: Person, x: number, z: number): void { const b = p as Body; if (b.role !== 'brawl' && b.role !== 'panic') this.scare(b, x, z); }
  /** The same, and it is the player who drives. */
  runOver(p: Person, x: number, z: number): void { const { role } = p as Body; this.startle(p, x, z); if (role !== 'brawl' && role !== 'panic' && role !== 'down') this.onUpset?.('scared'); }
  /** Falls, lies on the ground for so many seconds and gets up: `again` to fight on, otherwise to go. */
  fell(p: Person, seconds: number, again: boolean): void {
    const b = p as Body; this.own(b); if (this.comer === b) this.comer = null;
    this.free(b); b.role = 'down'; b.left = seconds; b.again = again; b.tilt = 1; b.heading = b.aim = Math.atan2(this.x - b.x, this.z - b.z); this.play(p, 'fall', seconds);
    if (again) return;
    if (this.says?.who === b) this.says = null; this.shout(b, BEATEN);
  }
  /** They have had enough of it. */
  calmDown(p: Person): void { const b = p as Body; b.again = false; if (b.role !== 'brawl') return; b.course = b.heading; this.leave(b); }
  /** Whoever is within `r` metres and has nothing to do with it runs away. */
  panic(x: number, z: number, r: number): void { for (const b of this.bodies) if (!b.gone && b.role !== 'brawl' && b.role !== 'down' && b.role !== 'panic' && Math.hypot(b.x - x, b.z - z) < r && this.routes.sees(x, z, b.x, b.z)) this.scare(b, x, z); }
  private scare(b: Body, x: number, z: number) { this.own(b); if (this.comer === b) this.comer = null; this.free(b); b.role = 'panic'; b.px = x; b.pz = z; b.left = this.rng.range(3, 6); b.stuck = 0; }
  private run(b: Body) { if (b.left < 0) { b.course = b.heading; this.leave(b); return; } this.choose(b, Math.atan2(b.x - b.px, b.z - b.pz), 'hard'); b.go = RUN; }
  private chase(b: Body, d: number) {
    const to = Math.atan2(this.x - b.x, this.z - b.z);
    if (d < b.gap) { b.go = 0; b.aim = to; b.stuck = 0; return; }
    if (d > 2) this.choose(b, to, 'hard'); else b.aim = to;
    b.go = Math.min(RUN, 0.5 + (d - b.gap) * 3); if (b.stuck > 4) this.calmDown(b);
  }
  private shout(b: Body, list: readonly string[]) { if (!quiet(b.x, b.z)) this.says = { who: b, text: tr(list[Math.floor(b.own * 7919) % list.length]), left: 2.4 }; }
  /** Somebody on their own whom the camera does not see becomes a guest, and stays one for as long as they are there. */
  host(guest: number): Person | null {
    for (const b of this.bodies) if (!b.gone && b.guest < 0 && b.role === 'go' && !b.mate && !this.led(b) && !quiet(b.x, b.z, 20)) { const d = Math.hypot(b.x - this.x, b.z - this.z); if (d > 14 && d < 75 && !this.seen(b.x, b.z)) { b.guest = guest; b.has = b.umbrella = false; return b; } }
    return null;
  }

  // --- who is there

  private vacant(): Body | null { for (const b of this.bodies) if (b.gone && !b.there) return b; return null; }
  private forget(b: Body) { b.gone = true; b.there = 0; this.free(b); if (this.says?.who === b) this.says = null; }
  /** Nobody waits for them or listens to them any more. */
  private free(b: Body) {
    for (const o of this.bodies) { if (o.mate === b) o.mate = null; if (o.lead === b && o !== b) o.lead = null; }
    b.mate = b.lead = null; b.stall = -1; b.yield = b.show = 0;
  }
  /** Whether the camera looks at a place: not behind it, and no house between. */
  private seen(x: number, z: number): boolean {
    const { eye } = this, ax = this.x - eye.x, az = this.z - eye.z, a = Math.hypot(ax, az), dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz);
    // through the own eyes nobody knows where they look
    if (a < 0.6) return d < 70 && this.routes.sees(eye.x, eye.z, x, z);
    return (dx * ax + dz * az) / (a * d) > 0.45 && this.routes.sees(eye.x, eye.z, x, z);
  }
  private crowded(x: number, z: number, r: number): boolean { for (const o of this.bodies) if (!o.gone && Math.hypot(o.x - x, o.z - z) < r) return true; return false; }

  /** How many of those who would be at a place are there, from 0 to 1: few where a district has gone to sleep. */
  lively: ((x: number, z: number) => number) | null = null;
  /** Those who are too many for that go, when a district is shown as it was before. */
  thin(): void { for (const b of this.bodies) if (!b.gone && b.own > this.life(b.x, b.z)) { b.gone = true; this.free(b); } }
  private life(x: number, z: number): number { const n = this.lively?.(x, z) ?? 1; return n < 1 ? 0.03 + 0.97 * n : 1; }

  /** Tries to find a place for somebody. */
  private place(b: Body, first: boolean): void {
    const { rng, routes } = this, anywhere = this.fresh > 0, ahead = first && rng.chance(0.4);
    // the first picture shows many of them, most of the others are where one gets to see them soon
    const a = ahead ? Math.atan2(this.x - this.eye.x, this.z - this.eye.z) + rng.range(-0.8, 0.8) : rng.range(0, Math.PI * 2), d = ahead ? rng.range(5, 32) : anywhere ? rng.range(first ? 5 : 14, 70) : rng.range(NEAR, FAR), x = this.x + Math.sin(a) * d, z = this.z + Math.cos(a) * d;
    if (!(routes.read('room', x, z) > 0.7) || this.onStage(x, z, 1) || !routes.street(x, z) || this.crowded(x, z, 2.4) || (anywhere ? !routes.sees(this.x, this.z, x, z) && rng.chance(0.8) : this.seen(x, z))) return;
    const life = this.life(x, z); if (life < 1 && (this.bodies.filter((o) => !o.gone && Math.hypot(o.x - x, o.z - z) < 60).length > life * 40 || !rng.chance(Math.sqrt(life)))) return;
    const still = quiet(x, z, 1);
    if (still && this.hushed >= FEW - 1) return;
    const chance = rng.next(), there = first ? 1 : 0;
    if (!still) {
      for (let i = 0; i < STALLS.length; i++) { const s = STALLS[i]; if (Math.hypot(s.x - x, s.z - z) < 12) { this.queue(i, there); return; } }
      if (chance < 0.3 && this.sight(x, z)) { this.appear(b, x, z, there); b.has = b.umbrella = false; this.shoot(b); this.stand(b); return; }
      if (chance < 0.5) { this.circle(x, z, there); return; }
      if (chance < 0.6) { this.appear(b, x, z, there); this.settle(b, 'alone', rng.range(0, 6.28)); b.turns = 2 + rng.int(4); b.act = rng.pick(ALONE); b.left = rng.range(3, 14); this.stand(b); return; }
    }
    this.appear(b, x, z, there); if (still) b.has = b.umbrella = false;
    // whoever comes from far away comes nearer
    b.course = b.heading = b.aim = this.along(b, Math.atan2(this.x - x, this.z - z) + rng.range(-1, 1)); this.leave(b); b.speed = b.pace; b.clip = b.gait; b.at = rng.range(0, 1);
    if (rng.chance(0.27)) { const o = this.vacant(), s = rng.chance(0.5) ? 1 : -1, ox = x + Math.cos(b.heading) * 0.75 * s, oz = z - Math.sin(b.heading) * 0.75 * s; if (o && routes.read('room', ox, oz) > BODY) { this.appear(o, ox, oz, there); o.has = o.umbrella = o.has && !b.has; o.heading = o.aim = o.course = b.heading; this.leave(o); o.mate = b; o.beside = s; o.gait = b.gait; o.speed = b.speed; o.clip = o.gait; o.at = b.at; } }
  }
  /** Somebody new, at a place. */
  private appear(b: Body, x: number, z: number, there: number) {
    const { rng } = this;
    this.free(b); b.gone = false; b.there = there || 1e-3; b.x = b.px = x; b.z = b.pz = z; b.y = this.routes.read('y', x, z); b.speed = b.go = b.hit = b.stuck = b.mix = b.tilt = b.play = b.slide = b.met = 0; b.again = false; b.guest = b.guise = -1; b.turn = 0; b.own = Math.floor(rng.next() * OWNS) / OWNS; if (quiet(x, z)) this.hushed++;
    // whoever is met least often so far, so that nobody meets the same face twice at a corner
    let least = Infinity;
    for (let i = 0; i < this.kinds; i++) { let n = rng.next() * 0.9; for (const o of this.bodies) if (o !== b && !o.gone && o.avatar === i) n++; n = (n + 0.2) / CAST[i].share; if (n < least) { least = n; b.avatar = b.looks = i; } }
    b.has = b.umbrella = rng.chance(0.42); b.gait = rng.pick(['walk', 'walk', 'stroll', 'hurry'] as const); const m = this.move(b, b.gait); b.pace = (m.metres / m.seconds) * rng.range(0.95, 1.18);
  }
  private move(b: Body, c: Clip) { return MOVES[CAST[b.avatar].sex][c]; }
  /** On their way from here on. */
  private leave(b: Body) { b.role = 'go'; b.lead = null; b.stall = -1; b.left = this.rng.range(25, 90); b.keep = Math.max(0.8, this.routes.read('kerb', b.x, b.z)); b.stuck = 0; }
  /** Has a place of their own here. */
  private settle(b: Body, role: Body['role'], face: number) { b.role = role; b.px = b.x; b.pz = b.z; b.face = face; b.stuck = 0; }
  /** Is already in the middle of it when seen for the first time. */
  private stand(b: Body) { b.heading = b.aim = b.face; b.clip = b.act; b.at = this.rng.range(0, this.move(b, b.act).seconds); }

  /** What there is to take a picture of from here. */
  private sight(x: number, z: number) {
    for (const w of VIEWS) { const q = Math.hypot(x - w.x, z - w.z); if (q > w.near && q < w.far && Math.abs((x - w.x) * Math.sin(w.turn) + (z - w.z) * Math.cos(w.turn)) > q * 0.55 && this.routes.read('room', x, z) > 1) return w; }
    return null;
  }
  private shoot(b: Body) { const { rng } = this, v = this.sight(b.x, b.z)!; this.settle(b, 'photo', Math.atan2(v.x - b.x, v.z - b.z)); b.turns = 3 + rng.int(6); b.act = rng.chance(0.6) ? 'photo' : 'look'; b.left = this.move(b, b.act).seconds * rng.next(); }

  /** Whether `n` have room in a circle; `r` metres from its middle. */
  private room(x: number, z: number, n: number, r: number, turn: number): boolean { for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2; if (!(this.routes.read('room', x + Math.sin(a) * r, z + Math.cos(a) * r) > BODY)) return false; } return true; }
  /** One in this circle: number `i` of `n`. */
  private join(b: Body, lead: Body, x: number, z: number, i: number, n: number, r: number, turn: number) {
    const a = turn + (i / n) * Math.PI * 2 + this.rng.range(-0.12, 0.12);
    b.role = 'group'; b.lead = lead; b.px = x + Math.sin(a) * r; b.pz = z + Math.cos(a) * r; b.face = wrap(a + Math.PI); b.stuck = 0; b.act = 'listen';
  }
  /** Some who stand together and talk, and now and then some who dance. */
  private circle(x: number, z: number, there: number) {
    const { rng } = this, party = rng.chance(0.14) && !quiet(x, z, 60), n = party ? 3 + rng.int(2) : 2 + rng.int(3), r = party ? 1.15 : WIDTH[n], turn = rng.range(0, 6.28); let lead: Body | null = null;
    if (!this.room(x, z, n, r, turn)) return;
    for (let i = 0; i < n; i++) {
      const b = this.vacant(); if (!b) break;
      this.appear(b, x, z, there); b.has = b.umbrella = b.has && i % 2 === 0 && !party; lead ??= b;
      this.join(b, lead, x, z, i, n, r, turn); b.x = b.px; b.z = b.pz; if (party) b.act = 'dance'; this.stand(b);
    }
    if (lead) { lead.left = rng.range(40, 140); lead.word = rng.range(0, 4); lead.turns = party ? 1 : 0; }
  }
  /** Somebody on their way meets one or two who are near, and they stop for a talk. */
  private meet(b: Body): boolean {
    const { by, bodies, rng } = this; let n = 0;
    for (const o of bodies) if (n < 3 && o !== b && !o.gone && (o.role === 'go' || o.role === 'alone') && !o.mate && Math.hypot(o.x - b.x, o.z - b.z) < 9 && !this.led(o)) by[n++] = o;
    if (!n) return false;
    const r = WIDTH[n + 1], turn = Math.atan2(b.x - by[0].x, b.z - by[0].z), x = b.x - Math.sin(turn) * r, z = b.z - Math.cos(turn) * r;
    if (!this.room(x, z, n + 1, r, turn)) return false;
    this.join(b, b, x, z, 0, n + 1, r, turn); for (let i = 0; i < n; i++) this.join(by[i], b, x, z, i + 1, n + 1, r, turn);
    b.left = rng.range(30, 90); b.word = 3; b.turns = 0; return true;
  }
  /** Whether somebody walks beside them. */
  private led(b: Body): boolean { for (const o of this.bodies) if (o.mate === b) return true; return false; }
  /** Two or three before a stall, and one beside it who eats. */
  private queue(i: number, there: number) {
    for (const o of this.bodies) if (!o.gone && (o.stall === i || (o.role === 'far' && Math.hypot(o.x - STALLS[i].x, o.z - STALLS[i].z) < 4))) return;
    const { rng } = this, n = 3 + rng.int(2);
    for (let k = 0; k < n; k++) {
      const b = this.vacant(); if (!b) return;
      const rank = k === n - 1 ? -1 : k; this.spot(b, i, rank);
      if (!(this.routes.read('hard', b.px, b.pz) > BODY)) continue;
      const { px, pz } = b; this.appear(b, px, pz, there); b.stall = i; b.rank = rank; this.settle(b, 'queue', this.spot(b, i, rank)); b.act = rank < 0 ? 'drink' : 'wait'; b.left = rng.range(20, 50); this.stand(b);
    }
  }
  /** Where the one with this place in a queue stands, and where they look. The counter and the table are solid (STALL_PLAN): the middle of a body stays more than BODY away from both. */
  private spot(b: Body, i: number, rank: number): number {
    const { x, z, turn } = STALLS[i], s = Math.sin(turn), c = Math.cos(turn), out = rank < 0 ? 2.54 : 1.95 + rank * 0.9, side = rank < 0 ? 1.56 : (rank % 2) * 0.16;
    b.px = x + s * out + c * side; b.pz = z + c * out - s * side;
    // whoever eats stands at the table and watches the street
    return rank < 0 ? turn + 0.9 : wrap(turn + Math.PI);
  }

  // --- what they do

  private live(b: Body, dt: number, think: boolean) {
    const { eye, routes } = this, dx = b.x - this.x, dz = b.z - this.z, d = Math.hypot(dx, dz), low = eye.y - b.y < 6;
    if (d > LEAVE) { this.forget(b); return; }
    // whoever has not made it is not there any more
    const off = this.stage && this.since > OUT && this.onStage(b.x, b.z); if (off && b.role !== 'far') b.gone = true;
    // a building site has been put where they stand
    if (think && !b.gone && b.role !== 'brawl' && b.role !== 'down' && routes.read('wall', b.x, b.z) < -0.1) { b.gone = true; this.free(b); }
    // who would be cut open by the camera is not there for a moment
    const cut = low && Math.hypot(b.x - eye.x, b.z - eye.z) < 0.55, goal = b.gone || cut || off ? 0 : 1;
    // by the goal and not by `goal > b.there`: with that somebody who was wholly there lost a little in every second step, and dots of the street showed through them
    b.there = goal ? Math.min(1, b.there + dt * 2.2) : Math.max(0, b.there - dt * (cut ? 5 : 2.5));
    if (b.gone) { if (!b.there) this.free(b); return; }
    if (b.role === 'far' && !(!this.stage && low && d < 0.62)) { this.follow(b, dt); return; }
    this.own(b); b.left -= dt; b.word -= dt; b.yield -= dt; b.hit -= dt; b.met -= dt; if (b.show > 0) b.show -= b.clip === b.shows ? dt : dt / 4;
    if (!this.stage && low && d < 0.62 && b.hit <= 0 && b.role !== 'come' && b.role !== 'brawl' && b.role !== 'down') this.bump(b, dx, dz, d);
    b.play -= dt;
    if (b.role === 'down') {
      if (b.play <= 0 && b.clip !== 'rise') this.play(b, 'rise', this.move(b, 'rise').seconds);
      else if (b.play <= 0) { b.tilt = 0; if (b.again) { b.again = false; b.role = 'brawl'; b.act = 'guard'; } else { b.course = wrap(b.heading + Math.PI); this.leave(b); } }
    }
    else if (think) {
      this.look(b);
      if (this.judges(b, d, low)) b.go = 0; else if (b.role === 'cross') this.cross(b); else if (b.role === 'flee') this.flee(b); else if (b.role === 'panic') this.run(b); else if (b.role === 'brawl') this.chase(b, d); else if (b.role === 'go') this.walk(b); else this.stay(b, d);
    }
    if (b.play > 0) b.go = b.speed = 0;
    if (b.role !== 'go' && b.role !== 'flee' && b.role !== 'brawl' && b.role !== 'panic' && b.role !== 'down' && b.role !== 'cross' && b.show <= 0 && b.go === 0 && b.speed < 0.1) this.busy(b);
    let way = 0;
    if (b.hit > 0) way = this.step(b, b.hx, b.hz, 2.3 * dt * Math.min(1, b.hit * 4), 'hard');
    else {
      const off = wrap(b.aim - b.heading), slow = clamp(1.15 - Math.abs(off) * 0.8, 0.12, 1);
      b.heading = wrap(b.heading + clamp(off * 5, -TURN, TURN) * dt);
      b.speed += clamp(b.go * slow - b.speed, -BRAKE * dt, PUSH * dt);
      // nobody slides off before their feet move
      if (b.speed > START && !this.move(b, b.clip).metres) b.speed = START;
      if (b.speed > 1e-3) { way = this.step(b, Math.sin(b.heading), Math.cos(b.heading), b.speed * dt, b.role === 'go' || b.role === 'come' ? 'room' : b.role === 'cross' ? 'wall' : 'hard'); if (way < b.speed * dt * 0.4) b.stuck += dt; else b.stuck = Math.max(0, b.stuck - dt); }
    }
    if (b.slide > 0) { this.step(b, b.sx, b.sz, Math.min(dt, b.slide), 'hard'); b.slide -= dt; }
    const y = routes.read('y', b.x, b.z); if (y === y) b.y = y;
    b.umbrella = b.has && !quiet(b.x, b.z);
    this.dress(b, dt, way);
  }

  /** How much room there is for them. */
  private open(b: Body, f: Field, x: number, z: number): number {
    const from = (x: number, z: number) => Math.hypot(x - CITY_START.x, z - CITY_START.z);
    // whoever has been well inside has to get out again; those who pass by at its edge stay outside
    return from(x, z) < AROUND && (b.role === 'come' || from(b.x, b.z) < AROUND - 0.2) ? AROUND : this.routes.read(f, x, z);
  }

  /** One step in a direction, along whatever is in the way; gives back how far it went. */
  private step(b: Body, s: number, c: number, way: number, f: Field): number {
    const x = b.x + s * way, z = b.z + c * way, now = this.open(b, f, b.x, b.z), free = now < BODY ? now + 1e-6 : BODY;
    if (this.shut(b, x, z)) return 0;
    if (this.open(b, f, x, z) >= free) { b.x = x; b.z = z; return way; }
    if (Math.abs(s) > 0.1 && this.open(b, f, x, b.z) >= free) { b.x = x; return Math.abs(s) * way; }
    if (Math.abs(c) > 0.1 && this.open(b, f, b.x, z) >= free) { b.z = z; return Math.abs(c) * way; }
    return 0;
  }

  /** What is to be seen of it: the clip, and how far into it. */
  private dress(b: Body, dt: number, way: number) {
    const walks = this.move(b, b.clip).metres > 0, v = b.speed;
    const clip: Clip = b.play > 0 ? b.clip : b.hit > 0 ? 'hurry' : v > (walks ? 0.12 : START - 0.01) ? (v > (b.clip === 'run' ? 1.9 : 2.3) ? 'run' : b.role === 'go' ? b.gait : v > 1.45 ? 'hurry' : 'walk') : b.show > 0 && Math.abs(wrap(b.aim - b.heading)) < 0.5 ? b.shows : b.role === 'go' || b.role === 'cross' || b.role === 'flee' || b.role === 'panic' || b.go > 0 || Math.abs(wrap(b.aim - b.heading)) > 0.5 ? 'idle' : b.act;
    if (clip !== b.clip && b.mix <= 0) {
      const old = this.move(b, b.clip), next = this.move(b, clip);
      b.from = b.clip; b.fromAt = b.at; b.mix = 1; b.clip = clip;
      // from one way of walking to the next the same foot stays in front
      b.at = old.metres && next.metres ? (b.at / old.seconds) * next.seconds : next.metres ? 0 : clip === 'photo' || clip === 'laugh' || clip === b.shows ? 0 : b.own * next.seconds;
    }
    b.mix = Math.max(0, b.mix - dt / (b.play > 0 ? QUICK : MIX));
    b.at = this.on(b, b.clip, b.at, dt, way); if (b.mix) b.fromAt = this.on(b, b.from, b.fromAt, dt, way);
  }
  private on(b: Body, c: Clip, at: number, dt: number, way: number): number { const { seconds, metres } = this.move(b, c); if (c in BLOWS && c !== 'guard') return Math.min(at + dt, seconds * 0.999); return (at + (metres ? (way / metres) * seconds : dt)) % seconds; }

  /** Who is near enough to be in the way. */
  private look(b: Body) { this.n = 0; for (const o of this.bodies) if (o !== b && !o.gone && Math.abs(o.x - b.x) < 5 && Math.abs(o.z - b.z) < 5 && o !== b.mate && o.mate !== b) this.by[this.n++] = o; }
  private onStage(x: number, z: number, more = 0): boolean {
    const s = this.stage; if (!s) return false;
    const dx = x - s.x, dz = z - s.z, r = s.r + more;
    if (dx * dx + dz * dz < r * r) return true;
    if (!s.cheer) return false;
    // and nobody between the camera and the two: a strip that gets narrower towards the camera
    const deep = -(dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)), side = Math.abs(dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw));
    return deep > 0 && deep < 22 && side < r * (1 - deep / 30);
  }
  /** Where they would not go although there is room. */
  private shut(b: Body, x: number, z: number): boolean {
    if (this.stage && b.role !== 'flee') { const more = this.stage.cheer && b.role !== 'watch' ? ROWS : 0.2; if (this.onStage(x, z, more) && !this.onStage(b.x, b.z, more)) return true; }
    return quiet(x, z) && (b.has || this.hushed >= FEW) && !quiet(b.x, b.z);
  }

  /** Chooses the way that leads best to where they want to go. Gives back how many metres of it are free. */
  private choose(b: Body, goal: number, f: Field): number {
    const { by, n, eye } = this, base = b.heading + clamp(wrap(goal - b.heading), -1.6, 1.6), pace = Math.max(0.7, b.speed), low = eye.y - b.y < 4; let best = Infinity, free = 0;
    for (const off of FAN) {
      const a = base + off, s = Math.sin(a), c = Math.cos(a); let cost = Math.abs(wrap(a - goal)) * 0.8 + Math.abs(wrap(a - b.aim)) * 0.12, reach = 4;
      for (const d of AHEAD) {
        const x = b.x + s * d, z = b.z + c * d, r = this.open(b, f, x, z), t = d / pace, near = 1 / (0.5 + d);
        if (!(r >= BODY) || this.shut(b, x, z)) { cost += 5.5 - d; reach = d; break; }
        if (r < 1.1) cost += (1.1 - r) * near * 0.8;
        for (let i = 0; i < n; i++) { const o = by[i], q = Math.hypot(o.x + Math.sin(o.heading) * o.speed * t - x, o.z + Math.cos(o.heading) * o.speed * t - z); if (q < 0.85) cost += (0.85 - q) * near * 6; }
        if (low) {
          const q = Math.hypot(this.x + this.vx * t - x, this.z + this.vz * t - z), e = Math.hypot(eye.x + this.vx * t - x, eye.z + this.vz * t - z);
          if (q < 1.3) cost += (1.3 - q) * near * 8; if (e < 1) cost += (1 - e) * near * 5;
        }
      }
      if (cost < best) { best = cost; b.aim = wrap(a); free = reach; }
    }
    return free;
  }

  /** The direction along the pavement, whichever of the two is nearer to where they are going. */
  private along(b: Body, course: number): number {
    const { routes } = this, { x, z } = b, gx = routes.read('kerb', x + 1, z) - routes.read('kerb', x - 1, z), gz = routes.read('kerb', x, z + 1) - routes.read('kerb', x, z - 1), l = Math.hypot(gx, gz), d = routes.read('kerb', x, z);
    if (!(l > 0.6 && d < 14)) return course;
    const same = -gz * Math.sin(course) + gx * Math.cos(course) < 0 ? -1 : 1, off = clamp((b.keep - d) * 0.35, -0.6, 0.6);
    return Math.atan2((-gz * same + gx * off) / l, (gx * same + gz * off) / l);
  }

  // --- what they think of the player, see guide/poll.ts

  /** Whether somebody stands there and shows it. Whoever does not want to meet the player goes out of their way. */
  private judges(b: Body, d: number, low: boolean): boolean {
    const { rng, regard } = this, free = b.role === 'go' || b.role === 'alone' || b.role === 'group' || b.role === 'photo';
    if (b.show > 0) { if (!free || this.stage || b.hit > 0 || d > NOTICE * 2) b.show = 0; else { b.aim = Math.atan2(this.x - b.x, this.z - b.z); b.stuck = 0; return true; } }
    if (!regard || b.met > 0 || !free || !low || this.stage || d < 1.2 || d > NOTICE || b.hit > 0 || b.there < 1) return false;
    if (this.showing() >= SOME || quiet(b.x, b.z, 4) || quiet(this.x, this.z) || !this.routes.sees(b.x, b.z, this.x, this.z)) { b.met = rng.range(1, 3); return false; }
    b.met = rng.range(...AGAIN); if (!rng.chance(0.35 + 0.6 * Math.abs(regard))) return false;
    if (regard < 0 && b.role === 'go' && !b.mate && !this.led(b) && rng.chance(0.6)) { if (!this.over(b)) { b.course = Math.atan2(b.x - this.x, b.z - this.z); b.gait = 'hurry'; const m = this.move(b, 'hurry'); b.pace = m.metres / m.seconds; } this.remark(b, DISLIKED); return false; }
    this.react(b, regard > 0); return true;
  }
  private showing(): number { let n = 0; for (const b of this.bodies) if (b.show > 0 && !b.gone) n++; return n; }
  private react(b: Body, likes: boolean) {
    const { rng } = this, much = Math.abs(this.regard) > 0.7;
    b.shows = likes ? (much ? rng.pick(b.has ? (['wave', 'cheer'] as const) : (['wave', 'cheer', 'clap', 'photo', 'wave'] as const)) : 'wave') : much && !b.has ? rng.pick(['scold', 'deny'] as const) : 'deny';
    // whole movements, as many as it takes to be seen
    const { seconds } = this.move(b, b.shows); b.show = Math.min(7, seconds * Math.ceil(4 / seconds)); b.met = rng.range(...AGAIN); this.onShow?.(b, likes); this.remark(b, likes ? LIKED : DISLIKED);
  }
  private remark(b: Body, list: readonly string[]) { if ((!this.says || this.says.left < 1) && this.rng.chance(0.7)) this.says = { who: b, text: tr(this.rng.pick(list)), left: 3.4 }; }
  /** The player waves: whoever sees it answers, unless they have had enough. */
  greet(): void {
    if (this.stage || quiet(this.x, this.z)) return; let n = 0;
    for (const b of this.bodies) if (n <= SOME && !b.gone && b.show <= 0 && b.hit <= 0 && (b.role === 'go' || b.role === 'alone' || b.role === 'group' || b.role === 'photo') && Math.hypot(b.x - this.x, b.z - this.z) < NOTICE && !quiet(b.x, b.z, 4) && this.routes.sees(b.x, b.z, this.x, this.z) && this.rng.chance(0.75)) { n++; this.react(b, this.regard >= 0); }
  }
  /** Straight to the other side, if there is one and nothing comes. */
  private over(b: Body): boolean {
    const { routes } = this, { x, z } = b, k = routes.read('kerb', x, z), gx = routes.read('kerb', x - 1, z) - routes.read('kerb', x + 1, z), gz = routes.read('kerb', x, z - 1) - routes.read('kerb', x, z + 1), l = Math.hypot(gx, gz); if (!this.road || !(k < 8 && l > 0.6)) return false;
    for (let d = 0.5, on = false; d < WIDEST; d += 0.5) {
      const tx = x + (gx / l) * d, tz = z + (gz / l) * d, street = routes.read('kerb', tx, tz) < 0.3; on ||= street;
      if (!(routes.read(street ? 'wall' : 'hard', tx, tz) > BODY + 0.1 || (on && !street && routes.read('wall', tx, tz) > BODY + 0.1)) || quiet(tx, tz, 2)) return false;
      if (on && routes.read('room', tx, tz) > 0.9) { if (!this.road((x + tx) / 2, (z + tz) / 2, d / ACROSS + 1)) return false; b.role = 'cross'; b.px = tx; b.pz = tz; b.left = d / ACROSS + 5; b.stuck = 0; return true; }
    }
    return false;
  }
  private cross(b: Body) {
    const dx = b.px - b.x, dz = b.pz - b.z, far = Math.hypot(dx, dz);
    if (far < 0.5 || (far < 2 && this.routes.read('room', b.x, b.z) > BODY + 0.1)) { b.course = Math.atan2(b.x - this.x, b.z - this.z); this.leave(b); return; }
    // nobody stays on the road: whoever does not get on is not there any more
    if (b.left < 0 || b.stuck > 1.5) { b.gone = true; this.free(b); return; }
    this.choose(b, Math.atan2(dx, dz), 'wall'); b.go = ACROSS;
  }

  private walk(b: Body) {
    const { rng, routes } = this, { mate } = b;
    if (mate) {
      // beside the other one, or behind where it gets narrow
      const s = Math.sin(mate.heading), c = Math.cos(mate.heading), wide = routes.read('room', mate.x + c * 0.8 * b.beside + s, mate.z - s * 0.8 * b.beside + c) > BODY, u = wide ? 0.78 * b.beside : 0, v = wide ? 0 : -0.9;
      const tx = mate.x + c * u + s * v - b.x, tz = mate.z - s * u + c * v - b.z, late = tx * s + tz * c;
      this.choose(b, Math.atan2(tx + s * 1.6, tz + c * 1.6), 'room'); b.go = clamp(mate.speed + late * 1.4, 0, mate.speed + 0.7); b.course = mate.course;
      if (Math.hypot(tx, tz) > 6 || mate.role !== 'go') { b.mate = null; b.keep = routes.read('kerb', b.x, b.z); }
      return;
    }
    b.course = wrap(b.course + wrap(this.along(b, b.course) - b.course) * 0.35 + (routes.read('kerb', b.x, b.z) >= 14 ? rng.range(-0.04, 0.04) : 0));
    const free = this.choose(b, b.course, 'room');
    b.go = b.pace * clamp(free / 1.6, 0.25, 1);
    if (free < 1.3 || b.stuck > 0.3) b.stuck += 0.05;
    // the end of the way: back, or in a square somewhere else
    if (b.stuck > 0.7) { b.course = wrap(b.course + (routes.read('kerb', b.x, b.z) < 14 ? Math.PI : rng.range(1.2, 5))); b.stuck = 0; b.keep = Math.max(0.8, routes.read('kerb', b.x, b.z)); }
    if (b.left < 0) {
      b.left = rng.range(20, 70);
      if (quiet(b.x, b.z, 3) || this.stage || this.led(b)) return;
      if (!b.has && this.sight(b.x, b.z)) this.shoot(b);
      else if (routes.read('room', b.x, b.z) > 1 && !(rng.chance(0.6) && this.meet(b))) { this.settle(b, 'alone', wrap(b.heading + rng.range(-0.8, 0.8))); b.turns = 1 + rng.int(3); b.act = this.pastime(b); b.left = rng.range(4, 12); }
    }
  }

  /** Goes to their place, stays there, and makes room for a player who comes straight at them. */
  private stay(b: Body, d: number) {
    const { vx, vz } = this, v = Math.hypot(vx, vz), comes = b.role === 'come';
    if (comes) {
      if (quiet(b.x, b.z)) { this.release(); return; }
      const dx = this.x - b.x, dz = this.z - b.z, k = this.haste === 'stand' ? 0 : Math.max(0, 1 - (this.haste === 'run' ? CATCH : STOP) / Math.max(d, 0.01));
      b.px = b.x + dx * k; b.pz = b.z + dz * k; b.face = Math.atan2(dx, dz);
    }
    if (!comes && b.yield <= 0 && !this.stage && v > 0.8 && d < 3.6) {
      const dx = b.x - this.x, dz = b.z - this.z, ahead = (dx * vx + dz * vz) / v, side = (dx * vz - dz * vx) / v;
      if (ahead > 0 && Math.abs(side) < 0.75) {
        const s = side < 0 ? -1 : 1, x = (vz / v) * s * 0.95, z = (-vx / v) * s * 0.95, k = this.routes.read('hard', b.px + x, b.pz + z) > BODY ? 1 : this.routes.read('hard', b.px - x, b.pz - z) > BODY ? -1 : 0;
        if (k) { b.yx = x * k; b.yz = z * k; b.yield = 2.2; }
      }
    }
    const on = b.yield > 0 ? 1 : 0, tx = b.px + b.yx * on - b.x, tz = b.pz + b.yz * on - b.z, way = Math.hypot(tx, tz);
    if (way < (b.go > 0 ? 0.08 : 0.4)) { b.go = 0; b.aim = b.face; b.stuck = 0; return; }
    const goal = Math.atan2(tx, tz);
    if (way > 1.2) this.choose(b, goal, comes ? 'room' : 'hard'); else b.aim = goal;
    b.go = Math.min(comes ? (this.haste === 'run' ? RUN : 2.2) : b.role === 'watch' ? (way > 3 ? RUN : 2.2) : 1.3, 0.25 + way * 2.2);
    // whoever does not get there looks from where they are
    if (b.stuck > 0.8) { b.stuck = 0; b.px = b.x; b.pz = b.z; b.yield = 0; if (comes) this.release(); else if (b.role === 'watch') { b.course = b.heading; this.leave(b); } }
  }

  /** What they do at their place, one thing after the other. */
  private busy(b: Body) {
    const { rng } = this;
    if (b.role === 'group') {
      const lead = b.lead;
      if (!lead || (lead === b && b.left < 0)) { for (const o of this.bodies) if (o.lead === lead && (lead || o === b)) { o.course = rng.range(-3, 3); this.leave(o); } return; }
      if (lead === b && b.word < 0) {
        let n = 0; for (const o of this.bodies) if (o.lead === b) n++;
        const next = rng.int(n), funny = rng.chance(0.3); let i = 0; b.word = funny ? rng.range(4, 7) : rng.range(4, 9);
        for (const o of this.bodies) if (o.lead === b) o.act = b.turns || this.dances(b) ? rng.pick(PARTY) : i++ === next ? 'talk' : funny && rng.chance(0.7) ? 'laugh' : 'listen';
      }
      return;
    }
    if (b.left > 0) return;
    const { seconds } = this.move(b, b.act);
    if (b.role === 'queue') { this.nextInLine(b); return; }
    if (b.role === 'watch') {
      if (!this.stage) { b.course = rng.range(-3, 3); this.leave(b); return; }
      b.act = quiet(b.x, b.z) ? 'look' : rng.pick(b.has ? (['cheer', 'look', 'cheer'] as const) : (['cheer', 'clap', 'cheer', 'photo', 'clap', 'look'] as const)); b.left = this.move(b, b.act).seconds * rng.range(0.6, 1.3); return;
    }
    if (b.turns-- <= 0) { b.course = wrap(b.heading + rng.range(-1, 1)); this.leave(b); return; }
    if (b.role === 'photo') { b.act = b.act === 'photo' ? 'look' : 'photo'; b.left = this.move(b, b.act).seconds * (b.act === 'photo' ? 1 : rng.range(0.7, 1.6)); return; }
    b.act = this.pastime(b); b.left = Math.max(5, seconds) * rng.range(0.7, 1.6);
  }
  /** A law says that everybody has to be merry: how much, from 0 to 1. Near the memorials nobody dances, whatever the law says. */
  get merry() { return this.joy; }
  set merry(k: number) {
    if (k === this.joy) return; this.joy = k; if (!k) return;
    for (const b of this.bodies) if (!b.gone && this.dances(b)) { if (b.role === 'go' && !b.mate && !this.led(b) && this.routes.read('room', b.x, b.z) > 1 && this.rng.chance(0.7)) { this.settle(b, 'alone', b.heading); b.turns = 2 + this.rng.int(6); } if (b.role === 'alone') { b.act = this.rng.pick(PARTY); b.left = this.rng.range(4, 16); } }
  }
  private joy = 0;
  private dances(b: Body): boolean { return this.joy > 0 && b.own <= this.joy && !b.has && !quiet(b.x, b.z); }
  private pastime(b: Body): Clip { return this.rng.pick(this.dances(b) ? PARTY : ALONE); }
  /** The first one has got something to eat and stands aside, everybody else moves up, and whoever has eaten goes. */
  private nextInLine(b: Body) {
    const { stall } = b; b.left = this.rng.range(20, 50);
    if (b.rank !== 0 || this.stage) return;
    for (const o of this.bodies) if (!o.gone && o.stall === stall) {
      if (o.rank < 0) { o.course = this.rng.range(-3, 3); this.leave(o); continue; }
      o.rank--; o.act = o.rank < 0 ? 'drink' : 'wait'; o.face = this.spot(o, stall, o.rank); o.left = this.rng.range(20, 50);
    }
    // somebody who passes by has become hungry
    let next: Body | null = null, least = 25, last = 0;
    for (const o of this.bodies) if (!o.gone && o.stall === stall) last = Math.max(last, o.rank + 1);
    for (const o of this.bodies) { const d = Math.hypot(o.x - STALLS[stall].x, o.z - STALLS[stall].z); if (!o.gone && o.role === 'go' && !o.mate && d < least && !this.bodies.some((p) => p.mate === o)) { least = d; next = o; } }
    if (next && last < 3) { next.role = 'queue'; next.stall = stall; next.rank = last; next.act = 'wait'; next.left = 40; next.stuck = 0; next.face = this.spot(next, stall, last); }
  }

  // --- a fight

  private flee(b: Body) {
    const s = this.stage;
    if (!s || !this.onStage(b.x, b.z, 0.5)) { b.course = b.heading; this.leave(b); if (s) { b.keep = this.routes.read('kerb', b.x, b.z); } return; }
    const dx = b.x - s.x, dz = b.z - s.z, sin = Math.sin(s.yaw), cos = Math.cos(s.yaw), deep = dx * sin + dz * cos, side = dx * cos - dz * sin, to = side < 0 ? -1 : 1;
    // straight out, and before the two to the side
    this.choose(b, s.cheer && deep < 0 ? Math.atan2(cos * to, -sin * to) : Math.atan2(dx, dz), 'hard'); b.go = RUN;
  }

  /** The stage has changed: whoever stands on it goes, and with `cheer` everybody comes to look. */
  private gather() {
    const s = (this.was = this.stage), { bodies, routes, rng, seats } = this; this.since = 0; this.says = null; routes.spare = Infinity; if (s) { this.release(); for (const b of bodies) this.calmDown(b); }
    if (!s) { for (const b of bodies) if (b.role === 'watch' || b.role === 'flee') { b.role = 'watch'; b.act = b.has ? 'look' : rng.pick(['clap', 'look', 'clap'] as const); b.left = rng.range(1.5, 6); } return; }
    for (const b of bodies) if (!b.gone && (b.role === 'watch' || this.onStage(b.x, b.z, 0.5))) { this.own(b); this.free(b); b.role = this.onStage(b.x, b.z, 0.5) ? 'flee' : 'go'; b.stuck = 0; b.left = rng.range(20, 70); }
    // whoever was with them goes their own way
    for (const b of bodies) if (b.role === 'group' && !b.lead) this.leave(b);
    seats.length = 0;
    if (!s.cheer) return;
    for (let row = 0; row < 3; row++) {
      const r = s.r + 0.45 + row * 1.02, n = Math.floor((r * 2.9) / APART);
      // from the middle of the picture outwards
      for (let i = 0; i <= n; i++) {
        const k = (i % 2 ? -1 : 1) * Math.ceil(i / 2) + (row % 2) * 0.5, a = s.yaw + (k * APART) / r + rng.range(-0.06, 0.06) / r, out = r + rng.range(-0.04, 0.04), x = s.x + Math.sin(a) * out, z = s.z + Math.cos(a) * out;
        if (Math.abs(a - s.yaw) < 1.5 && routes.read('hard', x, z) > BODY && routes.sees(s.x, s.z, x, z)) seats.push({ x, z, face: wrap(a + Math.PI), who: null });
      }
    }
    // first whoever is there in time, then enough others who come round the corner, then the rest of the street
    for (const q of seats) this.call(q, RUSH);
    let n = 0; for (const b of bodies) if (b.role === 'watch') n++;
    for (const most = Math.max(8, this.most * 0.45); n < most; n++) {
      let who = this.vacant(), far = 25;
      if (!who) for (const b of bodies) if (!b.gone && b.role !== 'watch' && b.role !== 'far') { const d = Math.hypot(b.x - s.x, b.z - s.z); if (d > far) { far = d; who = b; } }
      if (!who || !this.invite(who)) break;
    }
    for (const q of seats) this.call(q, COME);
    // whoever has found no place does not stay among those who have
    for (const b of bodies) if (!b.gone && b.role !== 'watch' && b.role !== 'flee' && b.role !== 'go' && b.role !== 'far' && this.onStage(b.x, b.z, ROWS)) { this.free(b); this.leave(b); }
    for (const b of bodies) if (b.role === 'group' && !b.lead) this.leave(b);
  }
  /** Gives a place to the one who is nearest to it, if they are not too far away. */
  private call(q: Seat, least: number) {
    if (q.who) return;
    let who: Body | null = null;
    // whoever stands on the other side of the stage would have to run across it
    for (const b of this.bodies) if (!b.gone && b.role !== 'watch' && b.role !== 'cross') { const d = Math.hypot(b.x - q.x, b.z - q.z); if (d < (b.role === 'flee' ? 6 : least)) { least = d; who = b; } }
    if (who) this.watch(who, q);
  }
  /** Somebody comes from behind to the best place that is still free. */
  private invite(b: Body): boolean {
    if (!this.stage?.cheer) return false;
    for (const q of this.seats) if (!q.who || q.who.gone || q.who.role !== 'watch') {
      const s = -Math.sin(q.face), c = -Math.cos(q.face); let away = 4;
      while (away > 0 && !(this.routes.read('hard', q.x + s * away, q.z + c * away) > BODY)) away--;
      this.appear(b, q.x + s * away, q.z + c * away, 0); b.heading = b.aim = q.face; this.watch(b, q); return true;
    }
    return false;
  }
  private watch(b: Body, q: Seat) { this.own(b); this.free(b); q.who = b; b.role = 'watch'; b.px = q.x; b.pz = q.z; b.face = q.face; b.stuck = 0; b.act = b.has || quiet(q.x, q.z) ? 'look' : 'cheer'; b.left = this.rng.range(0.4, 3); }

  // --- what they say

  private bump(b: Body, dx: number, dz: number, d: number) {
    const v = Math.hypot(this.vx, this.vz); if (v > 1) this.onUpset?.('bumped'); const side = dx * this.vz - dz * this.vx < 0 ? -1 : 1;
    // away from the player, and out of their way
    let x = d > 0.01 ? dx / d : 1, z = d > 0.01 ? dz / d : 0;
    if (v > 0.5) { x = x * 0.5 + (this.vz / v) * side; z = z * 0.5 - (this.vx / v) * side; const l = Math.hypot(x, z) || 1; x /= l; z /= l; }
    b.hit = STUMBLE; b.hx = x; b.hz = z; b.yield = 0; b.speed = 0;
    if ((!this.says || this.says.left < 2) && !quiet(b.x, b.z)) this.says = { who: b, text: tr(BUMPED[this.line++ % BUMPED.length]), left: 3.2 };
  }
  private talk(dt: number) {
    const { says, rng } = this;
    if (says) { says.left -= dt; if (says.left <= 0 || (says.who as Body).gone || Math.hypot(says.who.x - this.x, says.who.z - this.z) > 14) this.says = null; }
    this.silence -= dt;
    if (this.silence > 0 || this.says || this.stage || quiet(this.x, this.z)) return;
    let who: Body | null = null, least = 6;
    for (const b of this.bodies) { const d = Math.hypot(b.x - this.x, b.z - this.z); if (!b.gone && b.there === 1 && b.role === 'go' && d < least && this.eye.y - b.y < 6 && !quiet(b.x, b.z)) { least = d; who = b; } }
    if (!who) { this.silence = 0.5; return; }
    // five has no common divisor with their number, so every line comes once before one comes again
    this.line = (this.line + 5) % REMARKS.length; this.says = { who, text: tr(REMARKS[this.line]), left: 4.2 }; this.silence = rng.range(20, 40);
  }
}
