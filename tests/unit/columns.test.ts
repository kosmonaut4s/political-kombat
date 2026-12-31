import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Ground } from '@/world/core/Ground';
import { JOB_KINDS } from '@/world/guide/jobs';
import { dutyThing, gate, jobThing, repairThing } from '@/world/view/checkThings';
import { Columns } from '@/world/view/Columns';

const ground = { height: () => 2 } as unknown as Ground;

describe('checkpoints', () => {
  it.each([...JOB_KINDS.map((k) => [k, () => jobThing(k), 0.75] as const), ['repair', repairThing, 0.75] as const, ['duty', dutyThing, 0.75] as const, ['race', () => gate(1.15, 0.09), 1.6] as const, ['rally', () => gate(3, 0.16), 3.8] as const])('%s has a thing around its middle that is whole and not too heavy', (_, make, most) => {
    const g = make(), at = g.attributes.position.array; expect(at.every(Number.isFinite)).toBe(true); expect(g.index!.count / 3).toBeLessThan(30_000);
    g.computeBoundingBox(); const { min, max } = g.boundingBox!; expect(Math.max(...min.toArray().map((v) => -v), ...max.toArray())).toBeLessThan(most); expect(max.clone().sub(min).length()).toBeGreaterThan(0.7);
  });
  it('come up, notice who comes, burst once somebody has been there, and are gone then', () => {
    const c = new Columns(['#ffffff', '#ffffff'], repairThing, ground), [a, b] = [{ x: 0, z: 0 }, { x: 50, z: 0 }]; c.add(a); c.add(b, 6);
    const run = (s: number, x: number) => { for (let t = 0; t < s; t += 0.05) c.update(0.05, x, 0, () => 0); }, [one, area] = c.group.children;
    run(1, 30); expect(one.children).toHaveLength(2); expect(area.children).toHaveLength(1); const low = one.children[1].position.y;
    // over the head of whoever stands in it
    run(2, 0); expect(one.children[1].position.y).toBeGreaterThan(low + 0.9);
    c.keep([b]); run(0.4, 0); expect(c.group.children).toHaveLength(2); run(1, 0); expect(c.group.children).toEqual([area]); expect(area.position).toEqual(new Vector3(50, 2.03, 0)); expect(one.children[0]).toBeInstanceOf(Mesh); c.dispose();
  });
});
