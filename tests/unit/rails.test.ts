import { expect, it } from 'vitest';
import { STRETCHES } from '@/world/plan/rails';
import { hallOf } from '@/world/under/area';
import { LINES } from '@/world/under/net';
import { countOf, trainAt } from '@/world/under/trains';

it('the lines on the large map lead from platform to platform, and every train is on them', () => {
  expect(STRETCHES.map((s) => s.line).sort()).toEqual(LINES.map((l) => l.id).sort());
  for (const { line, stops, ways } of STRETCHES) {
    LINES.find((l) => l.id === line)!.stops.forEach((id, i) => { const h = hallOf(line, id); expect(Math.hypot(stops[i][0] - h.x, stops[i][1] - h.z), `${line} ${id}`).toBeLessThan(1); });
    const p = ways.flat(), off = (x: number, z: number) => Math.min(...p.slice(1).map(([bx, bz], i) => { const [ax, az] = p[i], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); }));
    // the rails lie five and a half metres beside the middle; in the last station half of a train stands beyond the middle
    for (let k = 0; k < countOf(line); k++) for (const day of [0, 500, 1234.5]) { const { cars, next, at } = trainAt(line, k, day); if (next && at && LINES.find((l) => l.id === line)!.stops.slice(1, -1).includes(at)) for (const c of cars) expect(off(c.x, c.z), `${line} ${k} ${day}`).toBeLessThan(8); }
  }
});
