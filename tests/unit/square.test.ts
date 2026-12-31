import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { unpack, WIDE } from '@/world/city/format';
import { OURS } from '@/world/city/places';
import { frenchChurch, germanChurch } from '@/world/view/city/LandmarksChurches';
import { hall, schiller } from '@/world/view/city/LandmarksHall';
import type { Somebody } from '@/world/view/city/LandmarksShape';
import { lantern, twin } from '@/world/view/city/LandmarksTwins';

it.each([[true, 232_000], [false, 75_000]])('the three houses on Gendarmenmarkt have no broken corner and stay small enough (fine: %s)', (fine, most) => {
  const parts: Record<string, BufferGeometry> = { tower: twin(fine), other: twin(fine), religion: lantern(fine, 'religion'), virtue: lantern(fine, 'virtue'), french: frenchChurch(fine), german: germanChurch(fine), hall: hall(fine), schiller: schiller(fine) };
  const count = Object.fromEntries(Object.entries(parts).map(([k, g]) => [k, g.index!.count / 3])), sum = Object.values(count).reduce((a, b) => a + b, 0);
  for (const [name, g] of Object.entries(parts)) for (const a of ['position', 'normal']) { const l = g.getAttribute(a).array; let bad = 0; for (let i = 0; i < l.length; i++) if (!Number.isFinite(l[i])) bad++; expect(bad, `${name} ${a}`).toBe(0); }
  expect(sum, JSON.stringify(count)).toBeLessThan(most);
});

it('the women of stone stand where they should, and the file has every figure in both kinds', () => {
  const people = [twin(true), frenchChurch(true), germanChurch(true), hall(true), schiller(true)].flatMap((g) => g.userData.people as Somebody[]), names = ['religion', 'virtue', 'muse', 'faith', 'seated'].flatMap((n) => [n, `${n}-low`]);
  expect(people.length).toBeGreaterThan(40); expect(people.length + twin(true).userData.people.length).toBeLessThanOrEqual(96);
  for (const { at } of people) { expect(at.elements.every(Number.isFinite)).toBe(true); expect(at.elements[13]).toBeGreaterThan(1); expect(at.elements[13]).toBeLessThan(45); }
  const data = readFileSync('public/assets/domes/figures.glb'), info = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh: number }[]; meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[] }, size = (n: string) => info.accessors[info.meshes[info.nodes.find((o) => o.name === n)!.mesh].primitives[0].indices].count / 3;
  expect(info.nodes.map((o) => o.name).sort()).toEqual([...names].sort());
  for (const n of names) { expect(existsSync(`public/assets/domes/${n}.webp`), n).toBe(true); expect(size(n), n).toBeLessThanOrEqual(/^(rel|vir)/.test(n) ? (n.endsWith('low') ? 5000 : 28_000) : n.endsWith('low') ? 800 : 4300); }
});

it('every house that a model of our own replaces is in the official data', () => {
  const middles: number[][] = [], dir = 'public/assets/world/';
  for (const f of readdirSync(dir).filter((f) => /^(3_2|-1_0)\./.test(f))) {
    const raw = readFileSync(dir + f), data = raw[0] === 0x1f ? gunzipSync(raw) : brotliDecompressSync(raw), { info, arrays: { pos, b: building } } = unpack(new Uint8Array(data).buffer), { cx, cz } = info as { cx: number; cz: number }, boxes = new Map<number, number[]>();
    for (let i = 0; i < building.length; i++) { const x = pos[i * 3] / WIDE + (cx + 0.5) * 250, z = pos[i * 3 + 2] / WIDE + (cz + 0.5) * 250, o = boxes.get(building[i]); if (!o) boxes.set(building[i], [x, x, z, z]); else { o[0] = Math.min(o[0], x); o[1] = Math.max(o[1], x); o[2] = Math.min(o[2], z); o[3] = Math.max(o[3], z); } }
    for (const [x0, x1, z0, z1] of boxes.values()) middles.push([(x0 + x1) / 2, (z0 + z1) / 2]);
  }
  expect(OURS.filter(([x, z]) => !middles.some(([a, b]) => Math.abs(a - x) < 1.2 && Math.abs(b - z) < 1.2))).toEqual([]);
});
