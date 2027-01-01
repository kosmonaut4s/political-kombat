import { Group, InstancedMesh, MathUtils, Object3D, RingGeometry, Vector3 } from 'three';
import { audio } from '@/game/audio/AudioManager';
import { Disposer } from '@/game/arenas/kit';
import type { SfxId } from '@/game/audio/sfx';
import type { Solid } from '../core/chunk';
import type { Ground } from '../core/Ground';
import { AFTER, BEGINS, EVERY, type FestPlace, festAt, GAP, type Hunt, type Kind, kindOf, LASTS, PLACES, placeOf, REACH, runAt, SOON, Tally } from '../guide/fests';
import type { Hunted } from '../online/cityNet';
import type { Extra } from '../WorldSession';
import { callAt, NEAR, stageOf } from '../guide/bear';
import type { Emote } from '../actor/wear';
import type { RoofGuest } from '../people/roofGuests';
import { type Enacted, type Gate, gateBetween, gaitOf, inLobby, type Law, lawOf, leftOf, powerOf, resultOf, showAt, spotOf, type Votes } from '../guide/vote';
import { thrown } from '../guide/hole';
import { BearShow } from './BearShow';
import type { Shared } from './city/shared';
import { uStill } from './city/shared';
import { hill, Kit, ramp } from './EggKit';
import { beam, dressPig, type Pig } from './FestLook';
import { FileRain } from './FileRain';
import { HoleShow } from './HoleShow';
import { Shreds } from './Shreds';
import { VoteShow } from './VoteShow';

/** Metres up to which its beam is seen, up to which the pig itself is there, from which on the plain one is enough, and up to which it is heard. */
const FAR = 1300, SEEN = 260, PLAIN = 45, HEARD = 38, /** and where the film of the vote or of the hole begins */ COMES = 34;
/** Coins at most; how many fly at a touch and at the end; metres one is wide compared to the one in the file. */
const COINS = 150, FEW = 11, MANY = 110, BIG = 1.35;
/** Metres of a stride, and seconds: it falls from the sky before it begins, hops when it is touched, and is up and away after it has won. */
const STRIDE = 2.05, FALL = 1.4, HOP = 0.6, DANCE = 6.4;

/** What the player is told about it. `left`: seconds until it begins or is over; `mine`: how often they have touched it. */
export interface FestState { phase: 'soon' | 'on' | 'won' | 'lost'; kind: Kind; n: number; place: FestPlace; left: number; sum: number; goal: number; mine: number; /** only this player sees it: the admin has a look at it */ test: boolean; /** the gesture the bear wants to see */ move?: Emote; /** a vote: on what, how many have gone through each door, and whether the player has an opinion that they could carry through one */ vote?: { law: Law; votes: Votes; has: boolean }; /** the hole in the budget: whether the player carries a bar of gold */ gold?: boolean }
/** What was decided and holds right now: `power` is 1 for all of it or 0.5 for half, `left` in seconds. */
export interface LawState { law: Law; power: number; left: number }
/** Seconds from one firework to the next while the law about them holds. */
const ROCKETS = 24;
interface Coin { x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: number; spin: number; age: number; to: (() => { x: number; y: number; z: number } | null) | null }
interface Show { n: number; kit: Kit; d: Disposer; root: Group; pig: Pig | null; coins: InstancedMesh | null; light: ReturnType<typeof beam>; halo: ReturnType<Kit['halo']>; hole: ReturnType<Kit['swirl']>; /** where it is going to land */ mark: ReturnType<Kit['clear']>; shade: Group; at: ReturnType<typeof runAt>; y: number; t: number; step: number }

/** What the city does for everybody: the golden piggy bank on its run, the rain of files (FileRain.ts), the bear that dances (BearShow.ts), the vote at the three doors (VoteShow.ts) with what the law does that was decided, or the hole in the budget (HoleShow.ts). Where it is follows from the clock (guide/fests.ts); how often it was touched the server says, or whoever is alone counts for themselves. */
export class Fest implements Extra {
  private readonly root = new Group();
  private show: Show | null = null; private rain: { n: number; view: FileRain } | null = null; private stage: { n: number; view: BearShow } | null = null; private ballot: { n: number; view: VoteShow } | null = null; private pit: { n: number; view: HoleShow } | null = null;
  private hunt: Hunt | null = null; /** files of this show that somebody has: they are there for nobody any more */ private readonly gone = new Set<number>();
  private tally: Tally | null = null;
  private mine = 0; private last = -Infinity; private kick = 0; private shift = 0; private told = ''; private spread = 0;
  private readonly fly: Coin[] = [];
  private readonly loud: { at: number; id: SfxId; rate: number; gain: number }[] = [];
  private readonly o = new Object3D(); private readonly axis = new Vector3(0, 0.86, -0.51).normalize();
  /** the server knows of it */
  net = () => false;
  /** the player has touched it, or caught that file, and the server has to be told */
  onTouch: ((n: number, file?: number) => void) | null = null;
  onSoon: ((s: FestState) => void) | null = null;
  /** it is over; `paid`: what the server has given, undefined when it has said nothing */
  onEnd: ((s: FestState, paid: number | undefined) => void) | null = null;
  /** those who stand around the bear, for whoever draws the people */
  onCrowd: ((all: readonly RoofGuest[]) => void) | null = null;
  /** another law holds from now on, or none any more: how everybody walks, and how merry they have to be */
  onLaw: ((gait: { speed: number; leap: number }, merry: number) => void) | null = null;
  /** there has to be a firework near the player */
  onSky: ((x: number, z: number) => void) | null = null;
  /** the player comes to a vote or to the hole, with enough time left to be told what it is; asked again until it says yes */
  onNear: ((s: FestState, show: VoteShow | HoleShow) => boolean) | null = null;
  /** the player came too near to the hole and is thrown out of it, metres a second */
  onThrow: ((v: { vx: number; vy: number; vz: number }) => void) | null = null;
  /** `clock`: seconds of the server; `me`: the player, `wheels` when they ride; `who`: another player by their number; `clear`: people get out of its way */
  constructor(world: Object3D, private readonly shared: Shared, private readonly ground: Ground, private readonly clock: () => number, private readonly me: () => { x: number; y: number; z: number; wheels: boolean; /** the gesture they are making */ act?: string }, private readonly who: (id: number) => { x: number; y: number; z: number } | null, private readonly clear: (x: number, z: number, r: number) => void) { this.root.userData.layer = true; world.add(this.root); }

  /** What holds in the city right now. */
  get law(): LawState | null { const now = this.clock(), left = leftOf(this.decided, now); return left > 0 ? { law: lawOf(this.decided!.n), power: powerOf(this.decided, now), left } : null; }
  /** It was decided: here, or in this city before one came in. */
  enact(e: Enacted | null) { this.decided = e; this.rocket = 0; }
  private decided: Enacted | null = null; private ruled = ''; private rocket = 0; private shreds: Shreds | null = null;
  private obey(dt: number, x: number, z: number) {
    const { law } = this, key = law ? `${law.law.id} ${law.power}` : '', show = showAt(law, x, z);
    // again and again while it holds: the passers-by may only just have come
    if (law || key !== this.ruled) { this.ruled = key; this.onLaw?.(gaitOf(this.decided, this.clock()), law?.law.id === 'merry' ? law.power : 0); }
    if (show.sky && (this.rocket -= dt) < 0) { this.rocket = ROCKETS / show.sky; this.onSky?.(x, z); }
    const rains = show.shreds; if (rains && !this.shreds) this.shreds = new Shreds(this.root, this.shared); if (this.shreds) { const { y } = this.me(); this.shreds.update(dt, rains, x, y, z); if (!rains && this.shreds.over) { this.shreds.dispose(); this.shreds = null; } }
  }

  private get now() { return festAt(this.clock() + this.shift); }
  /** Null while nothing is on. */
  get state(): FestState | null {
    const { n, place, t, phase } = this.now, { hunt } = this, won = hunt?.n === n ? hunt.won : null; if (!phase || (won !== null && t > won + AFTER)) return null;
    const is = won !== null ? 'won' : phase === 'after' ? 'lost' : phase;
    return { phase: is, kind: kindOf(n), n, place, ...(is === 'on' && kindOf(n) === 'bear' && { move: callAt({ n }, t).move }), ...(kindOf(n) === 'vote' && { vote: { law: lawOf(n), votes: (hunt?.n === n && hunt.votes) || [0, 0, 0], has: this.has } }), ...(kindOf(n) === 'hole' && { gold: this.has }), left: is === 'soon' ? -t : Math.max(0, LASTS - t), sum: hunt?.n === n ? hunt.sum : 0, goal: hunt?.n === n ? hunt.goal : 10, mine: this.mine, test: this.shift !== 0 };
  }
  /** Where it is right now, for the maps. */
  get spot(): { x: number; z: number; kind: Kind } | null { const s = this.state; if (!s) return null; const { kind } = s; if (kind === 'bear') { const { x, z } = stageOf(s.place); return { x, z, kind }; } if (kind === 'vote' || kind === 'hole') { const { x, z } = spotOf(s.place); return { x, z, kind }; } if (s.phase === 'soon' || kind === 'files') return { x: s.place.x, z: s.place.z, kind }; const { n, place, t } = this.now, at = runAt({ n, place }, this.hunt?.won ?? t); return { x: at.x, z: at.z, kind }; }
  /** For the admin: it begins at once on that square, for nobody else, and nobody is paid. */
  preview(place: string, kind: Kind = 'pig') {
    const i = PLACES.findIndex((p) => p.id === place), now = this.clock(); let n = Math.floor(now / EVERY); while (placeOf(n) !== PLACES[i] || kindOf(n) !== kind) n++;
    this.end(); this.forget(); this.shift = n * EVERY + BEGINS - (kind === 'files' ? 12 : kind === 'vote' || kind === 'hole' ? 24 : 7) - now;
  }
  /** What the server says after somebody has touched it. */
  hear(m: Hunted, self: number) {
    if (this.shift || m.n !== this.now.n) return;
    if (this.hunt?.n !== m.n) this.mine = 0;
    this.hunt = { n: m.n, sum: m.sum, goal: m.goal, won: m.won ?? null, ...(m.votes && { votes: m.votes }) }; if (m.by === self) this.mine++; else if (m.by !== undefined) this.struck(() => this.who(m.by!), m.file);
    for (const i of m.gone ?? []) this.gone.add(i); if (m.file !== undefined) this.gone.add(m.file);
    if (m.won !== undefined && m.by !== undefined) this.over(m.paid);
  }

  private over(paid?: number) { const s = this.state; if (!s) return; if (s.phase === 'won') { this.burst(MANY); this.stage?.view.cheer(null, 60); if (s.vote) { this.enact({ n: s.n, gate: resultOf(s.vote.votes), at: this.clock() }); this.ring('gong', 0.8, 1); for (let i = 0; i < 12; i++) this.ring('land', 1.3 + (i % 3) * 0.2, 0.5, 1 + i * 0.35); this.ring('whoosh', 0.7, 1, 1.1); } if (this.pit) { this.ring('thunder', 0.8, 1, 0.3); this.ring('land', 0.4, 1.4, 1.4); this.ring('gong', 1.2, 0.8, 1.45); } this.ring('cheer', 1, 0.8, this.rain ? 1.9 : 0); this.ring('heal', 1.5, 0.8); if (this.rain) { const to = this.rain.view.aim(this.winner?.() ?? this.me()); this.clear(to.x, to.z, 9); this.ring('land', 0.45, 1.4, 1.75); this.ring('hitMetal', 0.5, 0.8, 1.77); } } this.onEnd?.(s, paid); }
  /** Heard the less the further away it is. */
  private ring(id: SfxId, rate: number, gain: number, wait = 0) { const { x, z } = this.me(), at = this.show?.at ?? this.rain?.view.at ?? this.stage?.view.at ?? this.ballot?.view.at ?? this.pit?.view.at; if (!at) return; const k = Math.max(0, 1 - Math.hypot(at.x - x, at.z - z) / (this.show ? HEARD : 2.5 * HEARD)) ** 1.5 * gain; if (k > 0.02) this.loud.push({ at: performance.now() + wait * 1000, id, rate, gain: k }); }
  private winner: Coin['to'] = null;
  private struck(to: Coin['to'], file = -1) {
    this.winner = to; if (this.rain) { if (to) this.rain.view.take(to, file); this.ring('tick', 1.4, 0.6); this.ring('heal', 2.1, 0.3, 0.12); return; }
    if (this.ballot) { this.ballot.view.vote(file as Gate, to === this.me ? this.me() : null); this.ring('whoosh', 1.2, 0.7); this.ring('hitEnergy', 1.5, 0.35, 0.3); this.ring('heal', [1.9, 1.3, 1.6][file] ?? 1.6, 0.5, 0.55); return; }
    if (this.pit) { const { view } = this.pit, a = Math.random() * 6.283, r = view.gives(false); view.give(to?.() ?? { x: view.at.x + Math.cos(a) * r, y: view.at.y, z: view.at.z + Math.sin(a) * r }, to === this.me); this.ring('whoosh', 1.4, 0.5); this.ring('hitMetal', 0.8, 0.5, 0.7); this.ring('land', 0.6, 0.8, 0.8); this.ring('heal', 1.3, 0.4, 0.95); return; }
    if (this.stage) { this.stage.view.cheer(to?.() ?? null); for (let i = 0; i < 3; i++) this.ring('tick', 1.2 + i * 0.4, 0.5, i * 0.09); this.ring('heal', 1.7, 0.35, 0.2); return; }
    this.kick = 1; this.burst(FEW, to); this.ring('hitMetal', 1.7, 0.35); for (let i = 0; i < 4; i++) this.ring('tick', 1.5 + i * 0.28, 0.5, i * 0.07);
  }
  private burst(n: number, to: Coin['to'] = null) {
    const s = this.show; if (!s?.pig) return;
    for (let i = 0; i < n && this.fly.length < COINS; i++) { const a = Math.random() * 6.283, out = to ? 0.6 + Math.random() * 1.8 : 1 + Math.random() * 4.5; this.fly.push({ x: s.at.x, y: s.y + 2.2, z: s.at.z, vx: Math.cos(a) * out, vy: (to ? 4 : 6) + Math.random() * 5, vz: Math.sin(a) * out, turn: a, spin: 6 + Math.random() * 9, age: to ? -Math.random() * 0.15 : -Math.random() * 2.2, to }); }
  }

  update(dt: number, x: number, z: number) {
    const f = this.now, state = this.state;
    if (this.loud.length) { const t = performance.now(); for (const l of this.loud.filter((e) => e.at <= t)) { audio.play(l.id, { rate: l.rate, gain: l.gain }); this.loud.splice(this.loud.indexOf(l), 1); } }
    this.obey(dt, x, z); if (this.hunt && this.hunt.n !== f.n) this.forget(); if (this.blind && !this.unknown()) this.end();
    if (!state) { this.end(); this.gone.clear(); if (this.shift) { this.shift = 0; this.forget(); } return; }
    const key = `${f.n} ${this.shift !== 0}`, away = Math.hypot(f.place.x - x, f.place.z - z);
    if (this.told !== key && state.phase !== 'won' && state.phase !== 'lost') { this.told = key; this.onSoon?.(state); }
    if (kindOf(f.n) === 'files') { this.files(f, away, dt); return; } if (kindOf(f.n) === 'bear') { this.bear(f, away, dt); return; } if (kindOf(f.n) === 'vote') { this.votes(f, away, dt); return; } if (kindOf(f.n) === 'hole') { this.gold(f, away, dt); return; }
    if (this.show?.n !== f.n) { this.end(); if (away > FAR) return; this.begin(f.n); } else if (away > FAR + 100) { this.end(); return; }
    const s = this.show!, won = this.hunt?.won ?? null, was = s.t; s.t = f.t; s.at = runAt(f, won ?? f.t); s.y = this.ground.height(s.at.x, s.at.z) ?? s.y;
    if (!s.pig && away < SEEN) this.dress(s);
    if (was < LASTS && f.t >= LASTS && won === null) { this.ring('noEnergy', 0.8, 0.8); this.over(); }
    if (was < 0 && f.t >= 0 && f.t < 1) { this.ring('land', 0.6, 1); this.ring('hitMetal', 0.7, 0.6); this.kick = 1; }
    this.touch(f.n, f.t, won, s); this.pose(dt, s, won); this.coins(dt, s);
  }

  private was = 0;
  /** What stands on a square was set up before the city there was loaded, or from below the ground: it is set up again once its height is known. */
  private blind = false;
  private unknown(): boolean { const at = this.spot; return !!this.ground.deep || !at || [[0, 0], [-20, -20], [20, -20], [-20, 20], [20, 20]].some(([u, v]) => this.ground.top(at.x + u, at.z + v) === null); }
  /** The rain of files over the square. */
  private files({ n, place, t }: ReturnType<typeof festAt>, away: number, dt: number) {
    if (this.rain?.n !== n) { this.end(); if (away > FAR) return; this.rain = { n, view: new FileRain(this.root, this.shared, this.ground, { n, place }, this.gone) }; this.was = t; } else if (away > FAR + 100) { this.end(); return; }
    const { view } = this.rain!, won = this.hunt?.won ?? null, { was } = this, me = this.me(); this.was = t; view.update(dt, t, won, LASTS, me, 1 - this.shared.uniforms.uCalm.value);
    if (was < 0 && t >= 0 && t < 1) { this.ring('hitMetal', 0.6, 1); this.ring('land', 0.8, 0.9); this.ring('whoosh', 0.8, 1, 0.1); }
    if (was < LASTS && t >= LASTS && won === null) { this.ring('noEnergy', 0.8, 0.8); this.over(); }
    if (t < 0 || t > LASTS || won !== null || t - this.last < GAP) return;
    const i = view.reach(me, me.wheels); if (i < 0) return;
    this.last = t; this.struck(this.me, i); this.count(n, t, i);
  }

  /** The bear and its moves. */
  private bear({ n, place, t }: ReturnType<typeof festAt>, away: number, dt: number) {
    if (this.stage?.n !== n) { this.end(); if (away > FAR) return; this.stage = { n, view: new BearShow(this.root, this.shared, this.ground, { n, place }) }; this.blind = this.unknown(); this.was = t; } else if (away > FAR + 100) { this.end(); return; }
    const { view } = this.stage!, { hunt, was } = this, won = hunt?.won ?? null, me = this.me(), far = Math.hypot(view.at.x - me.x, view.at.z - me.z); this.was = t; view.update(dt, t, won, LASTS, hunt ? hunt.sum / hunt.goal : 0, me, Math.min(far, away + 20)); this.onCrowd?.(view.guests);
    if (was < 0 && t >= 0 && t < 1) { this.ring('land', 0.5, 1.4); this.ring('hitMetal', 0.5, 0.7); this.clear(view.at.x, view.at.z, 11); }
    if (was < LASTS && t >= LASTS && won === null) { this.ring('noEnergy', 0.7, 0.8); this.over(); }
    // whoever makes the move that is on helps, but only once each time it is shown
    if (t < 0 || t > LASTS || won !== null || t - this.last < GAP || far > NEAR || Math.abs(me.y - view.at.y) > 3) return;
    const call = callAt({ n }, t); if (me.act !== call.move.clip || callAt({ n }, this.last).round === call.round && this.last >= 0) return;
    this.last = t; this.struck(this.me); this.count(n, t);
  }
  /** The three doors: an opinion from the lobby, and through one of them with it. */
  private has = false; private seen: ReturnType<VoteShow['seen']> | null = null; private shown = '';
  private votes({ n, place, t }: ReturnType<typeof festAt>, away: number, dt: number) {
    if (this.ballot?.n !== n) { this.end(); if (away > FAR) return; this.ballot = { n, view: new VoteShow(this.root, this.shared, this.ground, { n, place }) }; this.blind = this.unknown(); this.was = t; } else if (away > FAR + 100) { this.end(); return; }
    const { view } = this.ballot!, { was, hunt } = this, won = hunt?.won ?? null, me = this.me(), far = Math.hypot(view.at.x - me.x, view.at.z - me.z); this.was = t; view.update(dt, t, hunt, me, Math.min(far, away + 20));
    if (was < 0 && t >= 0 && t < 1) { this.ring('gong', 1, 1); this.ring('hitMetal', 0.5, 0.7); this.ring('whoosh', 0.6, 1, 0.1); }
    if (was < LASTS && t >= LASTS && won === null) { this.ring('land', 0.5, 1.2, 0.5); this.ring('noEnergy', 0.7, 0.8); this.over(); }
    const key = `${n} ${this.shift !== 0}`; if (this.shown !== key && far < COMES && won === null && t > -SOON + 4 && t < LASTS - 75 && this.onNear?.(this.state!, view) !== false) this.shown = key;
    const from = this.seen, at = (this.seen = Number.isFinite(far) ? view.seen(me.x, me.z) : null); if (!view.on || !at || Math.abs(me.y - view.at.y) > 4) { if (!view.on) view.opinion(this.has = false); return; }
    if (!this.has && inLobby(at)) { view.opinion(this.has = true); this.ring('tick', 1.6, 0.6); this.ring('heal', 1.4, 0.3, 0.08); }
    const gate = from && gateBetween(from, at); if (gate === null || !this.has || t - this.last < GAP) return;
    this.last = t; this.has = false; this.struck(this.me, gate); this.count(n, t, gate);
  }
  /** The hole in the budget: a bar from the square, and in with it from the rim; whoever comes nearer than that is thrown out. */
  private flung = -Infinity;
  private gold({ n, place, t }: ReturnType<typeof festAt>, away: number, dt: number) {
    if (this.pit?.n !== n) { this.end(); if (away > FAR) return; this.pit = { n, view: new HoleShow(this.root, this.shared, this.ground, { n, place }) }; this.blind = this.unknown(); this.was = t; } else if (away > FAR + 100) { this.end(); return; }
    const { view } = this.pit!, { was, hunt } = this, won = hunt?.won ?? null, me = this.me(), far = view.far(me.x, me.z); this.was = t; view.update(dt, t, hunt, me, Math.min(far, away + 20));
    if (was < 0 && t >= 0 && t < 1) { this.ring('thunder', 0.7, 1.2); this.ring('land', 0.4, 1.4); this.ring('whoosh', 0.5, 0.9, 0.3); this.clear(view.at.x, view.at.z, 11); }
    if (was < LASTS && t >= LASTS && won === null) { this.ring('land', 0.5, 1.1, 1.4); this.ring('noEnergy', 0.7, 0.8); this.over(); }
    const key = `${n} ${this.shift !== 0}`; if (this.shown !== key && far < COMES && won === null && t > -SOON + 4 && t < LASTS - 75 && this.onNear?.(this.state!, view) !== false) this.shown = key;
    if (!view.on) { if (this.has) { this.has = false; view.drop(); } } if (!Number.isFinite(far) || Math.abs(me.y - view.at.y) > 2) return;
    if (!me.wheels && far < view.throws && me.y < view.at.y + 0.7 && t - this.flung > 0.5) { this.flung = t; view.out(me.x, me.z); this.ring('whoosh', 0.9, 1); this.ring('hitEnergy', 0.8, 0.6); this.onThrow?.(thrown(me.x - view.at.x, me.z - view.at.z)); return; }
    if (!view.on) return;
    if (!this.has) { const i = view.reach(me, me.wheels, t); if (i >= 0) { view.take(i, t); this.has = true; this.ring('hitMetal', 1.6, 0.5); this.ring('heal', 1.8, 0.35, 0.06); } return; }
    if (far > view.gives(me.wheels) || t - this.last < GAP) return;
    this.last = t; this.has = false; this.struck(this.me); this.count(n, t);
  }
  /** Where its music comes from while it plays. */
  get music(): { x: number; y: number; z: number } | null { return this.stage?.view.on ? this.stage.view.at : null; }
  /** Passers-by keep away from those who watch. */
  get stands(): readonly Solid[] | undefined { return this.stage?.view.on ? this.stage.view.stands : this.ballot?.view.stands ?? this.pit?.view.stands; }

  private begin(n: number) {
    const kit = new Kit(this.shared.q.id !== 'LOW'), d = new Disposer(), root = new Group(), light = beam(d, kit.time), shade = new Group(); kit.shade(2.6, 4.4); shade.add(...kit.group.children); kit.group.add(shade); root.userData.layer = true; root.add(kit.group, light.mesh); this.root.add(root);
    this.show = { n, kit, d, root, pig: null, coins: null, light, halo: kit.halo('#ffb640', 7, 0, 1.2, 0), hole: kit.swirl(2.6, '#3a0f6e', '#ff4fae'), mark: kit.clear(new RingGeometry(2.2, 2.5, 56).rotateX(-Math.PI / 2).translate(0, 0.07, 0), '#ffb640', 1), shade, at: runAt({ n, place: placeOf(n) }, 0), y: 1, t: this.now.t, step: 0 }; this.show.hole.mesh.rotation.x = -Math.PI / 2;
    // the ground would cut a straight line into it
    this.show.halo.at.material.depthTest = false;
  }
  private dressing = false;
  private dress(s: Show) {
    if (this.dressing) return; this.dressing = true;
    void dressPig(s.d, this.shared, () => this.show !== s).then((pig) => {
      if (!pig || this.show !== s) return;
      s.root.add(pig.root); const c = new InstancedMesh(pig.coin.shape, pig.coin.look, COINS); c.count = 0; c.frustumCulled = false; s.coins = s.d.add(c); s.root.add(c); s.pig = pig;
    }).catch((e: unknown) => console.warn('fest', e)).finally(() => { this.dressing = false; });
  }
  private end() { const { show: s } = this; this.blind = false; this.rain?.view.dispose(); this.rain = null; if (this.stage) { this.stage.view.dispose(); this.stage = null; this.onCrowd?.([]); } this.ballot?.view.dispose(); this.ballot = null; this.pit?.view.dispose(); this.pit = null; this.flung = -Infinity; this.has = false; this.seen = null; if (s) { s.kit.dispose(); s.d.dispose(); s.root.removeFromParent(); } this.show = null; this.fly.length = this.loud.length = 0; this.kick = 0; }
  private forget() { this.hunt = this.tally = null; this.gone.clear(); this.mine = 0; this.last = -Infinity; }

  private touch(n: number, t: number, won: number | null, s: Show) {
    if (t < 0 || t > LASTS || won !== null || t - this.last < GAP) return;
    const { x, y, z, wheels } = this.me(); if (Math.hypot(s.at.x - x, s.at.z - z) > (wheels ? REACH.wheels : REACH.foot) || Math.abs(y - s.y) > 2.6) return;
    this.last = t; this.struck(this.me); this.count(n, t);
  }
  /** One more: the server counts, or whoever is alone. */
  private count(n: number, t: number, file?: number) {
    if (this.net() && !this.shift) { this.onTouch?.(n, file); return; }
    if (this.tally?.hunt.n !== n) this.tally = new Tally(n); if (!this.tally.hit(t, kindOf(n) === 'vote' ? (file as Gate) : undefined)) return;
    this.hunt = { ...this.tally.hunt }; this.mine++; if (this.hunt.won !== null) this.over();
  }

  /** It must not blind whoever stands right beside it. */
  private glow(s: Show, k: number, d: number) { s.halo.power(k * (0.35 + 0.65 * MathUtils.smoothstep(d, 3, 12))); }
  private pose(dt: number, s: Show, won: number | null) {
    const { at, t, kit, pig } = s, u = won === null ? 0 : t - won, lost = won === null && t > LASTS ? t - LASTS : 0, calm = uStill.value, full = this.hunt ? this.hunt.sum / this.hunt.goal : 0, { x: mx, y: my, z: mz } = this.me(), time0 = kit.time.value;
    this.kick = Math.max(0, this.kick - dt / HOP); kit.time.value += dt;
    // it falls from the sky, dances and goes up again, or jumps into the hole of the budget
    const fall = t < 0 ? 46 * (1 - Math.max(0, 1 + t / FALL) ** 2) : 0, up = ramp(u, DANCE, DANCE + 0.2) * 9 * Math.max(0, u - DANCE) ** 2 * 3, leap = MathUtils.clamp((lost - 1.2) / 1.1, 0, 1), hop = Math.sin(Math.PI * this.kick) * 0.6 + (u > 0 && u < DANCE ? Math.abs(Math.sin(u * 3.6)) * 1.1 * (calm ? 0.3 : 1) : 0);
    const dive = leap * 2.6, gx = at.x + Math.sin(at.yaw) * dive, gz = at.z + Math.cos(at.yaw) * dive, y = fall + up + hop + Math.sin(Math.PI * Math.min(1, leap * 1.25)) * 1.3 - 5.5 * Math.max(0, leap - 0.62) ** 1.3 * 2.2, there = t > -FALL && u < DANCE + 2.2 && leap < 1;
    kit.group.position.set(gx, s.y, gz); kit.group.rotation.y = at.yaw; s.shade.visible = there && !lost; s.shade.scale.setScalar(1 / (1 + Math.max(0, y) * 0.5));
    s.halo.at.position.y = 1.2 + y; this.glow(s, there && leap < 0.6 ? 0.1 + 0.12 * full + 0.5 * this.kick + (u > 0 ? 0.25 : 0) : 0, Math.hypot(at.x - mx, at.z - mz));
    // the hole stays where it is while the pig jumps
    s.hole.mesh.position.set(0, 0.06, 2.6 - dive); s.hole.open(2.3 * hill(lost, 0.3, 1.1, 2.5, 3.3));
    s.light.mesh.position.set(at.x, s.y, at.z); const near = MathUtils.smoothstep(Math.hypot(at.x - mx, at.z - mz), 14, 60);
    s.light.power.value = (1 - this.shared.uniforms.uCalm.value) * (t < 0 ? 0.42 : won !== null ? 0.5 * (1 - ramp(u, DANCE + 1.5, AFTER)) : lost ? 0.4 * (1 - ramp(lost, 1, 3)) : 0.04 + 0.4 * near); s.light.lifted.value = ramp(t, -FALL, 0);
    s.mark.visible = t < 0; s.mark.scale.setScalar(1 + 0.12 * Math.sin(time0 * 4)); s.mark.material.color.setRGB(1, 0.6, 0.15).multiplyScalar(0.7 + 0.5 * Math.sin(time0 * 4) ** 2);
    if (!pig) return;
    pig.root.visible = there; if (!there) return;
    const { joints: j, state } = pig, run = Math.min(1, at.speed / 3), fast = MathUtils.clamp((at.speed - 3) / 2.7, 0, 1), phi = (at.made / STRIDE) * 2 * Math.PI, land = t >= 0 ? Math.exp(-t * 7) * Math.cos(t * 20) : 0, still = 1 - run, time = t + 100;
    const step = Math.floor((at.made / STRIDE) * 2); if (step !== s.step) { s.step = step; if (run > 0.5 && !u && !lost) this.ring('land', 1.5 + (step % 2) * 0.2, 0.3 + 0.2 * fast); }
    pig.root.position.set(gx, s.y + y, gz); pig.root.rotation.set(leap * 1.5, at.yaw + (u > 0 ? ramp(u, 0.8, 2.2) * 6.283 + ramp(u, 3.4, 5) * 6.283 + Math.max(0, u - DANCE) * 9 : 0), Math.sin(this.kick * 6.283) * 0.2); pig.root.scale.set(1 + 0.12 * land, 1 - 0.24 * land, 1 + 0.12 * land);
    j.body.rotation.x = run * fast * 0.13 * Math.sin(phi + 0.9); j.body.position.y = 1.05 + run * (0.035 * Math.abs(Math.sin(phi)) + fast * 0.16 * Math.max(0, Math.sin(phi - 0.5))) + still * 0.012 * Math.sin(time * 2.4);
    for (const [leg, trot, gallop] of [['FL', 0, 0], ['FR', 0.5, 0.13], ['BL', 0.5, 0.5], ['BR', 1, 0.63]] as const) {
      const a = phi + (trot + (gallop - trot) * fast) * 6.283, tuck = fall || up || leap || (u > 0 && hop > 0.2) ? 1 : 0;
      j[`leg${leg}`].rotation.x = run * (0.5 + 0.22 * fast) * Math.sin(a) * (1 - tuck) - tuck * (leg[0] === 'F' ? 0.7 : -0.5); j[`foot${leg}`].rotation.x = run * (0.8 + 0.3 * fast) * Math.max(0, -Math.cos(a)) * (1 - tuck) + tuck * 0.9;
    }
    // while it stands it scrapes with a foot, sniffs and looks at whoever is near
    if (!u && !lost) j.legFR.rotation.x += still * 0.35 * Math.max(0, Math.sin(time * 5.2)) * (t > 0 ? 1 : 0);
    const dx = mx - at.x, dz = mz - at.z, d = Math.hypot(dx, dz), side = Math.atan2(Math.sin(Math.atan2(dx, dz) - at.yaw), Math.cos(Math.atan2(dx, dz) - at.yaw)), sees = d < 25 && Math.abs(side) < 1.7 ? MathUtils.clamp(side, -0.6, 0.6) : 0.4 * Math.sin(time * 1.1);
    j.head.rotation.set(-j.body.rotation.x * 0.7 + still * 0.05 * Math.sin(time * 11) * Math.max(0, Math.sin(time * 1.3)), (still * 0.8 + 0.2) * sees, 0.05 * Math.sin(phi * 0.5) * run);
    const flap = run * 0.4 * Math.sin(phi + 0.4) + this.kick * 0.5 * Math.sin(this.kick * 25); j.earL.rotation.set(-flap * 0.7, 0, -flap * 0.4 - still * 0.2 * Math.max(0, Math.sin(time * 7)) * Math.max(0, Math.sin(time * 0.8))); j.earR.rotation.set(-flap * 0.7, 0, flap * 0.4);
    j.tail.rotation.set(0.2 * Math.sin(phi), 0.5 * Math.sin(time * (u > 0 ? 18 : 8)), 0); j.key.quaternion.setFromAxisAngle(this.axis, at.made * 1.6 + time * (u > 0 ? 7 : 0.8));
    state.uFull.value = MathUtils.damp(state.uFull.value, won !== null ? 1.1 : full, 5, dt); state.uKick.value = this.kick; state.uGlad.value = MathUtils.damp(state.uGlad.value, u > 0 || this.kick > 0.2 ? 1 : 0, 14, dt);
    state.uGaze.value = [MathUtils.clamp(side - j.head.rotation.y, -0.8, 0.8), MathUtils.clamp((my + 1.6 - s.y - 1.7) / Math.max(2, d), -0.5, 0.5)]; pig.far(d > PLAIN); state.uMid.value.setFromMatrixPosition(pig.root.matrixWorld).y += 1.2;
    if ((this.spread -= dt) < 0) { this.spread = 0.35; if (at.speed > 2 && !u && !lost && d < 80) this.clear(at.x + Math.sin(at.yaw) * 2.4, at.z + Math.cos(at.yaw) * 2.4, 2.2); }
  }

  private coins(dt: number, s: Show) {
    const { coins, pig } = s, { o } = this; if (!coins || !pig) return;
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const c = this.fly[i]; if ((c.age += dt) < 0) { c.x = s.at.x; c.z = s.at.z; continue; }
      const floor = (this.ground.height(c.x, c.z) ?? s.y) + 0.13, to = c.age > 0.55 ? c.to?.() : null;
      if (to) { const k = 1 - Math.exp(-dt * (3 + (c.age - 0.55) * 16)); c.x += (to.x - c.x) * k; c.y += (to.y + 1.1 - c.y) * k; c.z += (to.z - c.z) * k; if (c.age > 1.7 || Math.hypot(to.x - c.x, to.z - c.z, to.y + 1.1 - c.y) < 0.45) this.fly.splice(i, 1); } else {
        c.vy -= 15 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (c.y < floor) { c.y = floor; if (c.vy < -2.2 && i % 7 === 0) this.ring('tick', 1.9 + Math.random() * 0.8, 0.25); c.vy = c.vy < -1.4 ? -c.vy * 0.45 : 0; c.vx *= 0.6; c.vz *= 0.6; c.spin *= 0.6; }
        if (c.age > 5) this.fly.splice(i, 1);
      }
    }
    coins.count = 0;
    for (const c of this.fly) {
      if (c.age < 0) continue; c.turn += c.spin * dt; o.position.set(c.x, c.y, c.z); o.rotation.set(c.turn * 0.3, c.turn, 0); o.scale.setScalar(pig.coin.size * BIG * (1 - ramp(c.age, 4.4, 5))); o.updateMatrix(); coins.setMatrixAt(coins.count++, o.matrix);
    }
    coins.instanceMatrix.needsUpdate = true; coins.visible = coins.count > 0;
  }

  /** It is not walked through. */
  solids(x: number, z: number): readonly Solid[] {
    if (this.stage) return this.stage.view.solids(x, z); if (this.ballot) return this.ballot.view.solids(x, z); if (this.pit) return this.pit.view.solids(x, z, this.me().wheels);
    const s = this.show; if (!s?.pig?.root.visible || s.t < 0 || s.t > LASTS || this.kick > 0.3 || (this.hunt?.won ?? null) !== null || Math.hypot(s.at.x - x, s.at.z - z) > 12) return [];
    const { x: ax, z: az, yaw } = s.at, c = Math.cos(yaw), n = Math.sin(yaw), at = (u: number, v: number) => [ax + u * c + v * n, az - u * n + v * c];
    return [{ ring: [...at(-0.6, -1.3), ...at(0.6, -1.3), ...at(0.6, 1.5), ...at(-0.6, 1.5)], base: s.y - 0.2, top: s.y + 2.1, thin: true }];
  }
  dispose() { this.end(); this.shreds?.dispose(); this.root.removeFromParent(); }
}
