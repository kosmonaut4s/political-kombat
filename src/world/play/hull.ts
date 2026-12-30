import type { Ground } from '../core/Ground';
import { CHUNK, type Chunk, chunkOf, keyOf } from '../core/chunk';
import { BODY, floor, type Mover, round, STEP_SECONDS } from '../core/mover';
import { AREA, SURF, SURF_STEP } from '../city/format';
import { BOAT, early, type Line, SLACK, TRAM } from '../view/city/RidesPlan';
import { DRIVES, type Motion, type Wants } from './drive';
import type { HullRide } from './seat';

/** What a boat and a tram do differently from everything on a road. Only calculation, no pictures. */

/** Side of a square in which walls are looked for, how far a bridge may reach to both sides, and how much air a boat needs below it: metres. */
const CELL = 40, SPAN = 40, AIR = BOAT.high - BOAT.draft + 0.1;
/** Half circle in steps: the ways in which the two sides of a bridge are looked for. */
const WAYS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)] as const);
/** A wall along the water: both ends, and how high its lower edge is above the water, -1 where it goes down into it. */
interface Wall { key: string; ax: number; az: number; bx: number; bz: number; low: number }
/** Corners of the hull, to the right and forwards from its middle. */
const HULL: readonly (readonly [number, number])[] = [[0, BOAT.long / 2], [0.95, 2.3], [-0.95, 2.3], [1.4, 0.6], [-1.4, 0.6], [1.4, -1.4], [-1.4, -1.4], [1.3, -BOAT.long / 2], [-1.3, -BOAT.long / 2], [0, -BOAT.long / 2]];
/** Metres from the middle of a boat to where somebody can get out of it. */
export const LANDS = 6.5;
/** Metres above the water up to which a bank can be climbed. */
const BANK = 3.6;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), to = (v: number, aim: number, most: number) => v + clamp(aim - v, -most, most);

/** Where a boat can float: on everything that is water in the picture of the ground, and below a bridge that is high enough. */
export class River {
  private readonly here = new Map<string, { water: number; surf: ArrayLike<number> }>();
  /** by square, and those that may matter within one: they are asked for many times in every step */
  private readonly walls = new Map<string, Wall[]>(); private last: { x: number; z: number; near: Set<Wall> } | null = null;
  add(c: Chunk): void {
    const { city } = c, key = keyOf(c.cx, c.cz); if (!city || city.water === null) return;
    const { water, a: { skirts: k, surf } } = city, ox = c.cx * CHUNK, oz = c.cz * CHUNK; this.last = null;
    for (let i = 0; i < k.length; i += 8) {
      const w: Wall = { key, ax: k[i] / 100 + ox, az: k[i + 1] / 100 + oz, bx: k[i + 2] / 100 + ox, bz: k[i + 3] / 100 + oz, low: k[i + 6] / 100 - water }; if (w.low < 0.3) w.low = -1;
      for (let x = Math.floor(Math.min(w.ax, w.bx) / CELL); x <= Math.floor(Math.max(w.ax, w.bx) / CELL); x++) for (let z = Math.floor(Math.min(w.az, w.bz) / CELL); z <= Math.floor(Math.max(w.az, w.bz) / CELL); z++) { const id = `${x} ${z}`, l = this.walls.get(id); if (l) l.push(w); else this.walls.set(id, [w]); }
    }
    this.here.set(key, { water, surf });
  }
  remove(key: string): void { this.here.delete(key); this.last = null; for (const [id, l] of this.walls) { const left = l.filter((w) => w.key !== key); if (left.length) this.walls.set(id, left); else this.walls.delete(id); } }
  private around(x: number, z: number): Set<Wall> {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), { last } = this; if (last?.x === cx && last.z === cz) return last.near;
    const near = new Set<Wall>(); for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const w of this.walls.get(`${cx + i} ${cz + k}`) ?? []) near.add(w);
    this.last = { x: cx, z: cz, near }; return near;
  }

  /** Height of the water in that piece of the city; null where there is none. */
  level(x: number, z: number): number | null { return this.here.get(keyOf(chunkOf(x), chunkOf(z)))?.water ?? null; }
  /** The same for a boat, which takes the small steps from piece to piece with bow and stern. */
  below(x: number, z: number, yaw: number): number | null {
    const s = Math.sin(yaw) * 3, c = Math.cos(yaw) * 3, a = this.level(x + s, z + c), b = this.level(x - s, z - c); return a === null || b === null ? null : (a + b) / 2;
  }
  /** Metres from the bank, up to 8, negative on land. */
  private wet(x: number, z: number): number {
    const cx = chunkOf(x), cz = chunkOf(z), p = this.here.get(keyOf(cx, cz)); if (!p) return -16;
    return (p.surf[(2 * SURF + Math.min(SURF - 1, Math.round((z - cz * CHUNK) * 2))) * SURF + Math.min(SURF - 1, Math.round((x - cx * CHUNK) * 2))] - 128) / SURF_STEP;
  }
  /** Metres of air above the water there; null where there is no water, or something that goes down into it. */
  roof(x: number, z: number): number | null {
    if (x < AREA.x0 + 6 || x > AREA.x1 - 6 || z < AREA.z0 + 6 || z > AREA.z1 - 6) return null;
    const wet = this.wet(x, z); if (wet > 0) return Infinity; const air = this.under(x, z); if (air !== null || wet < -0.6) return air;
    // right below the edge of a bridge, where the picture has no water any more and the bridge has not begun yet
    let best: number | null = null; for (const [dx, dz] of WAYS) for (const l of [0.7, -0.7]) { const v = this.under(x + dx * l, z + dz * l); if (v !== null) best = Math.max(best ?? 0, v); }
    return best;
  }
  /** Metres of air below the bridge there; null where there is none. */
  private under(x: number, z: number): number | null {
    // no water in the picture of the ground: a bridge, if both of its sides are found and nothing in between
    if (this.level(x, z) === null) return null;
    const near = this.around(x, z); let best: number | null = null;
    for (const [dx, dz] of WAYS) {
      let ahead = SPAN, behind = -SPAN, a = -1, b = -1;
      for (const w of near) {
        const ex = w.bx - w.ax, ez = w.bz - w.az, d = dx * ez - dz * ex; if (Math.abs(d) < 1e-9) continue;
        const px = w.ax - x, pz = w.az - z, t = (px * ez - pz * ex) / d, u = (px * dz - pz * dx) / d; if (u < -0.01 || u > 1.01) continue;
        if (t >= 0 && t < ahead) { ahead = t; a = w.low; } else if (t < 0 && t > behind) { behind = t; b = w.low; }
      }
      if (a > 0 && b > 0) best = Math.max(best ?? 0, Math.min(a, b));
    }
    return best;
  }
  /** A boat has room there with that corner. */
  private free(x: number, z: number): boolean { const r = this.roof(x, z); return r !== null && r >= AIR; }
  /** Those corners of a boat that are not on the water, as the way out of the bank: null when all of it floats. */
  private out(x: number, z: number, yaw: number): { nx: number; nz: number; at: number } | null {
    const s = Math.sin(yaw), c = Math.cos(yaw); let nx = 0, nz = 0, at = 0, n = 0;
    for (const [a, b] of HULL) {
      const px = x + c * a + s * b, pz = z - s * a + c * b; if (this.free(px, pz)) continue;
      n++; at += b; let ox = 0, oz = 0; for (let i = 0; i < 12; i++) { const dx = Math.sin((i * Math.PI) / 6), dz = Math.cos((i * Math.PI) / 6); if (this.free(px + dx * 1.1, pz + dz * 1.1)) { ox += dx; oz += dz; } }
      // far from the water: back to where the middle of it is
      const l = Math.hypot(ox, oz); if (l > 0.1) { nx += ox / l; nz += oz / l; } else { const m = Math.hypot(x - px, z - pz) || 1; nx += (x - px) / m; nz += (z - pz) / m; }
    }
    if (!n) return null; const l = Math.hypot(nx, nz) || 1; return { nx: nx / l, nz: nz / l, at: at / n };
  }
  /** Whether the whole boat has room there. */
  floats(g: Ground, x: number, z: number, yaw: number): boolean { return !this.out(x, z, yaw) && !this.meets(g, x, z, yaw); }
  /** What stands or drives in the water there, and the way out of it. */
  private meets(g: Ground, x: number, z: number, yaw: number): { nx: number; nz: number; deep: number; at: number } | null {
    const y = this.below(x, z, yaw), s = Math.sin(yaw), c = Math.cos(yaw); if (y === null) return null; let best: { nx: number; nz: number; deep: number; at: number } | null = null;
    // the walls of the banks are asked for in another way: these go straight through below a bridge
    for (const l of [2, 0, -2]) g.near(x + s * l, z + c * l, BOAT.wide / 2, (o, e) => { const deep = BOAT.wide / 2 - e.d; if (o.kind !== 1 && o.top > y + 0.15 && o.base < y + BOAT.high - BOAT.draft && deep > (best?.deep ?? 1e-3)) best = { nx: e.nx, nz: e.nz, deep, at: l }; });
    return best;
  }

  /** One step of a sixtieth of a second on the water: slow to answer, and it goes on sideways for a while. */
  sail(kind: HullRide, m: Mover, q: Motion, w: Wants, g: Ground): void {
    const d = DRIVES[kind], dt = STEP_SECONDS, gas = clamp(w.gas, -1, 1), right = clamp(w.right, -1, 1); q.hit = q.down = q.air = 0; m.grounded = true; m.vy = 0;
    if (q.tank <= 0) q.dry = true; else if (q.tank > 0.25) q.dry = false;
    q.burns = w.turbo && gas > 0.2 && !q.dry; q.tank = clamp(q.tank + (q.burns ? -dt / 4 : dt / 7), 0, 1);
    let s = Math.sin(m.heading), c = Math.cos(m.heading); q.speed = m.vx * s + m.vz * c; q.side = -m.vx * c + m.vz * s;
    const v = q.speed, top = q.burns ? d.turbo : d.top * Math.max(0.3, Math.abs(gas));
    if (gas > 0.05 && v < top) q.speed = Math.min(top, v + d.push * (q.burns ? 1.6 : 1) * gas * (1 - (Math.max(0, v) / top) ** 2 * 0.85) * dt);
    else if (gas < -0.05) q.speed = v > 0 ? v - d.brake * -gas * dt : to(v, d.back * gas, d.push * 0.6 * dt);
    else q.speed = to(v, gas > 0.05 ? top : 0, (d.coast + Math.abs(v) * 0.16) * dt);
    // the rudder only works where water runs past it, or the screw presses some against it
    q.wheel = to(q.wheel, right, d.quick * (Math.abs(right) > Math.abs(q.wheel) ? 1 : 1.5) * dt);
    const fast = Math.abs(q.speed), most = Math.min(fast / d.round, d.hold / Math.max(1, fast)) * Math.sign(q.speed || 1) + (gas > 0.05 ? 0.12 * gas * Math.max(0, 1 - fast / 3) : 0);
    q.turn += (q.wheel * most - q.turn) * (1 - Math.exp(-dt * 1.6));
    const from = m.heading; m.heading = round(m.heading - q.turn * dt);
    const vx = Math.sin(from) * q.speed - Math.cos(from) * q.side, vz = Math.cos(from) * q.speed + Math.sin(from) * q.side; s = Math.sin(m.heading); c = Math.cos(m.heading);
    q.speed = vx * s + vz * c; q.side = (-vx * c + vz * s) * Math.exp(-dt * d.grip); if (fast < 0.04 && Math.abs(gas) < 0.05) q.speed = 0;
    m.vx = s * q.speed - c * q.side; m.vz = c * q.speed + s * q.side;

    const x0 = m.x, z0 = m.z; m.x += m.vx * dt; m.z += m.vz * dt;
    const bump = (nx: number, nz: number, at: number) => {
      const into = m.vx * nx + m.vz * nz; if (into >= 0) return;
      q.hit = Math.max(q.hit, -into); m.vx -= 1.35 * into * nx; m.vz -= 1.35 * into * nz;
      q.turn -= clamp((at / 3) * (nx * Math.cos(m.heading) - nz * Math.sin(m.heading)) * -into * 0.12, -0.4, 0.4);
    };
    let free = false;
    for (let i = 0; i < 10 && !free; i++) {
      const o = this.meets(g, m.x, m.z, m.heading), e = this.out(m.x, m.z, m.heading); free = !o && !e;
      if (o) { m.x += o.nx * o.deep; m.z += o.nz * o.deep; bump(o.nx, o.nz, o.at); }
      if (e) { m.x += e.nx * 0.07; m.z += e.nz * 0.07; bump(e.nx, e.nz, e.at); }
    }
    // between a wall and another boat there is no way out: it stays where it was
    if (!free && (this.out(m.x, m.z, m.heading) || !this.out(x0, z0, from))) { m.x = x0; m.z = z0; m.heading = from; m.vx *= -0.3; m.vz *= -0.3; q.turn = 0; }
    s = Math.sin(m.heading); c = Math.cos(m.heading); q.speed = m.vx * s + m.vz * c; q.side = -m.vx * c + m.vz * s;
    const y = this.below(m.x, m.z, m.heading); if (y !== null) m.y += clamp(y - m.y, -0.02, 0.02);
  }

  /** Where a boat can lie for somebody who stands at the water, as near as possible and along the bank; null when they are too far from it. */
  moor(g: Ground, x: number, z: number, yaw: number, most: number): { x: number; y: number; z: number; yaw: number } | null {
    for (let r = 1.5; r <= most; r += 0.75) for (let i = 0, n = Math.ceil(r * 3); i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (this.wet(px, pz) < 1.5) continue;
      const u = this.wet(px + 1.5, pz) - this.wet(px - 1.5, pz), v = this.wet(px, pz + 1.5) - this.wet(px, pz - 1.5); if (Math.hypot(u, v) < 0.1) continue;
      let h = Math.atan2(-v, u); if (Math.cos(h - yaw) < 0) h += Math.PI;
      const y = this.below(px, pz, h); if (y !== null && this.floats(g, px, pz, h) && this.shore(g, px, pz, 1.8, LANDS)) return { x: px, y, z: pz, yaw: round(h) };
    }
    return null;
  }
  /** The nearest place on the bank where somebody can stand, from `least` metres on: dry, and no higher than one can climb. */
  shore(g: Ground, x: number, z: number, least: number, most: number, high = BANK): { x: number; y: number; z: number } | null {
    const water = this.level(x, z) ?? 0;
    for (let r = least; r <= most; r += 0.4) for (let i = 0, n = Math.ceil(r * 5); i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, h = g.height(px, pz);
      if (h === null || h < water + 0.15 || h > water + high || this.wet(px, pz) > -0.35) continue;
      const y = floor(g, px, h, pz); if (y === null || y > water + high) continue; let free = true;
      g.near(px, pz, BODY.radius + 0.05, (s) => { if (s.top > y + BODY.step && s.base < y + BODY.height) free = false; });
      if (free) return { x: px, y, z: pz };
    }
    return null;
  }
  /** The ground as the camera behind a boat has to know it: the bed of the river is no floor, and a bridge is open below. */
  above(g: Ground): Ground {
    const { clear: own } = g, clear = (x: number, y: number, z: number, r: number): boolean => {
      const roof = this.roof(x, z), water = roof === null ? null : this.level(x, z); if (roof === null || water === null) return own.call(g, x, y, z, r);
      return y > water + r && y < water + roof - r;
    };
    return Object.assign(Object.create(g) as Ground, { clear });
  }
}

/** Metres in front of the nose up to which a tram looks, and which it keeps to what stands there. */
const LOOKS = 34, KEEPS = 1.6;
/** Metres until something is in the way of the nose of a tram. */
export function clearAhead(g: Ground, line: Line, s: number, y: number): number {
  for (let l = 1; l < LOOKS; l++) {
    const p = s + TRAM.half + l; let free = true;
    g.near(line.x(p), line.z(p), TRAM.wide / 2 - 0.1, (o) => { if (o.top > y + 0.35 && o.base < y + TRAM.high) free = false; }); if (!free) return l - 1;
  }
  return LOOKS;
}
/** One step on the rails: it only goes forwards, slows down for bends and for what stands in front of it, and the timetable does not wait for ever. `tram` is its number, `time` that of the city. Gives how far along the way it is now, and whether the timetable has taken over. */
export function roll(line: Line, tram: number, s: number, time: number, m: Mover, q: Motion, w: Wants, g: Ground): { s: number; urged: boolean } {
  const d = DRIVES.tram, dt = STEP_SECONDS, by = early(tram, s, time), slack = SLACK(), urged = by < -slack, gas = urged ? 1 : clamp(w.gas, -1, 1);
  // too early: no faster than the timetable
  const bend = Math.abs(round(Math.atan2(line.x(s + 9) - line.x(s + 7), line.z(s + 9) - line.z(s + 7)) - Math.atan2(line.x(s + 1) - line.x(s - 1), line.z(s + 1) - line.z(s - 1)))) / 8;
  const free = clearAhead(g, line, s, m.y), top = Math.min(d.top, Math.sqrt(d.hold * 1.2 / Math.max(bend, 1e-3)), by > slack ? 3 : Infinity), stop = Math.sqrt(2 * d.brake * 0.8 * Math.max(0, free - KEEPS));
  q.hit = q.down = 0; q.burns = false; q.tank = 1; q.side = 0;
  let v = q.speed; if (gas > 0.05 && v < top) v = Math.min(top, v + d.push * gas * dt); else if (gas < -0.05) v = Math.max(0, v - d.brake * -gas * dt); else v = Math.max(0, v - d.coast * dt);
  if (v > top) v = Math.max(top, v - d.brake * dt);
  q.speed = free < LOOKS ? Math.min(v, stop) : v; s = (((s + q.speed * dt) % line.length) + line.length) % line.length;
  const yaw = Math.atan2(line.x(s + 7.5) - line.x(s), line.z(s + 7.5) - line.z(s)); q.turn = -round(yaw - m.heading) / dt; q.wheel = clamp(q.turn, -1, 1);
  m.x = line.x(s); m.z = line.z(s); m.heading = yaw; m.vx = Math.sin(yaw) * q.speed; m.vz = Math.cos(yaw) * q.speed; m.vy = 0; m.grounded = true; m.y = g.height(m.x, m.z) ?? m.y;
  return { s, urged };
}
