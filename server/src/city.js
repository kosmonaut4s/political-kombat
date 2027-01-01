// Everybody who walks through Berlin at the same moment. The server passes on who is there, where they are and who wants to fight whom; it does not know
// how a fight ends. More people than one city holds are spread over several of them, see Cities.
import { EGGS, FEST, festOn, resultOf } from './catalog.js';

import { seatsOf, looseOf, SKIES } from './validate.js';

/** The game does not read a list with more. */
export const MAX_CITY = 20;
/** Cities at most: together with the people in rooms still less than the connections of the server. */
export const MAX_SHARDS = 10;
/** Milliseconds a challenge can be accepted, and until the same person may challenge again. */
export const ASK_MS = 20_000;
/** Metres: nobody is asked from the other end of the city. */
export const ASK_REACH = 12;
/** Metres up to which somebody hears of the people in the streets around somebody else. */
export const STREET_REACH = 220;

/** How many vehicles can stand somewhere else than where they belong; the one that has stood longest goes back. Metres from which somebody can take one. */
export const MAX_KERB = 40, TAKE_REACH = 10;
/** Metres from which an odd thing in the street can be set off: EGG_REACH of the game, and what somebody walks until it is heard of. Milliseconds before its end from which it may begin again: the line is not equally fast for everybody. */
const EGG_REACH = 6, EGG_SOON = 500;
/** The same for boats and trams: at most (the game reads no longer list), and metres from which one gets into a boat that lies at the bank, or leaves one. Kind of a tram; seconds after which the city begins anew, and after which a tram is back in its timetable (view/city/RidesPlan.ts of the game). */
export const MAX_HULLS = 20, HULL_REACH = 30, TRAM = 2, SHIP = 5, ROUND = 3584, RETURNS = 300;

/** Metres a second up to which one can get into the car of somebody else, and metres from it that a passenger is seen at most: the car is shown to them a moment late. */
const WITH_SPEED = 3, WITH_REACH = 80;

export class City {
  constructor(max = MAX_CITY, name = 'B1') {
    this.max = max; this.name = name;
    this.all = new Map(); // playerId -> { id, name, look, build, at, moved, asked: { key, until, look }, profile, hides }
    this.next = 1;
    this.kerb = new Map(); // kind and home -> { home: [kind, x, z], at: [x, y, z, turn] | null, by: playerId | null }
    this.mates = new Map(); // playerId -> { by: playerId of the driver, ride: the car it was, seat: which of its seats }
    this.eggs = new Map(); // id -> { at: when it began, n: how often it has }
    this.fest = null; // the last show somebody has joined in: { n, hits: playerId -> when they last touched it, sum, won: after how many milliseconds it was full, files: those that somebody has caught, votes: how many have gone through each of the three doors, file: the last file or door }
    this.law = null; // what was last decided here: { n: number of the show, gate: the door that has won, at: when }
    this.hulls = new Map(); // kind and number -> { home: [kind, number], at: [x, y, z, turn] | null, by, since }; for a tram the turn is the second of the city in which it was left
  }

  has(playerId) { return this.all.has(playerId); }

  /** Somebody comes in, or changes who they are. False if there is no room. */
  enter(playerId, { name, look, build }) {
    const known = this.all.get(playerId);
    if (known) { Object.assign(known, { name, look, build }); return true; }
    if (this.all.size >= this.max) return false;
    this.all.set(playerId, { id: this.next++, name, look, build, at: null, moved: false, asked: null, profile: null, hides: new Set() });
    return true;
  }

  /** Whoever goes leaves their vehicle where they were, a tram goes on by itself, and a boat is back in its timetable: nobody could reach it in the river. True in `kerb` and `hulls` when the others have to hear of it. */
  leave(playerId) {
    const p = this.all.get(playerId), ridden = [...this.kerb.values()].find((k) => k.by === playerId);
    if (ridden) { ridden.by = null; ridden.at = p?.at ? p.at.slice(0, 4) : null; if (!ridden.at) this.kerb.delete(ridden.home.join()); }
    const sailed = this.board(playerId, { leave: null }); return { was: this.all.delete(playerId), kerb: !!ridden, hulls: sailed };
  }

  /** Somebody takes a vehicle from the kerb or leaves it. False when nothing has changed. */
  park(playerId, { take, leave }) {
    const me = this.all.get(playerId), ridden = [...this.kerb.values()].find((k) => k.by === playerId);
    if (!me) return false;
    if (take) {
      const key = take.join(), known = this.kerb.get(key), at = known?.at ?? (take[0] < 10 ? [take[1], 0, take[2]] : me.at); // a car comes down to whoever stops it
      if (ridden || known?.by || !me.at || [...this.hulls.values()].some((h) => h.by === playerId) || Math.hypot(me.at[0] - at[0], me.at[2] - at[2]) > TAKE_REACH) return false;
      this.kerb.delete(key); this.kerb.set(key, { home: take, at: null, by: playerId });
      if (this.kerb.size > MAX_KERB) { const old = [...this.kerb].find(([, k]) => !k.by); if (old) this.kerb.delete(old[0]); }
      return true;
    }
    if (!ridden) return false;
    if (leave && me.at && Math.hypot(me.at[0] - leave[0], me.at[2] - leave[2]) <= TAKE_REACH * 2) { ridden.by = null; ridden.at = leave; } else this.kerb.delete(ridden.home.join());
    return true;
  }
  /** Somebody takes a boat or a tram or leaves it. False when nothing has changed. */
  board(playerId, { take, leave }, now = Date.now()) {
    const { hulls } = this, me = this.all.get(playerId), own = [...hulls.values()].find((h) => h.by === playerId); if (!me) return false;
    if (take) {
      const key = take.join(), known = hulls.get(key), at = take[0] === TRAM || take[0] === SHIP ? null : known?.at;
      if (own || known?.by || !me.at || [...this.kerb.values()].some((k) => k.by === playerId) || (at && Math.hypot(me.at[0] - at[0], me.at[2] - at[2]) > HULL_REACH)) return false;
      if (!known && hulls.size >= MAX_HULLS) { const old = [...hulls].find(([, h]) => !h.by); if (!old) return false; hulls.delete(old[0]); }
      hulls.delete(key); hulls.set(key, { home: take, at: null, by: playerId, since: now }); return true;
    }
    if (!own) return false;
    const tram = own.home[0] === TRAM || own.home[0] === SHIP, near = leave && me.at && Math.hypot(me.at[0] - leave[0], me.at[2] - leave[2]) <= HULL_REACH;
    if (tram && me.at) Object.assign(own, { by: null, since: now, at: [...(near ? leave : me.at).slice(0, 3), Math.round((now / 10) % (ROUND * 100)) / 100] });
    else if (near) Object.assign(own, { by: null, since: now, at: leave });
    else hulls.delete(own.home.join());
    return true;
  }
  /** That somebody has this one just now. */
  holds(playerId, take) { return this.hulls.get(take.join())?.by === playerId; }
  adrift(now = Date.now()) {
    for (const [key, h] of this.hulls) if (!h.by && (h.home[0] === TRAM || h.home[0] === SHIP) && now - h.since > RETURNS * 1000) this.hulls.delete(key);
    return { t: 'hulls', all: [...this.hulls.values()].map(({ home, at }) => (at ? [...home, ...at] : home)) };
  }
  /** Somebody gets into a seat beside the driver with the public number `of`, into the first that is free, or out of it (null). False when nothing has changed. */
  ride(playerId, of) {
    if (of === null) return this.mates.delete(playerId);
    const me = this.all.get(playerId), [by, host] = [...this.all].find(([, p]) => p.id === of) ?? [], busy = [...this.mates].some(([key, m]) => key === playerId || key === by || m.by === playerId);
    if (!me?.at || !host?.at || host === me || busy || me.at[6] || host.at[4] > WITH_SPEED || this.hid(me, host) || this.hid(host, me)) return false;
    if (Math.hypot(me.at[0] - host.at[0], me.at[1] - host.at[1], me.at[2] - host.at[2]) > TAKE_REACH || [...this.kerb.values(), ...this.hulls.values()].some((k) => k.by === playerId)) return false;
    const gone = new Set([...this.mates.values()].filter((m) => m.by === by).map((m) => m.seat)); let seat = 0; while (gone.has(seat)) seat++;
    if (seat >= seatsOf(host.at[6])) return false; this.mates.set(playerId, { by, ride: host.at[6], seat }); return true;
  }
  /** Ends every ride whose driver or passenger is gone, has got out or drives something else. True when the others have to hear of it. */
  parted() {
    const before = this.mates.size;
    for (const [key, { by, ride }] of this.mates) {
      const me = this.all.get(key), host = this.all.get(by);
      if (!me || !host || host.at[6] !== ride || me.at[6] || this.hid(me, host) || this.hid(host, me) || Math.hypot(me.at[0] - host.at[0], me.at[2] - host.at[2]) > WITH_REACH) this.mates.delete(key);
    }
    return this.mates.size !== before;
  }
  /** Who rides along with whom, by their public numbers. */
  riding() {
    const all = [...this.mates].map(([key, { by, seat }]) => [this.all.get(key)?.id, this.all.get(by)?.id, seat]).filter(([a, b]) => a && b);
    return { t: 'with', all: all.map(([a, b]) => [a, b]), seats: all.map(([, , seat]) => seat) };
  }
  parked() { return { t: 'kerb', all: [...this.kerb.values()].map(({ home, at }) => (at ? [...home, ...at] : home)) }; }

  /** Somebody sets off an odd thing in the street. False when they are not there or it is still at it. */
  egg(playerId, id, now = Date.now()) {
    const at = this.all.get(playerId)?.at, [, x, z] = EGGS[id];
    if (!at || Math.hypot(at[0] - x, at[2] - z) > EGG_REACH || this.show(id, now)) return false;
    this.eggs.set(id, { at: now, n: (this.eggs.get(id)?.n ?? 0) + 1 });
    return true;
  }
  /** What it is doing just now, or null. It says nothing about who has set it off. */
  show(id, now = Date.now()) { const e = this.eggs.get(id); return e && now - e.at < EGGS[id][3] * 1000 - EGG_SOON ? { t: 'egg', id, ago: Math.max(0, now - e.at), n: e.n } : null; }

  /** Somebody has touched the piggy bank that runs over a square, caught the file with the number `file`, or gone through the door with that number. False when it does not count: not there, too soon again, over, full already, or somebody else has that file. */
  touch(playerId, n, now = Date.now(), file = undefined) {
    const at = this.all.get(playerId)?.at, on = festOn(now);
    if (!at || on?.n !== n || now > on.began + FEST.lasts * 1000 || Math.hypot(at[0] - on.x, at[2] - on.z) > on.r + FEST.beside) return false;
    if (this.fest?.n !== n) this.fest = { n, hits: new Map(), sum: 0, won: null, files: new Set(), votes: FEST.votes(n) ? [0, 0, 0] : null, file: undefined };
    const { fest } = this; if (fest.won !== null || now - (fest.hits.get(playerId) ?? -Infinity) < FEST.gap * 1000) return false;
    // each file is there once, and only for a while; two seconds are for the way over the net
    const files = FEST.files(n); if ((files || !!fest.votes) !== (file !== undefined) || (fest.votes && !(file in fest.votes))) return false;
    if (files) { const age = (now - on.began) / 1000 - file * FEST.sheet.every; if (fest.files.has(file) || age < -2 || age > FEST.sheet.stays + 2) return false; fest.files.add(file); }
    if (fest.votes) fest.votes[file]++;
    fest.file = file; fest.hits.set(playerId, now); fest.sum++; if (fest.sum >= FEST.goal(fest.hits.size)) { fest.won = now - on.began; if (fest.votes) this.law = { n, gate: resultOf(fest.votes), at: now }; }
    return true;
  }
  /** How it stands, or null when nobody has touched the one that is on. `by`: who has just done so, and `file` what they have caught; without them `gone`: all files that somebody has. */
  hunted(by, now = Date.now()) {
    const { fest } = this; if (!fest || festOn(now)?.n !== fest.n) return null;
    return { t: 'fest', n: fest.n, sum: fest.sum, goal: FEST.goal(fest.hits.size), ...(fest.votes && { votes: [...fest.votes] }), ...(by ? { by: this.all.get(by)?.id, ...(fest.file !== undefined && { file: fest.file }) } : fest.files.size && { gone: [...fest.files] }), ...(fest.won !== null && { won: fest.won / 1000 }) };
  }

  /** Whether somebody (an entry of `all`) has hidden somebody else; that needs a profile on both sides. */
  hid(p, other) { return other.profile !== null && other !== p && p.hides.has(other.profile); }

  /** False for somebody who has not come in. */
  move(playerId, at, now = Date.now()) {
    const p = this.all.get(playerId);
    if (!p) return false;
    // whoever rides something with a number of its own has to have it, or the others would see it twice
    const loose = looseOf(at[6] ?? 0), sky = loose && SKIES[loose[0]];
    if (loose && this.hulls.get(loose.join())?.by !== playerId) at = at.slice(0, 6);
    // nobody flies faster than it can: what comes too early is not passed on, and the next one is measured from the same place
    else if (sky && p.at?.[6] === at[6] && Math.hypot(at[0] - p.at[0], at[1] - p.at[1], at[2] - p.at[2]) > sky.speed * Math.min(5, (now - p.since) / 1000) + 25) return true;
    p.at = at; p.since = now; p.moved = true;
    // a passenger with the big map open says nothing, and is still taken along
    for (const [key, { by, ride }] of this.mates) { const mate = by === playerId && at[6] === ride && this.all.get(key); if (mate && now - mate.since > 1000) mate.at = at.slice(0, 6); }
    return true;
  }

  /**
   * Somebody says something about a duel to the one with the public number `to`: 'ask', 'yes' or 'no'. `busy(playerId)`: fights already.
   * Gives { key, say } for the other one, { answer } for whoever has spoken, { pair } when both want it, or null when there is nothing to do.
   */
  duel(playerId, { to, say, look }, busy, now = Date.now()) {
    const me = this.all.get(playerId), [key, other] = [...this.all].find(([, p]) => p.id === to) ?? [];
    if (!me || !other || other === me) return { answer: 'gone' };
    if (this.hid(me, other) || this.hid(other, me)) return { answer: 'no' };
    const theirs = other.asked?.key === playerId && other.asked.until > now ? other.asked : null;
    if (say === 'no') { if (!theirs) return null; other.asked = { key: null, until: theirs.until }; return { key, say: 'no' }; }
    if (busy(playerId) || busy(key)) return { answer: 'no' };
    // two clients that calculate differently would drift apart
    if (!me.build || me.build !== other.build) return { answer: 'version' };
    if (theirs) { me.asked = other.asked = null; return { pair: [{ playerId: key, look: theirs.look }, { playerId, look }] }; }
    if (say === 'yes') return { answer: 'gone' };
    if (me.asked && me.asked.until > now) return { answer: 'wait' };
    if (!me.at || !other.at || Math.hypot(me.at[0] - other.at[0], me.at[1] - other.at[1], me.at[2] - other.at[2]) > ASK_REACH) return { answer: 'gone' };
    me.asked = { key, until: now + ASK_MS, look };
    return { key, say: 'ask' };
  }

  /** Who is near enough to see the people around somebody, and has not hidden them. */
  near(playerId) {
    const me = this.all.get(playerId); if (!me?.at) return [];
    return [...this.all].filter(([key, p]) => key !== playerId && p.at && !this.hid(p, me) && Math.hypot(p.at[0] - me.at[0], p.at[2] - me.at[2]) < STREET_REACH).map(([key]) => key);
  }

  /** `crowd`, `acts`: this server passes on the people in the streets, and blows and fights, `link`: it knows `me`, `eggs`: and `egg`, `hulls`: and boats, trams and what flies, `mates`: and who rides along, `lounge`: and several in the airship, `pillion`: and on a motorcycle, `fests`: and the piggy bank, 3 since there are votes and the hole among them, because then another one is on at the same time; an older one would close the line. `law`: what was decided here and still holds, and for how many seconds already. */
  people(playerId) {
    const me = this.all.get(playerId), ago = this.law && (Date.now() - this.law.at) / 1000;
    return { t: 'city', crowd: 1, acts: 1, link: 1, eggs: 1, hulls: 1, mates: 1, lounge: 1, pillion: 1, fests: 3, ...(ago !== null && ago < FEST.holds && { law: { n: this.law.n, gate: this.law.gate, ago } }), shard: this.name, now: Date.now(), you: me.id, people: [...this.all.values()].filter((p) => !this.hid(me, p)).map(({ id, name, look }) => ({ id, name, look })) };
  }

  /** Where everybody else is, for somebody who has just come. */
  places(playerId) {
    const me = this.all.get(playerId);
    return { t: 'at', now: Date.now(), all: [...this.all].filter(([key, p]) => key !== playerId && p.at && !this.hid(me, p)).map(([, p]) => [p.id, ...p.at]) };
  }

  /** Who has moved since the last call, as [playerId, message] for everybody who has to hear of somebody else. */
  tick() {
    // the time goes with it each time: whoever was busy with loading when it was told first would be late for good
    const now = Date.now();
    const moved = [...this.all].filter(([, p]) => p.moved), out = [];
    if (!moved.length) return out;
    for (const [key, me] of this.all) {
      const all = moved.filter(([k, p]) => k !== key && !this.hid(me, p)).map(([, p]) => [p.id, ...p.at]);
      if (all.length) out.push([key, { t: 'at', now, all }]);
    }
    for (const [, p] of moved) p.moved = false;
    return out;
  }
}

/** Several cities beside each other. Somebody comes into the fullest one that has room, so that people meet; one that is empty goes. */
export class Cities {
  constructor(max = MAX_CITY, most = MAX_SHARDS) { this.max = max; this.most = most; this.list = [new City(max)]; this.where = new Map(); }
  has(playerId) { return this.where.has(playerId); }
  of(playerId) { return this.where.get(playerId) ?? null; }
  /**
   * `wish.friend`: the profile of somebody to be with, `wish.shard`: the name of a city, where somebody was before the line was lost. Neither is a promise.
   * Whoever is in already only changes the city for a wish that can be fulfilled. Null when everything is full, otherwise { city, left: the city before, kerb, hulls }.
   */
  enter(playerId, who, wish = {}) {
    const now = this.of(playerId), room = (c) => c && (c === now || c.all.size < c.max);
    const friend = wish.friend && this.list.find((c) => [...c.all.values()].some((p) => p.profile === wish.friend)), named = wish.shard && this.list.find((c) => c.name === wish.shard);
    let city = [friend, named, now].find(room) ?? this.list.filter(room).sort((a, b) => b.all.size - a.all.size)[0];
    if (!city) {
      if (this.list.length >= this.most) return null;
      let n = 1; while (this.list.some((c) => c.name === `B${n}`)) n++;
      this.list.push(city = new City(this.max, `B${n}`));
    }
    const gone = now && now !== city ? this.leave(playerId) : null;
    city.enter(playerId, who); this.where.set(playerId, city);
    return { city, left: gone?.city ?? null, kerb: !!gone?.kerb, hulls: !!gone?.hulls };
  }
  leave(playerId) {
    const city = this.of(playerId);
    if (!city) return { city: null, kerb: false, hulls: false };
    const { kerb, hulls } = city.leave(playerId); this.where.delete(playerId);
    // the last one stays, and with it the vehicles that stand about
    if (!city.all.size && this.list.length > 1) this.list = this.list.filter((c) => c !== city);
    return { city, kerb, hulls };
  }
}
