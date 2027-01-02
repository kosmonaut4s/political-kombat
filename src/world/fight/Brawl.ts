import type { Play } from '@/game/animation/Animator';
import type { SfxId } from '@/game/audio/sfx';
import type { EffortKind } from '@/game/audio/voice';
import { buildFighterDef } from '@/game/characters/derive';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { moveLength } from '@/game/combat/baseMoves';
import type { ComboRoute, FighterDef, HitDef, MoveDef, Token } from '@/game/combat/types';
import { Rng } from '@/utils/random';
import type { BlowClip } from '../people/blows';
import type { Crowd, Person } from '../people/crowd';
import type { Extra } from '../WorldSession';
import { BY_ANIM, blowPlay, downPlay, follow, GUARD, secondsOf, standing, steps } from './moves';
import { calm, fights, one, skillOf, trait, veiled } from './passerby';

/** What of the crowd a fight in the street needs. */
export type Mob = Pick<Crowd, 'people' | 'rage' | 'play' | 'push' | 'near' | 'fell' | 'startle' | 'panic' | 'calmDown' | 'raging'>;
export interface BrawlHost {
  /** something lies over the world, or the player cannot fight now */
  busy(): boolean;
  shows(p: Person): boolean;
  /** the moves and combos of the player, those of their style in every other fight */
  fighter(): FighterDef;
  sound(id: SfxId, gain?: number): void;
  /** somebody makes an effort, is hit or goes down; null: the player */
  cry?(p: Person | null, kind: EffortKind): void;
  /** somebody who has fought back lies on the ground; `tough`: one who had only looked harmless */
  won(tough: boolean): void;
  lost(): void;
  /** the player has hit somebody who had done nothing to them */
  struck?(): void;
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
/** The buttons of the fight; `auto` goes on with a combo by itself. */
export type Blow = 'lp' | 'hp' | 'lk' | 'hk' | 'auto';
interface Foe {
  own: number; hp: number; readonly most: number; readonly tough: boolean; readonly skill: number; readonly def: FighterDef;
  /** seconds until they strike again, cannot do anything, and hold up their guard */ cool: number; stun: number; block: number;
  /** what is left of their combo, the blow they are in, seconds into it, and whether it has met somebody */ queue: MoveDef[]; move: MoveDef | null; t: number; met: boolean;
}

/** The player: strength, how much of it is back after a defeat, how much comes back a second, and after how many seconds without a hit. */
export const LIFE = { most: 100, again: 60, heals: 9, after: 5 } as const;
/** Metres: from where one steps up to somebody, how near, how thick somebody is, who sees it and runs, who comes to help, and when it is over. */
const STEP_UP = 2.8, CLOSE = 0.95, BODY = 0.42, SEEN = 11, HELP = 6, LOST = 20;
/** Metres from the player: whoever's turn it is, and those who wait for theirs. */
const TURN = 1.05, WAITS = 2.3;
/** Seconds: somebody pauses between two combos, lies when they are beaten or only knocked down, and the player lies. */
const COOL = [0.7, 1.7] as const, FLOOR = 9, DOWN = 1.3, KNOCKED = 2.6;
/** How many fight against one at most, and what share of those near come to help. */
const MOST = 3, HELPS = 0.35, ABOVE = 1.6;
/** A fight has a thousand points of life, a passer-by some fifty: what a blow takes of them, of the player, of whoever holds up their guard, and what strong ones do more. */
const HURTS = 1 / 7, SUFFERS = 1 / 9, GUARDED = 0.15, STRONG = 1.5;
/** Blows that reach everybody in front. */
const WIDE: ReadonlySet<string> = new Set(['roundhouse', 'sweep', 'hook']);
const flinch = (h: HitDef): BlowClip => (h.level === 'low' ? 'hitLeg' : h.fx !== 'light' ? 'hitHeavy' : h.level === 'high' ? 'hitHigh' : 'hitMid');
/** Everybody fights in the same style whenever they are met, also in a fight they have been asked for (passerby.ts). */
const known = new Map<string, FighterDef>();
const styleOf = (own: number): FighterDef => { const id = one(CHARACTER_IDS, own, 12); let d = known.get(id); if (!d) known.set(id, (d = buildFighterDef(getCharacter(id)))); return d; };

/** A fight in the middle of the street with the moves and combos of every other fight: nobody is asked, nothing is loaded. Whoever is hit hits back or runs. */
export class Brawl implements Extra {
  hp: number = LIFE.most;
  /** who was hit last, for the bar */
  last: { hp: number; readonly most: number; readonly tough: boolean } | null = null;
  /** name of the combo that has just been landed, and seconds it is still to be read */
  combo: { name: string; left: number } | null = null;
  /** the player holds up their guard */
  guard = false;
  private readonly foes = new Map<Person, Foe>();
  private readonly rng: Rng;
  private move: MoveDef | null = null; private t = 0; private met = new Set<HitDef>(); private wants: { blow: Blow; low: boolean } | null = null;
  private chain = ''; private chained = 0; private route: ComboRoute | null = null; private plan: ComboRoute | null = null;
  private target: Person | null = null; private turn: Person | null = null;
  /** both stand still for a moment when a blow lands */
  private still = 0;
  private stun = 0; private flinches: { clip: string; t: number } | null = null; private held = 0;
  private since: number = LIFE.after; private floor = 0; private shown = 0;

  constructor(private readonly world: Place, private readonly crowd: Mob, private readonly host: BrawlHost, seed = 1) { this.rng = new Rng(seed); }

  /** Somebody still fights back. */
  get active(): boolean { return this.foes.size > 0 || this.floor > 0; }
  /** The bar is to be seen. */
  get visible(): boolean { return this.active || this.hp < LIFE.most || this.shown > 0; }
  private get guards(): boolean { return this.guard && !this.move && this.floor <= 0 && this.world.mover.grounded && !calm(this.world.mover.x, this.world.mover.z); }
  /** The player does not walk now. Whoever kicks in the air flies on. */
  get holds(): boolean { return this.floor > 0 || this.stun > 0 || this.guards || (!!this.move && this.move.kind !== 'air'); }
  /** What the body of the player does instead of walking, and with their fists up instead of standing. */
  act(still: boolean): Play | null {
    if (this.floor > 0) return downPlay(KNOCKED - this.floor, KNOCKED);
    if (this.move) return blowPlay(this.move, this.t);
    if (this.guards) return { clip: 'blockStand', frame: this.held * 60 };
    if (this.flinches && this.stun > 0) return { clip: this.flinches.clip, frame: this.flinches.t * 60 };
    return still && this.foes.size && this.world.mover.grounded ? GUARD : null;
  }

  /** A button; `low`: while going back, which is ducking in the fight. During a blow it is the next one. */
  strike(blow: Blow = 'auto', low = false): void {
    const { mover } = this.world;
    if (this.host.busy() || this.floor > 0) return;
    if (calm(mover.x, mover.z)) { this.host.hushed(); return; }
    if (this.move || this.stun > 0) { this.wants = { blow, low }; return; }
    this.begin(blow, low);
  }
  /** The next blow of a combo that begins like this one; a new one is another one than before. */
  private next(def: FighterDef): Token {
    const done = this.chain ? this.chain.split(',').length : 0, goes = (r: ComboRoute) => r.seq.length > done && (!done || `${r.seq.join()},`.startsWith(`${this.chain},`)), all = standing(def);
    if (!this.plan || !done || !goes(this.plan)) { const some = all.filter((r) => goes(r) && (done || r !== this.plan)); this.plan = some.length ? this.rng.pick(some) : null; }
    return this.plan?.seq[done] ?? 'LP';
  }
  private begin(blow: Blow, low: boolean) {
    const { mover, camera } = this.world, def = this.host.fighter();
    if (this.chained <= 0) this.chain = '';
    let token: Token;
    if (!mover.grounded) token = blow === 'lk' || blow === 'hk' ? 'jK' : 'jP';
    else if (blow === 'auto') token = this.next(def); else token = `${low ? 'd' : ''}${blow.toUpperCase()}` as Token;
    const { move, chain, route } = follow(def, this.chain, token as Parameters<typeof follow>[2]);
    this.move = move; this.chain = chain; this.route = route; this.t = 0; this.met.clear(); this.wants = null; this.guard = false;
    if (camera.perspective === 'first') mover.heading = camera.yaw;
    // the body turns to whoever is meant: those who fight with the player first, wherever they stand
    const angry = this.front(STEP_UP, -1).filter((p) => this.foes.has(p)), p = this.target = this.front(STEP_UP, 0.1)[0] ?? angry[0] ?? null;
    if (p) mover.heading = Math.atan2(p.x - mover.x, p.z - mover.z);
    this.host.sound('whoosh', move.kind === 'heavy' ? 0.8 : 0.5); this.host.cry?.(null, move.kind === 'heavy' ? 'heavy' : 'light');
    // whoever sees it coming puts up their guard
    const f = p && this.foes.get(p);
    if (p && f && !f.move && f.stun <= 0 && f.block <= 0 && this.rng.chance(f.tough ? 0.55 : 0.1 + f.skill * 0.55)) { f.block = (move.startup + move.active) / 60 + 0.2; this.crowd.play(p, 'blockStand', f.block); }
  }
  /** Who stands in front of the player, the nearest one first. */
  private front(reach: number, wide: number): Person[] {
    const { mover: m } = this.world, s = Math.sin(m.heading), c = Math.cos(m.heading), far = (p: Person) => Math.hypot(p.x - m.x, p.z - m.z);
    return this.crowd.people.filter((p) => { const d = far(p); return p.there > 0.6 && p.tilt < 0.2 && d < reach && Math.abs(p.y - m.y) < ABOVE && (p.x - m.x) * s + (p.z - m.z) * c >= d * wide && this.host.shows(p) && !calm(p.x, p.z); }).sort((a, b) => far(a) - far(b));
  }

  update(dt: number, x: number, z: number): void {
    const { host } = this;
    this.since += dt; this.shown -= dt; if (this.combo && (this.combo.left -= dt) <= 0) this.combo = null;
    if (this.since > LIFE.after && this.floor <= 0) this.hp = Math.min(LIFE.most, this.hp + LIFE.heals * dt);
    if (this.floor > 0 && (this.floor -= dt) <= 0) { this.floor = 0; this.hp = LIFE.again; }
    if (host.busy() || calm(x, z)) { this.stop(); return; }
    if ((this.still -= dt) > 0) return;
    this.chained -= dt; this.held = this.guards ? this.held + dt : 0;
    if (this.flinches) this.flinches.t += dt;
    if (this.stun > 0 && (this.stun -= dt) <= 0) { this.stun = 0; this.flinches = null; this.go(); }
    if (this.move) this.swing(dt, this.move);
    this.fight(dt, x, z);
  }
  /** What was asked for meanwhile. */
  private go() { const w = this.wants; this.wants = null; if (w && this.floor <= 0) this.begin(w.blow, w.low); }

  private swing(dt: number, m: MoveDef) {
    const { mover, ground } = this.world, p = this.target, before = this.t * 60; this.t += dt; const frame = this.t * 60;
    if (p && frame < m.startup && m.kind !== 'air') {
      const dx = p.x - mover.x, dz = p.z - mover.z, d = Math.hypot(dx, dz), way = Math.min(d - CLOSE, 7 * dt);
      if (way > 0) { const go = Math.min(way, ground.sweep(mover.x, mover.y + 1, mover.z, dx / d, 0, dz / d, way, 0.3)); mover.x += (dx / d) * go; mover.z += (dz / d) * go; }
    }
    // a slow device jumps over the few pictures in which a blow lands
    for (const h of m.hits) if (frame >= h.at && before < h.at + h.dur && !this.met.has(h) && this.land(m, h)) this.met.add(h);
    const over = frame >= moveLength(m) || (m.kind === 'air' && mover.grounded && this.t > 0.15);
    // in a combo the next blow comes out of the last one, as in the fight
    if (!over && !(this.wants && this.met.size && frame >= m.startup + m.active + 3)) return;
    this.move = null; this.chained = 0.35; this.go();
  }

  /** who was hit last: somebody who does not fight back is a new one at every blow, and still counts once */
  private victim = -1;
  private land(m: MoveDef, h: HitDef): boolean {
    const { world: { mover }, crowd, host } = this, all = this.front(h.box.x1 + BODY, 0.35), hit = WIDE.has(m.anim) ? all : all.slice(0, 1);
    if (!hit.length) return false;
    let any = false;
    for (const p of hit) {
      let f = this.foes.get(p);
      if (!f || f.own !== p.own) {
        f = this.enter(p, this.rng.range(0.3, 0.7)); if (this.victim !== p.own) host.struck?.(); this.victim = p.own;
        if (fights(p) && this.foes.size < MOST) { this.foes.set(p, f); crowd.rage(p); this.help(p); }
        crowd.panic(mover.x, mover.z, SEEN);
      }
      const back = this.foes.has(p), dx = p.x - mover.x, dz = p.z - mover.z, l = Math.hypot(dx, dz) || 1, away = (v: number, s: number) => crowd.push(p, (dx / l) * v, (dz / l) * v, s);
      this.last = f; this.shown = 3;
      // a guard that is held high does not help against a blow to the legs
      if (f.block > 0 && h.level !== 'low') { f.hp = Math.max(1, f.hp - h.dmg * HURTS * GUARDED); f.block = Math.max(f.block, h.blockstun / 60); away(1.4, 0.15); host.sound('block'); continue; }
      any = true; f.hp -= h.dmg * HURTS; f.block = 0;
      // whoever is strong does not lose a combo over a light blow
      const heavy = h.fx !== 'light' || !!h.launch; if (f.tough && f.move && !heavy && f.hp > 0) continue;
      f.move = null; f.queue = [];
      if (f.hp <= 0 || (!back && heavy)) { this.foes.delete(p); crowd.fell(p, FLOOR, false); away(2.4, 0.35); host.sound('fall'); host.cry?.(p, 'ko'); if (back) host.won(f.tough); }
      else if (h.launch || h.knockdown) { f.stun = 0.2; f.cool = this.rng.range(0.4, 0.9); if (back) crowd.fell(p, DOWN, true); else crowd.fell(p, FLOOR, false); away(2.4, 0.35); host.sound('fall'); host.cry?.(p, 'pain'); }
      else {
        const clip = flinch(h); f.stun = h.hitstun / 60; f.cool = Math.max(f.cool, f.stun + 0.12); if (!back) crowd.startle(p, mover.x, mover.z);
        crowd.play(p, clip, Math.max(f.stun, secondsOf(clip))); away(heavy ? 2.6 : 1.2, 0.2); host.cry?.(p, 'pain');
      }
    }
    if (any) {
      host.sound(h.fx === 'light' ? 'hitLight' : 'hitHeavy'); this.still = (h.stop / 60) * 0.6;
      if (this.route) { this.combo = { name: this.route.name, left: 1.8 }; this.route = null; }
    }
    return true;
  }
  private enter(p: Person, cool: number): Foe {
    const tough = veiled(p.own), skill = skillOf(p.own), hp = tough ? 120 : 42 + skill * 45;
    return { own: p.own, hp, most: hp, tough, skill, def: styleOf(p.own), cool, stun: 0, block: 0, queue: [], move: null, t: 0, met: false };
  }
  /** Some of those who stand near do not leave them alone. */
  private help(who: Person) {
    for (const p of this.crowd.people) {
      if (this.foes.size >= MOST) return;
      if (p === who || this.foes.has(p) || p.there < 0.9 || p.tilt > 0 || Math.hypot(p.x - who.x, p.z - who.z) > HELP || !fights(p) || veiled(p.own) || trait(p.own, 15) > HELPS || !this.host.shows(p) || calm(p.x, p.z)) continue;
      this.foes.set(p, this.enter(p, this.rng.range(1, 2))); this.crowd.rage(p);
    }
  }

  /** Those who fight back: one at a time comes with a combo, the others wait with their fists up. */
  private fight(dt: number, x: number, z: number) {
    const { crowd, world: { mover } } = this;
    for (const [p, f] of this.foes) if (p.own !== f.own || !crowd.raging(p) || Math.hypot(p.x - x, p.z - z) > LOST) { this.foes.delete(p); crowd.calmDown(p); }
    if (this.floor > 0) return;
    const ready = (p: Person) => { const f = this.foes.get(p); return !!f && p.tilt < 0.2 && f.stun <= 0; };
    if (!this.turn || !ready(this.turn)) this.turn = [...this.foes].filter(([p]) => ready(p)).sort((a, b) => a[1].cool - b[1].cool)[0]?.[0] ?? null;
    for (const [p, f] of this.foes) {
      f.cool -= dt; f.block -= dt; if (f.stun > 0) f.stun -= dt;
      const mine = p === this.turn, dx = mover.x - p.x, dz = mover.z - p.z, d = Math.hypot(dx, dz) || 1;
      crowd.near(p, mine ? TURN : WAITS);
      if (p.tilt >= 0.2 || f.stun > 0) continue;
      if (!f.move) {
        if (!mine || f.cool > 0 || f.block > 0 || d > 1.75 || Math.abs(p.y - mover.y) > ABOVE) continue;
        f.queue = steps(f.def, this.rng.pick(standing(f.def))); this.launch(p, f); continue;
      }
      const m = f.move, base = BY_ANIM.get(m.anim)!, before = f.t * 60; f.t += dt; const frame = f.t * 60;
      if (before < base.startup && d > CLOSE + 0.05) crowd.push(p, (dx / d) * 3.2, (dz / d) * 3.2, dt);
      if (before < base.startup && frame >= base.startup && d < base.hits[0].box.x1 + BODY && Math.abs(mover.y - p.y) < 0.9) { f.met = true; this.suffer(f, m.hits[0] ?? base.hits[0], dx / d, dz / d); if (this.floor > 0) return; }
      if (frame < base.startup + base.active + (f.queue.length ? 4 : base.recovery)) continue;
      // a combo only goes on when the blow before it has met somebody
      if (f.queue.length && (f.met || this.rng.chance(0.4))) { this.launch(p, f); continue; }
      f.move = null; f.queue = []; f.cool = this.rng.range(...COOL) * (f.tough ? 0.6 : 1.2 - f.skill * 0.5); this.turn = null;
    }
  }
  private launch(p: Person, f: Foe) { const m = f.move = f.queue.shift()!; f.t = 0; f.met = false; this.crowd.play(p, m.anim as BlowClip, secondsOf(m.anim as BlowClip)); this.host.sound('whoosh', 0.35); this.host.cry?.(p, 'light'); }

  private suffer(f: Foe, h: HitDef, dx: number, dz: number) {
    const { host, world: { mover, ground } } = this, hurts = h.dmg * SUFFERS * (f.tough ? STRONG : 1); this.since = 0;
    // a blow pushes the player back, but into no wall
    const way = Math.min(0.12, ground.sweep(mover.x, mover.y + 1, mover.z, dx, 0, dz, 0.12, 0.3)); mover.x += dx * way; mover.z += dz * way;
    if (this.guards) { this.hp = Math.max(1, this.hp - hurts * GUARDED); host.sound('block'); return; }
    this.hp -= hurts; this.still = (h.stop / 60) * 0.5; host.sound(h.fx === 'light' ? 'hitLight' : 'hitHeavy'); host.hurt(); host.cry?.(null, this.hp > 0 ? 'pain' : 'ko');
    this.move = null; this.wants = null; this.chain = '';
    if (this.hp > 0) { this.stun = Math.min(0.4, h.hitstun / 60); this.flinches = { clip: flinch(h), t: 0 }; return; }
    this.hp = 0; this.stun = 0; this.floor = KNOCKED; host.sound('fall'); host.lost(); this.leave();
  }
  private leave() { for (const p of this.foes.keys()) this.crowd.calmDown(p); this.foes.clear(); this.turn = null; }
  /** Everybody goes their way. */
  stop(): void { this.move = null; this.wants = null; this.target = null; this.stun = 0; this.guard = false; this.leave(); }
}
