import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR } from '@/game/characters/storyAvatar';
import { readCity, Track } from '@/world/online/cityNet';

const at = (x: number, over = {}) => ({ x, y: 0, z: 0, heading: 0, speed: 1.5, grounded: true, ...over });

describe('everybody else in the city', () => {
  it('believes nothing that comes from the network', () => {
    expect(readCity('{"t":"city","you":1,"people":[{"id":1,"name":"A","look":"{}"}]}')).toEqual({ t: 'city', you: 1, people: [{ id: 1, name: 'A', look: '{}' }] });
    expect(readCity('{"t":"at","all":[[2,1,2,3,0,1,1]]}')).toEqual({ t: 'at', all: [{ id: 2, x: 1, y: 2, z: 3, heading: 0, speed: 1, grounded: true }] });
    for (const bad of ['', 'null', '[]', '{"t":"city","you":1,"people":[null]}', '{"t":"city","you":0,"people":[]}', '{"t":"at","all":[[2,1e9,2,3,0,1,1]]}', '{"t":"at","all":[[2,null,2,3,0,1,1]]}', '{"t":"at","all":[2]}', `{"t":"at","all":${JSON.stringify(Array(21).fill([2, 1, 2, 3, 0, 1, 1]))}}`]) expect(readCity(bad), bad).toBeNull();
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
  it('does not fly through the city when somebody jumps to another place, and turns the short way', () => {
    const t = new Track(); t.add(at(0), 0); t.add(at(500), 100); expect(t.at(100)!.x).toBe(500);
    const u = new Track(); u.add(at(0, { heading: 3 }), 0); u.add(at(1, { heading: -3 }), 100); expect(Math.abs(u.at(300)!.heading)).toBeGreaterThan(3);
  });
});
