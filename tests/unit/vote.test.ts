import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
// @ts-expect-error -- the server has no types
import { FEST, resultOf as byServer } from '../../server/src/catalog.js';
import { CameraDirector } from '@/game/cinematic/CameraDirector';
import type { Shot } from '@/game/cinematic/Cutscene';
import { VOTE, VOTE_CUES, voterAt, VOTER } from '@/world/cinema/vote';
import { readCity } from '@/world/city/City';
import { placesIn, STILL, toStill } from '@/world/city/places';
import { calm } from '@/world/fight/passerby';
import { BESIDE, EVERY, GAP, goalOf, kindOf, KINDS, LASTS, PLACES, placeOf, Tally } from '@/world/guide/fests';
import { DOORS, FLOCK, gaitOf, GATES, gateBetween, HOLDS, inLobby, lawOf, LAWS, LEAP, leapAt, leftOf, LOBBY, placeAt, powerOf, RESULTS, resultOf, seenFrom, showAt, spotOf, type Votes } from '@/world/guide/vote';
import { readCity as read } from '@/world/online/cityNet';
import { Haunts } from '@/world/view/city/Life';
import { ARCH, DOOR, moulded, outline } from '@/world/view/VoteLook';

const DIR = 'public/assets/world/', haunts = new Haunts(), N = 4_000_023;
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });

describe('the vote at the three doors', () => {
  it('has a law for each, comes to every square, and every law has its turn', () => {
    expect(kindOf(N)).toBe('vote'); expect(placeOf(N).id).toBe('republik'); const all = Array.from({ length: 45 }, (_, i) => N + i * KINDS.length); for (const n of all) expect(kindOf(n)).toBe('vote');
    expect(new Set(all.slice(0, 9).map((n) => placeOf(n).id)).size).toBe(9); expect(new Set(all.slice(0, 5).map((n) => lawOf(n).id)).size).toBe(LAWS.length); expect(new Set(all.map((n) => `${placeOf(n).id} ${lawOf(n).id}`)).size).toBe(45);
    expect(GATES).toHaveLength(3); expect(RESULTS).toHaveLength(3);
  });
  it('ends as in the Bundestag: a tie is a no, abstentions do not count, unless nothing else has as many; and the server sees it the same way', () => {
    const cases: [Votes, number][] = [[[6, 4, 0], 0], [[4, 6, 0], 1], [[5, 5, 0], 1], [[4, 2, 4], 0], [[3, 3, 4], 2], [[0, 0, 10], 2], [[0, 0, 0], 1]]; for (const [v, is] of cases) { expect(resultOf(v), String(v)).toBe(is); expect((byServer as typeof resultOf)(v)).toBe(is); } expect(FEST.holds).toBe(HOLDS);
  });
  it.each(PLACES.map((p) => [p.id, p] as const))('%s: level ground from the doors to the lobby and around them, an open sky, and the server believes whoever is there', (_, place) => {
    const at = spotOf(place), y = haunts.height(at.x, at.z)!; expect(toStill(at.x, at.z)).toBeGreaterThan(90); expect(calm(at.x, at.z)).toBe(false);
    for (let side = -9; side <= 9; side += 0.75) for (let ahead = -11; ahead <= 11; ahead += 0.75) { const p = placeAt(at, side, ahead), name = `${place.id} ${side} ${ahead}`; expect(haunts.roll(p.x, p.z), name).not.toBeNull(); expect(Math.abs(haunts.height(p.x, p.z)! - y), name).toBeLessThan(0.45); }
    // what stands high: the doors, the statue and the board
    for (const [side, ahead] of [...DOORS.side.map((u) => [u, -DOORS.back]), [0, LOBBY.ahead], [0, 0]]) { const p = placeAt(at, side, ahead); expect(haunts.dock(p.x, p.z), `${place.id} ${side} ${ahead}: the sky`).toBe(true); }
    for (const side of DOORS.side) { const p = placeAt(at, side, -DOORS.back - 1); expect(Math.hypot(p.x - place.x, p.z - place.z)).toBeLessThan(place.r + BESIDE - 2); }
  });
  it('a place on the square is the same there and back', () => { const at = spotOf(PLACES[3]); for (const [s, a] of [[0, 0], [5.8, -7], [-3, 9]]) { const p = placeAt(at, s, a), q = seenFrom(at, p.x, p.z); expect(q.side).toBeCloseTo(s, 6); expect(q.ahead).toBeCloseTo(a, 6); } });
  it('only whoever goes through an open door from the lobby has voted there', () => {
    const go = (side: number, from: number, to: number) => gateBetween({ side, ahead: from }, { side, ahead: to }); DOORS.side.forEach((u, i) => { expect(go(u, -6.9, -7.1)).toBe(i); expect(go(u + 1.2, -6, -8)).toBe(i); expect(go(u, -7.1, -6.9)).toBeNull(); expect(go(u, -5, -6.9)).toBeNull(); });
    expect(go(2.9, -6.9, -7.1)).toBeNull(); expect(go(12, -6.9, -7.1)).toBeNull(); expect(go(0, 7, -9)).toBeNull(); expect(gateBetween({ side: 0, ahead: -6 }, { side: 6, ahead: -8 })).toBeNull();
    expect(inLobby({ side: 0, ahead: LOBBY.ahead + LOBBY.r - 0.1 })).toBe(true); expect(inLobby({ side: 0, ahead: 0 })).toBe(false);
  });
  it('whoever is alone gets a quorum in time, running to and fro', () => {
    const tally = new Tally(N), me = { side: 0, ahead: 12 }; let has = false, last = -9, t = 0;
    for (; t < LASTS && tally.hunt.won === null; t += 0.05) {
      if (inLobby(me)) has = true; const gate = tally.hunt.sum < 6 ? 0 : 1, back = me.ahead < -DOORS.back, to = has ? { side: DOORS.side[gate], ahead: -9 } : back ? { side: 2.9, ahead: -5 } : { side: 1.5, ahead: LOBBY.ahead - 3.2 }, d = Math.hypot(to.side - me.side, to.ahead - me.ahead) || 1, was = { ...me };
      me.side += ((to.side - me.side) / d) * 0.25; me.ahead += ((to.ahead - me.ahead) / d) * 0.25; const g = gateBetween(was, me); if (g !== null && has && t - last >= GAP && tally.hit(t, g)) { has = false; last = t; }
    }
    expect(tally.hunt).toMatchObject({ sum: goalOf(1), votes: [6, 4, 0] }); expect(t).toBeLessThan(LASTS * 0.6);
  });
  it('the laws hold for ten minutes, by half after an abstention, and not at all after a no', () => {
    const on = (id: string) => Array.from({ length: 5 }, (_, i) => N + i * KINDS.length).find((n) => lawOf(n).id === id)!, e = (id: string, gate: 0 | 1 | 2) => ({ n: on(id), gate, at: 1000 });
    expect(leftOf(e('sky', 0), 1000)).toBe(HOLDS); expect(leftOf(e('sky', 0), 1000 + HOLDS)).toBe(0); expect(leftOf(e('sky', 1), 1001)).toBe(0); expect(leftOf(null, 5)).toBe(0); expect([0, 1, 2].map((g) => powerOf(e('sky', g as 0), 1001))).toEqual([1, 0, 0.5]);
    expect(gaitOf(e('leap', 0), 1001)).toEqual({ speed: 1, leap: 1.5 }); expect(gaitOf(e('leap', 2), 1001)).toEqual({ speed: 1, leap: 1.25 }); expect(gaitOf(e('pace', 0), 1001).speed).toBeCloseTo(4 / 3); for (const [x, t] of [[e('pace', 1), 1001], [e('merry', 0), 1001], [e('pace', 0), 1700], [null, 0]] as const) expect(gaitOf(x, t)).toEqual({ speed: 1, leap: 1 });
    // it has run out before the next vote is over
    expect(HOLDS).toBeLessThan(EVERY * KINDS.length);
  });
  it('no fireworks and no rain of paper near a memorial or a church', () => {
    const law = (id: string, power = 1) => ({ law: LAWS.find((l) => l.id === id)!, power }), still = STILL[0], loud = spotOf(PLACES[0]);
    expect(showAt(law('sky'), loud.x, loud.z)).toEqual({ sky: 1, shreds: 0 }); expect(showAt(law('shreds', 0.5), loud.x, loud.z)).toEqual({ sky: 0, shreds: 0.5 }); expect(showAt(law('merry'), loud.x, loud.z)).toEqual({ sky: 0, shreds: 0 }); expect(showAt(null, loud.x, loud.z)).toEqual({ sky: 0, shreds: 0 });
    for (const id of ['sky', 'shreds']) expect(showAt(law(id), still.x, still.z), id).toEqual({ sky: 0, shreds: 0 });
  });
  it('what the server says about it is read, and nothing that it cannot have said', () => {
    const fest = { t: 'fest', n: N, sum: 3, goal: 10, votes: [1, 0, 2], by: 1, file: 2 }, city = { t: 'city', you: 1, people: [], fests: 3, law: { n: N, gate: 0, ago: 12.5 } }; expect(read(JSON.stringify(fest))).toEqual(fest); for (const votes of [[1, 2], [1, 2, -3], 'x', [1, 2, '3'], null]) expect(read(JSON.stringify({ ...fest, votes })), String(votes)).toBeNull();
    const law = (v: unknown) => (read(JSON.stringify({ ...city, law: v })) as { law?: unknown } | null)?.law; expect(law(city.law)).toEqual(city.law); for (const v of [{ n: N, gate: 3, ago: 1 }, { n: N, gate: 0, ago: -1 }, { gate: 0, ago: 1 }, 'x', null]) expect(law(v)).toBeUndefined();
    // a server from before the hole counts other shows: whoever meets one plays alone
    expect(read(JSON.stringify({ ...city, fests: 2 }))).not.toHaveProperty('fests'); expect(read(JSON.stringify(city))).toHaveProperty('fests', true);
  });
});

describe('how it looks', () => {
  it('a ram leaps through the door, never through its arch or the ground, and is gone behind it', () => {
    let was = leapAt(0); expect(was.there).toBe(0); for (let t = 0.02; t <= LEAP + 0.02; t += 0.02) { const p = leapAt(t); expect(Math.abs(p.ahead - was.ahead) + Math.abs(p.up - was.up), String(t)).toBeLessThan(0.35); expect(p.up).toBeGreaterThanOrEqual(0); if (Math.abs(p.ahead) < 1) expect(p.up + 1.65 * 1.12).toBeLessThan(ARCH.inner.from * DOOR.size); was = p; } expect(was.there).toBe(0);
    expect(FLOCK.many * FLOCK.every + LEAP).toBeLessThan(7);
  });
  it('the moulding goes around the whole door, and every face of it looks outwards', () => {
    const g = moulded(outline(20), [[0, 0.2], [0.4, 0.2], [0.4, -0.2], [0, -0.2]], (x, y, z) => [x, y, z]), p = g.attributes.position, n = g.attributes.normal, i = g.index!; g.computeBoundingBox(); const { min, max } = g.boundingBox!; expect(max.x).toBeCloseTo(ARCH.outer.half * DOOR.size + 0.4, 2); expect(min.x).toBeCloseTo(-max.x, 2); expect(max.y).toBeCloseTo(ARCH.outer.top * DOOR.size + 0.4, 1); expect(max.y).toBeLessThan(6.2);
    for (let k = 0; k < i.count; k += 3) { const [a, b, c] = [i.getX(k), i.getX(k + 1), i.getX(k + 2)], e = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)], f = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)], up = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; expect(up[0] * n.getX(a) + up[1] * n.getY(a) + up[2] * n.getZ(a)).toBeGreaterThanOrEqual(-1e-9); }
    // the front looks to the lobby, the outside away from the door
    for (let k = 0; k < p.count; k++) { expect(Math.hypot(n.getX(k), n.getY(k), n.getZ(k))).toBeCloseTo(1, 3); if (n.getZ(k) > 0.9) expect(p.getZ(k)).toBeCloseTo(0.2, 3); }
  });
  it('the files have what the shaders ask for', () => {
    const parts = (f: string) => { const b = readFileSync(`public/assets/vote/${f}.glb`), long = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + long).toString()) as { nodes: { name: string }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] }; };
    const ram = parts('ram'), door = parts('door'); expect(ram.nodes.map((n) => n.name)).toEqual(['near', 'far']); for (const m of ram.meshes) expect(Object.keys(m.primitives[0].attributes)).toEqual(expect.arrayContaining(['POSITION', 'NORMAL', '_PART', '_BONE'])); expect(door.nodes.map((n) => n.name).sort()).toEqual(['frame', 'left', 'right']); for (const m of door.meshes) expect(Object.keys(m.primitives[0].attributes)).toContain('TEXCOORD_0');
  });
  it.each(PLACES.map((p) => [p.id, p] as const))('%s: the camera of the film stands nowhere in a wall, in the statue or in a door', (_, place) => {
    const at = spotOf(place), y = haunts.height(at.x, at.z)!, cues = VOTE.plan.beats[0].cues.filter((c) => c.do === 'camera'); expect(cues.length).toBeGreaterThan(4);
    for (const shape of [16 / 9, 9 / 19.5]) for (const c of cues) for (const shot of [c.shot, c.to].filter((s): s is Shot => !!s)) {
      if (shot.of) continue; const d = new CameraDirector(shot as never), cam = (d as unknown as { cam: PerspectiveCamera }).cam; d.update(shape, 0); const { x, y: h, z } = cam.position, p = placeAt(at, x, z), name = `${place.id} at ${c.at}, ${shape.toFixed(1)}: ${x.toFixed(1)} ${h.toFixed(1)} ${z.toFixed(1)}`;
      expect(h, name).toBeGreaterThan(0.3); const ground = haunts.height(p.x, p.z); if (ground !== null) expect(ground - y, name).toBeLessThan(h); expect(Math.abs(x) < 2.1 && Math.abs(z - LOBBY.ahead) < 1.1 && h < 3.8, `${name}: the statue`).toBe(false); expect(DOORS.side.some((u) => Math.abs(x - u) < 2.7 && Math.abs(z + DOORS.back) < 0.6 && h < 6.3), `${name}: a door`).toBe(false);
    }
  });
  it('in the film the opinion leaves the player just when they go through the door', () => {
    const seen = (s: number) => { const [side, ahead] = voterAt(s); return { side, ahead }; }, { goes } = VOTE_CUES; expect(seen(0)).toEqual({ side: VOTER[0], ahead: VOTER[1] });
    expect(gateBetween(seen(goes - 0.3), seen(goes + 0.3))).toBe(0); for (let s = 0; s < 30; s += 0.1) { const a = seen(s), b = seen(s + 0.1); expect(Math.hypot(a.side - b.side, a.ahead - b.ahead)).toBeLessThan(0.35); }
  });
  it('in the film the player is in the lobby when the opinion comes, and somebody votes at every door', () => { expect(inLobby({ side: VOTER[0], ahead: VOTER[1] })).toBe(true); expect(new Set(VOTE_CUES.votes.map(([, g]) => g)).size).toBe(3); });
});
