import { beforeEach, describe, expect, it } from 'vitest';
import { HEROES } from '@/game/characters/heroes';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { sanitizeAvatar, STREET_FOE, streetFoe } from '@/game/characters/storyAvatar';
import { ultimate } from '@/game/characters/ultimates';
import { ENTRIES } from '@/game/cinematic/Entrance';
import { MANNERS } from '@/game/cinematic/manners';
import { sanitizeSettings } from '@/store/settings';
import { CREDITS, sanitizeWallet, useWallet } from '@/store/wallet';
import { Encounters, type Folk, type Host } from '@/world/fight/Encounters';
import { attacks, calm, fights, foe, heroOf, lookOf, NICKS, veiled } from '@/world/fight/passerby';
import type { How, Passer, Rival } from '@/world/fight/rivalList';
import { JOB_KINDS } from '@/world/guide/jobs';
import { CAST } from '@/world/people/cast';
import type { Person } from '@/world/people/crowd';
import { ASKS, BUMPED, DISLIKED, LEFT, LIKED, MISSED, NO_ROOM, OFFERS, QUIPS, REMARKS, TAKES, THANKS, WARNS } from '@/world/people/remarks';

const share = (f: (own: number) => boolean) => { let n = 0; for (let i = 0; i < 50_000; i++) if (f((i + 0.5) / 50_000)) n++; return n / 50_000; };
const own = (f: (own: number) => boolean) => { for (let i = 1; i < 5000; i++) if (f(i / 5000)) return i / 5000; throw new Error('nobody'); };

describe('credits', () => {
  beforeEach(() => useWallet.getState().reset());
  it('are a whole number whatever was stored', () => {
    expect([null, 'x', { credits: NaN }, { credits: '9' }].map((v) => sanitizeWallet(v).credits)).toEqual([100, 100, 100, 100]);
    expect([-5, 12.9, 1e12].map((credits) => sanitizeWallet({ credits }).credits)).toEqual([0, 12, CREDITS.most]);
  });
  it('move by the table, nobody owes anything, and a draw costs nothing', () => {
    const { settle } = useWallet.getState();
    for (const how of ['provoked', 'offered', 'attacked'] as How[]) for (const masked of [false, true]) {
      const [win, loss] = CREDITS[masked ? 'masked' : how];
      expect([0, 1, 2].map((w) => settle(how, masked, w)), how).toEqual([win, -loss, 0]);
    }
    useWallet.setState({ credits: 10 }); expect(settle('provoked', true, 1)).toBe(-10); expect(useWallet.getState().credits).toBe(0);
  });
  it('people may come unless somebody has switched it off', () => { expect([{}, { game: { encounters: false } }, { game: { encounters: 3 } }].map((s) => sanitizeSettings(s).game.encounters)).toEqual([true, false, true]); });
});

describe('who somebody in the street is', () => {
  it('two of three fight, a third of those attacks, one of seven wears a mask, and the worker never does', () => {
    expect(share((o) => fights({ own: o, avatar: 0 }))).toBeCloseTo(0.666, 1); expect(share(attacks)).toBeCloseTo(0.3, 1); expect(share(veiled)).toBeCloseTo(0.15, 1);
    expect(share((o) => fights({ own: o, avatar: 0 }) && attacks(o))).toBeCloseTo(0.2, 1);
    expect(share((o) => fights({ own: o, avatar: CAST.findIndex((c) => c.id === 'm7') }))).toBe(0);
  });
  it('an ordinary one has a valid figure and no great move, a masked one is a hero with one, never the own', () => {
    expect(() => { streetFoe.config = null; getCharacter(STREET_FOE); }).toThrow();
    for (let i = 0; i < 60; i++) {
      const p = { own: i / 60, avatar: i % 12 }, look = lookOf(p);
      expect(sanitizeAvatar(look)).toEqual(look); expect(look.body).toBe(CAST[p.avatar].sex === 'm' ? 'male' : 'female');
      const mine = HEROES[i % HEROES.length].id, hero = heroOf(p.own, mine); expect(hero.id).not.toBe(mine);
      foe(p, hero); expect(getCharacter(STREET_FOE)).toMatchObject({ id: STREET_FOE, name: hero.name }); expect(ultimate(STREET_FOE)).not.toBeNull(); expect(streetFoe.hero).toBe(hero.id);
      foe(p); expect(getCharacter(STREET_FOE)).toMatchObject({ id: STREET_FOE, name: look.name }); expect(getCharacter(STREET_FOE).combos.length).toBeGreaterThan(0); expect(ultimate(STREET_FOE)).toBeNull(); expect(streetFoe.hero).toBeUndefined();
    }
    expect(MANNERS[STREET_FOE]).toEqual(MANNERS.storyhero); expect(ENTRIES[STREET_FOE]).toEqual(ENTRIES.storyhero); expect(CHARACTER_IDS).not.toContain(STREET_FOE);
  });
  it('lines fit into their bubble and none comes twice', () => {
    const all = [LIKED, DISLIKED, QUIPS, TAKES, OFFERS, ASKS, THANKS, LEFT, WARNS, MISSED, NO_ROOM].flat();
    expect(all.filter((l) => l.length > 48)).toEqual([]); expect(new Set([...all, ...REMARKS, ...BUMPED]).size).toBe(all.length + REMARKS.length + BUMPED.length);
    expect([...NICKS.m, ...NICKS.f].filter((n) => /\s/.test(n) || n.length > 22)).toEqual([]);
  });
});

/** A street with one passer-by, who walks as they are told. */
function street(person: number, at = 12) {
  const who = { own: person, avatar: 0, x: 0, y: 0, z: at, heading: 0, there: 1 } as Person, mover = { x: 0, y: 0, z: 0, vx: 0, vz: 0, heading: 0, grounded: true };
  let sent: Person | null = null, haste = '', gone = false;
  const crowd: Folk = {
    get coming() { return sent; }, says: null, stage: null,
    beside: (reach, _, fits) => (!gone && !sent && Math.hypot(who.x - mover.x, who.z - mover.z) < reach && fits(who) ? who : null),
    pick: (from, to, fits) => { const d = Math.hypot(who.x - mover.x, who.z - mover.z); return !gone && d >= from && d < to && fits(who) ? who : null; },
    approach: (p, h) => { sent = p; haste = h; }, release: () => { sent = null; }, take: () => { gone = true; sent = null; },
  };
  const s = { busy: false, auto: true, room: true, hires: false, jobs: [] as string[], notes: [] as string[], asked: [] as { rival: Rival; passer: Passer; now: boolean }[] };
  const host: Host = { busy: () => s.busy, auto: () => s.auto, mine: () => undefined, shows: () => true, hires: () => s.hires, kinds: () => JOB_KINDS, job: (kind) => s.jobs.push(kind), note: (text) => s.notes.push(text), challenge: (rival, passer, now) => { if (!s.room) return false; s.asked.push({ rival, passer, now }); return (s.busy = true); } };
  const e = new Encounters({ mover, camera: { perspective: 'third', yaw: 0 }, ground: { height: () => 0 } }, crowd, { nearest: () => null }, host);
  const run = (seconds: number, until = () => false) => { for (let t = 0; t < seconds; t += 0.05) { if (until()) return t; if (sent) { const d = Math.hypot(who.x - mover.x, who.z - mover.z), v = haste === 'run' ? 3.6 : haste === 'walk' ? 2.2 : 0, k = Math.min(v * 0.05, Math.max(0, d - (haste === 'run' ? 0.7 : 1.6))) / (d || 1); who.x += (mover.x - who.x) * k; who.z += (mover.z - who.z) * k; } mover.x += mover.vx * 0.05; mover.z += mover.vz * 0.05; e.update(0.05, mover.x, mover.z); } return seconds; };
  return { e, s, who, mover, crowd, run, get gone() { return gone; }, get sent() { return sent; } };
}
const asks = own((o) => fights({ own: o, avatar: 0 }) && !attacks(o) && !veiled(o)), wild = own((o) => fights({ own: o, avatar: 0 }) && attacks(o)), mask = own((o) => fights({ own: o, avatar: 0 }) && veiled(o)), shy = own((o) => !fights({ own: o, avatar: 0 }));

describe('passers-by and the player', () => {
  it('nobody comes in the first minute, then somebody asks, waits and goes again; the next one takes a while', () => {
    const w = street(asks); w.run(59); expect(w.sent).toBeNull();
    w.run(3); expect(w.sent).toBe(w.who); w.run(10, () => !!w.e.prompt()); expect(w.e.prompt()?.title).toBe('Anhören'); expect(OFFERS).toContain(w.crowd.says?.text);
    w.run(12); expect(w.sent).toBeNull(); expect(LEFT).toContain(w.crowd.says?.text); expect(w.s.asked).toEqual([]);
    w.who.z = 12; expect(w.run(80, () => !!w.sent)).toBe(80);
  });
  it('whoever is heard hands over a challenge; a closed card sends them away, a fight takes them off the street', () => {
    const w = street(asks, 5); expect(w.e.send('offer')).toBe(true); w.run(10, () => !!w.e.prompt()); w.e.prompt()!.use();
    expect(w.s.asked).toMatchObject([{ rival: { id: STREET_FOE }, passer: { how: 'offered', masked: false }, now: false }]);
    w.run(1); expect(w.sent).toBe(w.who); w.s.busy = false; w.run(0.1); expect(w.sent).toBeNull(); expect(w.gone).toBe(false);
    w.run(1); w.e.send('offer'); w.run(10, () => !!w.e.prompt()); w.e.prompt()!.use(); const { passer } = w.s.asked[1]; passer.begin(); passer.begin(); expect(w.gone).toBe(true);
  });
  it('an attack is announced, a player who stands is caught at once, one who runs is not', () => {
    const w = street(wild, 12); w.run(61, () => !!w.sent); expect(w.s.notes).toHaveLength(1); w.run(1.3); expect(w.who.z).toBe(12);
    w.run(6, () => w.s.busy); expect(w.s.asked).toMatchObject([{ passer: { how: 'attacked', masked: false }, now: true }]);
    const f = street(wild, 12); f.run(61, () => !!f.sent); f.mover.vz = -5; f.run(20); expect(f.sent).toBeNull(); expect(f.s.asked).toEqual([]);
  });
  it('whoever is provoked has an excuse once, or fights; the mask comes off only with the fight', () => {
    const w = street(shy, 1.5); w.run(0.5); expect(w.e.prompt()?.title).toBe('Provozieren'); w.e.prompt()!.use(); expect(QUIPS).toContain(w.crowd.says?.text); w.run(5); expect(w.sent).toBeNull(); expect(w.e.prompt()).toBeNull(); expect(w.s.asked).toEqual([]);
    const m = street(mask, 1.5); m.run(0.5); m.e.prompt()!.use(); const [{ passer }] = m.s.asked; expect(passer).toMatchObject({ how: 'provoked', masked: true }); expect(streetFoe.hero).toBeUndefined(); passer.begin(); expect(streetFoe.hero).toBeDefined();
    const n = street(asks, 1.5); n.s.room = false; n.run(0.5); n.e.prompt()!.use(); expect(n.crowd.says?.text).toBe(NO_ROOM[0]); expect(n.sent).toBeNull();
  });
  it('somebody who wants something done asks even those who do not want to fight, gives the job once and thanks', () => {
    const w = street(asks, 5); w.s.auto = false; w.s.hires = true; expect(w.e.send('job')).toBe(true); w.run(10, () => !!w.e.prompt()); expect(ASKS).toContain(w.crowd.says?.text); expect(w.e.prompt()!.title).toMatch(/^Auftrag annehmen: /);
    w.e.prompt()!.use(); expect(w.s.jobs).toHaveLength(1); expect(THANKS).toContain(w.crowd.says?.text); expect(w.sent).toBeNull(); expect(w.s.asked).toEqual([]);
    const c = street(asks); c.s.auto = false; c.s.hires = true; c.run(100, () => !!c.sent); expect(c.sent).toBe(c.who);
  });
  it('not while something lies over the world, not when switched off, not in the air and not at the memorial', () => {
    const b = street(asks); b.s.busy = true; b.run(200); expect(b.sent).toBeNull(); b.s.busy = false; expect(b.run(44, () => !!b.sent)).toBe(44); b.run(3); expect(b.sent).toBe(b.who);
    const off = street(asks); off.s.auto = false; off.run(400); expect(off.sent).toBeNull();
    const air = street(asks, 1.5); air.mover.y = 5; air.run(100); expect(air.e.prompt()).toBeNull();
    const m = street(asks, 1.5); m.mover.x = m.who.x = -60; m.mover.z = 560; m.who.z = 561.5; m.run(100); expect(m.e.prompt()).toBeNull(); expect(m.e.send('attack')).toBe(false);
    expect([calm(-60, 720 - 1), calm(-60, 721)]).toEqual([true, false]);
  });
});
