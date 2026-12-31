import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR } from '@/game/characters/storyAvatar';
import { hullMessage, rideNumber, rideOf, readCity, Track } from '@/world/online/cityNet';

const at = (x: number, over = {}) => ({ x, y: 0, z: 0, heading: 0, speed: 1.5, grounded: true, ...over });

describe('everybody else in the city', () => {
  it('believes nothing that comes from the network', () => {
    expect(readCity('{"t":"city","you":1,"people":[{"id":1,"name":"A","look":"{}"}]}')).toEqual({ t: 'city', you: 1, people: [{ id: 1, name: 'A', look: '{}' }] });
    expect(readCity('{"t":"at","all":[[2,1,2,3,0,1,1]]}')).toEqual({ t: 'at', all: [{ id: 2, x: 1, y: 2, z: 3, heading: 0, speed: 1, grounded: true, ride: null }] });
    expect(readCity('{"t":"at","now":1700000000000,"all":[]}')).toEqual({ t: 'at', now: 1700000000000, all: [] }); expect(readCity('{"t":"at","now":"x","all":[]}')).toEqual({ t: 'at', all: [] });
    expect(['2', '5', '9', '"length"'].map((r) => { const m = readCity(`{"t":"at","all":[[2,1,2,3,0,1,1,${r}]]}`); return m?.t === 'at' && m.all[0].ride; })).toEqual(['bike', 'taxi', null, null]);
    expect(readCity('{"t":"egg","id":"telefon","ago":20,"n":2,"who":"x"}')).toEqual({ t: 'egg', id: 'telefon', ago: 20, n: 2 }); for (const m of ['"id":"<b>","ago":0,"n":1', '"id":"ente","ago":-1,"n":1', '"id":"ente","ago":1e9,"n":1', '"id":"ente","ago":0,"n":0', '"id":"ente"']) expect(readCity(`{"t":"egg",${m}}`), m).toBeNull();
    for (const bad of ['', 'null', '[]', '{"t":"city","you":1,"people":[null]}', '{"t":"city","you":0,"people":[]}', '{"t":"at","all":[[2,1e9,2,3,0,1,1]]}', '{"t":"at","all":[[2,null,2,3,0,1,1]]}', '{"t":"at","all":[2]}', `{"t":"at","all":${JSON.stringify(Array(21).fill([2, 1, 2, 3, 0, 1, 1]))}}`]) expect(readCity(bad), bad).toBeNull();
  });
  it('knows who has a boat or a tram, and which one', () => {
    expect(readCity('{"t":"hulls","all":[[0,5],[2,1,10,1,20,99.5]],"no":1}')).toEqual({ t: 'hulls', all: [{ kind: 'boat-taxi', n: 5, at: null }, { kind: 'tram', n: 1, at: [10, 1, 20, 99.5] }], no: true });
    for (const bad of ['[[6,5]]', '[[0,-1]]', '[[0,1.5]]', '[[0,5,1,2,3]]', '[[0,5,1,2,3,null]]', '[null]', '5']) expect(readCity(`{"t":"hulls","all":${bad}}`)).toBeNull();
    const m = readCity(`{"t":"at","all":[[2,1,2,3,0,1,1,${20 + 20 * 5}]]}`); expect(m?.t === 'at' && m.all[0]).toMatchObject({ ride: 'boat-taxi', car: 5 });
    for (const [kind, n] of [['sky-car', 412], ['sky-parcel', 9], ['sky-ship', 0]] as const) { expect(rideOf(rideNumber(kind, n))).toEqual({ ride: kind, car: n }); expect(hullMessage({ take: [kind, n] })).toMatchObject({ take: [3 + ['sky-car', 'sky-parcel', 'sky-ship'].indexOf(kind), n] }); }
    expect(hullMessage({ take: ['tram', 2] })).toEqual({ t: 'hull', take: [2, 2] }); expect(hullMessage({ leave: null })).toEqual({ t: 'hull', leave: null });
  });
  it('goes on seeing somebody get out who has said so once', () => {
    const t = new Track(), car = { speed: 0, ride: 'boat-taxi' as const }; t.add(at(0, car), 0); t.add(at(0, { ...car, grounded: false }), 3000);
    expect([1000, 4000, 6000].map((now) => t.at(now)!.grounded)).toEqual([true, false, false]);
    // whoever has fallen silent in the middle of a jump stands
    const u = new Track(); u.add(at(0, { grounded: false }), 0); u.add(at(1, { grounded: false }), 100); expect(u.at(9000)!.grounded).toBe(true);
  });
  it('fits into the messages of the server', () => {
    expect(JSON.stringify({ ...DEFAULT_AVATAR, name: 'ä'.repeat(22), hero: 'x'.repeat(24) }).length).toBeLessThan(400);
  });
  it('walks evenly between two places, a little later than they came', () => {
    const t = new Track(); for (let i = 0; i < 6; i++) t.add(at(i), 1000 + i * 100);
    expect(t.at(1500)!.x).toBeCloseTo(2.5); expect(t.at(1550)!.x).toBeCloseTo(3);
  });
  it('stands still when nothing more comes, and starts again without a jump', () => {
    const t = new Track(); t.add(at(0), 0); expect(t.at(5000)).toMatchObject({ x: 0, speed: 0 });
    t.add(at(1), 10_000); expect(t.at(10_050)!.x).toBe(0); expect(t.at(10_200)!.x).toBeCloseTo(0.5); expect(t.at(10_300)!.x).toBe(1);
  });
  it('rides on evenly when the line has a gap, and does not run away when it stays silent', () => {
    const t = new Track(), moto = (s: number) => at(17 * s, { speed: 17, ride: 'moto' as const }); for (let i = 0; i <= 5; i++) t.add(moto(i / 10), i * 100);
    let was = t.at(500)!.x, most = 0;
    for (let now = 516; now <= 1600; now += 16) { if (now >= 1100 && now < 1116) t.add(moto(1.1), 1100); if (now > 1116 && now % 100 < 16) t.add(moto(now / 1000), now); const { x } = t.at(now)!; most = Math.max(most, Math.abs(x - was)); was = x; }
    expect(most).toBeLessThan(0.6);
    expect(t.at(60_000)!.x).toBeLessThan(17 * 1.6 + 8);
  });
  it('what the line has held back and lets go together is ridden one after the other', () => {
    const t = new Track(), moto = (now: number) => at((17 * now) / 1000, { speed: 17, ride: 'moto' as const }); let was = 0, most = 0;
    for (let now = 0, sent = 0; now < 6000; now += 5) {
      if (now % 2000 >= 500) for (; sent <= now; sent += 100) t.add(moto(sent), now);
      const x = t.at(now)?.x; if (x === undefined) continue; if (now > 1000) most = Math.max(most, Math.abs(x - was)); was = x;
    }
    expect(most).toBeLessThan(0.5); expect(was).toBeGreaterThan(17 * 5.5);
  });
  it('a taxi flies on over a gap, and a ride that has come to a stand stays where it is', () => {
    const t = new Track(); t.add(at(0, { speed: 0, ride: 'taxi' }), 0); t.add(at(4, { speed: 0, ride: 'taxi' }), 100); t.add(at(28, { speed: 0, ride: 'taxi' }), 700);
    expect(t.at(650)!.x).toBeCloseTo(16); expect(t.at(650)!.ride).toBe('taxi');
    const u = new Track(); u.add(at(0, { ride: 'moto' }), 0); u.add(at(1, { speed: 0, ride: 'moto' }), 100); expect(u.at(5000)!.x).toBe(1);
  });
  it('does not fly through the city when somebody jumps to another place, and turns the short way', () => {
    const t = new Track(); t.add(at(0), 0); t.add(at(500), 100); expect(t.at(100)!.x).toBe(500);
    const u = new Track(); u.add(at(0, { heading: 3 }), 0); u.add(at(1, { heading: -3 }), 100); expect(Math.abs(u.at(300)!.heading)).toBeGreaterThan(3);
  });
});

it('who rides along with whom is only believed when it can be', () => {
  expect(readCity('{"t":"with","all":[[2,1],[5,3]],"no":1}')).toEqual({ t: 'with', all: [[2, 1], [5, 3]], no: true }); expect(readCity('{"t":"with","all":[]}')).toEqual({ t: 'with', all: [] });
  expect(readCity('{"t":"with","all":[[2,1],[5,1]],"seats":[0,15]}')).toEqual({ t: 'with', all: [[2, 1], [5, 1]], seats: [0, 15] }); for (const seats of ['[0]', '[0,16]', '[0,-1]', '[0,1.5]', '3']) expect(readCity(`{"t":"with","all":[[2,1],[5,1]],"seats":${seats}}`), seats).toEqual({ t: 'with', all: [[2, 1], [5, 1]] });
  for (const bad of ['[[1,1]]', '[[0,1]]', '[[1]]', '[[1,2,3]]', '[["1",2]]', '[null]', '5']) expect(readCity(`{"t":"with","all":${bad}}`), bad).toBeNull();
});
