// Everybody who walks through Berlin at the same moment. The server passes on who is there, where they are and who wants to fight whom; it does not know
// how a fight ends.

export const MAX_CITY = 20;
/** Milliseconds a challenge can be accepted, and until the same person may challenge again. */
export const ASK_MS = 20_000;
/** Metres: nobody is asked from the other end of the city. */
export const ASK_REACH = 12;
/** Metres up to which somebody hears of the people in the streets around somebody else. */
export const STREET_REACH = 220;

export class City {
  constructor(max = MAX_CITY) {
    this.max = max;
    this.all = new Map(); // playerId -> { id, name, look, build, at, moved, asked: { key, until, look } }
    this.next = 1;
  }

  has(playerId) { return this.all.has(playerId); }

  /** Somebody comes in, or changes who they are. False if there is no room. */
  enter(playerId, { name, look, build }) {
    const known = this.all.get(playerId);
    if (known) { Object.assign(known, { name, look, build }); return true; }
    if (this.all.size >= this.max) return false;
    this.all.set(playerId, { id: this.next++, name, look, build, at: null, moved: false, asked: null });
    return true;
  }

  leave(playerId) { return this.all.delete(playerId); }

  /** False for somebody who has not come in. */
  move(playerId, at) {
    const p = this.all.get(playerId);
    if (p) { p.at = at; p.moved = true; }
    return !!p;
  }

  /**
   * Somebody says something about a duel to the one with the public number `to`: 'ask', 'yes' or 'no'. `busy(playerId)`: fights already.
   * Gives { key, say } for the other one, { answer } for whoever has spoken, { pair } when both want it, or null when there is nothing to do.
   */
  duel(playerId, { to, say, look }, busy, now = Date.now()) {
    const me = this.all.get(playerId), [key, other] = [...this.all].find(([, p]) => p.id === to) ?? [];
    if (!me || !other || other === me) return { answer: 'gone' };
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

  /** Who is near enough to see the people around somebody. */
  near(playerId) {
    const me = this.all.get(playerId); if (!me?.at) return [];
    return [...this.all].filter(([key, p]) => key !== playerId && p.at && Math.hypot(p.at[0] - me.at[0], p.at[2] - me.at[2]) < STREET_REACH).map(([key]) => key);
  }

  /** `crowd`: this server passes on the people in the streets; an older one would close the line. */
  people(playerId) {
    return { t: 'city', crowd: 1, you: this.all.get(playerId).id, people: [...this.all.values()].map(({ id, name, look }) => ({ id, name, look })) };
  }

  /** Where everybody else is, for somebody who has just come. */
  places(playerId) {
    return { t: 'at', all: [...this.all].filter(([key, p]) => key !== playerId && p.at).map(([, p]) => [p.id, ...p.at]) };
  }

  /** Who has moved since the last call, as [playerId, message] for everybody who has to hear of somebody else. */
  tick() {
    const moved = [...this.all].filter(([, p]) => p.moved), out = [];
    if (!moved.length) return out;
    for (const key of this.all.keys()) {
      const all = moved.filter(([k]) => k !== key).map(([, p]) => [p.id, ...p.at]);
      if (all.length) out.push([key, { t: 'at', all }]);
    }
    for (const [, p] of moved) p.moved = false;
    return out;
  }
}
