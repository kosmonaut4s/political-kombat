import { DirectionalLight, Group, MathUtils, type Object3D, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { ACTOR_LAYER } from '@/game/rendering/PlanarReflection';
import type { QualityId } from '@/game/rendering/quality';
import { MEMORIAL } from '../../city/format';
import { WAR_MEMORIAL } from '../../city/places';
import { toMemorial } from './BuildingsShape';
import { DRIFT, FLIGHT, PUFFS, SHELL, type ShellKind, SHELLS, SLOT, smoke, stars, STARS, uBurst, uBurstColor } from './FireworksLook';
import { Rng } from '@/utils/random';
import { type Frame, type Layer, type Shared, uStill } from './shared';

type Hue = readonly [number, number, number];
const GOLD: Hue = [1, 0.5, 0.12], ROSE: Hue = [1, 0.06, 0.4], CYAN: Hue = [0.05, 0.7, 1], VIOLET: Hue = [0.48, 0.12, 1], GREEN: Hue = [0.12, 1, 0.4], RED: Hue = [1, 0.09, 0.06], SILVER: Hue = [0.8, 0.9, 1];

/** Metres that a burst keeps from the memorial for the murdered Jews of Europe, and that even its stars keep from the Soviet one. */
export const FAR = 250, APART = 70;
export const allowed = (x: number, z: number, size: number) => toMemorial(x, z) >= FAR && Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) >= APART + size;

/** Where shells burst behind the Gate, from its left to its right for somebody on Pariser Platz: in an arc around both memorials. */
export const PLACES = [[-470, 470], [-455, 405], [-404, 338], [-366, 298], [-336, 262], [-312, 222], [-302, 178]] as const;
/** Seconds after the beginning, place, kind, height, size and both colours. */
type Cue = readonly [number, number, ShellKind, number, number, Hue, Hue];
export const SHOW: readonly Cue[] = [
  [0, 3, 'willow', 160, 46, GOLD, GOLD],
  [2.6, 1, 'peony', 196, 70, ROSE, CYAN], [3.3, 4, 'peony', 142, 58, CYAN, GOLD],
  [5.2, 2, 'palm', 166, 40, GOLD, GREEN], [6.2, 0, 'ring', 206, 78, VIOLET, SILVER], [6.9, 5, 'ring', 146, 58, ROSE, GOLD],
  [8.8, 1, 'crown', 188, 72, RED, SILVER], [10.2, 3, 'peony', 158, 46, GREEN, ROSE], [10.9, 4, 'palm', 136, 60, GOLD, CYAN],
  [12.6, 0, 'peony', 208, 80, VIOLET, GOLD], [13.2, 6, 'crown', 140, 58, CYAN, GOLD], [14.3, 1, 'peony', 200, 72, SILVER, ROSE], [14.9, 3, 'ring', 156, 44, CYAN, ROSE],
  // the end: fast, and then a curtain of gold behind the Gate
  [16.6, 4, 'crown', 146, 62, ROSE, SILVER], [17.1, 1, 'peony', 194, 74, CYAN, VIOLET], [17.6, 3, 'peony', 164, 46, RED, GOLD],
  [18.6, 1, 'willow', 192, 76, GOLD, GOLD], [19, 4, 'willow', 146, 60, GOLD, GOLD], [19.4, 2, 'willow', 172, 40, GOLD, GOLD], [19.8, 3, 'willow', 164, 46, GOLD, SILVER], [20.2, 0, 'willow', 204, 80, GOLD, GOLD],
];
/** For somebody who has won: seconds, to the left or right of the picture (-1 to 1), kind, height, size and both colours. */
export const WON: readonly Cue[] = [
  [0, 0.1, 'peony', 66, 25, ROSE, CYAN], [0.8, -0.55, 'palm', 62, 26, GOLD, GREEN], [1.7, 0.6, 'ring', 70, 24, CYAN, GOLD],
  [2.6, -0.15, 'crown', 74, 26, RED, SILVER], [3.5, 0.4, 'peony', 68, 26, VIOLET, GOLD], [4.2, -0.45, 'willow', 78, 27, GOLD, GOLD], [4.7, 0.25, 'willow', 80, 28, GOLD, GOLD],
];
/** Seconds until the first show, and between the beginnings of two of them: a whole number of them fits into the time of the city, see HOUR in WorldSession.ts. */
const FIRST = 20, EVERY = 128;
/** From this much calm on (see uCalm) there is nothing in the sky. */
const QUIET = 0.2;
const SMOKE: Readonly<Record<QualityId, number>> = { LOW: 0, MEDIUM: 14, HIGH: 30, ULTRA: PUFFS };
/** Puffs of smoke for each burst; what a shell that is not there has as its age; how strong the light of a burst right overhead is. */
const PER = 3, GONE = 999, LIGHT = 2.2, /** seconds in which a burst gets bright: at one blow, all walls around it would flash */ FLARE = 0.16;

/** Fireworks over the city: a show behind the Gate every two minutes, and a few shells for whoever has won something. */
export class Fireworks implements Layer {
  /** A shell has burst, so many metres away; `size` is the radius of the burst in metres, 24 to 80; the second burst of a crown comes with a quarter of it. For the sound. */
  onBurst: ((metres: number, size: number) => void) | null = null;
  private readonly d = new Disposer();
  private readonly root = new Group();
  private readonly stars; private readonly smoke;
  private readonly calm;
  /** what a burst throws onto the walls and streets; always there, because every shader of the city counts the lights */
  private readonly light = new DirectionalLight(0, 0);
  private readonly ahead = new Vector3(); private readonly eye = new Vector3();
  private readonly off: Object3D[];
  private readonly lives = new Float32Array(SHELLS);
  private clock = 0; private from = FIRST; private cue = 0; private before = 0;
  private rng = new Rng(1);
  private wonX = 0; private wonZ = 0; private wonAt = 0; private wonCue = WON.length;
  private puff = 0; private most = 0; private last = -GONE;

  constructor(s: Shared) {
    const { d, root, light } = this;
    this.stars = stars(d, s); this.smoke = smoke(d, s); this.calm = s.uniforms.uCalm; this.off = [this.smoke.mesh];
    for (let i = 0; i < SHELLS; i++) this.stars.shells[i * SLOT + 3] = GONE;
    light.layers.enable(ACTOR_LAYER); root.add(this.stars.mesh, this.smoke.mesh, light, light.target); root.userData.layer = true; s.world.add(root);
    this.stars.mesh.visible = this.smoke.mesh.visible = false; this.quality(s);
  }

  quality({ q }: Shared) {
    const { stars, smoke } = this;
    stars.count.value = STARS[q.id]; stars.glare.value = q.id === 'LOW' ? 0.8 : 2.3; smoke.mesh.geometry.instanceCount = this.most = SMOKE[q.id]; this.light.visible = q.id !== 'LOW';
  }

  /** For somebody who has won something here. */
  celebrate(x: number, z: number) { this.wonX = x; this.wonZ = z; this.wonAt = this.clock; this.wonCue = 0; }

  update({ time, dt, x, y, z, floor, lens }: Frame) {
    const { stars: { shells, mesh, count }, lives } = this, quiet = this.calm.value > QUIET;
    this.clock += dt; this.eye.copy(lens.position);
    // whoever comes to the others in the middle of a show does not see again what has already been
    if (Math.abs(time - this.before - dt) > 1) { this.from = FIRST + Math.max(0, Math.floor((time - FIRST) / EVERY)) * EVERY; this.cue = SHOW.findIndex(([at]) => this.from + at > time); if (this.cue < 0) { this.cue = 0; this.from += EVERY; } }
    this.before = time;
    while (time >= this.from + SHOW[this.cue][0]) {
      const [, at, kind, high, size, a, b] = SHOW[this.cue];
      // whoever wants it calm sees a slow golden one now and then
      this.rng = new Rng(this.from * 32 + this.cue);
      if (!quiet && !(uStill.value && this.cue % 5)) this.launch(PLACES[at][0], PLACES[at][1], 3, high, 1.5 + high / 230, kind, size, a, b);
      if (++this.cue === SHOW.length) { this.cue = 0; this.from += EVERY; }
    }
    for (; this.wonCue < WON.length && this.clock >= this.wonAt + WON[this.wonCue][0]; this.wonCue++) if (!quiet && !(uStill.value && this.wonCue % 3)) this.over(WON[this.wonCue], lens, floor);

    let top = 0; const { value: [near, far] } = uBurst; near.w = far.w = 0;
    for (let i = 0, o = 0; i < SHELLS; i++, o += SLOT) {
      if (shells[o + 3] >= lives[i]) continue;
      const before = shells[o + 3], since = quiet ? GONE : before + dt * (uStill.value ? 0.6 : 1); shells[o + 3] = since;
      if (since >= lives[i]) { shells[o + 3] = GONE; continue; }
      top = i + 1;
      if (since < 0) continue;
      const size = shells[o + 15], away = Math.hypot(shells[o] - x, shells[o + 1] - y, shells[o + 2] - z), crown = shells[o + 11] === SHELL.crown;
      if (before < 0) { this.onBurst?.(away, size); this.leave(o, size); }
      if (crown && before < 1.4 && since >= 1.4) this.onBurst?.(away, size * 0.27);
      if (uStill.value) continue;
      const power = (size / 50) * Math.min(1, since / FLARE) * (Math.exp(-since * 2.6) + (crown && since > 1.4 ? 0.35 * Math.exp(-(since - 1.4) * 4) : 0)), k = power > near.w ? 0 : power > far.w ? 1 : 2;
      if (k === 0) { far.copy(near); uBurstColor.value[1].copy(uBurstColor.value[0]); }
      if (k < 2) { uBurst.value[k].set(shells[o], shells[o + 1], shells[o + 2], power); uBurstColor.value[k].setRGB(0.75 * shells[o + 8] + 0.25, 0.75 * shells[o + 9] + 0.2, 0.75 * shells[o + 10] + 0.15); }
    }
    mesh.visible = top > 0; mesh.geometry.instanceCount = top * count.value;
    // both by their share, so that nothing jumps when one of them outshines the other
    const a = near.w * near.w, b = far.w * far.w, k = b / (a + b || 1); this.light.color.copy(uBurstColor.value[0]).lerp(uBurstColor.value[1], k);
    this.shine(near.x + (far.x - near.x) * k - x, near.y + (far.y - near.y) * k - y, near.z + (far.z - near.z) * k - z, near.w);
    if (quiet) this.last = -GONE;
    this.smoke.now.value = this.clock; this.smoke.mesh.visible = this.most > 0 && this.clock - this.last < DRIFT;
  }

  /** The brightest burst is a lamp for everything that stands here. */
  private shine(x: number, y: number, z: number, power: number) {
    const { light } = this, d = Math.hypot(x, y, z) || 1;
    light.intensity = LIGHT * power * Math.min(1, Math.sqrt(140 / d));
    if (power > 0) light.position.set(x / d, y / d, z / d);
  }

  private leave(o: number, size: number) {
    const { smoke: { puffs }, stars: { shells } } = this;
    this.last = this.clock;
    for (let n = 0; n < PER && this.most; n++) {
      const k = this.puff * 4, turn = Math.random() * 6.28, r = size * (0.15 + 0.4 * Math.random()); this.puff = (this.puff + 1) % this.most;
      puffs[k] = shells[o] + Math.cos(turn) * r; puffs[k + 1] = shells[o + 1] + (Math.random() - 0.55) * size * 0.6; puffs[k + 2] = shells[o + 2] + Math.sin(turn) * r; puffs[k + 3] = this.clock;
    }
  }

  /** Above the place of the win, where the camera sees it, and never where nothing may burst: then it is further away and larger, or to the side as far as it has to be. */
  private over([, side, kind, high, size, a, b]: Cue, lens: Frame['lens'], floor: number) {
    lens.getWorldDirection(this.ahead);
    const half = (lens.fov * MathUtils.DEG2RAD) / 2, up = MathUtils.clamp(Math.asin(this.ahead.y) + half * 0.55, 0.54, 1.05), far = high / Math.tan(up), yaw = Math.atan2(this.ahead.x, this.ahead.z) - side * 0.6 * Math.atan(Math.tan(half) * lens.aspect);
    for (let n = 0; n < 24; n++) for (let k = 1; k < 2.2; k += 0.4) {
      const turn = yaw + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.13, x = this.wonX + Math.sin(turn) * far * k, z = this.wonZ + Math.cos(turn) * far * k;
      if (allowed(x, z, size * k)) { this.launch(x, z, floor + 4, floor + high * k, 0.85, kind, size * k, a, b); return; }
    }
  }

  private launch(x: number, z: number, low: number, high: number, rise: number, kind: ShellKind, size: number, a: Hue, b: Hue) {
    const { shells } = this.stars, { lives, rng } = this;
    let i = 0; while (i < SHELLS && shells[i * SLOT + 3] < lives[i]) i++;
    if (i === SHELLS) return;
    if (uStill.value) { kind = 'willow'; a = b = GOLD; }
    const o = i * SLOT, [brake, sink, trail, life] = FLIGHT[kind], lean = high * 0.09;
    shells[o] = x; shells[o + 1] = high; shells[o + 2] = z; shells[o + 3] = -rise;
    // it comes from further away from the memorial than where it bursts
    shells[o + 4] = rng.next() * lean * Math.sign(x - (MEMORIAL.x0 + MEMORIAL.x1) / 2); shells[o + 5] = low - high; shells[o + 6] = rng.next() * lean * Math.sign(z - (MEMORIAL.z0 + MEMORIAL.z1) / 2); shells[o + 7] = rise;
    shells.set(a, o + 8); shells[o + 11] = SHELL[kind]; shells.set(b, o + 12); shells[o + 15] = size;
    shells[o + 16] = brake; shells[o + 17] = sink; shells[o + 18] = trail; shells[o + 19] = life; shells[o + 20] = rng.next() * 40;
    // a ring leans to one side, but whoever watches never sees it as a line
    this.ahead.set(this.eye.x - x, this.eye.y - high, this.eye.z - z).normalize(); this.ahead.x += (rng.next() - 0.5) * 1.1; this.ahead.y += 0.2 + rng.next() * 0.5; this.ahead.z += (rng.next() - 0.5) * 1.1; this.ahead.normalize().toArray(shells, o + 21);
    lives[i] = life;
  }

  /** The mirror on the streets does without the smoke. */
  hidden() { return this.off; }
  dispose() { this.root.removeFromParent(); this.light.dispose(); this.d.dispose(); for (const v of uBurst.value) v.w = 0; }
}
