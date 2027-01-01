import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Group, type Mesh, MeshLambertMaterial, Vector2, Vector3, Vector4 } from 'three';
import { expect, it, vi } from 'vitest';
import { readCity } from '@/world/city/City';
import { unpack } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { Buildings } from '@/world/view/city/Buildings';

// the paint needs a browser, the shapes do not
vi.mock('@/world/view/city/BuildingsShader', () => ({ houseMaterial: () => ({ material: new MeshLambertMaterial(), texture: { sharpen() { /* no picture */ }, dispose() { /* no picture */ } } }) }));

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer;
const list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string>; far: string };

it('the horizon shows every block once, but none of a piece that is there, and each field knows where it is', async () => {
  vi.stubGlobal('document', { baseURI: 'http://localhost/' }); vi.stubGlobal('fetch', () => Promise.reject(new Error('no net'))); vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const uniforms = new Proxy({}, { get: () => ({ value: new Vector4() }) }), far = unpack(open(list.far)), root = new Group();
  const s = { world: root, uniforms, q: { id: 'LOW', detail: false, anisotropy: 1 }, sun: new Vector3(), size: new Vector2(), gr: { upload: () => Promise.resolve() } };
  const b = new Buildings(s as never, { far: () => Promise.resolve({ parts: (far.info as never as { parts: object }).parts, a: far.arrays }) } as never); await Promise.resolve(); await Promise.resolve();
  const { all, fields } = (b as unknown as { horizon: { all: Uint32Array; fields: { mesh: Mesh; parts: [string, number, number][] }[] } }).horizon, size = new Map(fields.flatMap(({ parts }) => parts.map(([key, , n]) => [key, n] as const)));
  const shown = () => fields.reduce((n, { mesh: { visible, geometry: g } }) => n + (visible ? g.drawRange.count : 0), 0);
  expect(fields.length).toBeGreaterThan(2); expect(fields.length).toBeLessThan(40); expect(shown()).toBe(all.length);
  const [key, file] = Object.entries(list.chunks).find(([k]) => size.get(k))!; b.add(readCity(open(file), placesIn), key); expect(shown()).toBe(all.length - size.get(key)!);
  let end = 0; for (const { mesh: { geometry: g } } of fields) { // one after the other without a gap, and nothing outside the ball by which the camera judges it
    expect(g.drawRange.start).toBe(end); end += g.drawRange.count; const at = g.attributes.position, p = new Vector3(), { center, radius } = g.boundingSphere!; let out = 0;
    for (let i = g.drawRange.start; i < end; i++) if (p.fromBufferAttribute(at, g.index!.getX(i)).distanceTo(center) > radius + 0.01) out++;
    expect(out).toBe(0);
  }
  b.remove(key); expect(shown()).toBe(all.length);
}, 60000);
