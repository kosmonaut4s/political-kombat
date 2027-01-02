import { COUNTED, type Deeds } from '../guide/bulletin';
import { parseLife, type Told } from '../city/life';
import { onlineUrl } from '@/game/net/OnlineClient';
import type { Play } from '@/game/animation/Animator';
import type { Boarding } from '../view/city/Rides';
import { type Adrift, CARS, type CarRide, HULLS, type HullRide, isCar, type Moved, type Moving, type Ride, SKIES, type SkyRide } from '../play/seat';
import { LOUNGE } from '../play/cabin';
import { ROW, type Row, type Standing } from './Bout';
import { parseServerMessage, PROTOCOL, type ServerMessage } from '@/game/net/protocol';
import { QUARTERS, type Tally } from '../guide/quarters';
import type { Gate, Votes } from '../guide/vote';

/** What somebody sits on or in, by the number it has in a message. The server lets 0 to 9 through; whoever does not know a number sees somebody on foot. */
export const RIDES = [null, 'scooter', 'bike', 'moto', 'bench', 'taxi', 'hover'] as const;
export type Riding = typeof RIDES[number] | CarRide | HullRide | SkyRide;
/** What has a number of its own, in the order of the messages. */
const LOOSE = [...HULLS, ...SKIES] as const, isLoose = (k: string | null | undefined): k is HullRide | SkyRide => (LOOSE as readonly unknown[]).includes(k);
/** A car is 10 and its kind, and 20 more for each that comes before it in the traffic: so its colours are known as well. After the ten kinds of cars come those with a timetable, with their number there. */
const CAR = 10, HULL = 20, NEXT = 20;
export const rideNumber = (ride: Riding | undefined, car = 0): number => (isCar(ride) ? CAR + CARS.indexOf(ride) + NEXT * car : isLoose(ride) ? HULL + LOOSE.indexOf(ride) + NEXT * car : RIDES.indexOf(ride ?? null));
export const rideOf = (n: unknown): { ride: Riding; car?: number } => { if (typeof n !== 'number') return { ride: null }; const k = (n - CAR) % NEXT, kind = n < CAR ? undefined : CARS[k] ?? LOOSE[k - CARS.length]; return kind ? { ride: kind, car: Math.floor((n - CAR) / NEXT) } : { ride: RIDES[n] ?? null }; };
/** Where somebody is: metres, radians, metres a second. */
export interface At { x: number; y: number; z: number; heading: number; speed: number; grounded: boolean; ride?: Riding; /** which car of the traffic it is */ car?: number }
export interface Fellow { id: number; name: string; /** StoryAvatar as JSON; whoever reads it has to check it */ look: string }
/** What the body of somebody does instead of walking; `runs`: it goes on by itself. */
export interface Act { play: Play; runs: boolean }
export const actMessage = (a: Act | null): object => { const k = a?.play.attack; return { t: 'act', act: a && [a.play.clip, Math.round(Math.max(0, Math.min(9999, a.play.frame)) * 10) / 10, a.runs ? 1 : 0, ...(k ? [k.s, k.a, k.r, k.T] : [])] }; };
/** What somebody says about a duel: they ask, or it comes to nothing. `wait`: one has only just asked. */
const SAYS = ['ask', 'no', 'gone', 'version', 'wait'] as const;
export type Say = typeof SAYS[number];
export interface Match { t: 'match'; seed: number; side: 0 | 1; /** number of the other one */ foe: number; look: string }
/** One has got further with the mission of another player. */
export interface Progress { t: 'mission'; id: string; state: string; seen: number[]; began?: number; time?: number }
/** The piggy bank of guide/fests.ts was touched, or how it stands. `by`: who has just done it, and `file` which file they have caught or which door they took; `votes`: how many have gone through each door; `gone`: files that somebody has already; `won`: seconds after which it was full; `paid`: what the player gets for having helped. */
export interface Hunted { t: 'fest'; n: number; sum: number; goal: number; by?: number; file?: number; gone?: number[]; votes?: Votes; won?: number; paid?: number }
export type CityMessage = { t: 'city'; you: number; people: Fellow[]; /** the server passes on who is in the streets */ crowd?: true; /** and what they do in a fight */ acts?: true; /** the time of the server in milliseconds, for everything that runs by itself */ now?: number; /** the server knows profiles, and which of several cities this is */ link?: true; /** and the odd things in the street */ eggs?: true; shard?: string; /** it passes on who drives a boat, a tram or something in the sky */ hulls?: true; /** and who rides along with whom */ mates?: true; /** and lets several into the lounge of the airship */ lounge?: true; /** and behind whoever rides a motorcycle */ pillion?: true; /** and the piggy bank that runs over a square, and the votes */ fests?: true; /** what was decided in this city and still holds, and for how many seconds already */ law?: { n: number; gate: Gate; ago: number } } | { t: 'with'; /** the passenger and the driver */ all: [number, number][]; /** which seat each of them has, where there are several */ seats?: number[]; /** the seat that was asked for is not to be had */ no?: true } | { t: 'hulls'; all: Adrift[]; /** what was asked for somebody else has already */ no?: true } | { t: 'egg'; id: string; /** milliseconds since it has begun */ ago: number; /** how often it has */ n: number } | Hunted | { t: 'me'; ok: boolean } | Progress | { t: 'life'; from: number; x: number; z: number; all: string } | { t: 'act'; from: number; act: Act | null } | { t: 'bout'; from: number; now: Standing | null } | { t: 'kerb'; all: Moved[] } | { t: 'crowd'; from: number; x: number; z: number; all: string } | { t: 'at'; /** the time of the server again, for whoever was busy when it was told first */ now?: number; all: (At & { id: number })[] }
  | { t: 'revival'; /** how far each district is */ districts: Told[] }
  | { t: 'tally'; /** the votes of the districts */ tally: Tally }
  | { t: 'daily'; /** what everybody has done on this day */ day: number; n: Deeds }
  | { t: 'duel'; from: number; say: Say } | Match | Extract<ServerMessage, { t: 'input' | 'check' | 'peer-left' }>;

/** The vehicles that stand about, by the number they have in RIDES. */
const KERBS: readonly (Ride | null)[] = [null, 'scooter', 'bike', 'moto', null, null, 'hover', null, null, null, ...CARS];
const cm = (v: number) => Math.round(v * 100) / 100;
export const kerbMessage = (m: Moving): object => (m.do === 'take' ? { t: 'kerb', take: [KERBS.indexOf(m.kind), cm(m.x), cm(m.z)] } : { t: 'kerb', leave: m.at && m.at.map(cm) });

/** The same for boats and trams: kind and number in the timetable. */
export const hullMessage = (b: Boarding): object => ({ t: 'hull', ...('take' in b ? { take: [LOOSE.indexOf(b.take[0]), b.take[1]] } : { leave: b.leave && b.leave.map(cm) }) });

/** While the game is being developed, the server on the same computer, also for a phone in the same network. */
export const cityUrl = (): string => (import.meta.env.DEV ? `ws://${location.hostname}:8080` : onlineUrl());

const MOST = 20, num = (v: unknown, most: number): v is number => typeof v === 'number' && Math.abs(v) <= most, id = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const word = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{0,24}$/.test(v);
const lawIn = (v: unknown): { law?: { n: number; gate: Gate; ago: number } } => { const l = v as { n?: unknown; gate?: unknown; ago?: unknown } | null | undefined; return l && num(l.n, 1e9) && (l.gate === 0 || l.gate === 1 || l.gate === 2) && num(l.ago, 1e4) && l.ago >= 0 ? { law: { n: l.n, gate: l.gate, ago: l.ago } } : {}; };
/** What the server says about the city, or null for everything else. Nothing that comes from the network is believed. */
export function readCity(raw: unknown): CityMessage | null {
  let m: { t?: unknown; day?: unknown; districts?: unknown; you?: unknown; people?: unknown; all?: unknown; from?: unknown; say?: unknown; seed?: unknown; side?: unknown; foe?: unknown; look?: unknown; crowd?: unknown; acts?: unknown; act?: unknown; at?: unknown; f?: unknown; m?: unknown; s?: unknown; who?: unknown; x?: unknown; z?: unknown; now?: unknown; link?: unknown; eggs?: unknown; hulls?: unknown; mates?: unknown; lounge?: unknown; pillion?: unknown; seats?: unknown; no?: unknown; ago?: unknown; n?: unknown; fests?: unknown; sum?: unknown; goal?: unknown; by?: unknown; file?: unknown; gone?: unknown; votes?: unknown; last?: unknown; hour?: unknown; law?: unknown; won?: unknown; paid?: unknown; shard?: unknown; ok?: unknown; id?: unknown; state?: unknown; seen?: unknown; began?: unknown; time?: unknown } | null;
  try { m = JSON.parse(String(raw)) as typeof m; } catch { return null; }
  if (m?.t === 'city' && id(m.you) && Array.isArray(m.people) && m.people.length <= MOST) {
    const people = m.people as Partial<Fellow>[];
    return people.every((p) => p && id(p.id) && typeof p.name === 'string' && p.name.length <= 20 && typeof p.look === 'string' && p.look.length <= 400) ? { t: 'city', you: m.you, people: people as Fellow[], ...(m.crowd === 1 ? { crowd: true as const } : {}), ...(m.acts === 1 ? { acts: true as const } : {}), ...(num(m.now, 1e15) ? { now: m.now } : {}), ...(m.link === 1 ? { link: true as const } : {}), ...(m.eggs === 1 ? { eggs: true as const } : {}), ...(m.hulls === 1 ? { hulls: true as const } : {}), ...(m.mates === 1 ? { mates: true as const } : {}), ...(m.lounge === 1 ? { lounge: true as const } : {}), ...(m.pillion === 1 ? { pillion: true as const } : {}), ...(m.fests === 3 ? { fests: true as const } : {}), ...lawIn(m.law), ...(typeof m.shard === 'string' && /^B\d{1,3}$/.test(m.shard) ? { shard: m.shard } : {}) } : null;
  }
  if (m?.t === 'egg') return word(m.id) && num(m.ago, 60_000) && m.ago >= 0 && id(m.n) ? { t: 'egg', id: m.id, ago: m.ago, n: m.n } : null;
  if (m?.t === 'fest') { const few = (v: unknown): v is number => num(v, 999) && v >= 0, or = (v: unknown, most: number) => v === undefined || (num(v, most) && v >= 0); return num(m.n, 1e9) && few(m.sum) && few(m.goal) && m.goal > 0 && or(m.by, 1e9) && or(m.file, 999) && (m.gone === undefined || (Array.isArray(m.gone) && m.gone.length < 1000 && m.gone.every(few))) && (m.votes === undefined || (Array.isArray(m.votes) && m.votes.length === 3 && m.votes.every(few))) && or(m.won, 999) && or(m.paid, 999) ? { t: 'fest', n: m.n, sum: m.sum, goal: m.goal, ...(m.by !== undefined && { by: m.by as number }), ...(m.file !== undefined && { file: m.file as number }), ...(m.gone !== undefined && { gone: m.gone as number[] }), ...(m.votes !== undefined && { votes: m.votes as Votes }), ...(m.won !== undefined && { won: m.won as number }), ...(m.paid !== undefined && { paid: m.paid as number }) } : null; }
  if (m?.t === 'tally') { const { votes, last, hour } = m, all = (v: unknown): v is number[] => Array.isArray(v) && v.length === QUARTERS.length && v.every((n) => Number.isInteger(n) && num(n, 1e9) && n >= 0); return id(hour) && num(hour, 1e9) && all(votes) && all(last) ? { t: 'tally', tally: { hour, votes, last } } : null; }
  if (m?.t === 'daily') { const { day, n } = m, all = n as Record<string, unknown> | null; return id(day) && num(day, 1e6) && !!all && typeof all === 'object' && !Array.isArray(all) ? { t: 'daily', day, n: Object.fromEntries(COUNTED.filter((d) => id(all[d]) && num(all[d], 1e9)).map((d) => [d, all[d] as number])) } : null; }
  if (m?.t === 'revival') return { t: 'revival', districts: parseLife(m.districts) };
  if (m?.t === 'me') return { t: 'me', ok: m.ok === true };
  if (m?.t === 'mission') return typeof m.id === 'string' && m.id.length <= 60 && typeof m.state === 'string' && /^[A-Z_]{3,20}$/.test(m.state) && Array.isArray(m.seen) && m.seen.length <= 10 && m.seen.every((v) => v === 0 || v === 1) ? { t: 'mission', id: m.id, state: m.state, seen: m.seen as number[], ...(num(m.began, 1e15) && { began: m.began }), ...(num(m.time, 1e15) && { time: m.time }) } : null;
  if (m?.t === 'at' && Array.isArray(m.all) && m.all.length <= MOST) {
    const all = m.all as unknown[][];
    if (!all.every((a) => Array.isArray(a) && id(a[0]) && num(a[1], 5000) && num(a[2], 5000) && num(a[3], 5000) && num(a[4], 7) && num(a[5], 200) && (a[6] === 0 || a[6] === 1))) return null;
    return { t: 'at', ...(num(m.now, 1e15) && { now: m.now }), all: (all as number[][]).map(([id, x, y, z, heading, speed, g, r]) => ({ id, x, y, z, heading, speed, grounded: g === 1, ...rideOf(r) })) };
  }
  if (m?.t === 'kerb' && Array.isArray(m.all) && m.all.length <= 60) {
    const all = m.all as number[][];
    if (!all.every((a) => Array.isArray(a) && (a.length === 3 || a.length === 7) && a.every((v) => num(v, 5000)) && KERBS[a[0]])) return null;
    return { t: 'kerb', all: all.map(([k, x, z, ...at]) => ({ kind: KERBS[k]!, x, z, at: at.length ? new Float32Array([...at, 1, 1, 0, 0.5]) : null })) };
  }
  if (m?.t === 'hulls' && Array.isArray(m.all) && m.all.length <= MOST) {
    const all = m.all as number[][];
    if (!all.every((a) => Array.isArray(a) && (a.length === 2 || a.length === 6) && a.every((v) => num(v, 5000)) && LOOSE[a[0]] && Number.isInteger(a[1]) && a[1] >= 0)) return null;
    return { t: 'hulls', all: all.map(([k, n, ...at]) => ({ kind: LOOSE[k], n, at: at.length ? at : null })), ...(m.no === 1 ? { no: true as const } : {}) };
  }
  if (m?.t === 'with' && Array.isArray(m.all) && m.all.length <= MOST) {
    const all = m.all as [number, number][], { seats } = m, right = Array.isArray(seats) && seats.length === all.length && seats.every((s) => Number.isInteger(s) && s >= 0 && s < LOUNGE);
    return all.every((a) => Array.isArray(a) && a.length === 2 && a.every(id) && a[0] !== a[1]) ? { t: 'with', all, ...(right ? { seats: seats as number[] } : {}), ...(m.no === 1 ? { no: true as const } : {}) } : null;
  }
  if (m?.t === 'crowd' || m?.t === 'life') return id(m.from) && num(m.x, 5000) && num(m.z, 5000) && typeof m.all === 'string' && m.all.length <= 900 ? { t: m.t, from: m.from, x: m.x, z: m.z, all: m.all } : null;
  if (m?.t === 'act' && id(m.from)) {
    if (m.act === null) return { t: 'act', from: m.from, act: null };
    if (!Array.isArray(m.act) || !word(m.act[0]) || (m.act.length !== 3 && m.act.length !== 7) || !m.act.slice(1).every((v) => num(v, 9999))) return null;
    const [clip, frame, runs, s, a, r, T] = m.act as [string, ...number[]];
    return { t: 'act', from: m.from, act: { play: { clip, frame, ...(m.act.length === 7 && { attack: { s, a, r, T } }) }, runs: runs === 1 } };
  }
  if (m?.t === 'bout' && id(m.from)) {
    if (m.at === null) return { t: 'bout', from: m.from, now: null };
    const list = (v: unknown, n: number, most: number) => Array.isArray(v) && v.length === n && v.every((e) => num(e, most)), two = (v: unknown, is: (e: unknown) => boolean) => Array.isArray(v) && v.length === 2 && v.every(is);
    if (!list(m.at, 5, 5000) || !two(m.f, (r) => list(r, ROW, 9999)) || !two(m.m, word) || !two(m.s, (s) => s === null || (Array.isArray(s) && s.length === 2 && word(s[0]) && num(s[1], 9999)))) return null;
    return { t: 'bout', from: m.from, now: { at: m.at as number[], f: m.f as [Row, Row], m: m.m as Standing['m'], s: m.s as Standing['s'], ...(typeof m.foe === 'string' && m.foe.length <= 400 && { foe: m.foe }), ...(id(m.who) && { who: m.who }) } };
  }
  if (m?.t === 'duel') return id(m.from) && SAYS.includes(m.say as Say) ? { t: 'duel', from: m.from, say: m.say as Say } : null;
  if (m?.t === 'match') return Number.isInteger(m.seed) && num(m.seed, 0xffffffff) && m.seed >= 0 && (m.side === 0 || m.side === 1) && id(m.foe) && typeof m.look === 'string' && m.look.length <= 400 ? { t: 'match', seed: m.seed, side: m.side, foe: m.foe, look: m.look } : null;
  const fight = m && parseServerMessage(String(raw), { fighters: [], arenas: [] });
  return fight?.t === 'input' || fight?.t === 'check' || fight?.t === 'peer-left' ? fight : null;
}

/** Milliseconds everybody else is shown behind the time they are really in, so that the next place is already known; and from which on somebody has stood still in between. */
export const BEHIND = 250;
const PAUSE = 350, STEP = 100;
/** Milliseconds between two messages that the line has held back and lets go together. */
const BURST = 30;
/** Metres nobody makes between two messages that come in time. */
const LEAP = 15;
/** Milliseconds after which even somebody on the move has stood still in between, and for which a ride goes straight on when nothing is heard. */
const LOST = 2000, GLIDE = 400;
/** Whoever is on the move is heard of all the time: a gap is the fault of the line. A taxi flies, but its passenger does not walk. */
const moves = (a: At) => a.ride === 'taxi' || a.speed > 0.05;
/** The way of somebody else, from the places that come ten times a second. */
export class Track {
  /** `came`: when it was heard of, which is later than `t` for what has been held back */
  private readonly past: (At & { t: number; came: number })[] = [];
  /** the place before the first one that is kept */
  private was: (At & { t: number }) | null = null;
  add(at: At, now: number) {
    const { past } = this, last = past.at(-1), gap = last ? now - last.t : 0;
    if (last && Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z) > LEAP * Math.max(1, Math.min(4, gap / STEP))) { past.length = 0; this.was = null; }
    // who stands says nothing: the step that follows is not as long as the rest before it
    else if (last && gap > (moves(last) ? LOST : PAUSE)) past.push({ ...last, t: now - STEP, came: last.came });
    past.push({ ...at, t: now, came: now });
    // what comes all at once has not happened all at once
    let first = past.length - 1;
    while (first > 0 && past[first].came - past[first - 1].came < BURST) first--;
    const n = past.length - first, before = past[first - 1] ?? this.was;
    if (n > 1) { const from = Math.max(before?.t ?? 0, now - n * STEP); for (let i = 0; i < n; i++) past[first + i].t = from + ((now - from) * (i + 1)) / n; }
  }
  get last(): At | null { return this.past.at(-1) ?? null; }
  at(now: number): At | null {
    const { past } = this, t = now - BEHIND;
    while (past.length > 1 && past[1].t <= t) this.was = past.shift()!;
    const [a, b] = past, { was } = this;
    if (!a) return null;
    if (!b && a.ride && moves(a) && was && t > a.t) { const k = Math.min(GLIDE, t - a.t) / (a.t - was.t); return { ...a, x: a.x + (a.x - was.x) * k, y: a.y + (a.y - was.y) * k, z: a.z + (a.z - was.z) * k }; }
    // who gets out of something that stands says so once, and then nothing until they are out
    if (!b || t <= a.t) return b ? a : { ...a, speed: 0, grounded: a.grounded || !a.ride || a.speed >= 0.05 };
    const k = (t - a.t) / (b.t - a.t), mix = (u: number, v: number) => u + (v - u) * k, turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
    return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), heading: a.heading + turn * k, speed: mix(a.speed, b.speed), grounded: a.grounded && b.grounded, ride: a.ride, car: a.car };
  }
}

/** Milliseconds until a lost line is tried again, and the longest wait: it doubles as long as nobody answers. */
const AGAIN = 5000, LATEST = 80_000;
/** Who one is, and `build`: what one calculates a fight with. */
export interface Card { name: string; look: string; build: string }
/** The line to everybody else in the city. It comes back by itself; without a server one is alone. */
export class CityLink {
  private ws: WebSocket | null = null;
  private timer = 0;
  private wait = AGAIN;
  private gone = false;
  private me: Card;
  /** the city one was in, to come back there; and whether this server knows profiles: an older one takes `me` for a mistake */
  private shard: string | null = null; private knows = false;
  /** `token`: the login of the player's profile, which only the server gets */
  constructor(private readonly url: string, me: Card, private readonly on: (m: CityMessage | null) => void, private token: string | null = null) { this.me = me; this.open(); }
  private open() {
    const ws = this.ws = new WebSocket(this.url);
    this.knows = false;
    ws.onopen = () => this.enter(this.shard ? { shard: this.shard } : {});
    ws.onmessage = (e) => {
      const m = readCity(e.data); if (!m || this.gone) return;
      this.wait = AGAIN;
      if (m.t === 'city') { this.shard = m.shard ?? null; if (m.link && !this.knows) { this.knows = true; if (this.token) this.send({ t: 'me', token: this.token }); } }
      this.on(m);
    };
    ws.onclose = () => { if (this.gone) return; this.on(null); this.timer = window.setTimeout(() => this.open(), this.wait); this.wait = Math.min(this.wait * 2, LATEST); };
  }
  send(m: object) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  private enter(wish: { shard?: string; friend?: string } = {}) { this.send({ t: 'city', protocol: PROTOCOL, ...this.me, ...wish }); }
  /** After a login or a logout. */
  sign(token: string | null) { if (token === this.token) return; this.token = token; if (this.knows) this.send({ t: 'me', token }); }
  /** Into the city in which somebody with this nickname is; false where nobody can be found by name. */
  follow(friend: string): boolean { if (!this.knows || !this.token) return false; this.enter({ friend }); return true; }
  /** Goes on as somebody else. */
  dress(me: Card) { this.me = me; this.enter(); }
  move({ x, y, z, heading, speed, grounded, ride, car }: At) {
    const cut = (v: number) => Math.round(v * 100) / 100;
    this.send({ t: 'at', at: [cut(x), cut(y), cut(z), cut(Math.atan2(Math.sin(heading), Math.cos(heading))), cut(speed), grounded ? 1 : 0, ...(ride ? [rideNumber(ride, car)] : [])] });
  }
  close() { this.gone = true; clearTimeout(this.timer); this.ws?.close(); }
}
