import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DISTRICTS, SITE } from '@/world/city/life';
import { LAYOUTS, POLES } from '@/world/view/city/RevivalWorks';

const file = readFileSync('public/assets/works/works.glb'), models = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh: number; scale: number[] }[]; meshes: { primitives: { attributes: { POSITION: number } }[] }[]; accessors: { min: number[]; max: number[] }[] };

describe('the building sites on Alexanderplatz', () => {
  it('have a model for everything that stands there', () => {
    const there = models.nodes.map((n) => n.name);
    for (const n of [...Object.values(LAYOUTS).flat().map((i) => i.name), 'mixer-drum', 'frame', 'post', 'foot', 'bay', 'brace', 'brace2', 'ladder', 'spot']) expect(there).toContain(n);
  });
  it('do not reach further than what keeps people out', () => {
    const [w, d] = SITE.works, v = new Vector3();
    for (const kind of ['light', 'mortar', 'store'] as const) for (const { name, at } of LAYOUTS[kind]) {
      const n = models.nodes.find((o) => o.name === name)!, { min, max } = models.accessors[models.meshes[n.mesh].primitives[0].attributes.POSITION];
      for (const x of [min[0], max[0]]) for (const z of [min[2], max[2]]) { v.set(x, 0, z).multiplyScalar(n.scale[0]).applyMatrix4(at); expect(Math.abs(v.x), `${kind} ${name}`).toBeLessThan(w + 0.15); expect(Math.abs(v.z), `${kind} ${name}`).toBeLessThan(d + 0.15); }
    }
  });
  it('leave the place free from which the front is repaired', () => {
    const { x, z } = DISTRICTS[0].spots.find((s) => s.id === 'fassade')!; for (const { ring } of POLES) expect(Math.hypot(ring[0] - x, ring[1] - z)).toBeGreaterThan(1);
  });
});
