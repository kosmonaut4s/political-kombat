// Everybody who walks through Berlin at the same moment. The server only passes on who is there and where they are; nothing is won or lost here.

export const MAX_CITY = 20;

export class City {
  constructor(max = MAX_CITY) {
    this.max = max;
    this.all = new Map(); // playerId -> { id, name, look, at, moved }
    this.next = 1;
  }

  has(playerId) { return this.all.has(playerId); }

  /** Somebody comes in, or changes who they are. False if there is no room. */
  enter(playerId, { name, look }) {
    const known = this.all.get(playerId);
    if (known) { Object.assign(known, { name, look }); return true; }
    if (this.all.size >= this.max) return false;
    this.all.set(playerId, { id: this.next++, name, look, at: null, moved: false });
    return true;
  }

  leave(playerId) { return this.all.delete(playerId); }

  /** False for somebody who has not come in. */
  move(playerId, at) {
    const p = this.all.get(playerId);
    if (p) { p.at = at; p.moved = true; }
    return !!p;
  }

  people(playerId) {
    return { t: 'city', you: this.all.get(playerId).id, people: [...this.all.values()].map(({ id, name, look }) => ({ id, name, look })) };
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
