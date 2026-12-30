import { Group, type Object3D } from 'three';
import { audio } from '@/game/audio/AudioManager';
import type { Ground } from '../core/Ground';
import { type Egg, eggAt } from '../guide/eggs';
import type { Extra } from '../WorldSession';
import { Kit } from './EggKit';
import { type Act, SHAPES } from './EggShapes';

/** Metres up to which one is drawn, and up to which it stays; up to which it is heard, and seconds between two of its sounds. */
const SEEN = 75, KEPT = 90, HEARD = 20, GAP = 4.6;

/** The odd things of the city. They are so far apart that only the nearest one is ever there; it is made when somebody comes and put away when they go. */
export class Eggs implements Extra {
  private readonly root = new Group();
  private here: { egg: Egg; kit: Kit; run(a: Act): void; t: number; n: number; told: boolean; cue: number; hint: number } | null = null;
  private time = 0;
  /** what was to happen has happened */
  onDone: ((egg: Egg) => void) | null = null;
  /** `yaw`: where the player looks; `fine`: there is power for round things */
  constructor(world: Object3D, private readonly ground: Ground, private readonly yaw: () => number, private readonly fine: () => boolean) { this.root.userData.layer = true; world.add(this.root); }
  /** What somebody can use here: not while it is at it. */
  nearest(x: number, z: number): Egg | null { const { here } = this; return here && here.t < 0 && eggAt(x, z) === here.egg ? here.egg : null; }
  start() { const { here } = this; if (here && here.t < 0) { here.t = 0; here.n++; here.told = false; here.cue = 0; } }
  update(dt: number, x: number, z: number) {
    this.time += dt; let h = this.here;
    if (h && Math.hypot(h.egg.x - x, h.egg.z - z) > KEPT) { h.kit.dispose(); h = this.here = null; }
    if (!h) {
      const egg = eggAt(x, z, SEEN), y = egg && this.ground.height(egg.x, egg.z); if (!egg || y === null) return;
      const kit = new Kit(this.fine()); kit.group.position.set(egg.x, y, egg.z); kit.group.rotation.y = egg.turn; this.root.add(kit.group);
      h = this.here = { egg, kit, run: SHAPES[egg.id](kit), t: -1, n: 0, told: false, cue: 0, hint: 1 };
    }
    const { egg, kit } = h, dx = x - egg.x, dz = z - egg.z, d = Math.hypot(dx, dz), s = Math.sin(egg.turn), c = Math.cos(egg.turn), yaw = this.yaw(), near = Math.max(0, 1 - d / HEARD) ** 2;
    kit.time.value = this.time;
    if (h.t >= 0) {
      h.t += dt; for (; h.cue < egg.cues.length; h.cue++) { const cue = [...egg.cues].sort((a, b) => a[0] - b[0])[h.cue]; if (cue[0] > h.t) break; audio.play(cue[1], { rate: cue[2], gain: cue[3] * Math.max(0.1, near) }); }
      if (!h.told && h.t >= egg.at) { h.told = true; this.onDone?.(egg); }
      if (h.t > egg.long) { h.t = -1; h.hint = GAP; }
    } else if ((h.hint -= dt) < 0) { h.hint = GAP; if (near > 0) audio.play(egg.hint[0], { rate: egg.hint[1], gain: egg.hint[2] * near }); }
    h.run({ t: h.t, time: this.time, x: dx * c - dz * s, z: dx * s + dz * c, seen: d < 0.5 || (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d > 0.72, n: h.n });
  }
  dispose() { this.here?.kit.dispose(); this.here = null; this.root.removeFromParent(); }
}
