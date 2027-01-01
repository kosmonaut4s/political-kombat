/**
 * Looks for a large flat roof near each port of the drones and writes src/world/guide/roofPlaces.ts. Run it when houses or ports have moved and tests/unit/scout.test.ts says so:
 *
 *   cp tools/drones/roofs.test.ts tests/unit/tmp.test.ts && npx vitest run tests/unit/tmp.test.ts && rm tests/unit/tmp.test.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { it } from 'vitest';
import { readCity } from '@/world/city/City';
import { placesIn } from '@/world/city/places';
import type { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { PORTS } from '@/world/guide/dronePorts';
import { Haunts } from '@/world/view/city/Life';

/** Metres from the port at least, at best and at most: a drone hears its port no further than SCOUT.reach. */
const NEAR = 30, BEST = 62, MOST = 96, STEP = 2;
/** What is written there is so many metres wide and deep. */
const SIZES = [[26, 10.4], [22, 8.8], [18, 7.2], [14, 5.6]] as const;

it('writes the roofs', { timeout: 3_600_000 }, () => {
  const DIR = 'public/assets/world/', haunts = new Haunts(), ground = (haunts as unknown as { ground: Ground }).ground, { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn));
  const top = (x: number, z: number) => { let t = -Infinity; ground.near(x, z, 0.05, (s, e) => { if (e.d < 0 && s.kind !== 1 && !s.thin) t = Math.max(t, s.top); }); return t; }, out: string[] = [], said: string[] = [];
  for (const p of PORTS) {
    const h = ground.height(p.x, p.z) ?? 0; let best = '', most = -Infinity, note = 'NONE';
    for (let dx = -MOST; dx <= MOST; dx += STEP) for (let dz = -MOST; dz <= MOST; dz += STEP) {
      const x = p.x + dx, z = p.z + dz, away = Math.hypot(dx, dz), t = away > NEAR && away < MOST ? top(x, z) : -Infinity; if (t - h < 7 || t - h > 48 || calm(x, z)) continue;
      for (const [k, [w, d]] of SIZES.entries()) {
        const worth = -Math.abs(away - BEST) - Math.max(0, t - h - 26) - k * 14; if (worth <= most) break;
        let hit = false; for (let i = 0; i < 12 && !hit; i++) {
          const yaw = (i * Math.PI) / 12, c = Math.cos(yaw), s = Math.sin(yaw); let flat = true;
          for (let u = -0.5; u <= 0.501 && flat; u += 0.1) for (let v = -0.5; v <= 0.501 && flat; v += 0.25) { const a = u * (w + 1), b = v * (d + 1); flat = Math.abs(top(x + a * c + b * s, z - a * s + b * c) - t) < 0.3; }
          if (!flat) continue;
          // it is read by whoever comes from the port
          const turned = Math.cos(yaw - Math.atan2(-dx, -dz)) < 0 ? yaw + Math.PI : yaw; hit = true; most = worth; best = `  { id: '${p.id}', x: ${x}, z: ${z}, yaw: ${+Math.atan2(Math.sin(turned), Math.cos(turned)).toFixed(3)}, wide: ${w} },`; note = `${away.toFixed(0)} m away, ${(t - h).toFixed(1)} m high, ${w} m wide`;
        }
        if (hit) break;
      }
    }
    if (best) out.push(best); said.push(`${p.id.padEnd(12)} ${note}`); writeFileSync(process.env.SAID ?? 'roofs.txt', said.join('\n'));
  }
  writeFileSync('src/world/guide/roofPlaces.ts', `/** A large flat roof near each port of the drones. Found by tools/drones/roofs.test.ts. \`yaw\`: the side from which it is read, \`wide\`: metres. */\nexport interface RoofPlace { readonly id: string; readonly x: number; readonly z: number; readonly yaw: number; readonly wide: number }\nexport const ROOF_PLACES: readonly RoofPlace[] = [\n${out.join('\n')}\n];\n`);
});
