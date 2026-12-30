import { Group, type Object3D } from 'three';
import { audio } from '@/game/audio/AudioManager';
import type { Ground } from '../core/Ground';
import { type Egg, eggAt, EGGS } from '../guide/eggs';
import type { Extra } from '../WorldSession';
import { Kit } from './EggKit';
import { type Act, SHAPES } from './EggShapes';

/** Metres up to which one is drawn, and up to which it stays; up to which it is heard, and seconds between two of its sounds. */
const SEEN = 75, KEPT = 90, HEARD = 20, GAP = 4.6;

/** Milliseconds before its end from which another show may take its place, and by which it may be off without anybody noticing. */
const ENDS = 500, OFF = 300;
/** Seconds after which a sound is not made up for: somebody has only just come, or the picture has stood still. */
const LATE = 0.5;
/** One of them at it: since when (`performance.now()`), how often it has been, whether the player has set it off, whether that has been said, and how many sounds are over. */
interface Show { began: number; n: number; readonly mine: boolean; told: boolean; cue: number }

/** The odd things of the city. They are so far apart that only the nearest one is ever there; it is made when somebody comes and put away when they go. What they do runs by the clock, so that everybody in the city sees the same moment of it. */
export class Eggs implements Extra {
  private readonly root = new Group();
  private here: { egg: Egg; kit: Kit; run(a: Act): void; t: number; hint: number } | null = null;
  private readonly shows = new Map<string, Show>();
  /** how often each has been at it, as far as is known here */
  private readonly used = new Map<string, number>();
  /** what the player has set off has happened */
  onDone: ((egg: Egg) => void) | null = null;
  /** the player has set one off */
  onStart: ((id: string) => void) | null = null;
  /** `yaw`: where the player looks; `fine`: there is power for round things; `clock`: seconds, the same for everybody; `others`: where everybody else is */
  constructor(world: Object3D, private readonly ground: Ground, private readonly yaw: () => number, private readonly fine: () => boolean, private readonly clock: () => number, private readonly others: () => readonly { x: number; z: number }[]) { this.root.userData.layer = true; world.add(this.root); }
  /** What somebody can use here: not while it is at it. */
  nearest(x: number, z: number): Egg | null { const { here } = this; return here && here.t < 0 && eggAt(x, z) === here.egg ? here.egg : null; }
  start() {
    const id = this.here?.egg.id; if (!id || this.shows.has(id)) return;
    const n = (this.used.get(id) ?? 0) + 1; this.used.set(id, n); this.shows.set(id, { began: performance.now(), n, mine: true, told: false, cue: 0 }); this.onStart?.(id);
  }
  /** The server says that one has begun so many milliseconds ago: the own one, or that of somebody else. */
  hear(id: string, ago: number, n: number) {
    const egg = EGGS.find((e) => e.id === id), now = performance.now(), began = now - ago, old = this.shows.get(id); if (!egg) return;
    this.used.set(id, n);
    // it cannot begin anew before this: so it is the one that is known already
    if (old && now - old.began < egg.long * 1000 - ENDS) { old.n = n; if (Math.abs(old.began - began) > OFF) old.began = began; return; }
    this.shows.set(id, { began, n, mine: false, told: false, cue: 0 });
  }
  update(dt: number, x: number, z: number) {
    let h = this.here;
    if (h && Math.hypot(h.egg.x - x, h.egg.z - z) > KEPT) { h.kit.dispose(); h = this.here = null; }
    if (!h) {
      const egg = eggAt(x, z, SEEN), y = egg && this.ground.height(egg.x, egg.z); if (!egg || y === null) return;
      const kit = new Kit(this.fine()); kit.group.position.set(egg.x, y, egg.z); kit.group.rotation.y = egg.turn; this.root.add(kit.group);
      h = this.here = { egg, kit, run: SHAPES[egg.id](kit), t: -1, hint: 1 };
    }
    const { egg, kit } = h, dx = x - egg.x, dz = z - egg.z, d = Math.hypot(dx, dz), s = Math.sin(egg.turn), c = Math.cos(egg.turn), yaw = this.yaw(), near = Math.max(0, 1 - d / HEARD) ** 2, time = this.clock(), show = this.shows.get(egg.id);
    kit.time.value = time;
    if (show) {
      h.t = (performance.now() - show.began) / 1000; const loud = show.mine ? Math.max(0.1, near) : near;
      for (; show.cue < egg.cues.length; show.cue++) { const cue = [...egg.cues].sort((a, b) => a[0] - b[0])[show.cue]; if (cue[0] > h.t) break; if (loud > 0 && h.t - cue[0] < LATE) audio.play(cue[1], { rate: cue[2], gain: cue[3] * loud }); }
      // only whoever has set it off has found it
      if (show.mine && !show.told && h.t >= egg.at) { show.told = true; this.onDone?.(egg); }
      if (h.t > egg.long) { this.shows.delete(egg.id); h.t = -1; h.hint = GAP; }
    } else if ((h.hint -= dt) < 0) { h.hint = GAP; if (near > 0) audio.play(egg.hint[0], { rate: egg.hint[1], gain: egg.hint[2] * near }); }
    // what turns to somebody turns to whoever stands nearest, so that it does the same for everybody
    const { x: px, z: pz } = this.others().reduce((a, o) => (Math.hypot(o.x - egg.x, o.z - egg.z) < Math.hypot(a.x - egg.x, a.z - egg.z) ? o : a), { x, z }), ox = px - egg.x, oz = pz - egg.z;
    h.run({ t: h.t, time, x: ox * c - oz * s, z: ox * s + oz * c, seen: d < 0.5 || (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d > 0.72, n: show?.n ?? this.used.get(egg.id) ?? 0 });
  }
  dispose() { this.here?.kit.dispose(); this.here = null; this.root.removeFromParent(); }
}
