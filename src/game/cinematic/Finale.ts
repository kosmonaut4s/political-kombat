import { Color, Vector3 } from 'three';
import type { Shot } from '@/game/camera/FightCamera';
import type { Expression } from '@/game/characters/CharacterModel';
import type { Fx } from '@/game/effects/Fx';
import type { FighterView } from '@/game/rendering/FighterView';
import type { Scene } from '@/game/rendering/FinisherDirector';
import { type Air, breathe, burst, rain } from './airs';
import type { Sound } from './Bout';
import { ENTRIES } from './Entrance';
import { MANNERS, restsOf } from './manners';
import { ease } from './Timeline';

/** Whose picture it is. `rest` is the one behind the result, which may stay for as long as somebody likes to read. */
type Part = 'winner' | 'loser' | 'both' | 'rest';
/** Frames after the last round: when the loser stirs, when the picture goes to them, to both, and to the result. */
const PLAIN = { stir: 112, loser: 150, both: 252, end: 320 }, FINISHED = { stir: 62, loser: 98, both: 196, end: 258 };
/** frames in which the camera comes back from both to the winner */
const HOME = 70;
/** Frames behind the result: nobody cheers without end. After `soon` the winner stands about in a way of their own, and at the end of every `round` they show it once more for `again`. */
const AFTER = { soon: 200, round: 900, again: 260 };

/** What they look like while they make something of it. */
const FACES: Readonly<Record<string, Partial<Expression>>> = {
  sulk: { pain: 0.25, angry: 0.1, blink: 0.1, open: 0 }, pound: { angry: 1, pain: 0.2, blink: 0, open: 0.25 }, despair: { pain: 0.85, angry: 0, blink: 0.35, open: 0.25 }, unfair: { angry: 0.35, pain: 0.15, blink: 0, open: 0.45 },
  dust: { angry: 0.45, pain: 0, blink: 0, open: 0 }, lament: { pain: 0.6, angry: 0, blink: 0, open: 0.35 }, scramble: { pain: 0.65, angry: 0.1, blink: 0, open: 0.3 },
};
/** Frames of `pound` in which the fist meets the ground. */
const THUMPS = [70, 92];
const at = new Vector3(), pos = new Vector3(), aim = new Vector3(), tint = new Color();
const mix = (a: number, b: number, u: number) => a + (b - a) * u, part = (a: number, b: number, v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));

/**
 * What happens after the last round: the winner has the stage, then the loser gets to say what they think of it, without a word, then both
 * are in one picture. It goes on with the bodies as the fight has left them, wherever that is, and with what a finisher has made of them.
 */
export class Finale {
  readonly shot: Shot = { position: new Vector3(), target: new Vector3(), fov: 33 };
  cut = false;
  /** depth of field: strength, and metres to what is sharp */
  blur = 0;
  focus = 4;
  /** how much the place takes part, 0..1 */
  excitement = 1;
  /** what the bodies play instead of what the simulation says */
  readonly scene: [Scene | null, Scene | null] = [null, null];
  readonly face: [Partial<Expression> | undefined, Partial<Expression> | undefined] = [undefined, undefined];

  private views: readonly [FighterView, FighterView];
  private w: 0 | 1;
  private l: 0 | 1;
  private after: readonly [Scene | null, Scene | null];
  private cues: { stir: number; loser: number; both: number; end: number };
  private reaction: string | null = null;
  private air: Air;
  private fx: Fx;
  private sound: Sound;
  private calm: boolean;
  private part: Part = 'winner';
  private rests: readonly string[];
  private frame = 0;
  /** frames that somebody did not want to see */
  private lead = 0;
  private done = new Set<string>();
  /** a slow average of where the winner dances, and how low */
  private x = 0;
  private low = 0;
  private from = { p: new Vector3(), t: new Vector3(), fov: 33, blur: 0 };

  /** `after`: what both were doing when a finisher ended. `seen`: has it left anything of the loser? */
  constructor(views: readonly [FighterView, FighterView], o: { winner: 0 | 1; after: readonly [Scene | null, Scene | null]; seen: boolean; fx: Fx; sound: Sound; calm: boolean }) {
    this.views = views; this.w = o.winner; this.l = o.winner ? 0 : 1; this.after = o.after; this.fx = o.fx; this.sound = o.sound; this.calm = o.calm;
    this.air = ENTRIES[views[this.w].cfg.id].air; this.x = views[this.w].x; this.rests = restsOf(views[this.w].cfg.id);
    this.cues = o.seen ? (o.after[0] ?? o.after[1] ? FINISHED : PLAIN) : { stir: Infinity, loser: 170, both: 170, end: 170 };
  }

  /** What the loser has to say depends on how they are down. Whoever sticks head first in the ground has said it all. */
  private stir() {
    const loser = this.views[this.l], last = this.after[this.l], down = last ? { fallen: 'back', collapse: 'front', kneel: 'knees' }[last.clip] : loser.body.anim.down;
    this.reaction = down === 'back' ? MANNERS[loser.cfg.id].beaten : down === 'front' ? 'scramble' : down === 'knees' ? 'lament' : null;
  }

  /** The result may be shown. */
  get over(): boolean { return this.frame + this.lead >= this.cues.end; }
  /** On to the result. */
  skip() { this.lead = Math.max(this.lead, this.cues.end - this.frame); }

  private once(key: string, frame: number, run: () => void) { if (this.frame >= frame && !this.done.has(key)) { this.done.add(key); run(); } }

  /** Before the bodies move. `frame` counts from the end of the last round and may lie between two. */
  act(frame: number) {
    const before = this.frame; this.frame = frame;
    this.once('stir', this.cues.stir, () => this.stir());
    const { w, l, cues, reaction } = this, now = frame + this.lead, dt = Math.max(0, Math.min(0.1, (frame - before) / 60));
    const to: Part = now < cues.loser ? 'winner' : now < cues.both ? 'loser' : now < cues.end ? 'both' : 'rest';
    this.cut = to !== this.part && to !== 'rest';
    if (to === 'rest' && this.part !== 'rest') { this.back = frame; this.from.p.copy(this.shot.position); this.from.t.copy(this.shot.target); this.from.fov = this.shot.fov; this.from.blur = this.blur; }
    this.part = to;

    for (const i of [0, 1] as const) { const a = this.after[i]; this.scene[i] = a && { ...a, frame: a.frame + frame }; }
    if (reaction && frame >= cues.stir) { this.scene[l] = { clip: reaction, frame: frame - cues.stir }; this.face[l] = FACES[reaction]; }

    const n = to === 'rest' ? Math.floor((frame - this.back - AFTER.soon) / AFTER.round) : -1, u = frame - this.back - AFTER.soon - n * AFTER.round;
    // whoever stands like that already goes on with it, instead of letting go and beginning anew
    const rest = this.rests[Math.max(0, n) % this.rests.length];
    if (n >= 0 && u < AFTER.round - AFTER.again && rest !== (this.after[w]?.clip ?? this.views[w].cfg.victory)) this.scene[w] = { clip: rest, frame: u };

    const v = this.views[w], k = to === 'winner' ? 1 : to === 'both' ? 0.7 : to === 'rest' ? 0.35 : 0.15;
    this.excitement = to === 'loser' ? 0.45 : to === 'winner' ? 1 : 0.8;
    tint.set(v.cfg.accent).lerp(WARM, 0.5); this.fx.lamp(tint, this.x + v.direction * 0.8, 2.1, 1.6, 6);
    if (dt > 0) { rain(this.fx, this.x, dt, this.calm ? k * 0.4 : k, v.cfg.accent); if (to === 'winner') breathe(this.air, this.fx, v.x, 0, dt, this.calm ? 0.3 : 0.8); }
    this.once('pose', 6, () => { burst(this.air, this.fx, v.x, 0); this.sound('whoosh', 0.5); });
    this.once('flash', 40, () => this.sound('cameraFlash', 0.4));
    if (cues.loser < cues.both) this.once('ooh', cues.loser - 4, () => this.sound('ooh', 0.55));
    if (cues.both < cues.end) this.once('cheer', cues.both, () => { this.sound('cheer', 0.6); burst(this.air, this.fx, v.x, 0); });
    if (reaction === 'pound') for (const f of THUMPS) this.once(`thump${f}`, cues.stir + f, () => { const h = this.views[l].joint('hand_r', at); this.sound('land', 0.5); this.fx.dust(h.x, 0.25); });
  }
  private back = 0;

  /** After them: the picture. `cover`: share of it that is behind the result. */
  film(dt: number, cover = 0) {
    const v = this.views[this.w], now = this.frame + this.lead, { cues, shot } = this;
    this.x += (v.joint('pelvis', at).x - this.x) * Math.min(1, dt * 3);
    // the picture follows a winner who dances close to the ground
    this.low += (Math.max(0, 0.9 - (v.joint('head', at).y - v.y) / v.height) - this.low) * Math.min(1, dt * 2.5);
    if (this.part === 'winner') this.winner(part(0, cues.loser, now));
    else if (this.part === 'loser') this.loser(part(cues.loser, cues.both, now));
    else if (this.part === 'both') this.both(part(cues.both, cues.end, now));
    else {
      const u = this.calm ? 1 : ease(part(0, HOME, this.frame - this.back)), sway = this.calm ? 0 : 0.2 * Math.sin((this.frame - this.back) / 210);
      // the result covers the lower part of the picture: head and shoulders are what is seen above it, or just the head
      this.round(0.2 + sway, 2.7, 0.62, 0.8 + 0.43 * Math.max(-0.2, cover - 0.5));
      shot.position.lerpVectors(this.from.p, pos.copy(shot.position), u); shot.target.lerpVectors(this.from.t, aim.copy(shot.target), u); shot.fov = mix(this.from.fov, 33, u); this.blur = mix(this.from.blur, 0.8, u);
    }
  }

  /** The winner, seen from `angle` radians beside their front, towards the loser. */
  private round(angle: number, far: number, high: number, look: number) {
    const v = this.views[this.w], side = v.direction, { position: p, target: t } = this.shot, h = v.height, d = (far * h) / 1.66 + this.low * 2.6;
    p.set(this.x + side * Math.sin(angle) * d, v.y + high * h, Math.cos(angle) * d);
    t.set(this.x + side * 0.24, v.y + h * (look - this.low * 0.6), 0);
    this.shot.fov = 33; this.shot.roll = 0; this.blur = 0.8; this.focus = p.distanceTo(v.joint('head', at));
  }
  /** From low beside the loser round to the front. */
  private winner(u: number) { const k = this.calm ? 1 : ease(part(0, 0.86, u)); this.round(mix(0.98, 0.16, k), mix(3.9, 2.9, k) - 0.15 * u, mix(0.25, 0.54, k), mix(0.52, 0.62, k)); this.shot.roll = this.views[this.w].direction * 0.04 * (1 - k); }

  /** Down to where the loser is, from the side they look to. */
  private loser(u: number) {
    const v = this.views[this.l], o = this.views[this.w], head = v.joint('head', at), hip = v.joint('pelvis', pos), toward = Math.sign(o.x - v.x) || v.direction, { position: p, target: t } = this.shot;
    // of somebody who sticks in the ground upside down it is the legs that count, and the winner may stand right beside them
    const under = hip.y > head.y + 0.15, x = mix(head.x, hip.x, 0.45), y = under ? 0.6 : Math.max(0.34, head.y * 0.76), a = under ? -0.15 : 0.72, far = (under ? 0.75 : 0) + (this.calm ? 2.35 : mix(2.6, 2.15, ease(u)));
    p.set(x + toward * Math.sin(a) * far, 0.62 + 0.1 * u, Math.cos(a) * far); t.set(x, y, 0);
    this.shot.fov = 31; this.shot.roll = 0; this.blur = 1; this.focus = p.distanceTo(v.joint('head', at));
  }

  /** Past the loser up to the winner. */
  private both(u: number) {
    const v = this.views[this.w], o = this.views[this.l], away = Math.sign(o.x - v.x) || -v.direction, k = this.calm ? 0.5 : u, { position: p, target: t } = this.shot;
    // the further away the winner is, the longer the lens, and the closer the camera comes to the line between them
    const hx = o.joint('head', at).x, apart = part(2, 5.6, Math.abs(hx - this.x));
    p.set(Math.max(-8.4, Math.min(8.4, hx + away * (mix(1.55, 1.35, k) + 1.3 * apart))), mix(0.72, 0.9, k), mix(mix(1.35, 1.2, k), 0.98, apart));
    t.set(this.x + away * mix(0.12, 0.42, apart), v.y + v.height * 0.6, 0);
    this.shot.fov = Math.max(20, Math.min(48, (Math.atan((0.6 * v.height) / p.distanceTo(t)) * 360) / Math.PI)); this.shot.roll = 0; this.blur = 0.9; this.focus = p.distanceTo(v.joint('head', at));
  }
}
const WARM = new Color('#ffe2c0');
