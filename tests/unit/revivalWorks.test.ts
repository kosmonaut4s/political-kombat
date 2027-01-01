import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DISTRICTS, SITE } from '@/world/city/life';
import { GIFTS } from '@/world/view/city/RevivalPlaza';
import { LAYOUTS, POLES } from '@/world/view/city/RevivalWorks';

const read = (path: string) => { const file = readFileSync(path); return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh: number; scale: number[] }[]; meshes: { primitives: { attributes: { POSITION: number } }[] }[]; accessors: { min: number[]; max: number[] }[] }; };
const models = read('public/assets/works/works.glb'), plaza = read('public/assets/plaza/plaza.glb');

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
  it('give way to real models that stand within what keeps people out', () => {
    const v = new Vector3(), room = { tub: SITE.bed, dry: SITE.bed, bloom: SITE.bed, bloom2: SITE.bed, shut: SITE.cafe, cafe: SITE.cafe, slate: [0.42, 0.34], junk: SITE.works, market: SITE.market, seat: SITE.works, deck: SITE.stage, sheet: SITE.stage, show: SITE.stage };
    for (const [kind, parts] of Object.entries(GIFTS)) for (const { name, at } of parts) {
      const n = plaza.nodes.find((o) => o.name === name); expect(n, name).toBeDefined(); if (/^(parasol|stall)/.test(name)) continue; // their roofs reach out over the heads
      const { min, max } = plaza.accessors[plaza.meshes[n!.mesh].primitives[0].attributes.POSITION], [w, d] = room[kind as keyof typeof GIFTS];
      for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) { v.set(x, y, z).multiplyScalar(n!.scale[0]).applyMatrix4(at); expect(Math.abs(v.x), `${kind} ${name}`).toBeLessThan(w + 0.35); expect(Math.abs(v.z), `${kind} ${name}`).toBeLessThan(d + 0.35); expect(v.y, `${kind} ${name}`).toBeGreaterThan(-0.05); }
    }
  });
  it('leave the place free from which the front is repaired', () => {
    const { x, z } = DISTRICTS[0].spots.find((s) => s.id === 'fassade')!; for (const { ring } of POLES) expect(Math.hypot(ring[0] - x, ring[1] - z)).toBeGreaterThan(1);
  });
});
