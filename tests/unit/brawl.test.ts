import { describe, expect, it } from 'vitest';
import { Brawl, LIFE, type BrawlHost, type Mob } from '@/world/fight/Brawl';
import { calm, fights, veiled } from '@/world/fight/passerby';
import { buildFighterDef } from '@/game/characters/derive';
import { CHARACTER_IDS, getCharacter } from '@/game/characters/roster';
import { styled } from '@/game/characters/styles';
import { BASE_MOVES, moveLength } from '@/game/combat/baseMoves';
import { BLOWS } from '@/world/people/blows';
import { BY_ANIM, standing, steps } from '@/world/fight/moves';
import type { Person } from '@/world/people/crowd';
import { MEMORIAL } from '@/world/city/format';

const STEP = 1 / 60, DEF = buildFighterDef(styled(getCharacter('merz'), 'alle'));
const own = (f: (own: number) => boolean) => { for (let i = 1; i < 5000; i++) if (f(i / 5000)) return i / 5000; throw new Error('nobody'); };
const who = (o: number, x = 0, z = 1.2, avatar = 0) => ({ x, y: 0, z, heading: 0, own: o, avatar, there: 1, tilt: 0, guest: -1, speed: 0 }) as unknown as Person;
const HITS_BACK = own((o) => fights(who(o)) && !veiled(o)), TOUGH = own((o) => fights(who(o)) && veiled(o)), RUNS = own((o) => !fights(who(o)));

function scene(people: Person[], x = 0, z = 0, busy = false) {
  const log: string[] = [], sounds: string[] = [], struck: number[] = [], angry = new Set<Person>();
  for (const p of people) { p.x += x; p.z += z; }
  const mob: Mob = { people, rage: (p) => { angry.add(p); }, raging: (p) => angry.has(p), play: (p, clip) => { (p as { clip: string }).clip = clip; log.push(clip); }, push: (p, vx, vz, s) => { p.x += vx * s; p.z += vz * s; }, near: () => undefined, startle: () => undefined, fell: (p, _s, again) => { p.tilt = 1; if (!again) angry.delete(p); log.push(again ? 'down' : 'fell'); }, panic: () => { log.push('panic'); }, calmDown: (p) => { angry.delete(p); } };
  const host: BrawlHost = { busy: () => busy, shows: () => true, fighter: () => DEF, sound: (id) => { sounds.push(id); }, won: (t) => { log.push(t ? 'won tough' : 'won'); }, lost: () => { log.push('lost'); }, hurt: () => { log.push('hurt'); }, hushed: () => { log.push('hushed'); }, struck: () => { struck.push(1); } };
  const mover = { x, y: 0, z, heading: 0, grounded: true }, b = new Brawl({ mover, camera: { perspective: 'third', yaw: 0 }, ground: { sweep: (...a) => a[6] } }, mob, host);
  const run = (seconds: number, hits = false) => { for (let t = 0; t < seconds; t += STEP) { if (hits) b.strike(); b.update(STEP, mover.x, mover.z); } };
  return { people, b, struck, log, sounds, angry, mover, run };
}

describe('a fight in the street', () => {
  it('begins with a blow and without a question, and ends with somebody on the ground', () => {
    const s = scene([who(HITS_BACK)]); s.b.strike(); s.run(0.2);
    expect(s.log[0]).toBe('panic'); expect(s.log[1]).toMatch(/^hit/); expect(s.angry.size).toBe(1); expect(s.b.active).toBe(true);
    for (let i = 0; i < 40 && !s.log.includes('won'); i++) { s.b.hp = LIFE.most; for (const p of s.people) p.tilt = 0; s.run(0.5, true); } expect(s.log.filter((e) => e === 'won')).toHaveLength(1); expect(s.b.active).toBe(false);
  });
  it('brings nothing against somebody who does not fight', () => {
    const s = scene([who(RUNS)]); s.run(3, true);
    expect(s.angry.size).toBe(0); expect(s.log).toContain('fell'); expect(s.log.join()).not.toContain('won'); expect(s.struck).toHaveLength(1);
  });
  it('is lost by whoever only stands there: they lie, then get up with a part of their strength', () => {
    const s = scene([who(HITS_BACK)]); s.b.strike(); s.run(0.3); for (let i = 0; i < 60 && !s.log.includes('lost'); i++) s.run(1);
    expect(s.log).toContain('hurt'); expect(s.log.filter((e) => e === 'lost')).toHaveLength(1); expect(s.b.act(true)?.clip).toMatch(/thrown|fallen|getup/); expect(s.angry.size).toBe(0);
    s.b.strike(); expect(s.b.act(true)?.clip).toMatch(/thrown|fallen|getup/);
    s.run(2.7); expect(s.b.act(true)).toBeNull(); expect(s.b.hp).toBeGreaterThanOrEqual(LIFE.again); s.run(12); expect(s.b.hp).toBe(LIFE.most);
  });
  it('takes longer against one who had only looked harmless', () => {
    const blows = (o: number) => { const s = scene([who(o)]); let t = 0; while (!s.log.some((e) => e.startsWith('won')) && t < 60) { for (const p of s.people) p.tilt = 0; s.run(0.1, true); s.b.hp = LIFE.most; t += 0.1; } return [t, s.log.find((e) => e.startsWith('won'))] as const; };
    const [easy, a] = blows(HITS_BACK), [hard, b] = blows(TOUGH); expect([a, b]).toEqual(['won', 'won tough']); expect(hard).toBeGreaterThan(easy);
  });
  it('has three against one at most', () => {
    const s = scene([who(HITS_BACK), ...Array.from({ length: 40 }, (_, i) => who(((i * 0.0237) % 1) || 0.5, ((i % 7) - 3) * 0.7, 3 + (i % 5) * 0.5))]); s.b.strike(); s.run(0.3);
    expect(s.angry.size).toBeGreaterThan(1); expect(s.angry.size).toBeLessThanOrEqual(3);
  });
  it('hits nobody behind the player, on another floor or behind a window that is open', () => {
    const behind = scene([who(HITS_BACK, 0, -1.2)]); behind.run(1, true); expect(behind.log).toEqual([]); expect(behind.struck).toEqual([]);
    const p = who(HITS_BACK); p.y = 4; const above = scene([p]); above.run(1, true); expect(above.log).toEqual([]);
    const shut = scene([who(HITS_BACK)], 0, 0, true); shut.run(1, true); expect(shut.log).toEqual([]);
  });
  it('does not exist at the memorial', () => {
    const x = (MEMORIAL.x0 + MEMORIAL.x1) / 2, z = (MEMORIAL.z0 + MEMORIAL.z1) / 2; expect(calm(x, z)).toBe(true);
    const s = scene([who(HITS_BACK)], x, z); s.run(1, true); expect(new Set(s.log)).toEqual(new Set(['hushed']));
  });
  it('has every combo of the fight, for the player and for passers-by, and passers-by can do all of its movements', () => {
    for (const id of CHARACTER_IDS) { const d = buildFighterDef(getCharacter(id)), all = standing(d); expect(getCharacter(id).combos.every((c) => all.includes(c)), id).toBe(true); for (const r of all) for (const m of steps(d, r)) { expect(BY_ANIM.has(m.anim), `${id} ${r.name} ${m.anim}`).toBe(true); expect(Math.abs(m.startup - BY_ANIM.get(m.anim)!.startup), `${r.name} ${m.id}`).toBeLessThan(6); } }
    for (const [anim, m] of BY_ANIM) expect(BLOWS[anim as keyof typeof BLOWS], anim).toBe(moveLength(m) + 1);
  });
  it('knows a combo by its buttons and says its name when it lands', () => {
    const r = DEF.routes.find((c) => c.seq.join() === 'LP,LP,HP')!, s = scene([who(TOUGH)]); let named = '';
    for (let i = 0; i < 30 && !named; i++) { s.b.stop(); s.b.hp = LIFE.most; for (const p of s.people) { p.tilt = 0; p.x = s.mover.x; p.z = s.mover.z + 1; } s.run(0.5); for (const k of ['lp', 'lp', 'hp'] as const) { s.b.strike(k); s.run(0.3); named ||= s.b.combo?.name ?? ''; } }
    expect(named).toBe(r.name);
    const low = scene([who(HITS_BACK)]); low.b.strike('hk', true); expect(low.b.act(true)?.clip).toBe(BASE_MOVES.dhk.anim); low.run(0.4); expect(low.log).toContain('down');
  });
  it('is hit back with whole combos, one at a time, and a guard takes nearly all of it', () => {
    const fight = (guard: boolean) => { const s = scene([who(HITS_BACK), who(HITS_BACK, 0.8)]); s.b.strike('lp'); s.run(0.3); let most = 0; for (let t = 0; t < 12 && !s.log.includes('lost'); t += STEP) { s.b.guard = guard; for (const p of s.people) { p.x = s.mover.x + (p === s.people[0] ? 0 : 0.8); p.z = s.mover.z + 0.9; } s.run(STEP / 2); most = Math.max(most, [...(s.b as unknown as { foes: Map<Person, { move: unknown }> }).foes.values()].filter((f) => f.move).length); } return { s, most }; };
    const open = fight(false), shut = fight(true), blows = (l: string[]) => l.filter((e) => BY_ANIM.has(e));
    expect(open.most).toBe(1); expect(new Set(blows(open.s.log)).size).toBeGreaterThan(1); expect(open.s.log).toContain('hurt');
    expect(shut.s.log).not.toContain('hurt'); expect(shut.s.sounds).toContain('block'); expect(shut.s.b.hp).toBeGreaterThan(50);
  });
  it('misses nobody on a device that only makes ten pictures a second', () => {
    for (const k of ['lp', 'hp', 'lk', 'hk'] as const) for (const late of [0, 0.03, 0.06]) { const s = scene([who(HITS_BACK)]); s.b.strike(k); s.b.update(late, 0, 0); for (let i = 0; i < 8; i++) s.b.update(0.1, s.mover.x, s.mover.z); expect(s.log[0], `${k} ${late}`).toBe('panic'); }
  });
});
