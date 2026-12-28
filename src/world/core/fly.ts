import type { Ground } from './Ground';
import { BODY, floor, type Mover, round, STEP_SECONDS, type Wish } from './mover';

/** Metres a second, up to where it goes, and how quickly somebody gets there and turns, as a share of what is missing in a second. */
const PACE = { slow: 10, fast: 30 }, CEILING = 420, SOON = 7;

/** One step of the flight through everything (a cheat). Only the ground and the end of what is loaded stop it, so that it always ends above something to land on. */
export function fly(m: Mover, w: Wish & { up: number }, g: Ground): void {
  const dt = STEP_SECONDS, size = Math.hypot(w.x, w.up, w.z), k = ((w.run ? PACE.fast : PACE.slow) * (w.speed ?? 1)) / Math.max(1, size), part = 1 - Math.exp(-SOON * dt);
  m.vx += (w.x * k - m.vx) * part; m.vy += (w.up * k - m.vy) * part; m.vz += (w.z * k - m.vz) * part; m.grounded = false;
  if (Math.hypot(w.x, w.z) > 0.01) m.heading = round(m.heading + round(Math.atan2(w.x, w.z) - m.heading) * part);
  if (g.height(m.x + m.vx * dt, m.z) === null) m.vx = 0; else m.x += m.vx * dt;
  if (g.height(m.x, m.z + m.vz * dt) === null) m.vz = 0; else m.z += m.vz * dt;
  const low = g.height(m.x, m.z), y = Math.min(CEILING, m.y + m.vy * dt);
  if (low !== null && y < low) { m.y = low; m.vy = 0; } else m.y = y;
}

/** Whoever stops flying inside a house stands on its roof. A real house is made of several bodies, and each of them would push somebody into the next. */
export function land(m: Mover, g: Ground): void {
  for (let top = m.y; ; m.y = top) {
    g.near(m.x, m.z, BODY.radius, (s) => { if (!s.thin && s.base < m.y + BODY.height && s.top > m.y + BODY.step) top = Math.max(top, s.top); });
    if (top <= m.y) return;
  }
}

/** Metres round a place in which room for a body is looked for. */
const AROUND = 60;
/** The nearest place on the ground where somebody can stand; null where nothing of the world is loaded. */
export function standing(g: Ground, x: number, z: number): { x: number; y: number; z: number } | null {
  for (let r = 0; r <= AROUND; r += 0.5) for (let i = 0, n = Math.max(1, Math.ceil(r * 6)); i < n; i++) {
    const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, h = g.height(px, pz);
    if (h === null) continue;
    const y = floor(g, px, h, pz)!;
    let free = true;
    g.near(px, pz, BODY.radius, (s) => { if (s.top > y + BODY.step && s.base < y + BODY.height) free = false; });
    if (free) return { x: px, y, z: pz };
  }
  return null;
}
