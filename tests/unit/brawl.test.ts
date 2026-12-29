import { describe, expect, it } from 'vitest';
import { Brawl, LIFE, type BrawlHost, type Mob } from '@/world/fight/Brawl';
import { calm, fights, veiled } from '@/world/fight/passerby';
import type { Person } from '@/world/people/crowd';
import { MEMORIAL } from '@/world/city/format';

const STEP = 1 / 60;
const own = (f: (own: number) => boolean) => { for (let i = 1; i < 5000; i++) if (f(i / 5000)) return i / 5000; throw new Error('nobody'); };
const who = (o: number, x = 0, z = 1.2, avatar = 0) => ({ x, y: 0, z, heading: 0, own: o, avatar, there: 1, tilt: 0, guest: -1, speed: 0 }) as unknown as Person;
const HITS_BACK = own((o) => fights(who(o)) && !veiled(o)), TOUGH = own((o) => fights(who(o)) && veiled(o)), RUNS = own((o) => !fights(who(o)));

function scene(people: Person[], x = 0, z = 0, busy = false) {
  const log: string[] = [], angry = new Set<Person>();
  for (const p of people) { p.x += x; p.z += z; }
  const mob: Mob = { people, rage: (p) => { angry.add(p); }, raging: (p) => angry.has(p), blow: () => { log.push('blow'); }, shove: () => { log.push('shove'); }, fell: (p) => { angry.delete(p); p.tilt = 1; log.push('fell'); }, panic: () => { log.push('panic'); }, calmDown: (p) => { angry.delete(p); } };
  const host: BrawlHost = { busy: () => busy, shows: () => true, sound: () => undefined, won: (t) => { log.push(t ? 'won tough' : 'won'); }, lost: () => { log.push('lost'); }, hurt: () => { log.push('hurt'); }, hushed: () => { log.push('hushed'); } };
  const mover = { x, y: 0, z, heading: 0, grounded: true }, b = new Brawl({ mover, camera: { perspective: 'third', yaw: 0 }, ground: { sweep: (...a) => a[6] } }, mob, host);
  const run = (seconds: number, hits = false) => { for (let t = 0; t < seconds; t += STEP) { if (hits) b.strike(); b.update(STEP, mover.x, mover.z); } };
  return { b, log, angry, mover, run };
}

describe('a fight in the street', () => {
  it('begins with a blow and without a question, and ends with somebody on the ground', () => {
    const s = scene([who(HITS_BACK)]); s.b.strike(); s.run(0.2);
    expect(s.log.slice(0, 2)).toEqual(['panic', 'shove']); expect(s.angry.size).toBe(1); expect(s.b.active).toBe(true);
    s.run(6, true); expect(s.log.filter((e) => e === 'won')).toHaveLength(1); expect(s.b.active).toBe(false);
  });
  it('brings nothing against somebody who does not fight', () => {
    const s = scene([who(RUNS)]); s.run(3, true);
    expect(s.angry.size).toBe(0); expect(s.log).toContain('fell'); expect(s.log.join()).not.toContain('won');
  });
  it('is lost by whoever only stands there: they lie, then get up with a part of their strength', () => {
    const s = scene([who(HITS_BACK)]); s.b.strike(); s.run(0.3); for (let i = 0; i < 60 && !s.log.includes('lost'); i++) s.run(1);
    expect(s.log).toContain('hurt'); expect(s.log.filter((e) => e === 'lost')).toHaveLength(1); expect(s.b.act?.clip).toBe('fallen'); expect(s.angry.size).toBe(0);
    s.b.strike(); expect(s.b.act?.clip).toBe('fallen');
    s.run(2.7); expect(s.b.act).toBeNull(); expect(s.b.hp).toBeGreaterThanOrEqual(LIFE.again); s.run(12); expect(s.b.hp).toBe(LIFE.most);
  });
  it('takes longer against one who had only looked harmless', () => {
    const blows = (o: number) => { const s = scene([who(o)]); let t = 0; while (!s.log.some((e) => e.startsWith('won')) && t < 20) { s.run(0.1, true); s.b.hp = LIFE.most; t += 0.1; } return [t, s.log.find((e) => e.startsWith('won'))] as const; };
    const [easy, a] = blows(HITS_BACK), [hard, b] = blows(TOUGH); expect([a, b]).toEqual(['won', 'won tough']); expect(hard).toBeGreaterThan(easy);
  });
  it('has three against one at most', () => {
    const s = scene([who(HITS_BACK), ...Array.from({ length: 40 }, (_, i) => who(((i * 0.0237) % 1) || 0.5, ((i % 7) - 3) * 0.7, 3 + (i % 5) * 0.5))]); s.b.strike(); s.run(0.3);
    expect(s.angry.size).toBeGreaterThan(1); expect(s.angry.size).toBeLessThanOrEqual(3);
  });
  it('hits nobody behind the player, on another floor or behind a window that is open', () => {
    const behind = scene([who(HITS_BACK, 0, -1.2)]); behind.run(1, true); expect(behind.log).toEqual([]);
    const p = who(HITS_BACK); p.y = 4; const above = scene([p]); above.run(1, true); expect(above.log).toEqual([]);
    const shut = scene([who(HITS_BACK)], 0, 0, true); shut.run(1, true); expect(shut.log).toEqual([]);
  });
  it('does not exist at the memorial', () => {
    const x = (MEMORIAL.x0 + MEMORIAL.x1) / 2, z = (MEMORIAL.z0 + MEMORIAL.z1) / 2; expect(calm(x, z)).toBe(true);
    const s = scene([who(HITS_BACK)], x, z); s.run(1, true); expect(new Set(s.log)).toEqual(new Set(['hushed']));
  });
});
