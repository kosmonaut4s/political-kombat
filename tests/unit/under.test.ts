import { expect, it } from 'vitest';
import { AREA, toStill } from '@/world/city/format';
import { LINES, ride, STATIONS, TUNNELS } from '@/world/under/net';

it('every station lies below the city that is there, and its stair is not at a memorial', () => {
  for (const { id, x, z } of STATIONS) { expect(x > AREA.x0 && x < AREA.x1 && z > AREA.z0 && z < AREA.z1, id).toBe(true); expect(toStill(x, z), id).toBeGreaterThan(20); }
  expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length);
});
it('stops of a line are as far from each other as in the real city', () => { for (const t of TUNNELS) { expect(t.long, `${t.a} ${t.b}`).toBeGreaterThan(250); expect(t.long, `${t.a} ${t.b}`).toBeLessThan(1100); } });
it('one gets from every station to every other one, and changes where two lines meet', () => {
  for (const a of STATIONS) for (const b of STATIONS) expect(ride(a.id, b.id)?.at(-1)).toBe(b.id);
  expect(ride('friedrichstrasse', 'museumsinsel')).toEqual(['friedrichstrasse', 'unter-den-linden', 'museumsinsel']);
  expect(LINES.flatMap((l) => l.stops)).toEqual(expect.arrayContaining(STATIONS.map((s) => s.id)));
});
