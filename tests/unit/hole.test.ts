import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { PerspectiveCamera } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CameraDirector } from '@/game/cinematic/CameraDirector';
import type { Shot } from '@/game/cinematic/Cutscene';
import { HOLE, HOLE_CUES, payerAt } from '@/world/cinema/hole';
import { readCity } from '@/world/city/City';
import { placesIn, toStill } from '@/world/city/places';
import { createMover, move } from '@/world/core/mover';
import { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { BESIDE, GAP, goalOf, kindOf, KINDS, LASTS, PLACES, placeOf, Tally } from '@/world/guide/fests';
import { BARS, barsOf, EDGE, GRASP, holeOf, missing, thrown, WIDE, wideAt } from '@/world/guide/hole';
import { placeAt } from '@/world/guide/vote';
import { Haunts } from '@/world/view/city/Life';
import { ragged } from '@/world/view/HoleLook';

const DIR = 'public/assets/world/', haunts = new Haunts(), N = 4_000_014, each = PLACES.map((p) => [p.id, p] as const);
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });

const free = (x: number, z: number) => haunts.roll(x, z) !== null, bars = (place: (typeof PLACES)[number]) => barsOf(place, free);
describe('the hole in the budget', () => {
  it('has its turn after the vote, and comes to every square', () => { expect(kindOf(N)).toBe('hole'); const all = Array.from({ length: PLACES.length }, (_, i) => N + i * KINDS.length); for (const n of all) expect(kindOf(n)).toBe('hole'); expect(new Set(all.map((n) => placeOf(n).id)).size).toBe(PLACES.length); });
  it.each(each)('%s: it opens in level ground under an open sky, far from any place of silence', (_, place) => {
    const at = holeOf(place), y = haunts.height(at.x, at.z)!; expect(toStill(at.x, at.z)).toBeGreaterThan(90); expect(calm(at.x, at.z)).toBe(false); expect(haunts.dock(at.x, at.z)).toBe(true);
    for (let r = 0; r <= 9; r += 0.75) for (let a = 0; a < 6.28; a += 0.3) { const x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, name = `${place.id} ${r} ${a.toFixed(1)}`; expect(haunts.roll(x, z), name).not.toBeNull(); expect(Math.abs(haunts.height(x, z)! - y), name).toBeLessThan(0.4); }
  });
  it.each(each)('%s: gold lies all around where somebody can walk, never at the rim, and the server believes whoever throws it in', (_, place) => {
    const at = holeOf(place), all = bars(place); expect(all.length).toBeGreaterThanOrEqual(10); expect(bars(place)).toEqual(all); const rim = WIDE.first + WIDE.gulp + EDGE.wheels; expect(BARS.near).toBeGreaterThan(rim + 1);
    all.forEach((b, i) => { const d = Math.hypot(b.x - at.x, b.z - at.z); expect(d).toBeGreaterThan(BARS.near); expect(d).toBeLessThan(BARS.far); expect(haunts.roll(b.x, b.z)).not.toBeNull(); for (const c of all.slice(i + 1)) expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeGreaterThan(GRASP.foot); });
    expect(Math.hypot(at.x - place.x, at.z - place.z) + WIDE.first + WIDE.gulp + EDGE.wheels).toBeLessThan(place.r + BESIDE);
  });
  it.each(each)('%s: whoever is alone plugs it in time, and does not have to sprint', (_, place) => {
    const at = holeOf(place), tally = new Tally(N), all = bars(place), gone = all.map(() => -Infinity); let me = placeAt(at, 0, 12), t = 0;
    while (tally.hunt.won === null && t < LASTS) {
      const next = all.map((b, i) => ({ b, i, d: Math.hypot(b.x - me.x, b.z - me.z) })).filter(({ i }) => t - gone[i] > BARS.back).sort((a, b) => a.d - b.d)[0]; if (!next) { t += 0.5; continue; }
      t += next.d / 4.2; gone[next.i] = t; const rim = wideAt(tally.hunt.sum / tally.hunt.goal) + EDGE.foot, d = Math.hypot(next.b.x - at.x, next.b.z - at.z); t += Math.max(GAP, (d - rim) / 4.2); me = { x: at.x + ((next.b.x - at.x) / d) * rim, z: at.z + ((next.b.z - at.z) / d) * rim }; expect(tally.hit(t) || t > LASTS).toBe(true);
    }
    expect(tally.hunt.sum).toBe(goalOf(1)); expect(tally.hunt.won).toBeLessThan(LASTS * 0.5);
  });
  it('shrinks with every bar, and something is missing until the last one', () => {
    expect(wideAt(0)).toBe(WIDE.first); expect(wideAt(1)).toBe(WIDE.last); expect(wideAt(2)).toBe(WIDE.last); for (let k = 0; k < 10; k++) { expect(wideAt((k + 1) / 10)).toBeLessThan(wideAt(k / 10)); expect(missing((k + 1) / 10, 9)).toBeLessThan(missing(k / 10, 9)); } expect(missing(0, 10)).toBeGreaterThan(missing(0, 0)); expect(missing(1, 99)).toBe(0);
    // who throws a bar in from where that is possible is not swept away by what it does to the hole
    expect(EDGE.foot).toBeGreaterThan(WIDE.gulp + EDGE.out + 1); for (let a = 0; a < 6.3; a += 0.05) expect(Math.abs(ragged(a) - 1)).toBeLessThan(0.15);
  });
  it('whoever comes too near flies away from it and lands on their feet beside it, even when they run on', () => {
    for (const wide of [WIDE.first + WIDE.gulp, WIDE.last]) for (let a = 0; a < 6.28; a += 0.5) {
      const r = wide - 0.1, m = createMover(Math.cos(a) * r, 0, Math.sin(a) * r), g = new Ground(); g.height = () => 0; Object.assign(m, thrown(m.x, m.z), { grounded: false }); let high = 0, s = 0; for (; s < 4 && (s === 0 || !m.grounded); s += 1 / 60) { move(m, { x: -Math.cos(a), z: -Math.sin(a), run: true, jump: false }, g); high = Math.max(high, m.y); }
      expect(m.grounded).toBe(true); expect(s).toBeLessThan(1.5); expect(high).toBeGreaterThan(1.2); expect(Math.hypot(m.x, m.z)).toBeGreaterThan(wide + EDGE.out);
    }
    expect(Math.hypot(thrown(0, 0).vx, thrown(0, 0).vz)).toBeGreaterThan(4);
  });
});

describe('how it looks', () => {
  it('the file has what the shaders ask for, in metres', () => {
    const b = readFileSync('public/assets/hole/hole.glb'), json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name: string }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] };
    expect(json.nodes.map((n) => n.name).sort()).toEqual(['bar', 'rock_07', 'rock_07-far', 'rock_09', 'rock_09-far']); for (const m of json.meshes) expect(Object.keys(m.primitives[0].attributes)).toEqual(expect.arrayContaining(['POSITION', 'NORMAL', 'TEXCOORD_0']));
  });
  it.each(each)('%s: the camera of the film stands nowhere in a wall or in the ground', (_, place) => {
    const at = holeOf(place), y = haunts.height(at.x, at.z)!, cues = HOLE.plan.beats[0].cues.filter((c) => c.do === 'camera'); expect(cues.length).toBeGreaterThan(5);
    for (const shape of [16 / 9, 9 / 19.5]) for (const c of cues) for (const shot of [c.shot, c.to].filter((s): s is Shot => !!s)) {
      const d = new CameraDirector(shot as never), { cam } = d as unknown as { cam: PerspectiveCamera }; d.update(shape, 0); const { x, y: h, z } = cam.position, p = placeAt(at, x, z), name = `${place.id} at ${c.at}, ${shape.toFixed(1)}: ${x.toFixed(1)} ${h.toFixed(1)} ${z.toFixed(1)}`; expect(h, name).toBeGreaterThan(0.5); const ground = haunts.height(p.x, p.z); if (ground !== null) expect(ground - y, name).toBeLessThan(h); if (h < 6) expect(haunts.roll(p.x, p.z), name).not.toBeNull();
    }
  });
  it('in the film the player walks without a jump, stays beside the hole, and is at the rim when it throws them out', () => {
    for (let s = 0; s < 21; s += 0.1) { const a = payerAt(s), b = payerAt(s + 0.1); expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.2); expect(Math.hypot(...b)).toBeGreaterThan(WIDE.first * 1.15 + 0.5); } expect(Math.hypot(...payerAt(HOLE_CUES.out))).toBeLessThan(WIDE.first + 2.2); expect(HOLE_CUES.lifts).toBeLessThan(HOLE_CUES.gives); expect(HOLE_CUES.opens).toBeLessThan(HOLE_CUES.lifts);
  });
});
