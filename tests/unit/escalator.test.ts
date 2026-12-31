import { expect, it } from 'vitest';
import { Ground } from '@/world/core/Ground';
import { createMover, move, STEP_SECONDS } from '@/world/core/mover';
import { allChunks, FALL, FLIGHTS, inRoom, PLATFORM, RUN, STAIR } from '@/world/under/area';
import { RIDE, stairsAt, topAt } from '@/world/under/escalator';
import { Folk } from '@/world/under/folk';
import { Rider } from '@/world/under/Rider';
import { DAY, HEADWAY } from '@/world/under/trains';

const ground = new Ground(); for (const c of allChunks()) ground.add(c);
const still = { x: 0, z: 0, run: false, jump: false };
/** Somebody `u` metres up the stairs number `n`, on the side that goes up or on the other one. */
const on = (n: number, u: number, up: boolean) => { const { hall, s } = FLIGHTS[n], [x, z] = inRoom(hall, s * (STAIR.from + u), s * (up ? 0.85 : -0.85)); return { m: createMover(x, hall.floor + PLATFORM.high + (u / STAIR.run + 1) * STAIR.rise, z, 0), base: hall.floor + PLATFORM.high }; };

it('a train and a day are a whole number of steps, so that nobody ever stands between two', () => { for (const t of [HEADWAY, DAY]) { const n = (t * RIDE) / STAIR.run; expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-9); } });
it('carries whoever stands still up or down on one and the same step, and puts them down at the end', () => {
  for (const [n, up] of [[0, true], [0, false], [5, true], [9, false]] as const) {
    const { m, base } = on(n, up ? 0.4 : RUN - 0.4, up), rider = new Rider(); let day = 50, rough = 0; for (let i = 0; i < 20; i++) rider.step((day += STEP_SECONDS), m, still, ground, () => move(m, still, ground));
    for (let i = 0; i < 60 * 14; i++) { const last = m.y; rider.step((day += STEP_SECONDS), m, still, ground, () => move(m, still, ground)); const u = stairsAt(m.x, m.y, m.z, 9)!.u; if (u > 0 && u < RUN) rough = Math.max(rough, Math.abs(m.y - last)); }
    expect(m.y).toBeCloseTo(base + (up ? FALL : 0), 2); const at = stairsAt(m.x, m.y, m.z, 1.5)!; if (up) { expect(at.u).toBeGreaterThan(RUN + 0.4); } else expect(at.u).toBeLessThan(-0.4);
    // a step rises by less than a centimetre in a sixtieth of a second: whoever stood on another one each moment would hop
    expect(rough).toBeLessThan(0.02);
  }
});
it('is slower than somebody who runs against it', () => { const { m } = on(0, 6, true), { hall, s } = FLIGHTS[0], rider = new Rider(), down = { x: -hall.dx * s, z: -hall.dz * s, run: true, jump: false }; let day = 9; for (let i = 0; i < 120; i++) rider.step((day += STEP_SECONDS), m, down, ground, () => move(m, down, ground)); expect(stairsAt(m.x, m.y, m.z, 9)!.u).toBeLessThan(0); });
it('the people stand on its steps, and on the side that goes their way', () => {
  const folk = new Folk(), { hall } = FLIGHTS[0]; let many = 0;
  for (let day = 20; day < 20 + HEADWAY; day += 0.7) for (const p of folk.near(day, hall.x, hall.floor + 1, hall.z, 60, 4, 1)) {
    const at = stairsAt(p.x, p.y, p.z, -0.6); if (!at || p.speed) continue; const up = at.c > 0, act = p.acts.find((a) => a.step && a.hall === hall)!; expect(act).toBeTruthy(); many++; expect(Math.abs(p.y - hall.floor - PLATFORM.high - topAt(at.u, day, up)), `${day} ${at.u}`).toBeLessThan(0.02);
  }
  expect(many).toBeGreaterThan(20);
});
