/**
 * Looks for the rounds of the working robots in the real city and writes src/world/guide/workerRounds.ts. Run it when the ground of the city has changed and tests/unit/workers.test.ts says so:
 *
 *   cp tools/workers/rounds.test.ts tests/unit/tmp.test.ts && npx vitest run tests/unit/tmp.test.ts && rm tests/unit/tmp.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { it } from 'vitest';
import { Rng } from '@/utils/random';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import { CHUNK } from '@/world/core/chunk';
import { calm } from '@/world/fight/passerby';
import { Course, type Round, type Trade, TRADE } from '@/world/guide/workers';
import { Haunts } from '@/world/view/city/Life';

/** Who works where: the middle of the round and how far it goes from there. */
const WHERE: readonly (readonly [id: string, trade: Trade, x: number, z: number, r: number])[] = [
  ['tor-amt', 'office', -8, 292, 24], ['tor-besen', 'sweep', 8, 293, 36], ['linden-licht', 'lamp', 60, 290, 60], ['reichstag-wahl', 'vote', -262, 62, 30],
  ['kanzler-demo', 'demo', -545, -130, 34], ['kanzler-besen', 'sweep', -560, -150, 40], ['hbf-amt', 'office', -592, -552, 28], ['hbf-besen', 'sweep', -610, -560, 42], ['charite-amt', 'office', 110, -720, 28],
  ['potsdamer-demo', 'demo', -190, 1050, 32], ['potsdamer-amt', 'office', -205, 1012, 24], ['potsdamer-besen', 'sweep', -180, 1075, 40], ['leipziger-wahl', 'vote', -10, 1052, 40], ['checkpoint-amt', 'office', 774, 1248, 24],
  ['friedrich-besen', 'sweep', 598, -18, 26], ['gendarmen-wahl', 'vote', 945, 625, 34], ['gendarmen-licht', 'lamp', 950, 660, 70], ['insel-licht', 'lamp', 1300, 195, 80], ['rathaus-amt', 'office', 1950, 62, 28], ['turm-wahl', 'vote', 2060, -20, 60],
  ['alex-wahl', 'vote', 2352, -165, 26], ['alex-besen', 'sweep', 2385, -225, 42], ['alex-demo', 'demo', 2345, -235, 30], ['alex-licht', 'lamp', 2360, -210, 75], ['hoefe-demo', 'demo', 1706, -520, 34], ['buehne-wahl', 'vote', 2222, -776, 34],
  ['halle-besen', 'sweep', 815, 2330, 34], ['oranien-demo', 'demo', 2440, 1950, 32], ['oranien-besen', 'sweep', 2425, 1925, 50], ['stern-licht', 'lamp', -1970, 470, 90], ['bellevue-wahl', 'vote', -1632, 184, 26], ['nolle-amt', 'office', -1686, 2020, 30], ['nolle-besen', 'sweep', -1695, 2010, 42],
];

/** Metres between the places that are looked at, and tries for each round. */
const GRID = 0.6, TRIES = 36;

it('writes the rounds', { timeout: 3_600_000 }, () => {
  const DIR = 'public/assets/world/', haunts = new Haunts(), lamps: [number, number][] = [], { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
  for (const f of Object.values(chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn); haunts.add(c); const l = c.city!.a.lamps; for (let i = 0; i < l.length; i += 6) lamps.push([c.cx * CHUNK + l[i] / 100, c.cz * CHUNK + l[i + 2] / 100]); }
  const out: Round[] = [], said: string[] = [], rng = new Rng(7);
  for (const [id, trade, mx, mz, r] of WHERE) {
    const { room } = TRADE[trade], known = new Map<string, boolean>(), ring = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)]);
    // on paving only, with room around it, and level
    const ok = (x: number, z: number) => { const k = `${Math.round(x * 4)},${Math.round(z * 4)}`; let v = known.get(k); if (v === undefined) { const h = haunts.height(x, z); v = h !== null && !calm(x, z) && haunts.roll(x, z) === 1 && [room * 0.5, room].every((d) => ring.every(([a, b]) => haunts.roll(x + a * d, z + b * d) === 1 && Math.abs(haunts.height(x + a * d, z + b * d)! - h) < 0.05 + d * 0.06)); known.set(k, v); } return v; };
    const clear = (ax: number, az: number, bx: number, bz: number) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3); for (let i = 0; i <= n; i++) if (!ok(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false; return true; };
    // the largest piece of ground that hangs together
    const n = Math.ceil((r * 2) / GRID), at = (i: number): [number, number] => [mx - r + (i % n) * GRID, mz - r + Math.floor(i / n) * GRID], free = Uint8Array.from({ length: n * n }, (_, i) => { const [x, z] = at(i); return Math.hypot(x - mx, z - mz) < r && ok(x, z) ? 1 : 0; }), of = new Int32Array(n * n).fill(-1); let ground: number[] = [];
    for (let i = 0; i < n * n; i++) if (free[i] && of[i] < 0) { const all = [i]; of[i] = i; for (let k = 0; k < all.length; k++) for (const d of [1, -1, n, -n]) { const j = all[k] + d; if (free[j] && of[j] < 0) { of[j] = i; all.push(j); } } if (all.length > ground.length) ground = all; }
    const mine = new Set(ground), used = new Float32Array(n * n);
    /** The cheapest way over that ground; where the round has been already is dear. */
    const way = (a: number, b: number): number[] | null => {
      const cost = new Float32Array(n * n).fill(Infinity), from = new Int32Array(n * n).fill(-1), buckets: number[][] = [[a]]; cost[a] = 0;
      for (let c = 0; c < buckets.length; c++) for (const i of buckets[c] ?? []) { if (Math.floor(cost[i]) !== c) continue; if (i === b) { const line = [b]; while (line.at(-1) !== a) line.push(from[line.at(-1)!]); return line.reverse(); } for (const [d, l] of [[1, 2], [-1, 2], [n, 2], [-n, 2], [n + 1, 2.83], [n - 1, 2.83], [1 - n, 2.83], [-1 - n, 2.83]]) { const j = i + d, v = cost[i] + l * (1 + used[j]); if (mine.has(j) && v < cost[j]) { cost[j] = v; from[j] = i; (buckets[Math.floor(v)] ??= []).push(j); } } }
      return null;
    };
    const beside = trade === 'lamp' ? lamps.flatMap(([x, z]) => { const near = ground.map((i) => ({ i, d: Math.hypot(at(i)[0] - x, at(i)[1] - z) })).filter(({ d }) => d > 1.25 && d < 2.3).sort((a, b) => Math.abs(a.d - 1.6) - Math.abs(b.d - 1.6))[0]; return near ? [{ i: near.i, x, z }] : []; }) : [];
    let best: Round | null = null, most = -1; const why = { spots: 0, way: 0, course: 0 };
    for (let tryNo = 0; tryNo < TRIES && ground.length > 60; tryNo++) {
      const many = 4 + (tryNo % 4), by = (x: number, z: number) => Math.atan2(x - mx, z - mz), spots: { i: number; x: number; z: number }[] = [];
      if (trade === 'lamp') { for (const s of beside.map((s) => ({ s, k: rng.next() })).sort((a, b) => a.k - b.k).map((e) => e.s)) if (spots.length < many && spots.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 8)) spots.push(s); }
      else for (let k = 0; k < 200 && spots.length < many; k++) { const i = ground[Math.floor(rng.next() * ground.length)], [x, z] = at(i); if (spots.every((o) => Math.hypot(at(o.i)[0] - x, at(o.i)[1] - z) > r * 0.4)) spots.push({ i, x: mx, z: mz }); }
      if (spots.length < 3) { why.spots++; continue; } spots.sort((a, b) => by(...at(a.i)) - by(...at(b.i)));
      const pts: [number, number][] = [], stops: [number, number, number][] = []; let fine = true; used.fill(0);
      for (let i = 0; i < spots.length && fine; i++) {
        const a = spots[i], b = spots[(i + 1) % spots.length], line = way(a.i, b.i); if (!line) { fine = false; break; }
        for (const j of line.slice(4, -4)) for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) { const q = j + u * n + v; if (q >= 0 && q < n * n) used[q] = 5; }
        const q = line.map(at), o = [q[0]]; for (let k = 0; k < q.length - 1;) { let j = q.length - 1; while (j > k + 1 && !(Math.hypot(q[k][0] - q[j][0], q[k][1] - q[j][1]) < 26 && clear(...q[k], ...q[j]))) j--; o.push(q[j]); k = j; }
        if (trade !== 'sweep' && (trade !== 'demo' || i % 2 === 0)) stops.push([pts.length, Math.round(a.x * 10), Math.round(a.z * 10)]); pts.push(...o.slice(0, -1));
      }
      if (!fine) { why.way++; continue; }
      const round: Round = { id, trade, way: pts.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]), stops }; if (pts.some((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3; })) continue;
      const c = new Course(round); let good = c.all > 40; for (let s = 0; s < c.all && good; s += 0.4) { const p = c.place(s); good = haunts.roll(p.x, p.z) === 1 && ring.every(([a, b]) => haunts.roll(p.x + a * room * 0.6, p.z + b * room * 0.6) !== null); }
      // it turns round like something on wheels, not on the spot
      for (let t = 0, old = c.at(0).yaw; t < c.long + 1 && good; t += 0.1) { const { yaw } = c.at(t); good = Math.abs(Math.atan2(Math.sin(yaw - old), Math.cos(yaw - old))) < 0.3; old = yaw; }
      // long, and never twice along the same way
      const line = Array.from({ length: Math.floor(c.all) }, (_, s) => c.place(s)); let twice = 0; if (good) line.forEach((a, s) => { if (line.some((b, u) => u > s + 6 && s + line.length - u > 6 && Math.hypot(a.x - b.x, a.z - b.z) < 1.4)) twice++; });
      const v = good ? Math.min(c.all, 170) - Math.max(0, c.all - 210) - twice * 1.5 + stops.length * 3 : -1; if (v < 0) why.course++; if (v > most) { most = v; best = round; }
    }
    if (best) out.push(best); said.push(id.padEnd(18) + (best ? `${new Course(best).all.toFixed(0)} m, ${best.stops.length} stops, ${new Course(best).long.toFixed(0)} s, ${best.way.length / 2} places, worth ${most.toFixed(0)}` : `NONE ${JSON.stringify(why)} ground ${ground.length}, lamps ${beside.length}`)); writeFileSync(process.env.SAID ?? 'rounds.txt', said.join('\n'));
  }
  writeFileSync('src/world/guide/workerRounds.ts', `import type { Round } from './workers';\n\n/** Where the working robots go, in decimetres. Written by tools/workers/rounds.test.ts: every place has free paving around it. */\nexport const ROUNDS: readonly Round[] = [\n${out.map((r) => `  { id: '${r.id}', trade: '${r.trade}', way: [${r.way.join(', ')}], stops: [${r.stops.map((s) => `[${s.join(', ')}]`).join(', ')}] },`).join('\n')}\n];\n`);
});
