import { describe, expect, it } from 'vitest';
import { coneAt, DOME, domeAt, DOME_ROWS, domeBlocks, rampAt } from '../../src/world/city/dome';
import { placesIn, REICHSTAG } from '../../src/world/city/places';
import { chunkOf } from '../../src/world/core/chunk';
import { Ground } from '../../src/world/core/Ground';
import { BODY } from '../../src/world/core/mover';
import { domeFrame, domeGlass, domeGuests } from '../../src/world/view/city/LandmarksReichstagDome';

const roof = DOME.y + 0.04;
/** The ground with nothing but our own things, and somebody who only knows how to walk: what is below the feet, and whether the body fits. */
const ground = new Ground();
for (let cx = chunkOf(REICHSTAG.x - 60); cx <= chunkOf(REICHSTAG.x + 60); cx++) for (let cz = chunkOf(REICHSTAG.z - 60); cz <= chunkOf(REICHSTAG.z + 60); cz++) ground.add({ cx, cz, heights: new Float32Array(100000), solids: placesIn(cx, cz).solids, things: [] } as never);
const world = (a: number, b: number): [number, number] => { const s = Math.sin(REICHSTAG.turn), c = Math.cos(REICHSTAG.turn); return [REICHSTAG.x + c * a + s * b, REICHSTAG.z - s * a + c * b]; };
function stand(a: number, b: number, y: number): { floor: number; free: boolean } {
  const [x, z] = world(a, b); let floor = 0, free = true; ground.near(x, z, BODY.radius, (s) => { if (s.top <= y + BODY.step) floor = Math.max(floor, s.top); });
  ground.near(x, z, BODY.radius, (s) => { if (s.top > y + BODY.step && s.base < floor + BODY.height) free = false; }); return { floor, free };
}

describe('dome of the Reichstag', () => {
  it('has the measures of the real one', () => {
    expect(DOME.top - DOME.y).toBeCloseTo(23.4, 1); expect(DOME.r * 2).toBeCloseTo(39.2, 1); expect(DOME_ROWS).toHaveLength(18); expect(DOME.panes[0] * DOME.panes[1]).toBe(360);
    const long = DOME_ROWS.slice(1).map((y, i) => Math.hypot(y - DOME_ROWS[i], domeAt(y) - domeAt(DOME_ROWS[i]))); expect(Math.max(...long) - Math.min(...long)).toBeLessThan(0.08);
  });
  it('keeps ramps, cone and glass apart', () => {
    for (let i = 0; i <= 50; i++) for (const k of [0, 1] as const) { const q = rampAt(i / 50, k); expect(q.out).toBeLessThan(domeAt(q.y + BODY.height)); expect(q.in).toBeGreaterThan(coneAt(q.y) + 1.6); }
    const half = DOME.climb / DOME.turns / 2; expect(half - DOME.thick).toBeGreaterThan(BODY.height + 0.5);
  });
  it('lets somebody in through both doors and up both ramps to the platform, and nowhere through the glass', () => {
    for (const e of [-1, 1]) for (let b = 24; b > 9; b -= 0.2) expect(stand(0, e * b, roof), `door ${e * b}`).toMatchObject({ free: true });
    for (let k = 0; k < 24; k++) if (k % 12 !== 6) { const w = (k / 24) * Math.PI * 2; expect(stand(19.4 * Math.cos(w), 19.4 * Math.sin(w), roof).free).toBe(false); }
    for (const k of [0, 1] as const) { let y = roof; for (let i = 0; i <= 900; i++) { const q = rampAt(i / 900, k), r = (q.in + q.out) / 2, at = stand(r * Math.cos(q.w), r * Math.sin(q.w), y); expect(at.free, `ramp ${k} at ${i / 900}`).toBe(true); y = at.floor; } expect(y).toBeCloseTo(DOME.y + 0.08 + DOME.climb, 1);
      const q = rampAt(1, k), w = q.w + 0.3; for (let r = (q.in + q.out) / 2; r > DOME.bench + 0.5; r -= 0.2) expect(stand(r * Math.cos(w), r * Math.sin(w), y), `landing ${k} at ${r}`).toMatchObject({ free: true }); }
  });
  it('is one closed model with a smaller one for weak chips', () => {
    for (const make of [domeFrame, domeGlass, domeGuests]) { const [fine, few] = [make(true), make(false)]; for (const g of [fine, few]) { expect([...(g.attributes.position.array as Float32Array)].every(Number.isFinite)).toBe(true); expect([...(g.attributes.normal.array as Float32Array)].every(Number.isFinite)).toBe(true); } expect(few.index!.count).toBeLessThan(fine.index!.count); }
    expect(domeFrame(true).index!.count / 3).toBeLessThan(60000); expect(domeFrame(false).index!.count / 3).toBeLessThan(26000); expect(domeBlocks().length).toBeLessThan(700);
  });
});
