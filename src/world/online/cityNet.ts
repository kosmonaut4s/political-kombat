import { onlineUrl } from '@/game/net/OnlineClient';
import { parseServerMessage, PROTOCOL, type ServerMessage } from '@/game/net/protocol';

/** Where somebody is: metres, radians, metres a second. */
export interface At { x: number; y: number; z: number; heading: number; speed: number; grounded: boolean }
export interface Fellow { id: number; name: string; /** StoryAvatar as JSON; whoever reads it has to check it */ look: string }
/** What somebody says about a duel: they ask, or it comes to nothing. `wait`: one has only just asked. */
const SAYS = ['ask', 'no', 'gone', 'version', 'wait'] as const;
export type Say = typeof SAYS[number];
export interface Match { t: 'match'; seed: number; side: 0 | 1; /** number of the other one */ foe: number; look: string }
export type CityMessage = { t: 'city'; you: number; people: Fellow[] } | { t: 'at'; all: (At & { id: number })[] }
  | { t: 'duel'; from: number; say: Say } | Match | Extract<ServerMessage, { t: 'input' | 'check' | 'peer-left' }>;

/** While the game is being developed, the server on the same computer, also for a phone in the same network. */
export const cityUrl = (): string => (import.meta.env.DEV ? `ws://${location.hostname}:8080` : onlineUrl());

const MOST = 20, num = (v: unknown, most: number): v is number => typeof v === 'number' && Math.abs(v) <= most, id = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
/** What the server says about the city, or null for everything else. Nothing that comes from the network is believed. */
export function readCity(raw: unknown): CityMessage | null {
  let m: { t?: unknown; you?: unknown; people?: unknown; all?: unknown; from?: unknown; say?: unknown; seed?: unknown; side?: unknown; foe?: unknown; look?: unknown } | null;
  try { m = JSON.parse(String(raw)) as typeof m; } catch { return null; }
  if (m?.t === 'city' && id(m.you) && Array.isArray(m.people) && m.people.length <= MOST) {
    const people = m.people as Partial<Fellow>[];
    return people.every((p) => p && id(p.id) && typeof p.name === 'string' && p.name.length <= 20 && typeof p.look === 'string' && p.look.length <= 400) ? { t: 'city', you: m.you, people: people as Fellow[] } : null;
  }
  if (m?.t === 'at' && Array.isArray(m.all) && m.all.length <= MOST) {
    const all = m.all as unknown[][];
    if (!all.every((a) => Array.isArray(a) && id(a[0]) && num(a[1], 5000) && num(a[2], 5000) && num(a[3], 5000) && num(a[4], 7) && num(a[5], 200) && (a[6] === 0 || a[6] === 1))) return null;
    return { t: 'at', all: (all as number[][]).map(([id, x, y, z, heading, speed, g]) => ({ id, x, y, z, heading, speed, grounded: g === 1 })) };
  }
  if (m?.t === 'duel') return id(m.from) && SAYS.includes(m.say as Say) ? { t: 'duel', from: m.from, say: m.say as Say } : null;
  if (m?.t === 'match') return Number.isInteger(m.seed) && num(m.seed, 0xffffffff) && m.seed >= 0 && (m.side === 0 || m.side === 1) && id(m.foe) && typeof m.look === 'string' && m.look.length <= 400 ? { t: 'match', seed: m.seed, side: m.side, foe: m.foe, look: m.look } : null;
  const fight = m && parseServerMessage(String(raw), { fighters: [], arenas: [] });
  return fight?.t === 'input' || fight?.t === 'check' || fight?.t === 'peer-left' ? fight : null;
}

/** Milliseconds everybody else is shown behind the time they are really in, so that the next place is already known; and from which on somebody has stood still in between. */
const BEHIND = 250, PAUSE = 350, STEP = 100;
/** Metres nobody walks between two messages. */
const LEAP = 15;
/** The way of somebody else, from the places that come ten times a second. */
export class Track {
  private readonly past: (At & { t: number })[] = [];
  add(at: At, now: number) {
    const { past } = this, last = past.at(-1);
    if (last && Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z) > LEAP) past.length = 0;
    // who stands says nothing: the step that follows is not as long as the rest before it
    else if (last && now - last.t > PAUSE) past.push({ ...last, t: now - STEP });
    past.push({ ...at, t: now });
  }
  get last(): At | null { return this.past.at(-1) ?? null; }
  at(now: number): At | null {
    const { past } = this, t = now - BEHIND;
    while (past.length > 1 && past[1].t <= t) past.shift();
    const [a, b] = past;
    if (!a) return null;
    if (!b || t <= a.t) return b ? a : { ...a, speed: 0, grounded: true };
    const k = (t - a.t) / (b.t - a.t), mix = (u: number, v: number) => u + (v - u) * k, turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
    return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), heading: a.heading + turn * k, speed: mix(a.speed, b.speed), grounded: a.grounded && b.grounded };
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
  constructor(private readonly url: string, me: Card, private readonly on: (m: CityMessage | null) => void) { this.me = me; this.open(); }
  private open() {
    const ws = this.ws = new WebSocket(this.url);
    ws.onopen = () => this.enter();
    ws.onmessage = (e) => { const m = readCity(e.data); if (m && !this.gone) { this.wait = AGAIN; this.on(m); } };
    ws.onclose = () => { if (this.gone) return; this.on(null); this.timer = window.setTimeout(() => this.open(), this.wait); this.wait = Math.min(this.wait * 2, LATEST); };
  }
  send(m: object) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  private enter() { this.send({ t: 'city', protocol: PROTOCOL, ...this.me }); }
  /** Goes on as somebody else. */
  dress(me: Card) { this.me = me; this.enter(); }
  move({ x, y, z, heading, speed, grounded }: At) {
    const cut = (v: number) => Math.round(v * 100) / 100;
    this.send({ t: 'at', at: [cut(x), cut(y), cut(z), cut(Math.atan2(Math.sin(heading), Math.cos(heading))), cut(speed), grounded ? 1 : 0] });
  }
  close() { this.gone = true; clearTimeout(this.timer); this.ws?.close(); }
}
