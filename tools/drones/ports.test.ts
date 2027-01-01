/**
 * Looks for the ports of the drones in the real city and writes src/world/guide/dronePorts.ts. Run it when the ground of the city has changed and tests/unit/drones.test.ts says so:
 *
 *   cp tools/drones/ports.test.ts tests/unit/tmp.test.ts && npx vitest run tests/unit/tmp.test.ts && rm tests/unit/tmp.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { it } from 'vitest';
import { readCity } from '@/world/city/City';
import { CLOCK, DISTRICTS } from '@/world/city/life';
import { BOARDS, CITY_START, placesIn } from '@/world/city/places';
import { STALLS } from '@/world/city/stalls';
import type { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { PAD, type Port, reach } from '@/world/guide/drones';
import { EGGS } from '@/world/guide/eggs';
import { FILES } from '@/world/guide/guide';
import { DESKS } from '@/world/guide/ladder';
import { CABINET, START } from '@/world/guide/tale';
import { Course } from '@/world/guide/workers';
import { ROUNDS } from '@/world/guide/workerRounds';
import { Haunts } from '@/world/view/city/Life';

/** One for each place where many people are: its name and about where. */
const WHERE: readonly (readonly [id: string, x: number, z: number])[] = [['tor', -8, 292], ['reichstag', -322, 96], ['kanzler', -545, -130], ['hbf', -592, -552], ['potsdamer', -190, 1050], ['checkpoint', 774, 1248], ['rathaus', 1950, 62], ['alex', 2376, -214], ['buehne', 2222, -776], ['halle', 815, 2330], ['oranien', 2430, 1940], ['nolle', -1690, 2015]];
const FAR = 46, STEP = 0.75;
/** What else somebody uses in the streets has to stay free as well. */
const TAKEN = [...BOARDS, ...STALLS, ...EGGS, ...FILES, ...Object.values(DESKS), ...DISTRICTS.flatMap((d) => d.spots), CITY_START, START, CABINET], CLEAR = 6.5, /** the world clock has a roof of its own */ UNDER = 22;

it('writes the ports', { timeout: 3_600_000 }, () => {
  const DIR = 'public/assets/world/', haunts = new Haunts(), ground = (haunts as unknown as { ground: Ground }).ground, { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn));
  const rounds = ROUNDS.flatMap((r) => { const c = new Course(r); return Array.from({ length: Math.ceil(c.all) }, (_, s) => c.place(s)); }), out: Port[] = [], said: string[] = [];
  const level = (x: number, z: number, h: number) => { const y = haunts.height(x, z); return y !== null && Math.abs(y - h) < 0.14 && haunts.roll(x, z) === 1 && !calm(x, z); };
  for (const [id, mx, mz] of WHERE) {
    let best: Port | null = null, most = -Infinity;
    for (let dx = -FAR; dx <= FAR; dx += STEP) for (let dz = -FAR; dz <= FAR; dz += STEP) {
      const x = mx + dx, z = mz + dz, away = Math.hypot(dx, dz), h = haunts.height(x, z); if (away > FAR || h === null || -away <= most || !level(x, z, h) || Math.hypot(CLOCK.x - x, CLOCK.z - z) < UNDER || TAKEN.some((o) => Math.hypot(o.x - x, o.z - z) < CLEAR) || rounds.some((p) => Math.hypot(p.x - x, p.z - z) < 4.4)) continue;
      let free = true; for (let r = 0.6; r <= PAD.stand + 0.9 && free; r += 0.6) for (let i = 0; i < 16 && free; i++) { const a = (i * Math.PI) / 8; free = level(x + Math.sin(a) * r, z + Math.cos(a) * r, h); } if (!free) continue;
      // the desk stands on the side from which most can be seen, and the drones come over it towards whoever waits
      for (let i = 0; i < 24; i++) {
        const from = (i * Math.PI) / 12, p: Port = { id, x: +x.toFixed(2), z: +z.toFixed(2), yaw: 0, from: +from.toFixed(3) }; let clear = true;
        for (let k = 0; k < 40 && clear; k++) { const [ax, ay, az] = reach(p, k / 40), [bx, by, bz] = reach(p, (k + 1) / 40), l = Math.hypot(bx - ax, by - ay, bz - az); if (l > 0.01) clear = ground.sweep(ax, h + ay, az, (bx - ax) / l, (by - ay) / l, (bz - az) / l, l, 1.3) > l - 0.02; }
        if (!clear) continue; const yaw = Math.atan2(Math.sin(from + Math.PI - 0.5), Math.cos(from + Math.PI - 0.5)), room = Math.min(...[0, 0.5, -0.5].map((a) => ground.sweep(x, h + 1.5, z, Math.sin(yaw + a), 0, Math.cos(yaw + a), 9, 0.4))), v = -away + Math.min(0, room - 7) * 4; if (v > most) { most = v; best = { ...p, yaw: +yaw.toFixed(3) }; }
      }
    }
    if (best) out.push(best); said.push(`${id.padEnd(12)} ${best ? `${best.x}, ${best.z}, worth ${most.toFixed(1)}` : 'NONE'}`); writeFileSync(process.env.SAID ?? 'ports.txt', said.join('\n'));
  }
  writeFileSync('src/world/guide/dronePorts.ts', `import type { Port } from './drones';\n\n/** Where the ports of the drones are. Found by tools/drones/ports.test.ts: free paving all around, and a way for the drones between the houses. */\nexport const PORTS: readonly Port[] = [\n${out.map((p) => `  { id: '${p.id}', x: ${p.x}, z: ${p.z}, yaw: ${p.yaw}, from: ${p.from} },`).join('\n')}\n];\n`);
});
