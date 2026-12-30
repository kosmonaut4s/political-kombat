import type { Ground } from '../core/Ground';
import { type Mover, round, STEP_SECONDS } from '../core/mover';
import { AREA } from '../city/format';
import { DRIVES, type Motion } from './drive';
import type { SkyRide } from './seat';

/** How what flies high over the streets moves when somebody has it. Only calculation, no pictures. */

/** Metres a second up and down, squared how quickly that is reached; metres above which it does not get, and that stay free below it; radians a second it turns. The server knows the first three as well, see SKIES in server/src/validate.js. */
export const AIRS: Readonly<Record<SkyRide, { climb: number; lift: number; ceiling: number; low: number; turn: number }>> = {
  'sky-car': { climb: 12, lift: 15, ceiling: 170, low: 0, turn: 1.5 },
  'sky-parcel': { climb: 7, lift: 11, ceiling: 120, low: 0, turn: 2.1 },
  'sky-ship': { climb: 4.5, lift: 1.3, ceiling: 330, low: 14, turn: 0.2 },
};
export interface Reins { gas: number; right: number; up: number; turbo: boolean }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), to = (v: number, aim: number, most: number) => v + clamp(aim - v, -most, most);

/** The way out of a place where nobody flies, as seen from its edge or from inside. */
function outwards(calm: (x: number, z: number) => boolean, x: number, z: number): [number, number] {
  for (const r of [6, 15, 35, 80, 160]) {
    let dx = 0, dz = 0; for (let i = 0; i < 12; i++) { const s = Math.sin((i * Math.PI) / 6), c = Math.cos((i * Math.PI) / 6), k = calm(x + s * r, z + c * r) ? -1 : 1; dx += s * k; dz += c * k; }
    const l = Math.hypot(dx, dz); if (l > 0.5) return [dx / l, dz / l];
  }
  return [0, 1];
}

/** One step of a sixtieth of a second in the air. `water`: height of the river there; `calm`: nobody flies over that. True when it has just been pushed away from there. */
export function soar(kind: SkyRide, m: Mover, q: Motion, w: Reins, g: Ground, water: (x: number, z: number) => number | null, calm: (x: number, z: number) => boolean): boolean {
  const d = DRIVES[kind], a = AIRS[kind], dt = STEP_SECONDS, gas = clamp(w.gas, -1, 1), up = clamp(w.up, -1, 1); q.hit = q.down = q.air = 0;
  if (q.tank <= 0) q.dry = true; else if (q.tank > 0.25) q.dry = false;
  q.burns = w.turbo && gas > 0.2 && !q.dry; q.tank = clamp(q.tank + (q.burns ? -dt / 5 : dt / 7), 0, 1);
  let s = Math.sin(m.heading), c = Math.cos(m.heading); q.speed = m.vx * s + m.vz * c; q.side = -m.vx * c + m.vz * s;
  const v = q.speed, top = q.burns ? d.turbo : d.top * Math.max(0.25, Math.abs(gas));
  if (gas > 0.05 && v < top) q.speed = Math.min(top, v + d.push * (q.burns ? 1.5 : 1) * gas * dt); else if (gas < -0.05) q.speed = v > 0 ? Math.max(0, v - d.brake * -gas * dt) : to(v, d.back * gas, d.push * 0.6 * dt); else q.speed = to(v, gas > 0.05 ? top : 0, d.coast * dt);
  q.wheel = to(q.wheel, clamp(w.right, -1, 1), d.quick * dt); q.turn += (q.wheel * a.turn * (0.55 + 0.45 * Math.min(1, Math.abs(q.speed) / (d.top * 0.5))) - q.turn) * (1 - Math.exp(-dt * d.quick));
  const vx = s * q.speed - c * q.side, vz = c * q.speed + s * q.side; m.heading = round(m.heading - q.turn * dt); s = Math.sin(m.heading); c = Math.cos(m.heading);
  q.speed = vx * s + vz * c; q.side = (-vx * c + vz * s) * Math.exp(-dt * d.grip); m.vx = s * q.speed - c * q.side; m.vz = c * q.speed + s * q.side;
  m.vy = to(m.vy, Math.min(up * a.climb, (a.ceiling - m.y) * 1.2), a.lift * dt);

  // over a memorial nobody flies: it is held back in time, and gently pushed away
  const nose = d.long + d.wide, ends = nose > 5 ? [0, nose, -nose] : [0]; let pushed = false;
  for (const l of ends) {
    const x = m.x + s * l, z = m.z + c * l; if (!calm(x + m.vx * 1.4, z + m.vz * 1.4) && !calm(x, z)) continue;
    const [nx, nz] = outwards(calm, x + m.vx * 0.7, z + m.vz * 0.7), into = m.vx * nx + m.vz * nz, k = Math.min(1, dt * 4); pushed = true;
    if (into < 4) { m.vx += nx * (4 - into) * k; m.vz += nz * (4 - into) * k; }
  }
  const x0 = m.x, z0 = m.z; m.x += m.vx * dt; m.z += m.vz * dt; m.y += m.vy * dt;
  const inside = ends.some((l) => calm(m.x + s * l, m.z + c * l)) && !ends.some((l) => calm(x0 + s * l, z0 + c * l)); if (inside) { const [nx, nz] = outwards(calm, m.x, m.z); m.x = x0; m.z = z0; m.vx = nx * 3; m.vz = nz * 3; }

  const bump = (nx: number, nz: number) => { const into = m.vx * nx + m.vz * nz; if (into >= 0) return; q.hit = Math.max(q.hit, -into); m.vx -= 1.4 * into * nx; m.vz -= 1.4 * into * nz; };
  // the end of the city
  const far = 20 + nose; for (const [n, x, z] of [[AREA.x0 + far - m.x, 1, 0], [m.x - AREA.x1 + far, -1, 0], [AREA.z0 + far - m.z, 0, 1], [m.z - AREA.z1 + far, 0, -1]]) if (n > 0) { m.x += x * Math.min(n, 0.5); m.z += z * Math.min(n, 0.5); bump(x, z); }
  // houses and towers, by circles along the body: above their roof it is lifted onto it, elsewhere it bounces off
  const n = d.long > 0.5 ? Math.ceil((2 * d.long) / (d.wide * 1.2)) + 1 : 1; let floor = -Infinity;
  for (let i = 0; i < n; i++) {
    const l = n > 1 ? d.long - (2 * d.long * i) / (n - 1) : 0, px = m.x + s * l, pz = m.z + c * l, h = g.height(px, pz); if (h !== null) floor = Math.max(floor, h, water(px, pz) ?? h);
    let nx = 0, nz = 0, deep = 0;
    g.near(px, pz, d.wide, (o, e) => {
      // the thin walls of the banks are for those who walk; over them it flies
      if (o.kind === 1 || o.top <= m.y || o.base >= m.y + d.high) return;
      if (o.top - m.y < 0.5 + Math.max(0, -m.vy) * dt * 2) { floor = Math.max(floor, o.top); return; } if (m.y + d.high - o.base < 0.5 && m.vy > 0) { m.y = o.base - d.high; m.vy = Math.min(0, m.vy); return; }
      if (d.wide - e.d > deep) { deep = d.wide - e.d; nx = e.nx; nz = e.nz; }
    });
    if (deep > 0) { m.x += nx * deep; m.z += nz * deep; bump(nx, nz); }
  }
  // far inside of something, or where nothing is loaded: back to where it was
  if (floor === -Infinity || Math.hypot(m.x - x0, m.z - z0) > 3 + Math.hypot(m.vx, m.vz) * dt) { m.x = x0; m.z = z0; m.vx *= -0.3; m.vz *= -0.3; }
  if (m.y < floor + a.low) { if (m.vy < -1.5) q.down = -m.vy; m.y = Math.min(floor + a.low, Math.max(m.y, floor) + 0.6); m.vy = Math.max(0, m.vy); }
  m.grounded = m.y < floor + 0.05; q.speed = m.vx * Math.sin(m.heading) + m.vz * Math.cos(m.heading); q.side = -m.vx * Math.cos(m.heading) + m.vz * Math.sin(m.heading);
  return pushed;
}
/** The ground for a camera that is far behind something large: it looks in longer steps. */
export const coarse = (g: Ground): Ground => Object.assign(Object.create(g) as Ground, { sweep: (x: number, y: number, z: number, dx: number, dy: number, dz: number, most: number, r: number): number => { const { clear } = g; for (let t = 0; t < most; t += 0.7) if (!clear.call(g, x + dx * t, y + dy * t, z + dz * t, r)) return Math.max(0, t - 0.7); return most; } });
