import { Color, Vector3 } from 'three';
import { motion } from '@/game/animation/motion';
import type { ArenaId } from '@/game/arenas/types';
import type { Shot } from '@/game/camera/FightCamera';
import { INTRO } from '@/game/combat/constants';
import type { Fx } from '@/game/effects/Fx';
import type { FighterView } from '@/game/rendering/FighterView';
import { type Air, breathe, burst } from './airs';
import type { Sound } from './Bout';
import { gestureLength, LATE } from './manners';
import { Performer } from './Performer';
import { ease } from './Timeline';

type P3 = readonly [number, number, number];
/** How the camera meets somebody: from the shoes up, from the front, round them, or down from above. */
type Meeting = 'rise' | 'front' | 'orbit' | 'crane';
interface Entry {
  meeting: Meeting;
  /** degrees between the line of the fight and the way they come: 0 along it from outside, 90 from the very back */
  from: number;
  air: Air;
  /** degrees their body is turned from the camera towards the opponent in their portrait; more for those who point at somebody */
  open?: number;
}

/** Everybody comes in differently. Gait, pose and face belong to the figure anyway, see MANNERS and the roster. */
export const ENTRIES: Readonly<Record<string, Entry>> = {
  merkel: { meeting: 'front', from: 55, air: 'raute' },
  scholz: { meeting: 'orbit', from: 42, air: 'fog' },
  merz: { meeting: 'rise', from: 62, air: 'sparks', open: 62 },
  habeck: { meeting: 'front', from: 50, air: 'leaves' },
  soeder: { meeting: 'rise', from: 66, air: 'bubbles' },
  weidel: { meeting: 'orbit', from: 48, air: 'frost' },
  baerbock: { meeting: 'crane', from: 50, air: 'stars' },
  lindner: { meeting: 'front', from: 38, air: 'coins' },
  pistorius: { meeting: 'rise', from: 60, air: 'dust' },
  wagenknecht: { meeting: 'orbit', from: 46, air: 'embers' },
  gysi: { meeting: 'crane', from: 48, air: 'flashes' },
  lauterbach: { meeting: 'front', from: 52, air: 'papers' },
  zelensky: { meeting: 'rise', from: 58, air: 'glow' },
  putin: { meeting: 'orbit', from: 70, air: 'smoke' },
  trump: { meeting: 'rise', from: 64, air: 'show' },
};

/** The first look at the place: it begins with one thing there and ends with all of it. Where the camera is and what it looks at, before and after. */
const FLIGHTS: Readonly<Record<ArenaId, { from: P3; at: P3; to: P3; end: P3 }>> = {
  // a fire bowl in front of the flags
  regierungsviertel: { from: [-3.5, 1, -1.5], at: [-4.9, 1.7, -6], to: [-0.9, 1.05, 6.2], end: [0, 2.1, -12] },
  // light that falls through the dome onto the eagle
  bundestag: { from: [-1.6, 0.7, -1.4], at: [0.2, 6.2, -14], to: [-0.8, 1.15, 5.8], end: [0, 1.7, -8] },
  // along the red carpet
  kanzleramt: { from: [0.2, 0.42, -6], at: [0, 2.9, -20], to: [-0.9, 1.1, 6], end: [0, 1.9, -10] },
  // over the heads of the crowd
  brandenburg: { from: [-2.2, 2.25, -4], at: [0.8, 6, -26], to: [-0.9, 1.05, 6.2], end: [0, 2.2, -12] },
  // the lamp that says that everything counts from now on
  tvstudio: { from: [-4.1, 2.3, -2.4], at: [-5.6, 3.7, -8], to: [-0.8, 1.15, 5.8], end: [0, 1.7, -7] },
  // the lens of a camera
  presse: { from: [-3.6, 1.55, -1.7], at: [-4.8, 1.75, -5.6], to: [-0.8, 1.15, 5.8], end: [0, 1.6, -7] },
};

/** Seconds of the way in; whoever walks slowly begins closer. */
const WAY = 1.15;
const at = new Vector3(), tint = new Color();
const mix = (a: number, b: number, u: number) => a + (b - a) * u, part = (a: number, b: number, v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));

/**
 * What happens before the first round: the place, each fighter on their way in, the look they give each other. The bodies are those of the
 * fight that follows, and they end exactly where it begins, in their stance, so nothing jumps when it takes over. It runs in the frames of the
 * simulation, which also decides when it is over; whoever does not want to see it presses a button.
 */
export class Entrance {
  readonly pair: readonly [Performer, Performer];
  readonly shot: Shot = { position: new Vector3(), target: new Vector3(), fov: 33 };
  /** the picture belongs to another shot than the last one */
  cut = false;
  /** depth of field: strength, and metres to what is sharp */
  blur = 0;
  focus = 5;
  /** who has the stage */
  star: 0 | 1 = 0;
  private frame = -1;
  /** Both stand where the fight begins, ready. */
  get over(): boolean { return this.frame > INTRO.end - 3; }
  private scene = '';
  private fx: Fx;
  private sound: Sound;
  private calm: boolean;
  private arena: ArenaId;
  private done = new Set<string>();
  private posed = [0, 0];

  constructor(views: readonly [FighterView, FighterView], places: readonly [number, number], o: { arena: ArenaId; fx: Fx; sound: Sound; calm: boolean }) {
    this.pair = [new Performer(views[0], 0, places[0]), new Performer(views[1], 1, places[1])];
    this.arena = o.arena; this.fx = o.fx; this.sound = o.sound; this.calm = o.calm;
    for (const i of [0, 1] as const) {
      const p = this.pair[i], side = i ? 1 : -1, m = motion(p.manner.gait), pace = (m?.dist ? m.dist / (m.n / m.fps) : 1.1) * p.manner.pace, d = Math.min(3, pace * WAY), a = (ENTRIES[p.id].from * Math.PI) / 180;
      this.from[i] = { x: places[i] + side * Math.cos(a) * d, z: -Math.sin(a) * d }; this.to[i] = places[i];
      p.place(this.from[i].x, this.from[i].z, side * (Math.PI / 2 - a) * -1); p.visible = false; p.face = { angry: p.manner.face.angry, smile: p.manner.face.smile };
    }
  }
  private from = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  private to = [0, 0];

  /** Does something once, as soon as its frame has come. */
  private once(key: string, frame: number, run: () => void) { if (this.frame >= frame && !this.done.has(key)) { this.done.add(key); run(); } }

  /** `frame` counts from the beginning of the phase and may lie between two; `beats` is what the simulation counts for the stance of each. */
  update(frame: number, time: number, beats: readonly [number, number]) {
    if (this.frame < 0 && frame > INTRO.second) this.stand();
    const dt = Math.max(0, Math.min(0.1, (frame - Math.max(0, this.frame)) / 60));
    this.frame = frame;
    const [a, b] = this.pair, scene = frame < INTRO.first ? 'place' : frame < INTRO.second ? 'first' : frame < INTRO.stare ? 'second' : frame < INTRO.answer ? 'stare' : 'answer';
    this.cut = scene !== this.scene; this.scene = scene;
    this.star = scene === 'second' || scene === 'answer' ? 1 : 0;
    this.once('gong', 2, () => this.sound('gong', 0.5));
    this.enter(0, INTRO.first); this.enter(1, INTRO.second);

    // each of them has something to say to the other, and neither of them needs words for it
    this.once('stare', INTRO.stare - 12, () => { this.gesture(0, a.manner.taunt); });
    this.once('ooh', INTRO.stare + 30, () => this.sound('ooh', 0.5));
    this.once('answer', INTRO.answer - 14, () => { this.gesture(1, b.manner.taunt); });
    this.once('cheer', INTRO.answer + 26, () => this.sound('cheer', 0.55));
    if (frame > INTRO.stare + 34) a.face = { angry: 0.75 };
    if (frame > INTRO.answer + 30) b.face = { angry: 0.75 };
    // the last breath belongs to the fight: both face each other and put their guard up
    this.once('ready0', INTRO.answer + 16, () => { a.stop().turn(Math.PI / 2); a.guard = true; });
    this.once('ready1', INTRO.end - 34, () => { b.stop().turn(-Math.PI / 2); b.guard = true; });

    for (const [i, p] of this.pair.entries()) { p.beat = p.guard ? beats[i] : null; p.update(dt, time, this.pair); }
    const s = this.pair[this.star], k = scene === 'place' ? 0 : 1;
    if (k) { tint.set(s.cfg.accent).lerp(WARM, 0.55); this.fx.lamp(tint, s.x + (this.star ? -0.7 : 0.7), 2.1, s.z + 1.5, 7); }
    this.film(frame, scene);
  }

  /** Nobody needs to come in any more: both stand where their way would have ended. */
  private stand() {
    for (const i of [0, 1] as const) {
      const p = this.pair[i];
      for (const k of ['seen', 'walk', 'name', 'look']) this.done.add(`${k}${i}`);
      p.place(this.to[i], 0, ((i ? -1 : 1) * (ENTRIES[p.id].open ?? 36) * Math.PI) / 180); p.visible = true; p.gaze = this.pair[i ? 0 : 1];
    }
  }
  private gesture(i: 0 | 1, id: string) { const p = this.pair[i], from = LATE[id] ?? 0; p.play(id, { from, seconds: Math.min(gestureLength(id, p.view.body.anim.stance) - from, 1.45) }); }

  /** The way in, and the pose at its end. */
  private enter(i: 0 | 1, begin: number) {
    const p = this.pair[i], entry = ENTRIES[p.id], other = this.pair[i ? 0 : 1], open = ((i ? -1 : 1) * (entry.open ?? 36) * Math.PI) / 180, end = i ? INTRO.stare : INTRO.second;
    // already under way when the picture changes to them
    this.once(`seen${i}`, begin, () => { p.visible = true; });
    this.once(`walk${i}`, begin - 12, () => {
      // the body stays open to the picture until both look at each other
      p.walk({ path: [{ x: this.to[i], z: 0 }], heading: open, then: () => { this.posed[i] = this.frame; p.play(p.cfg.intro, { seconds: Math.max(0.8, (end + 4 - this.frame) / 60) }); burst(entry.air, this.fx, p.x, p.z); this.sound('whoosh', 0.7, i ? 0.3 : -0.3); } });
      if (p.manner.gait === 'heavy') this.sound('land', 0.5);
    });
    this.once(`name${i}`, begin + 84, () => this.sound('finisherStart', 0.35));
    this.once(`look${i}`, begin + 128, () => { p.gaze = other; other.gaze = p; });
    if (this.frame >= begin && this.frame < begin + 160) breathe(entry.air, this.fx, p.x, p.z, 1 / 60, this.calm ? 0.4 : 1);
  }

  // ---------------------------------------------------------------- picture
  private film(frame: number, scene: string) {
    if (scene === 'place') this.flight(ease(part(2, INTRO.first + 8, frame)));
    else if (scene === 'first') this.meet(0, (frame - INTRO.first) / (INTRO.second - INTRO.first));
    else if (scene === 'second') this.meet(1, (frame - INTRO.second) / (INTRO.stare - INTRO.second));
    else if (scene === 'stare') this.overShoulder(0, (frame - INTRO.stare) / (INTRO.answer - INTRO.stare));
    else this.overShoulder(1, (frame - INTRO.answer) / (INTRO.end - INTRO.answer));
  }

  private flight(u: number) {
    const f = FLIGHTS[this.arena], { position: p, target: t } = this.shot, k = this.calm ? 0.75 : u;
    p.set(mix(f.from[0], f.to[0], k), mix(f.from[1], f.to[1], k), mix(f.from[2], f.to[2], k)); t.set(mix(f.at[0], f.end[0], k), mix(f.at[1], f.end[1], k), mix(f.at[2], f.end[2], k));
    this.shot.fov = mix(40, 44, k); this.shot.roll = this.calm ? 0 : 0.045 * (1 - k); this.blur = 1 - k; this.focus = p.distanceTo(t);
  }

  /** Walks along with somebody and ends in their portrait. The picture leaves room beside them for the name. */
  private meet(i: 0 | 1, u: number) {
    const v = this.pair[i], h = v.view.height, inward = i ? -1 : 1, { position: p, target: t } = this.shot, { meeting } = ENTRIES[v.id], k = this.calm ? 1 : ease(part(0.06, 0.62, u)), slow = this.calm ? 0 : part(0.5, 1, u);
    // where the portrait is taken from
    const px = v.x + inward * (1.42 - 0.2 * slow), py = 0.66 * h, pz = v.z + 2.42 - 0.26 * slow, tx = v.x + inward * 0.26, ty = 0.71 * h;
    if (meeting === 'orbit') {
      const a = mix(-1.25, 0.56, k) * inward, far = mix(3.1, 2.75, k);
      p.set(v.x + Math.sin(a) * far, mix(0.72, py, k), v.z + Math.cos(a) * far); t.set(mix(v.x, tx, k), ty, v.z);
    } else {
      const [x, y, z] = meeting === 'rise' ? [0.75, 0.17, 1.7] : meeting === 'front' ? [0.5, 0.8 * h, 3.9] : [1.5, 3.3, 3.2], low = meeting === 'rise';
      p.set(mix(v.x + inward * x, px, k), mix(y, py, k), mix(v.z + z, pz, k));
      t.set(mix(v.x + inward * (low ? 0.05 : 0.26), tx, k), low ? mix(0.24, ty, mix(ease(part(0.1, 0.7, u)), 1, k)) : ty, v.z);
    }
    this.shot.fov = 31; this.shot.roll = inward * TILT[meeting] * (1 - k); this.blur = 1; this.focus = p.distanceTo(v.head(at));
  }

  /** The face of one of them, past the shoulder of the other. */
  private overShoulder(i: 0 | 1, u: number) {
    const v = this.pair[i], o = this.pair[i ? 0 : 1], away = i ? -1 : 1, k = this.calm ? 0.5 : u, eye = o.head(at).y;
    this.shot.position.set(o.x + away * mix(1.5, 1.2, k), eye + 0.03, mix(1, 0.86, k));
    v.head(this.shot.target); this.shot.target.x += away * 0.05; this.shot.target.y -= mix(0.2, 0.13, k); this.shot.target.z -= mix(0.3, 0.2, k);
    this.shot.fov = mix(23, 17, k); this.shot.roll = 0; this.blur = 1; this.focus = this.shot.position.distanceTo(v.head(at));
  }
}
const WARM = new Color('#ffe2c0');
/** how far the picture leans at the beginning of a meeting */
const TILT: Readonly<Record<Meeting, number>> = { rise: 0.06, front: 0, orbit: 0.031, crane: -0.05 };
