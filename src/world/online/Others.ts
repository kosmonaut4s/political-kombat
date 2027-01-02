import type { Told } from '../city/life';
import { Matrix4, type Object3D, type Sprite, Vector3 } from 'three';
import { buildFighterDef } from '@/game/characters/derive';
import { avatarName, type StoryAvatar } from '@/game/characters/storyAvatar';
import type { MatchState } from '@/game/combat/types';
import type { Play } from '@/game/animation/Animator';
import { audio } from '@/game/audio/AudioManager';
import { pruneModels } from '@/game/engine/assets';
import { buildWord } from '@/game/net/stamp';
import { createBufferedTransport, type NetTransport } from '@/game/net/transport';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityId } from '@/game/rendering/quality';
import { useStyle } from '@/store/style';
import { Walker } from '../actor/Walker';
import { titleOf, untitled, withWorn, type Worn, wornOf } from '../actor/wear';
import type { Ground } from '../core/Ground';
import { floor, type Mover } from '../core/mover';
import { sign, SIGN, warm } from '../fight/Rivals';
import { nearMemorial, type Spot } from '../fight/spot';
import { BERTHS, guestOf, type Held, held, hold, lay, LOUNGE, postOf, seatIn, TRAM_DOOR } from '../play/cabin';
import { ashore, atDoor, beside, BESIDE_TRAM, type Climb, climbOn, during, platform, sided } from '../play/climb';
import { LANDS, type River } from '../play/hull';
import { Bearing, DRIVES } from '../play/drive';
import { type Cab, hasDoor, hasPillion, isBoat, isCar, isHull, isShut, isSky, type Gates, type Host, type Lent, type Pose, type Ride, takesGuests } from '../play/seat';
import { Fellow } from '../under/Rider';
import type { Extra, View } from '../WorldSession';
import { pack, unpack } from '../people/share';
import { packRows, unpackRows } from './creatures';
import type { Deeds } from '../guide/bulletin';
import type { Heard } from '../guide/poll';
import type { Tally } from '../guide/quarters';
import { keepOut } from '../guide/Taxi';
import { calm, configOf } from '../fight/passerby';
import { GUARD } from '../fight/moves';
import { Bout, foeOf, rowOf, sceneOf, spotRow, type Standing } from './Bout';
import { type At, type Act, actMessage, BEHIND, type CityMessage, CityLink, hullMessage, type Hunted, kerbMessage, type Match, type Progress, type Riding, type Say, Track } from './cityNet';

/** How many of the others have a figure at once: the nearest ones. */
const MOST: Record<QualityId, number> = { LOW: 4, MEDIUM: 8, HIGH: 12, ULTRA: 19 };
/** Metres within which somebody has a figure, how much nearer another one must be to get it instead, and within which a name can be read. */
const SEES = 80, KEEPS = 8, NAMED = 40;
/** Seconds between two messages about oneself, and between two looks at who is near. */
const TELLS = 0.1, LOOK = 0.25;
const FRAME = new Matrix4();
/** Seconds between two messages about the people around the player, and metres from the player at which somebody else sees none of them any more. */
const STREETS = 0.2, EARS = 200;
/** Every how many pictures of a fight the others hear of it, and with every how many of those of the opponent; metres from which one can watch, and hears a blow. */
const FIGHT = 4, FOE = 30, WATCH = 25, HEARS = 25;

/** Seconds of getting in or out that one picture shows at most: on a slow device it takes longer, but nobody jumps. */
const SLOW = 0.2;
interface Other { readonly id: number; /** in the trains below the city */ readonly rail: Fellow; name: string; look: string; readonly track: Track; walker: Walker | null; sign: Sprite | null; awake: boolean; d: number; /** what is under them */ lent: Lent | null; /** how that lies on the road, and which car it is */ bearing: Bearing | null; /** and how it holds them */ post: { kind: Ride; /** beside the driver */ guest: boolean; /** and in which seat */ place: number; held: Held | null; /** getting in or out */ climb: Climb | null } | null; /** where they stood last without a ride */ stood: { x: number; y: number; z: number; heading: number; t: number } | null; car: number; readonly cab: Cab; /** what their body has done lately, and the fight they are in */ readonly acts: { t: number; act: Act | null }[]; bout: Bout | null; /** with whom they ride along, and with whom from when on: it is shown as late as everything else */ by: number | null; readonly plans: { t: number; by: number | null }[]; /** the picture in which the car was moved last */ steered: number }
/** The style goes with the look: both together are what somebody fights with. */
const lookOf = (a: StoryAvatar, worn: Worn) => withWorn({ ...a, style: useStyle.getState().style }, worn);
const card = (a: StoryAvatar, nick: string, worn: Worn) => ({ name: (nick || avatarName(a)).slice(0, 20), look: lookOf(a, worn), build: buildWord(__APP_VERSION__) });
/** Below this height somebody is under the city: its deepest stairs end above it, the highest floor of a station lies below. */
const DEEP = -7;
/** Metres from a car within which its driver can take one along, metres a second at most, and milliseconds after which somebody who has got out stands beside it for sure. */
const LIFT = 2.5, STANDS = 0.4, OUT = 150; /** the same for the airship: from its middle, and how slow it has to be */ const BELOW = 16, HOVERS = 2.5;
/** Milliseconds a challenge can be accepted; the server waits just as long. */
const ASKS = 20_000;

/** Everybody else who walks through the city at the same moment. Nobody runs into them. */
export class Others implements Extra {
  /** called when somebody comes or goes; null without a connection */
  onCount: ((n: number | null, /** which of several cities this is */ shard?: string) => void) | null = null;
  onMission: ((m: Progress) => void) | null = null;
  /** Whom somebody does not want to see who has no profile: only until the page is closed, and only here. */
  private static readonly muted = new Set<string>();
  private readonly all = new Map<number, Other>();
  /** Somebody asks for a fight or says how it stands with one's own question. */
  onDuel: ((name: string, say: Say) => void) | null = null;
  onMatch: ((m: Match, name: string) => void) | null = null;
  /** The other one of a fight is gone, or the line is. */
  onLeft: (() => void) | null = null;
  readonly transport: NetTransport = createBufferedTransport((from, masks, ack) => this.link?.send({ t: 'input', from, masks, ack }), (frame, hash) => this.link?.send({ t: 'check', frame, hash }));
  private asked: { id: number; until: number } | null = null;
  private link: CityLink | null = null;
  private time = 0;
  private tell = 0;
  /** what the player sits on or in just now, and the city that has the same for the others */
  mine: () => Riding = () => null;
  /** the player is just getting out. The others read it from a ride that stands still and is not on the ground, so that no message had to change */
  leaves: () => boolean = () => false;
  /** which car of the traffic that is */
  car: () => number = () => 0;
  view: Pick<View, 'fx' | 'props' | 'cars' | 'rides' | 'sky' | 'people' | 'life' | 'stage'> | null = null;
  /** what the body of the player does in a fight in the street */
  act: () => Play | null = () => null;
  /** a fighter of the city is in a fight of somebody else, or is back */
  onRival: ((id: string, away: boolean) => void) | null = null;
  /** the server is new enough for fights and for what floats over the places */
  get tells(): boolean { return this.acts; }
  private acts = false; private did: Play | null = null; private rounds = 0; private staged: Bout | null = null;
  /** the server knows of boats and trams; an older one would show somebody on foot in the river, and closes the line for what it does not know */
  private hulls = false; /** in this city it has not been said yet what the player drives */ private fresh = true; private shard: string | undefined; /** somebody else was faster at a boat or a tram */ onRefused: (() => void) | null = null;
  /** the own number, once the server has said that it passes on the people in the streets */
  private self = 0; private street = 0; private beasts = 0;
  /** The time of the server in milliseconds, whenever it is heard; null without one. */
  onTime: ((now: number | null) => void) | null = null;
  /** the time of the city at which the trains are drawn */
  day: () => number = () => 0;
  /** How far the districts are, when one joins and whenever that changes. */
  onRevival: ((all: Told[]) => void) | null = null;
  /** Something odd in the street has begun, for everybody: see Eggs. */
  onEgg: ((id: string, ago: number, n: number) => void) | null = null;
  /** the piggy bank on the square: how it stands, and the own number */
  onFest: ((m: Hunted, self: number) => void) | null = null;
  /** what was decided in this city before one came in, and still holds: the number of the vote, the door that won, seconds since then */
  onLaw: ((law: NonNullable<Extract<CityMessage, { t: 'city' }>['law']>) => void) | null = null;
  /** How the districts stand, when one comes in and whenever somebody has voted; null when the server is gone. */
  onTally: ((t: Tally | null) => void) | null = null;
  /** What the server said last of both. It says it as soon as the line is open, and that is long before the city is there and somebody listens. */
  tally: Tally | null = null; daily: { day: number; n: Deeds } | null = null;
  /** What everybody has done on the day before, for the news. */
  onDaily: ((all: { day: number; n: Deeds }) => void) | null = null;
  /** The player has done something where they are; `what` it was, when it is counted for the news of the next day. */
  vote(what?: Heard) {
    // two parts of the game hear of the same deed, and one message is enough for both
    if (!this.voted) queueMicrotask(() => { this.link?.send({ t: 'tally', what: this.voted?.what }); this.voted = null; }); this.voted = { what: what ?? this.voted?.what };
  }
  private voted: { what?: Heard } | null = null;
  fest(n: number, file?: number) { this.link?.send({ t: 'fest', n, file }); }
  /** Where somebody else is. */
  whereIs(id: number): { x: number; y: number; z: number } | null { return this.all.get(id)?.track.last ?? null; }
  /** The player has set it off. A server that does not know this hears nothing. */
  egg(id: string) { if (this.eggs) this.link?.send({ t: 'egg', id }); }
  private eggs = false;
  /** the server knows of the piggy bank */
  hunts = false;
  /** the server knows who rides along; the own number; and passenger and driver as it has said last */
  private mated = false; private lounge = false; private pillion = false; private chairs = new Map<number, number>(); private you = 0; private mates = new Map<number, number>(); private host: (Host & { state: Host['state']; id: number }) | null = null;
  /** The car of the player, for whoever sits beside them. */
  own: () => Pose | null = () => null;
  /** Nothing is above them: nobody is fetched out of a house or from below a bridge. */
  private open(x: number, y: number, z: number): boolean { let open = true; this.ground.near(x, z, 0.4, (s) => { if (s.top > y + 2.5) open = false; }); return open; }
  /** The nearest car that stands and has a free seat beside or behind its driver, or the airship that somebody flies above the player and that has room in its lounge. */
  lift(): { id: number; name: string; up: boolean } | null {
    const { x, y, z } = this.mover; if (!this.mated || this.hidden || calm(x, z)) return null; let best: Other | null = null, least = LIFT;
    for (const o of this.all.values()) {
      const at = o.track.last; /* in a quiet place nobody gets in, so nobody is asked to either */ if (at && calm(at.x, at.z)) continue; if (at?.ride === 'sky-ship') {
        const far = Math.hypot(x - at.x, z - at.z); if (this.lounge && far < BELOW && at.y - y > 8 && at.speed < HOVERS && [...this.mates.values()].filter((by) => by === o.id).length < LOUNGE && this.open(x, y, z)) return { id: o.id, name: o.name, up: true };
        continue;
      }
      if (at && this.pillion && isHull(at.ride)) {
        // from the bank, or near one of the doors of a tram
        if (o.post?.kind !== at.ride || o.post.climb || at.speed > STANDS || !at.grounded || this.mates.has(o.id) || [...this.mates.values()].filter((by) => by === o.id).length >= BERTHS[at.ride]) continue;
        const here = { x: at.x, y: at.y, z: at.z, yaw: at.heading }, dx = x - at.x, dz = z - at.z, s = Math.sin(at.heading), c = Math.cos(at.heading), wide = Math.abs(dx * c - dz * s), l = dx * s + dz * c, far = at.ride === 'tram' ? (Math.abs(y - at.y) < 1 ? Math.hypot(Math.max(0, wide - BESIDE_TRAM), l - TRAM_DOOR.z) : Infinity) : ashore(here, { x, y, z }) ? 1 : Infinity;
        if (far < least) { least = far; best = o; } continue;
      }
      if (!at || !(hasDoor(at.ride) || (this.pillion && hasPillion(at.ride))) || !guestOf(at.ride) || /* seen at the wheel already, everything is shown a moment late */ o.post?.kind !== at.ride || o.post.climb || at.speed > STANDS || !at.grounded || Math.abs(at.y - y) > 1.2 || [...this.mates].some((m) => m.includes(o.id))) continue;
      const d = DRIVES[at.ride], s = Math.sin(at.heading), c = Math.cos(at.heading), dx = x - at.x, dz = z - at.z, far = Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - d.wide), Math.max(0, Math.abs(dx * s + dz * c) - d.long - d.wide)); if (far < least) { least = far; best = o; }
    }
    return best && { id: best.id, name: best.name, up: false };
  }
  /** Rides along with that one: asks for the seat, and says where the car is in every picture. */
  along(id: number): Host | null {
    const kind = this.all.get(id)?.track.last?.ride; if (!takesGuests(kind)) return null; const seat = () => this.chairs.get(this.you) ?? 0;
    const host: NonNullable<Others['host']> = { id, kind, get seat() { return seat(); }, state: 'free', door: 0, within: false, sits: false, pose: (dt) => { const o = this.all.get(id), p = o ? this.steer(o, dt) : null; return p?.kind === kind ? p : null; },
      ask: () => { host.state = 'asked'; this.link?.send({ t: 'with', of: id }); }, leave: () => { if (host.state === 'asked' || host.state === 'ours') this.link?.send({ t: 'with', of: null }); host.state = 'gone'; if (this.host === host) this.host = null; } };
    return (this.host = host);
  }
  private seats(all: readonly (readonly [number, number])[], no = false, seats: readonly number[] = []) {
    const { host } = this, now = performance.now() + BEHIND; this.mates = new Map(all); this.chairs = new Map(all.map(([id], i) => [id, seats[i] ?? 0]));
    for (const o of this.all.values()) { const by = this.mates.get(o.id) ?? null; if ((o.plans.at(-1) ?? o).by !== by) o.plans.push({ by, t: now + (by === null ? OUT : 0) }); }
    if (host) host.state = this.mates.get(this.you) === host.id ? 'ours' : host.state === 'ours' ? 'gone' : no && host.state === 'asked' ? 'no' : host.state;
  }
  /** one moment for the whole picture: whoever is taken along asks for the car before everybody is drawn */
  private now = 0; private begun = false;
  private begin(): number { if (!this.begun) { this.begun = true; this.now = performance.now(); } return this.now; }
  /** Where the car of somebody is in this picture; null when they drive none. */
  private steer(o: Other, dt: number): Pose | null {
    const now = this.begin(), at = o.track.at(now), kind = at?.ride; if (!at || !takesGuests(kind)) return null;
    if (o.bearing?.kind !== kind) o.bearing = new Bearing(kind); const b = o.bearing; const { x, y, z, heading: yaw, speed } = at; if (o.steered !== now) {
      o.steered = now; b.update(dt, at, this.ground);
      // a boat has its place from the water, a tram from its rails: it is put there first, and everybody in it into it
      if (isHull(kind) && o.lent?.kind === kind) o.lent.lead(x, y, z, yaw, () => undefined, b, yaw, o.post?.held, this.sitter(o.id));
    }
    return { kind, x, y, z, yaw, speed, b, lies: (isHull(kind) && o.lent?.kind === kind ? o.lent.lies : null) ?? { x, y: isCar(kind) ? y + DRIVES[kind].float + b.rise : y, z, yaw, pitch: b.pitch, bank: -b.roll }, out: this.quits(o, kind, at) };
  }
  /** They are getting out: they stand, and say that they are not on the ground. In the air that is no wonder, so what flies has to stand on something, also in the newest message: at take-off it still does for one picture. */
  private quits(o: Other, ride: Ride, { x, y, z, grounded, speed }: At): boolean { return !grounded && speed < 0.05 && (!isSky(ride) || (ride === 'sky-car' && Math.abs((o.track.last?.y ?? y) - y) < 0.04 && Math.abs(y - (floor(this.ground, x, y, z) ?? Infinity)) < 0.04)); }
  /** How far the door on the right of somebody's car is open: the player's own with 0. */
  gate(id = 0): number { if (this.host?.id === id) return this.host.door; id ||= this.you; for (const o of this.all.values()) if (o.by === id && o.post?.guest) return o.post.held?.door ?? 0; return 0; }
  /** What the car of somebody has to know about whoever sits beside them. */
  private sitter(id: number) { const mine = this.host?.id === id && this.host.sits; return { gate: this.gate(id), gates: this.gates(id), within: mine && this.host!.within, mine }; }
  /** The same for a boat or a tram, where several can get in and out at once, on both sides. */
  gates(id = 0): Gates {
    const all = this.host?.id === id ? [this.host.door] : []; id ||= this.you; for (const o of this.all.values()) if (o.by === id && o.post?.guest) all.push(sided(o.post.held)); return [Math.max(0, ...all), Math.max(0, ...all.map((v) => -v))];
  }
  private look = 0;
  private told = '';
  private busy = false;
  private gone = false;
  private hidden = false;
  private children = 0;

  constructor(private readonly url: string, private me: StoryAvatar, private readonly gr: GameRenderer, private root: Object3D, private readonly ground: Ground, private readonly mover: Mover) {}
  /** what the others call the player; without it the name of the figure */
  nick = '';
  private token: string | null = null;
  /** The login of the profile, or null after it has ended. */
  sign(token: string | null) { this.token = token; this.link?.sign(token); }
  follow(friend: string): boolean { return this.link?.follow(friend) ?? false; }
  dress(me: StoryAvatar) { this.me = me; this.link?.dress(card(me, this.nick, this.worn)); }
  private worn: Worn = {};
  /** What the player has on of the things from the shop. */
  wear(worn: Worn) { this.worn = worn; this.dress(this.me); }
  /** With the others, or alone: then nothing is sent and nobody sees one. */
  connect(on: boolean) {
    if (on === !!this.link || this.gone) return;
    if (on) { this.link = new CityLink(this.url, card(this.me, this.nick, this.worn), (m) => this.hear(m), this.token); return; }
    this.link!.close(); this.link = null; this.hear(null);
  }

  /** Whoever stands in front of one, or has just asked: their question can be answered from a little further away. */
  nearest(r: number): { id: number; name: string; x: number; z: number; asks: boolean } | null {
    const { asked } = this, waits = asked && asked.until > performance.now() ? asked.id : 0;
    let best: Other | null = null;
    for (const o of this.all.values()) if (!o.bout && !this.mates.has(o.id) && o.track.last?.ride !== 'taxi' && (o.id === waits ? o.d < r * 4 : o.d < r)) if (!best || (best.id !== waits && (o.id === waits || o.d < best.d))) best = o;
    const at = best?.track.last;
    return best && at ? { id: best.id, name: best.name, x: at.x, z: at.z, asks: best.id === waits } : null;
  }
  /** Everybody within so many metres, the nearest first. */
  around(r: number): { id: number; name: string }[] { return [...this.all.values()].filter((o) => o.d < r).sort((a, b) => a.d - b.d).map(({ id, name }) => ({ id, name })); }
  mute(id: number) { const o = this.all.get(id); if (!o) return; Others.muted.add(o.name + untitled(o.look)); this.leave(o); }
  /** Asks for a fight, or takes up the question of somebody else. */
  ask(id: number, say: 'ask' | 'yes') { this.transport.reset(); this.asked = null; this.link?.send({ t: 'duel', to: id, say, look: lookOf(this.me, {}) }); }
  /** The fight is over or has been left. */
  quit() { this.transport.reset(); this.onLeft = null; this.link?.send({ t: 'quit' }); }

  private hear(m: CityMessage | null) {
    if (!m) { for (const o of [...this.all.values()]) this.leave(o); this.told = ''; this.asked = null; this.seats([]); this.mated = false; this.self = 0; this.acts = this.eggs = this.hunts = false; this.did = null; this.view?.people?.crowd.with(0, null); this.alone(); this.onTime?.(null); this.tally = this.daily = null; this.onTally?.(null); this.onCount?.(null); this.onLeft?.(); return; }
    if (m.t === 'at') { if (m.now !== undefined) this.onTime?.(m.now); const now = performance.now(); for (const { id, ...at } of m.all) this.all.get(id)?.track.add(at, now); return; }
    if (m.t === 'crowd') { if (this.self && this.all.has(m.from)) this.view?.people?.crowd.hear(m.from, unpack(m.all, m.x, m.z)); return; }
    if (m.t === 'life') { if (this.self && this.all.has(m.from)) this.view?.life?.hear(m.from, unpackRows(m.all, m.x, m.z)); return; }
    if (m.t === 'act') { const o = this.all.get(m.from); if (o) { o.acts.push({ t: performance.now(), act: m.act }); if (o.acts.length > 40) o.acts.shift(); } return; }
    if (m.t === 'bout') { const o = this.all.get(m.from); if (o) this.bout(o, m.now); return; }
    if (m.t === 'kerb') { this.view?.props?.moved(m.all); this.view?.cars?.taken.moved(m.all); return; }
    if (m.t === 'hulls') { this.view?.rides?.moved(m.all); this.view?.sky?.taken.moved(m.all); if (m.no) this.onRefused?.(); return; }
    if (m.t === 'with') { this.seats(m.all, m.no, m.seats); return; }
    if (m.t === 'input') { this.transport.receiveInput(m.from, m.masks, m.ack); return; }
    if (m.t === 'check') { this.transport.receiveCheck(m.frame, m.hash); return; }
    if (m.t === 'peer-left') { this.onLeft?.(); return; }
    if (m.t === 'duel') { const o = this.all.get(m.from); if (o && m.say === 'ask') this.asked = { id: o.id, until: performance.now() + ASKS }; if (o) this.onDuel?.(o.name, m.say); return; }
    if (m.t === 'match') { this.asked = null; this.onMatch?.(m, this.all.get(m.foe)?.name ?? ''); return; }
    if (m.t === 'me') return;
    if (m.t === 'tally') { this.tally = m.tally; this.onTally?.(m.tally); return; }
    if (m.t === 'daily') { this.daily = { day: m.day, n: m.n }; this.onDaily?.(this.daily); return; }
    if (m.t === 'revival') { this.onRevival?.(m.districts); return; }
    if (m.t === 'egg') { this.onEgg?.(m.id, m.ago, m.n); return; }
    if (m.t === 'fest') { this.onFest?.(m, this.self); return; }
    if (m.t === 'mission') { this.onMission?.(m); return; }
    this.self = m.crowd ? m.you : 0; this.acts = !!m.acts; this.eggs = !!m.eggs; this.hunts = !!m.fests; if (m.now !== undefined) this.onTime?.(m.now); if (m.law) this.onLaw?.(m.law);
    if (this.self && this.view?.props) { this.view.props.onMove = (what) => this.link?.send(kerbMessage(what)); if (this.view.cars) this.view.cars.taken.onMove = this.view.props.onMove; }
    this.you = m.you; this.mated = !!m.mates; this.lounge = !!m.lounge; this.pillion = !!m.pillion; if (m.shard !== this.shard) this.seats([]);
    if (!this.hulls || m.shard !== this.shard) this.fresh = true; this.shard = m.shard; this.hulls = !!m.hulls; if (this.view?.rides) this.view.rides.onMove = this.hulls ? (b) => this.link?.send(hullMessage(b)) : null; if (this.view?.sky) this.view.sky.taken.onMove = this.view.rides?.onMove ?? null;
    const here = new Set(m.people.map((p) => p.id));
    for (const o of [...this.all.values()]) if (!here.has(o.id)) this.leave(o);
    for (const { id, name, look } of m.people) {
      const o = this.all.get(id);
      if (id === m.you) continue;
      if (Others.muted.has(name + untitled(look))) { if (o) this.leave(o); continue; }
      if (!o) this.all.set(id, { id, rail: new Fellow(), name, look, track: new Track(), walker: null, sign: null, awake: false, d: Infinity, lent: null, bearing: null, post: null, stood: null, car: 0, cab: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, solid: 0, morph: 0 }, acts: [], bout: null, by: this.mates.get(id) ?? null, plans: [], steered: 0 });
      else if (o.name === name && o.look !== look && o.awake && untitled(o.look) === untitled(look)) { o.look = look; this.named(o); } else if (o.look !== look || o.name !== name) { this.drop(o); Object.assign(o, { name, look }); }
    }
    // what was said before the server had let one in, nobody has heard
    this.told = ''; this.onCount?.(m.people.length, m.shard);
  }
  private park(cabs: readonly Cab[]) { if (this.view?.life) this.view.life.cabs = cabs; }
  /** The player goes below the city or comes back. Only those are seen who are on the same side. */
  dive(root: Object3D) { this.root = root; for (const o of this.all.values()) { if (o.bout) this.part(o); o.walker?.addTo(root); if (o.sign) root.add(o.sign); } this.children = -1; }
  private alone() { this.park([]); if (this.view?.props) this.view.props.onMove = null; if (this.view?.cars) this.view.cars.taken.onMove = null; if (this.view?.rides) this.view.rides.onMove = null; if (this.view?.sky) this.view.sky.taken.onMove = null; this.hulls = false; if (this.view?.life) this.view.life.others = []; }
  private leave(o: Other) { this.drop(o); this.all.delete(o.id); }

  update(dt: number, x: number, z: number) {
    this.time += dt;
    if ((this.tell -= dt) <= 0) {
      this.tell = TELLS;
      const { y, vx, vz, heading, grounded } = this.mover, at = { x, y, z, heading, speed: Math.hypot(vx, vz), grounded: grounded && !this.leaves(), ride: this.hulls || !(isHull(this.mine()) || isSky(this.mine())) ? this.mine() : null, car: this.car() }, text = JSON.stringify(at);
      if (text !== this.told) { this.told = text; this.link?.move(at); if (this.fresh && this.hulls) { this.fresh = false; this.view?.rides?.again(); this.view?.sky?.taken.again(); } }
    }
    this.show();
    const now = this.begin(), cabs: Cab[] = [], busy = new Set([...this.all.values()].flatMap((o) => (o.bout?.live && o.bout.who) || []));
    for (const o of this.all.values()) {
      const told = o.track.at(now), at = told && { ...told }, flies = at?.ride === 'taxi'; if (at && !flies && at.y < DEEP) o.rail.put(at, (BEHIND + 50) / 1000, this.day(), dt);
      o.d = at ? Math.hypot(at.x - x, at.z - z) : Infinity;
      while (o.plans.length && o.plans[0].t <= now) o.by = o.plans.shift()!.by;
      // how the robot turns into it and back is told with the creatures; whoever has not heard of it sees it come and go in half a second
      const cab = flies ? undefined : this.view?.life?.cabOf(o.id);
      if (at && flies) Object.assign(o.cab, { x: at.x, y: at.y, z: at.z, yaw: at.heading });
      if (cab) Object.assign(o.cab, { x: cab.x, y: cab.y, z: cab.z, yaw: cab.yaw, solid: cab.a, morph: cab.b });
      else { o.cab.solid = Math.max(0, Math.min(1, o.cab.solid + (flies ? dt : -dt) * 2)); o.cab.morph = o.cab.solid > 0 ? 1 : 0; }
      if (o.cab.morph > 0 && !this.hidden) { cabs.push(o.cab); if (this.mine() !== 'taxi' && this.mover.y > DEEP) keepOut(o.cab, this.mover); }
      // what flies high is seen from far away, long before its driver has a figure here
      const high = at && !this.hidden && isSky(at.ride) ? at.ride : null; if (isSky(o.lent?.kind) && (o.lent.kind !== high || o.car !== (at?.car ?? 0))) { o.lent.end(); o.lent = o.bearing = null; }
      if (at && high) { if (!isSky(o.lent?.kind)) { o.lent?.end(); o.car = at.car ?? 0; o.lent = this.view?.sky?.taken.lend(high, o.car) ?? null; o.bearing = new Bearing(high); } if (takesGuests(high)) this.steer(o, dt); else o.bearing?.update(dt, at, this.ground); if (o.bearing) o.lent?.lead(at.x, at.y, at.z, at.heading, () => undefined, o.bearing, at.heading, o.walker && o.awake && o.post?.kind === high ? o.post.held : null, this.sitter(o.id)); }
      if (!o.walker || !o.sign || !at) continue;
      if (o.bout?.over) this.part(o);
      if (o.bout?.live && !this.hidden && this.mover.y > DEEP) {
        o.d = Math.hypot(o.bout.spot.x - x, o.bout.spot.z - z);
        // a figure of another version may not know what it is told
        try { o.bout.update(dt, this.time, o.d, o.sign); } catch (e) { console.warn('Ein fremder Kampf ließ sich nicht zeigen.', e); this.part(o); }
        continue;
      }
      const on = o.awake && !this.hidden && !busy.has(o.id) && at.y < DEEP === this.mover.y < DEEP, k = Math.max(0.3, Math.min(1, (o.d + 3) / NAMED)), { view } = o.walker;
      view.group.parent!.visible = on && !flies && (!isShut(at.ride) || !!postOf(at.ride)); o.sign.visible = on && o.d < NAMED && !nearMemorial(at.x, at.z);
      const ride = !on || !at.ride || at.ride === 'taxi' || at.ride === 'bench' ? null : at.ride;
      if (o.lent && !isSky(o.lent.kind) && (o.lent.kind !== ride || (isShut(ride) && o.car !== (at.car ?? 0)))) { o.lent.end(); o.lent = null; if (o.bearing?.kind !== ride) o.bearing = null; }
      if (!on) continue;
      // whoever is taken along is where the car is, and not where they say
      const by = o.by === null || at.ride ? null : o.by, host = by === null ? null : by === this.you ? this.own() : this.all.has(by) ? this.steer(this.all.get(by)!, dt) : null, seat = host?.kind ?? ride, guest = !!host; if (host) Object.assign(at, { x: host.x, y: host.y, z: host.z, heading: host.yaw, speed: host.speed });
      // several sit in a boat or a tram: the name of everybody is above their own seat
      const spot = guest && isHull(seat) ? o.post?.held?.hip : null, [sx, sz] = spot ? [Math.cos(at.heading) * spot.x + Math.sin(at.heading) * spot.z, Math.cos(at.heading) * spot.z - Math.sin(at.heading) * spot.x] : [0, 0];
      o.sign.position.set(at.x + sx, at.y + (flies ? 2.4 : (isShut(seat) ? DRIVES[seat].high + (guest ? 1.25 : 0.7) : view.height + (guest ? 0.75 : 0.2))), at.z + sz); { const high = SIGN * k * (o.sign.userData.high as number); o.sign.scale.set(high * (o.sign.userData.wide as number), high, 1); }
      if (flies) continue;
      if (ride && !isSky(ride) && !o.lent) { o.car = at.car ?? 0; o.lent = (isCar(ride) ? this.view?.cars?.lend(ride, o.car) : isHull(ride) ? this.view?.rides?.lend(ride, o.car) : this.view?.props?.lend(ride)) ?? null; if (o.bearing?.kind !== ride) o.bearing = new Bearing(ride); }
      if (isCar(ride) || hasPillion(ride) || isHull(ride)) this.steer(o, dt); else if (ride && !isSky(ride)) o.bearing?.update(dt, at, this.ground); const b = ride ? o.bearing : null;
      // the same seat, the same hands on the wheel as for whoever drives it
      if (!seat) o.stood = { x: at.x, y: at.y, z: at.z, heading: at.heading, t: this.time };
      const out = !!seat && (guest ? !at.grounded : this.quits(o, seat, at)); if (out) at.grounded = true; const place = guest ? this.chairs.get(o.id) ?? o.post?.place ?? 0 : 0;
      if (o.post?.kind !== seat || o.post.guest !== guest || o.post.place !== place) o.post = seat && { kind: seat, guest, place, held: held(seat, guest, place), climb: this.climbs(o, seat, at, dt, guest) }; const p = o.post; if (p?.held && seat && seat !== 'sky-ship') { if (out && !p.climb?.out) { const [a, l] = beside(seat, guest), tram = seat === 'tram', here = { x: at.x, y: at.y, z: at.z, yaw: at.heading }, to = tram ? this.stop(here, null) : isBoat(seat) ? this.river?.shore(this.ground, at.x, at.z, 1.8, LANDS) : null, bank = to && (tram ? atDoor : ashore)(here, to); if (bank || !isHull(seat)) p.climb = { k: p.climb?.k ?? 1, out: true, from: bank ?? new Vector3(a, isCar(seat) ? -DRIVES[seat].float : 0, l), yaw: 0 }; } else if (!out && p.climb?.out) p.climb = null; if (p.climb && climbOn(p.climb, seat, Math.min(dt, SLOW), p.held.post) && !p.climb.out) p.climb = null; during(p.held, p.climb); }
      const sits = ((b || host) && o.post?.held) || null, lies = host?.lies ?? (isHull(ride) ? o.lent?.lies : null) ?? { x: at.x, y: at.y + (ride && isCar(ride) && b ? DRIVES[ride].float + b.rise : 0), z: at.z, yaw: at.heading, pitch: b?.pitch ?? 0, bank: -(b?.roll ?? 0) }; if (sits && seat) hold(sits, seat, b);
      o.walker.update(dt, this.time, { ...at, /* who sits on something high up leans over that, not over the street */ grounded: at.grounded || isSky(ride), floor: at.grounded || isSky(ride) ? at.y : Math.min(at.y, this.ground.height(at.x, at.z) ?? at.y), rise: 0, ...((b || host) && { lean: b ?? host?.b }), held: sits, frame: sits && seatIn(sits, lies, FRAME) }, true, host || (b && (isHull(ride) || ride === 'sky-ship')) ? { clip: 'car', frame: 10 } : b && hasDoor(ride) ? { clip: 'car', frame: 10 + b.wheel * 10 } : b && !isShut(ride) ? { clip: ride === 'sky-parcel' ? 'hover' : ride!, frame: 10 + b.wheel * 10 } : at.ride === 'bench' ? { clip: 'bench', frame: 0 } : this.does(o, now), true);
      if (b && ride && !isSky(ride)) { if (!isHull(ride)) o.lent?.lead(at.x, at.y, at.z, at.heading, (m) => lay(lies, m), b, at.heading, sits, this.sitter(o.id)); if (!isHull(ride)) this.view?.fx?.ride(o.id, ride, at.x, at.y, at.z, at.heading, b, dt, at.grounded); }
    }
    this.begun = false; this.park(cabs); this.shine();
    // the people make room for the nearest fight and look on
    const next = [...this.all.values()].filter((o) => o.bout?.live && o.d < SEES).sort((a, b) => a.d - b.d)[0]?.bout ?? null;
    if (next !== this.staged) { this.staged = next; this.view?.stage?.(next && { x: next.spot.x, z: next.spot.z, yaw: next.spot.yaw + Math.PI, r: 5.5, cheer: true, fight: true }); }
    if (this.mover.y > DEEP) this.streets(dt, x, z);
    // the city looks for new figures to light when their number is another: never two changes in one picture
    const { length } = this.root.children, still = length === this.children;
    this.children = length;
    if ((this.look -= dt) <= 0 && still) { this.look = LOOK; this.change(); }
  }

  /** where the banks are, as soon as somebody gets out of a boat */
  /** the water of the city, with the banks that somebody gets off a boat to */ river: River | null = null;
  /** In front of the door of a tram, on the side of `near`. */
  private stop(tram: { x: number; y: number; z: number; yaw: number }, near: { x: number; z: number } | null) { return platform(tram, near, (x, z) => { const y = this.ground.height(x, z); return y === null ? null : { x, y, z }; }); }
  /** How somebody gets in who has just stood beside it; null for whoever is seen driving already. */
  private climbs({ stood }: Other, ride: Ride, at: At, dt: number, guest = false): Climb | null {
    if (!stood || this.time - stood.t - dt > 0.5 || at.speed > 1 || (isSky(ride) && ride !== 'sky-car')) return null;
    if (isHull(ride)) {
      // the picture between the door and the seat, which are 8 metres apart in a tram, has moved them away from it already: only their side is known
      const here = { x: at.x, y: at.y, z: at.z, yaw: at.heading }, tram = ride === 'tram', place = tram ? (Math.hypot(stood.x - at.x, stood.z - at.z) < 9 ? this.stop(here, stood) : null) : stood, from = place && (tram ? atDoor : ashore)(here, place), yaw = stood.heading - at.heading;
      return from && { k: 0, out: false, from, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
    }
    const s = Math.sin(at.heading), c = Math.cos(at.heading), dx = stood.x - at.x, dz = stood.z - at.z, [a, l] = beside(ride, guest), low = isCar(ride) ? -DRIVES[ride].float : 0, from = new Vector3(dx * c - dz * s, stood.y - at.y + low, dx * s + dz * c), yaw = stood.heading - at.heading;
    if (hasDoor(ride) ? Math.hypot(from.x - a, from.z - l) > 0.6 : Math.hypot(from.x, from.z) > 1.4) from.set(a, low, l); return { k: 0, out: false, from, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) };
  }

  private lit = false;
  /** Whoever is on their way up to the airship or down from it is in its light, for everybody who sees it. */
  private shine() {
    const taken = this.view?.sky?.taken, ship = taken && [taken.own, ...taken.lent].find((o) => o?.kind === 'sky-ship'); let foot: { x: number; y: number; z: number } | null = null;
    if (ship) for (const p of [this.mine() ? null : this.mover, ...[...this.all.values()].map((o) => (o.track.last?.ride || o.by !== null ? null : o.track.last))]) { const y = p && !p.grounded && Math.hypot(p.x - ship.x, p.z - ship.z) < 30 && p.y < ship.y + 3 ? this.ground.height(p.x, p.z) : null; if (p && y !== null && p.y - y > 2.5) { /* through them down to the ground: it has flown on meanwhile */ const k = Math.min(2.5, (ship.y - y) / Math.max(1, ship.y - p.y)); foot = { x: ship.x + (p.x - ship.x) * k, y, z: ship.z + (p.z - ship.z) * k }; break; } }
    if (ship && (foot || this.lit)) ship.beam = foot; this.lit = !!foot;
  }

  /** The others see every blow: a new one at once, and how it goes on with the next message. */
  private show() {
    if (!this.acts) return;
    const play = this.act(), { did } = this, fresh = play?.clip !== did?.clip || (!!play && !!did && play.frame < did.frame);
    if (fresh || (play && this.tell === TELLS)) this.link?.send(actMessage(play && { play, runs: play !== GUARD }));
    this.did = play && { ...play };
  }
  private does(o: Other, now: number): Play | null {
    const { acts } = o, t = now - BEHIND;
    while (acts.length > 1 && acts[1].t <= t) { const a = acts.shift()!, b = acts[0]; if (b.act?.play.attack && (a.act?.play.clip !== b.act.play.clip || b.act.play.frame < a.act.play.frame) && b.act.runs && o.d < HEARS) audio.play('whoosh', { gain: 0.5 * (1 - o.d / HEARS) }); }
    const [a, b] = acts; if (!a?.act || a.t > t) return null;
    // whoever has not been heard of for a while does not go on hitting
    if (!b && t - a.t > 1000) return null;
    const { play, runs } = a.act, next = b?.act?.play, k = b ? (t - a.t) / (b.t - a.t) : 0;
    return { ...play, frame: next?.clip === play.clip && next.frame >= play.frame ? play.frame + (next.frame - play.frame) * k : play.frame + (runs ? (t - a.t) * 0.06 : 0) };
  }

  /** The fight of the player as it stands, for everybody near; null when it is over. `foe`: a fighter of the game or a look, `who`: the player it is. */
  fight(now: { spot: Spot; state: MatchState; plays: readonly [Play | null, Play | null]; foe: string; who?: number } | null) {
    if (!this.acts) return;
    if (!now) { if (this.rounds) this.link?.send({ t: 'bout', at: null }); this.rounds = 0; return; }
    const n = this.rounds++, { spot, state: { f }, plays, foe, who } = now; if (n % FIGHT) return;
    this.link?.send({ t: 'bout', at: spotRow(spot), f: f.map(rowOf), m: f.map((e) => e.move ?? ''), s: plays.map(sceneOf), ...(n % (FIGHT * FOE) === 0 && { foe, who }) });
  }
  /** Somebody else fights. Whoever has no figure here yet is looked at again with the next message that names the opponent. */
  private bout(o: Other, now: Standing | null) {
    if (!now) { this.part(o); return; }
    if (o.bout) { o.bout.hear(now); return; }
    if (now.foe !== undefined && o.awake && !this.hidden && !this.busy && o.d < SEES) void this.join(o, now, now.foe);
  }
  private async join(o: Other, now: Standing, name: string) {
    const { gr, root } = this, c = foeOf(name), w = o.walker; if (!c || !w) return;
    const b = o.bout = new Bout(root, now, now.who, name.startsWith('{') ? null : name), here = () => !this.gone && o.bout === b;
    this.busy = true;
    try {
      const v = await FighterView.load(c, buildFighterDef(c), 0, 1, gr.quality);
      if (here()) await gr.upload(v.model.textures);
      if (!here()) { v.dispose(); return; }
      b.enter(v, now.who === undefined ? undefined : this.all.get(now.who)?.name); await new Promise((yes) => requestAnimationFrame(() => requestAnimationFrame(yes)));
      if (here()) await warm(gr, b.place);
      if (!here()) return;
      o.lent?.end(); o.lent = null; b.begin(w.view); if (b.rival) this.onRival?.(b.rival, true);
    } catch (e) { console.warn('Ein fremder Kampf ließ sich nicht laden.', e); if (here()) this.part(o); } finally { this.busy = false; }
  }
  private part(o: Other) {
    const b = o.bout; if (!b) return;
    const { live } = b; o.bout = null; b.end(); o.acts.length = 0;
    if (live) { o.walker?.home(); if (b.rival) this.onRival?.(b.rival, false); }
    if (this.staged === b) { this.staged = null; this.view?.stage?.(null); }
    pruneModels([]);
  }
  /** The nearest fight of somebody else that can be watched from here. */
  arena(): Bout | null { let best: Other | null = null; for (const o of this.all.values()) if (o.bout?.live && o.d < WATCH && o.d < (best?.d ?? Infinity)) best = o; return best?.bout ?? null; }

  /** Everybody sees the same people in the streets: whoever is near hears of those who belong to this player. */
  private streets(dt: number, x: number, z: number) {
    const crowd = this.view?.people?.crowd; if (!crowd || !this.self) return;
    const near = new Map<number, { x: number; z: number }>(); for (const o of this.all.values()) { const at = o.track.last; if (at && Math.hypot(at.x - x, at.z - z) < EARS) near.set(o.id, at); }
    crowd.with(this.self, near.size ? near : null);
    const life = this.view?.life; if (life) life.others = [...near.values()];
    this.street -= dt; this.beasts -= dt; if (!near.size) return;
    // half a message later than the people, so that not everything comes at once
    if (life && this.beasts <= 0) { this.beasts = STREETS; this.street = Math.max(this.street, STREETS / 2); const px = Math.round(x), pz = Math.round(z); for (const all of packRows(life.tell(), px, pz)) this.link?.send({ t: 'life', x: px, z: pz, all }); return; }
    if (this.street > 0) return;
    this.street = STREETS; const px = Math.round(x), pz = Math.round(z); for (const all of pack(crowd.tell(), px, pz)) this.link?.send({ t: 'crowd', x: px, z: pz, all });
  }

  /** The nearest ones have a figure; one comes or goes at a time. */
  private change() {
    const order = [...this.all.values()].filter((o) => o.d < SEES + (o.walker ? KEEPS : 0)).sort((a, b) => a.d - b.d - (a.walker ? KEEPS : 0) + (b.walker ? KEEPS : 0)).slice(0, MOST[this.gr.quality.id]);
    const far = [...this.all.values()].find((o) => o.walker && !order.includes(o)), next = order.find((o) => !o.walker);
    if (far) this.drop(far); else if (next && !this.busy) void this.fetch(next);
  }
  private async fetch(o: Other) {
    const { gr, root } = this, { look } = o;
    this.busy = true;
    try {
      const c = configOf(look), v = await FighterView.load(c, buildFighterDef(c), 0, 1, gr.quality), wanted = () => !this.gone && this.all.get(o.id) === o && o.look === look;
      if (wanted()) await gr.upload(v.model.textures);
      if (!wanted()) { v.dispose(); return; }
      const w = o.walker = new Walker(v).wear(wornOf(look)).addTo(root), lift = v.group.parent!;
      this.named(o); lift.visible = false;
      // the city puts its light on a figure with the next picture, and only then it is known what the graphics chip has to get ready
      await new Promise((yes) => requestAnimationFrame(() => requestAnimationFrame(yes)));
      if (o.walker === w) await warm(gr, lift);
      if (o.walker === w) o.awake = true;
    } catch (e) { console.warn('Eine Figur ließ sich nicht laden.', e); o.look = ''; } finally { this.busy = false; }
  }
  /** Their name over their head, with the title they have now. */
  private named(o: Other) { this.unnamed(o); o.sign = sign(o.name, configOf(o.look).accent, titleOf(wornOf(o.look))); o.sign.visible = false; this.root.add(o.sign); }
  private unnamed(o: Other) { if (o.sign) { o.sign.removeFromParent(); o.sign.material.map!.dispose(); o.sign.material.dispose(); o.sign = null; } }
  private drop(o: Other) {
    this.part(o);
    o.lent?.end(); o.lent = null;
    if (!o.walker) return;
    o.walker.dispose(); o.walker = null; o.awake = false;
    this.unnamed(o);
    pruneModels([]);
  }

  /** Everybody out of the picture, while a film or a fight is played in it. */
  hide(on: boolean) { this.hidden = on; if (!on) return; for (const o of this.all.values()) this.part(o); this.park([]); for (const o of this.all.values()) { o.lent?.end(); o.lent = null; if (o.walker && o.sign) o.walker.view.group.parent!.visible = o.sign.visible = false; } }
  /** Where everybody is, for the map. */
  get places(): { x: number; z: number }[] { return [...this.all.values()].flatMap((o) => o.track.last ?? []); }
  dispose() { if (this.gone) return; this.gone = true; this.alone(); this.onEgg = this.onFest = this.onRevival = this.onRefused = this.onMission = this.onRival = this.onTime = this.onCount = this.onDuel = this.onMatch = this.onLeft = null; this.link?.close(); for (const o of this.all.values()) this.drop(o); this.all.clear(); }
}
