import { describe, expect, it } from 'vitest';
import { BUILD, CITIES, clockText, COUNT, CYCLE, EARLY, FIELDS, fieldAt, HOME, local, moment, ON_BAND, ringTurn, SIGHTS, STAYS, sun } from '@/world/city/worldClock';

const at = (iso: string) => Date.parse(iso) / 1000, turn = (a: number) => ((a % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;

describe('Weltzeituhr', () => {
  it('has a field for each hour, and Berlin stands on its own', () => {
    expect(FIELDS).toHaveLength(24); expect(FIELDS[1][0]).toContain('BERLIN'); expect(FIELDS[9][1]).toContain('TOKIO'); expect(FIELDS[19][0]).toContain('NEW YORK');
    // to the right for whoever stands outside: further east there is further along against the angle
    expect(turn(fieldAt(2) - fieldAt(1))).toBeCloseTo(-Math.PI / 12);
  });
  it('shows in every field the hour that it is there', () => {
    // the number h of the ring looks at -h fields from the 24, before the ring is turned
    for (const time of ['2026-12-31T22:00:00Z', '2026-07-01T10:00:00Z', '2027-03-10T05:00:00Z']) {
      const now = at(time), summer = time.includes('-07-') ? 1 : 0;
      for (const [k, zone] of [[1, 'Europe/Berlin'], [9, 'Asia/Tokyo'], [8, 'Asia/Shanghai'], [21, 'America/Argentina/Buenos_Aires']] as const) {
        const hour = local(now, zone).hour + (k === 1 ? 0 : summer), number = ringTurn(now) - (hour * Math.PI) / 12; expect(turn(number - fieldAt(k)), `${zone} ${time}`).toBeCloseTo(0, 5);
      }
    }
  });
  it('knows the time of every city, with half hours and summer', () => {
    expect(clockText(at('2026-12-31T22:59:59Z'), 'Europe/Berlin')).toBe('23:59'); expect(clockText(at('2026-12-31T23:00:00Z'), 'Europe/Berlin')).toBe('00:00'); expect(clockText(at('2026-07-01T10:00:00Z'), 'Asia/Kolkata')).toBe('15:30');
    for (const [name, lat, lon, zone] of CITIES) { expect(clockText(0, zone), name).toMatch(/^\d\d:\d\d$/); expect(Math.abs(lat)).toBeLessThan(90); expect(Math.abs(lon)).toBeLessThanOrEqual(180); }
  });
  it('puts the sun where it is', () => {
    const [june, noon] = sun(at('2026-06-21T12:00:00Z')), [december] = sun(at('2026-12-21T12:00:00Z')), [march] = sun(at('2026-03-20T14:46:00Z')), deg = 180 / Math.PI;
    expect(june * deg).toBeCloseTo(23.4, 0); expect(december * deg).toBeCloseTo(-23.4, 0); expect(Math.abs(march * deg)).toBeLessThan(1); expect(Math.abs(turn(noon) * deg)).toBeLessThan(1.5);
    // it is highest over Greenwich a quarter of an hour early in November and as much late in February
    expect(turn(sun(at('2026-11-03T12:00:00Z'))[1]) * deg).toBeCloseTo(-4.1, 0); expect(turn(sun(at('2026-02-11T12:00:00Z'))[1]) * deg).toBeCloseTo(3.6, 0);
  });
  it('counts down to every full five minutes and goes back to the earth', () => {
    const full = at('2026-12-30T10:05:00Z'), m = (t: number) => moment(full + t);
    expect(m(-EARLY - 1).stage).toBe('earth'); expect(m(-EARLY + 0.5).stage).toBe('gather'); expect(m(-COUNT)).toMatchObject({ stage: 'count', digit: 10 }); expect(m(-0.5)).toMatchObject({ stage: 'count', digit: 1 }); expect(m(0).stage).toBe('burst');
    expect(m(BUILD + 1).stage).toBe('sight'); expect(m(STAYS + 1).stage).toBe('home'); expect(m(STAYS + HOME + 1).stage).toBe('earth'); expect(STAYS + HOME + EARLY).toBeLessThan(CYCLE);
    for (let t = -EARLY; t < CYCLE - EARLY; t += 0.5) { const k = m(t); expect(k.t).toBeGreaterThanOrEqual(0); expect(k.minute).toBeGreaterThanOrEqual(0); expect(SIGHTS[k.sight][0]).toBe(k.city); }
  });
  it('shows another city each time, all of them in turn', () => {
    const from = at('2026-12-30T10:05:00Z'), seen = Array.from({ length: SIGHTS.length }, (_, i) => moment(from + i * CYCLE + 20)).filter((m) => m.sight >= 0).map((m) => m.city); expect(new Set(seen).size).toBe(seen.length);
  });
  it('greets the city where a day begins, on every full hour of the winter', () => {
    const from = at('2026-12-05T00:00:00Z'), cities = Array.from({ length: 24 }, (_, h) => moment(from + h * 3600 + 20)); expect(new Set(cities.map((m) => m.city)).size).toBe(24); expect(cities[23]).toMatchObject({ city: 'BERLIN' }); expect(cities[15].city).toBe('TOKIO');
    for (const m of cities) expect(m.sight >= 0 || m.words === m.city).toBe(true); expect(ON_BAND).toBe(24);
  });
  it('wishes a happy new year where it begins, and for an hour in Berlin', () => {
    expect(moment(at('2026-12-31T15:00:10Z'))).toMatchObject({ city: 'TOKIO', year: 2027, words: '2027', sight: -1 }); expect(moment(at('2026-12-31T22:59:55Z'))).toMatchObject({ stage: 'count', digit: 5, city: 'BERLIN', year: 2027 });
    expect(moment(at('2026-12-31T23:35:10Z'))).toMatchObject({ city: 'BERLIN', year: 2027 }); expect(moment(at('2027-01-01T00:05:10Z')).year).toBe(0); expect(moment(at('2027-01-01T05:00:10Z'))).toMatchObject({ city: 'NEW YORK', year: 2027 });
  });
});
