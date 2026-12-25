import { Color, Vector3 } from 'three';
import { motion } from '@/game/animation/motion';
import type { Fx } from '@/game/effects/Fx';
import { breathe, burst } from './airs';
import type { Sound } from './Bout';
import { ENTRIES } from './Entrance';
import { flourish, gestureLength, LATE } from './manners';
import type { Performer } from './Performer';

/** `way` in from the dark, `pose` in front of whoever is choosing, `chosen` by them, and in between nothing special. */
type Part = 'way' | 'pose' | 'chosen' | 'idle';
/** How near the camera goes to them in each part (0..1), and for how many seconds. */
const NEAR: Readonly<Record<Part, readonly [number, number]>> = { way: [0.2, 9], pose: [0.55, 1.5], chosen: [1, 1.35], idle: [0, 0] };
/** Seconds of the way in: whoever browses wants to see somebody soon. */
const WAY = 1.05;
const DEG = Math.PI / 180, WARM = new Color('#ffe2c0'), tint = new Color();

/**
 * Shows a candidate to whoever is choosing: they come out of the dark with their own gait, strike their pose, their effect goes off and the
 * camera goes up to them and back. Once chosen they show something else and put their guard up.
 */
export class Presentation {
  readonly who: Performer;
  /** where the camera is: 0 at its place, 1 right in front of them */
  near = 0;
  /** goes from 0 to 1 while they are looked at, for a camera that goes round them */
  round = 0;
  /** better seen from above, because a hand would hide the face otherwise */
  above = false;
  /** added by hand to the direction they stand in */
  turn = 0;
  part: Part = 'idle';
  /** where they stand, in metres from the middle of the picture */
  home: number;
  private since = 0;
  /** where they are to go as soon as they have finished what they show */
  private next: number | null = null;
  private heading: number;
  private side: -1 | 1;
  private fx: Fx;
  private sound: Sound;
  private calm: boolean;

  constructor(who: Performer, home: number, o: { fx: Fx; sound: Sound; calm: boolean }) {
    this.who = who; this.home = home; this.fx = o.fx; this.sound = o.sound; this.calm = o.calm; this.side = who.side ? 1 : -1;
    this.heading = -this.side * 38 * DEG;
    who.visible = false;
  }

  /** Has the picture for itself; somebody else should wait before they come in. */
  get busy(): boolean { return this.part === 'chosen'; }

  enter() {
    const { who, side } = this, m = motion(who.manner.gait), pace = (m?.dist ? m.dist / (m.n / m.fps) : 1.1) * who.manner.pace, d = Math.min(1.7, pace * WAY), a = 66 * DEG;
    who.visible = true;
    if (this.calm) { who.place(this.home, 0, this.heading); this.pose(); return; }
    who.place(this.home + side * Math.cos(a) * d, -Math.sin(a) * d, side * (Math.PI / 2 - a) * -1);
    this.go('way');
    who.walk({ path: [{ x: this.home, z: 0 }], heading: -side * (ENTRIES[who.id].open ?? 22) * DEG, then: () => this.pose() });
  }
  /** They have been picked. */
  choose() {
    const { who } = this;
    if (!who.visible) return;
    if (who.walking) who.place(this.home, 0, this.heading);
    // whoever points means the person in front of the screen, past the hand they can still see the face
    const id = flourish(who.id, who.cfg.intro); this.above = id === 'point';
    who.turn(this.above ? this.side * 9 * DEG : this.heading * 0.4);
    this.show(id, 'chosen', 1.35);
    this.sound('land', 0.5, this.side * 0.3); this.sound('cheer', 0.35);
    who.guard = true;
  }
  /** Not picked any more: the choice is open again. */
  release() { this.who.guard = false; }

  /** The place has moved: along with it, or on foot if it is the figures who make room. */
  move(home: number, walk: boolean) {
    if (Math.abs(home - (this.next ?? this.home)) < 1e-3) return;
    this.next = null;
    if (!this.who.visible) this.home = home;
    else if (this.part === 'way') { this.home = home; this.enter(); }
    else if (walk && !this.calm) this.next = home;
    else { this.home = this.who.x = home; this.who.z = 0; this.who.view.body.cut(); }
  }

  private pose() { this.show(this.who.cfg.intro, 'pose', 1.7); this.sound('whoosh', 0.6, this.side * 0.3); }
  private show(id: string, part: 'pose' | 'chosen', seconds: number) {
    const { who } = this, from = LATE[id] ?? 0;
    who.play(id, { from, seconds: Math.min(gestureLength(id, who.view.body.anim.stance) - from, seconds), then: () => { who.turn(this.heading); } });
    burst(ENTRIES[who.id].air, this.fx, who.x, who.z); this.go(part);
  }
  private go(part: Part) { this.part = part; this.since = 0; }

  /** `lens`: where whoever is choosing looks from. */
  update(dt: number, time: number, all: readonly Performer[], lens: Vector3) {
    const { who, fx } = this, [near, lasts] = NEAR[this.part];
    this.since += dt;
    if (this.part !== 'idle' && this.since > lasts) this.go('idle');
    if (this.part === 'idle' && this.next !== null) { who.walk({ path: [{ x: this.home = this.next, z: 0 }], heading: this.heading }); this.next = null; }
    this.near += (this.calm ? 0 : near - this.near) * (1 - Math.exp(-dt * (near > this.near ? 6.5 : 2.6)));
    this.round = near > 0.5 ? Math.min(1, this.round + dt * 0.5) : this.near < 0.02 ? 0 : this.round;
    if (this.part !== 'idle') { who.gaze = lens; who.face = { angry: Math.max(who.manner.face.angry, this.part === 'chosen' ? 0.45 : 0), smile: who.manner.face.smile }; }
    else who.face = null;
    if (who.visible) {
      const k = this.part === 'way' ? 0.8 : this.part === 'idle' ? 0 : 0.5;
      if (k) breathe(ENTRIES[who.id].air, fx, who.x, who.z, dt, this.calm ? k * 0.4 : k);
      tint.set(who.cfg.accent).lerp(WARM, 0.45); fx.lamp(tint, who.x - this.side * 0.8, 1.9, 1.5, 9 * this.near + (this.part === 'chosen' ? 26 * Math.exp(-this.since * 5) : 0));
    }
    // turned by hand on top of whatever they do on their own; whoever walks needs their own direction
    if (who.walking) this.turn *= Math.exp(-dt * 6);
    who.heading += this.turn; who.update(dt, time, all); who.heading -= this.turn;
  }
}
