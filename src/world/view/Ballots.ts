import type { Object3D } from 'three';
import { Kit, ramp, type Swarm } from './EggKit';

/** How many of each kind are in the air at once; seconds until somebody has raised their hand, until the paper is open, hangs there, flies over, falls and lies. */
const MANY = { fine: 8, plain: 5 }, WAITS = 0.45, OPENS = 0.3, HANGS = 0.9, FLIES = 0.7, LIES = 5;
const WIDE = 0.36, HIGH = 0.44;
interface Vote { /** seconds since it was cast; from `over` on nobody sees it */ t: number; x: number; y: number; z: number; vx: number; vz: number; turn: number; floor: number }
const over = (): Vote => ({ t: Infinity, x: 0, y: 0, z: 0, vx: 0, vz: 0, turn: 0, floor: 0 });

/** The circle of a ballot paper: with a cross of gold for the player, or crossed out in red. */
function paper(c: CanvasRenderingContext2D, w: number, h: number, yes: boolean) {
  const ink = yes ? '#ffd76a' : '#ff3b4e'; c.fillStyle = yes ? '#1d1a10' : '#1c070b'; c.fillRect(0, 0, w, h); c.strokeStyle = ink; c.lineWidth = w * 0.035; c.strokeRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1); c.lineCap = 'round';
  const x = w / 2, y = h * 0.43, r = w * 0.3; c.lineWidth = w * 0.05; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.fillStyle = ink; for (let i = 0; i < 2; i++) c.fillRect(w * 0.2, h * (0.83 + i * 0.055), w * (i ? 0.36 : 0.6), h * 0.022);
  c.beginPath(); if (yes) { c.lineWidth = w * 0.1; const k = r * 0.95; c.moveTo(x - k, y - k); c.lineTo(x + k, y + k); c.moveTo(x + k, y - k); c.lineTo(x - k, y + k); } else { c.lineWidth = w * 0.06; for (let i = 0; i < 8; i++) c.lineTo(x + (i % 2 ? 1 : -1) * r * 1.15, y - r * 0.85 + (i * r * 1.7) / 7); } c.stroke();
}

/** What a passer-by thinks of the player, to be seen: a ballot paper of light over their head. A vote flies to the player, one that is taken back falls into the street. */
export class Ballots {
  private readonly kit: Kit; private readonly sides: { swarm: Swarm; votes: Vote[] }[]; private readonly glow: ReturnType<Kit['halo']>; private shine = 0;
  constructor(world: Object3D, fine: boolean, private readonly me: () => { x: number; y: number; z: number }, private readonly lens: { position: { x: number; z: number } }) {
    const kit = (this.kit = new Kit(fine)), n = fine ? MANY.fine : MANY.plain; world.add(kit.group); this.glow = kit.halo('#ffcf5e', 1.5, 0, 0, 0);
    this.sides = [true, false].map((yes) => { const swarm = kit.swarm(n, WIDE, HIGH, (c, w, h) => paper(c, w, h, yes), yes ? 2.1 : 1.7); swarm.mesh.visible = false; return { swarm, votes: Array.from({ length: n }, over) }; });
  }
  cast({ x, y, z }: { x: number; y: number; z: number }, yes: boolean): void {
    const { votes } = this.sides[yes ? 0 : 1], v = votes.reduce((a, b) => (b.t > a.t ? b : a)), a = Math.random() * 7; Object.assign(v, { t: -WAITS, x, y: y + 2.3, z, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.5, turn: a, floor: y + 0.02 });
  }
  update(dt: number): void {
    const me = this.me(), { position: eye } = this.lens; this.kit.time.value += dt;
    for (const [side, { swarm, votes }] of this.sides.entries()) {
      let any = false;
      for (const [i, v] of votes.entries()) {
        if (v.t === Infinity) continue; any = true; v.t += dt; const face = Math.atan2(eye.x - v.x, eye.z - v.z), open = ramp(v.t, 0, OPENS), fly = v.t - OPENS - HANGS;
        if (v.t < 0) { swarm.set(i, 0, -99, 0, 0, 0, 0, 0); continue; }
        if (fly <= 0) { swarm.set(i, v.x, v.y + 0.1 * open + 0.02 * Math.sin(v.t * 5), v.z, 0, face + (1 - open) * 5, 0, open); continue; }
        if (!side) {
          // over to the player in a curve, faster and faster
          const k = Math.min(1, fly / FLIES) ** 2, x = v.x + (me.x - v.x) * k, y = v.y + 0.1 + (me.y + 1.2 - v.y - 0.1) * k + Math.sin(k * Math.PI) * 0.6, z = v.z + (me.z - v.z) * k; swarm.set(i, x, y, z, 0, face + k * 7, 0, 1 - 0.7 * k);
          if (k === 1) { v.t = Infinity; this.shine = 1; swarm.set(i, 0, -99, 0, 0, 0, 0, 0); } continue;
        }
        const lies = v.y <= v.floor; if (!lies) { v.y = Math.max(v.floor, v.y - dt * Math.min(1.1, fly * 1.6)); v.x += (v.vx + 0.6 * Math.sin(fly * 3.3 + v.turn)) * dt; v.z += (v.vz + 0.6 * Math.cos(fly * 2.9 + v.turn)) * dt; }
        if (fly > LIES) { v.t = Infinity; swarm.set(i, 0, -99, 0, 0, 0, 0, 0); continue; }
        const flat = ramp(fly, 0, 0.5); swarm.set(i, v.x, v.y, v.z, (-Math.PI / 2) * flat + (lies ? 0 : 0.6 * Math.sin(fly * 4.1 + v.turn) * flat), face * (1 - flat), lies ? v.turn : v.turn * flat + fly * 0.6, Math.min(1, (LIES - fly) / 0.5));
      }
      swarm.mesh.visible = any; if (any) swarm.done();
    }
    this.shine = Math.max(0, this.shine - dt * 2.2); this.glow.at.position.set(me.x, me.y + 1.2, me.z); this.glow.power(this.shine ** 2 * 0.9);
  }
  dispose(): void { this.kit.group.removeFromParent(); this.kit.dispose(); }
}
