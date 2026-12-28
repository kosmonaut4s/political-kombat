import type { Ground } from './Ground';

/** Somebody who walks through the world. The whole state is plain numbers, so that it can be sent, stored and calculated again. */
export interface Mover {
  /** between the feet */
  x: number; y: number; z: number;
  /** metres a second */
  vx: number; vy: number; vz: number;
  /** direction of the body in radians: 0 looks to +z, a quarter turn to +x */
  heading: number;
  grounded: boolean;
}
/** What somebody wants: a direction in the world, of length 0 to 1. */
export interface Wish { x: number; z: number; run: boolean; jump: boolean; /** cheats: how many times as fast on the ground, and off it with a jump */ speed?: number; leap?: number }

export const STEP_SECONDS = 1 / 60;
export const BODY = { radius: 0.3, height: 1.85, /** what the feet climb without a jump */ step: 0.4 };
export const SPEED = { walk: 1.9, run: 5 };
/** metres a second squared; radians a second; and the steepest ground that can be climbed, as rise by distance, in whatever direction somebody goes */
const PUSH = 16, BRAKE = 22, AIR = 5, GRAVITY = 18, JUMP = 6, TURN = 11, FALL = 45, STEEP = 1.2;
const SKIN = 1e-3;
/** What is closer than this is below somebody or in their way. Both must ask for the same distance: otherwise there is a place beside a box that is free, and in which the box is already the floor. */
const INNER = BODY.radius - 2 * SKIN;

export const createMover = (x: number, y: number, z: number, heading = 0): Mover => ({ x, y, z, vx: 0, vy: 0, vz: 0, heading, grounded: true });
export const round = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The highest place to stand on for feet that are at `y`: the ground, or the top of something they can step on. */
export function floor(g: Ground, x: number, y: number, z: number): number | null {
  let h = g.height(x, z);
  if (h !== null) g.near(x, z, INNER, (s) => { if (s.top <= y + BODY.step && s.top > h!) h = s.top; });
  return h;
}

/** Of the very triangle somebody stands on: whoever looks further ahead takes the foot of a hill for the hill. */
const steep = (g: Ground, x: number, z: number): boolean => {
  const d = 1e-6, h = g.height(x, z)!;
  return Math.hypot((g.height(x + d, z) ?? h) - h, (g.height(x, z + d) ?? h) - h) > STEEP * d;
};

/** One step of a sixtieth of a second. The same start and the same wish always lead to the same end. */
export function move(m: Mover, w: Wish, g: Ground): void {
  const dt = STEP_SECONDS, size = Math.hypot(w.x, w.z), k = size > 1 ? 1 / size : 1, pace = w.speed ?? 1, top = (w.run ? SPEED.run : SPEED.walk) * pace;
  const dx = w.x * k * top - m.vx, dz = w.z * k * top - m.vz, off = Math.hypot(dx, dz), most = (m.grounded ? (size > 0.01 ? PUSH : BRAKE) : size > 0.01 ? AIR : 0) * pace * dt, part = off > most ? most / off : 1;
  m.vx += dx * part; m.vz += dz * part;
  if (size > 0.01) { const d = round(Math.atan2(w.x, w.z) - m.heading), t = TURN * dt; m.heading = round(m.heading + Math.max(-t, Math.min(t, d))); }

  // nobody finds a hold for a jump on ground that is too steep to climb
  if (m.grounded && w.jump && !(steep(g, m.x, m.z) && m.y < g.height(m.x, m.z)! + SKIN)) { m.vy = JUMP * (w.leap ?? 1); m.grounded = false; }

  // --- up and down, below whatever is overhead
  if (!m.grounded) {
    m.vy = Math.max(-FALL, m.vy - GRAVITY * dt);
    let y = m.y + m.vy * dt;
    if (m.vy > 0) g.near(m.x, m.z, BODY.radius - SKIN, (s) => { if (s.base >= m.y + BODY.height - SKIN && y + BODY.height > s.base) { y = s.base - BODY.height; m.vy = 0; } });
    const f = floor(g, m.x, m.y, m.z);
    if (f !== null && y <= f && m.vy <= 0) { y = f; m.vy = 0; m.grounded = true; }
    m.y = y;
  }

  // --- along the ground, out of the walls
  const x0 = m.x, z0 = m.z;
  let x = x0 + m.vx * dt, z = z0 + m.vz * dt;
  for (let i = 0; i < 4; i++) {
    let deep = 0, nx = 0, nz = 0;
    g.near(x, z, BODY.radius - SKIN, (s, e) => { if (s.top > m.y + BODY.step && s.base < m.y + BODY.height - SKIN && BODY.radius - e.d > deep) { deep = BODY.radius - e.d; nx = e.nx; nz = e.nz; } });
    if (!deep) break;
    x += nx * deep; z += nz * deep;
    // what was meant to go into the wall is lost, the rest slides along it
    const into = m.vx * nx + m.vz * nz;
    if (into < 0) { m.vx -= into * nx; m.vz -= into * nz; }
  }
  const passable = (px: number, pz: number): boolean => {
    const h = g.height(px, pz);
    if (h === null) return false;
    if (h > m.y && steep(g, px, pz)) return false;
    // whoever steps up there needs the room above that place, not above the present one
    const feet = Math.max(m.y, floor(g, px, m.y, pz)!);
    let free = true;
    g.near(px, pz, INNER, (s) => { if (s.top > m.y + BODY.step && s.base < feet + BODY.height - SKIN) free = false; });
    return free;
  };
  // at the edge of the world, at a slope and in a corner that is too narrow it goes on along one axis or not at all
  if (!passable(x, z)) {
    // between two walls that both nearly touch somebody, being pushed out of one leads into the other. From where they are they still get along them
    const x1 = x0 + m.vx * dt, z1 = z0 + m.vz * dt;
    if (passable(x1, z1)) { x = x1; z = z1; } else if (passable(x, z0)) { z = z0; m.vz = 0; } else if (passable(x0, z)) { x = x0; m.vx = 0; } else if (passable(x0, z0) || g.height(x, z) === null) { x = x0; z = z0; m.vx = m.vz = 0; }
  }
  m.x = x; m.z = z;

  // --- the feet follow the ground
  const f = floor(g, x, m.y, z);
  if (f === null) return;
  if (m.grounded) { if (f >= m.y - BODY.step) m.y = f; else m.grounded = false; } else if (m.y < f) { m.y = f; if (m.vy <= 0) { m.vy = 0; m.grounded = true; } }
}
