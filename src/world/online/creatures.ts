/** What lives in the streets as the other players see it: one row for every pigeon, robot and fox, as the graphics chip gets it. */
export const PIGEON = 0, ROBOT = 1, FOX = 2, /** a robot that is a taxi: `a` is how much of the car is there, `b` how far its parts have come */ CAB = 3;
export interface Row { kind: number; /** tells them apart, robots from all others and the rest from those of the same player */ id: number; /** how often a robot has changed hands, 0 to 127 */ turn: number; /** a robot has no time */ busy: boolean; x: number; y: number; z: number; yaw: number; /** a pigeon is in the air */ up: boolean; a: number; b: number; c: number }
/** Bytes for each, how many fit into a message, metres from the player that can be said, and how finely the three numbers of a creature are kept. */
const EACH = 14, MOST = 48, REACH = 127, FINE = 60, TURN = Math.PI * 2;

export function packRows(rows: readonly Row[], x: number, z: number): string[] {
  const near = rows.filter((r) => Math.abs(r.x - x) < REACH && Math.abs(r.z - z) < REACH), out: string[] = [];
  for (let from = 0; from < near.length; from += MOST) {
    const part = near.slice(from, from + MOST), v = new DataView(new ArrayBuffer(part.length * EACH));
    part.forEach((r, i) => {
      const o = i * EACH, small = (at: number, n: number) => v.setInt8(o + at, Math.max(-127, Math.min(127, Math.round(n * FINE))));
      v.setUint8(o, (r.kind & 3) | (r.up ? 4 : 0) | (r.busy ? 8 : 0) | (r.kind & 4 ? 16 : 0)); v.setUint8(o + 1, r.turn); v.setUint16(o + 2, r.id); v.setInt16(o + 4, Math.round((r.x - x) * 256)); v.setInt16(o + 6, Math.round((r.z - z) * 256)); v.setInt16(o + 8, Math.round(r.y * 64));
      v.setUint8(o + 10, Math.round((r.yaw / TURN) * 256) & 255); small(11, r.a); small(12, r.b); small(13, r.c);
    });
    out.push(btoa(String.fromCharCode(...new Uint8Array(v.buffer))));
  }
  return out;
}
/** Nothing that comes from the network is believed. */
export function unpackRows(text: string, x: number, z: number): Row[] {
  let raw: string; try { raw = atob(text); } catch { return []; }
  const v = new DataView(Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer), out: Row[] = [];
  for (let o = 0; o + EACH <= v.byteLength && out.length < MOST; o += EACH) {
    const k = v.getUint8(o);
    out.push({ kind: (k & 3) | (k & 16 ? 4 : 0), up: !!(k & 4), busy: !!(k & 8), turn: v.getUint8(o + 1) & 127, id: v.getUint16(o + 2), x: x + v.getInt16(o + 4) / 256, z: z + v.getInt16(o + 6) / 256, y: v.getInt16(o + 8) / 64, yaw: (v.getUint8(o + 10) / 256) * TURN, a: v.getInt8(o + 11) / FINE, b: v.getInt8(o + 12) / FINE, c: v.getInt8(o + 13) / FINE });
  }
  return out;
}

/** Seconds after which nobody has said anything of it any more, and in which it gets to where it was last heard: at least and at most. */
const LOST = 1.5, SOON = 0.1, LATE = 0.5;
/** A creature of another player on its way from where it is seen to where it was heard. */
export interface Ghost extends Row { from: number; to: Row; heard: number; left: number; /** metres it has gone, for wheels and legs, and beats of the wings */ gone: number; phase?: number }
export class Ghosts {
  readonly all = new Map<string, Ghost>();
  private clock = 0;
  hear(from: number, rows: readonly Row[]) {
    for (const r of rows) {
      const key = r.kind === ROBOT ? `r${r.id}` : `${from}/${r.kind}/${r.id}`, g = this.all.get(key);
      if (!g || Math.hypot(g.x - r.x, g.z - r.z) > 8) this.all.set(key, { ...r, from, to: r, heard: this.clock, left: 0, gone: r.id % 7 });
      else { g.left = Math.max(SOON, Math.min(LATE, this.clock - g.heard)); Object.assign(g, { from, to: r, heard: this.clock, turn: r.turn, busy: r.busy, up: r.up }); }
    }
  }
  update(dt: number) {
    this.clock += dt;
    for (const [key, g] of this.all) {
      if (this.clock - g.heard > LOST) { this.all.delete(key); continue; }
      if (g.left <= 0) continue;
      const { to } = g, k = Math.min(1, dt / g.left), x = g.x, z = g.z; g.left -= dt;
      for (const n of ['x', 'y', 'z', 'a', 'b', 'c'] as const) g[n] += (to[n] - g[n]) * k;
      g.yaw += Math.atan2(Math.sin(to.yaw - g.yaw), Math.cos(to.yaw - g.yaw)) * k; g.gone += Math.hypot(g.x - x, g.z - z);
    }
  }
}
