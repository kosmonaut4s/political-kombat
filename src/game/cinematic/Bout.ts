import { Vector3 } from 'three';
import { AiController } from '@/game/ai/AiController';
import type { SfxId } from '@/game/audio/AudioManager';
import { cloneState, createMatch, step } from '@/game/combat/sim';
import { Btn, type MatchState, type SimEnv, type SimEvent } from '@/game/combat/types';
import { type Fx, FX_COLOR } from '@/game/effects/Fx';
import type { Performer, Spot } from './Performer';

export type Sound = (id: SfxId, gain?: number, pan?: number, rate?: number) => void;
export interface BoutOptions {
  /** middle of the line on which they fight; it runs across the picture */
  at: Spot;
  seed: number;
  skill: number;
  /** seconds of real fighting after both have squared up */
  seconds: number;
  /** what is pressed instead of asking the computer players: frame of the fight and buttons for both */
  script?: (frame: number) => [number, number];
  /** metres between both when they begin */
  gap?: number;
  /** metres from the middle beyond which nobody walks any further */
  room?: number;
  /** a blow has landed or been stopped: place on the stage and weight 0..1 */
  onBlow?: (x: number, y: number, z: number, power: number) => void;
}

const FRAME = 1 / 60;
const ROOM = 2;
/** What a sparring match does without: specials would need the whole machinery of a fight, and whoever jumps or is thrown leaves the part of the picture that a menu leaves free. */
const LEFT_OUT = Btn.SPECIAL | Btn.GRAB | Btn.UP;
const p = new Vector3();

/**
 * A short exchange of blows between two figures of a scene. It is a real fight: the same simulation, computer players, hit boxes and
 * reactions as in a match, only that nobody loses. Both have to stand at `corner` before it begins.
 */
export class Bout {
  readonly pair: readonly [Performer, Performer];
  readonly state: MatchState;
  private prev: MatchState;
  private env: SimEnv;
  private ai: [AiController, AiController];
  private acc = 0;
  private frames = 0;
  private quiet = 0;
  private o: BoutOptions;
  private hits: { e: Extract<SimEvent, { t: 'hit' | 'block' }>; dir: number }[] = [];
  /** both stand still again and nothing is going to happen any more */
  done = false;
  /** seconds since the beginning */
  t = 0;

  static gap(o: Pick<BoutOptions, 'gap'>): number { return o.gap ?? 2.1; }
  /** Where fighter `i` has to be when it begins. */
  static corner(o: BoutOptions, i: 0 | 1): Spot { return { x: o.at.x + (i ? 1 : -1) * Bout.gap(o) / 2, z: o.at.z }; }

  constructor(a: Performer, b: Performer, o: BoutOptions) {
    this.pair = [a, b]; this.o = o;
    this.env = { def: [a.view.def, b.view.def], rules: { roundsToWin: 9, time: 0, finishers: false } };
    this.state = createMatch(this.env, 'fight');
    this.ai = [new AiController(this.env.def[0], o.skill, o.seed), new AiController(this.env.def[1], o.skill, o.seed + 7919)];
    this.state.f[0].x = -Bout.gap(o) / 2; this.state.f[1].x = Bout.gap(o) / 2;
    this.prev = cloneState(this.state);
    a.ring(o.at.x, o.at.z); b.ring(o.at.x, o.at.z);
  }

  /** Ends the fighting; both finish what they are doing. */
  stop() { this.o.seconds = Math.min(this.o.seconds, this.t); }
  get fighting(): boolean { return this.t < this.o.seconds; }
  /** middle between both, on the stage */
  get x(): number { return (this.pair[0].x + this.pair[1].x) / 2; }
  get z(): number { return this.o.at.z; }
  /** Where the bodies really are, also while one of them is lifted or flies: middle, metres between the hips, and how much higher than standing the higher one is. */
  reach(): { x: number; span: number; top: number } {
    const a = this.pair[0].view.joint('pelvis', p), ax = a.x, ay = a.y, b = this.pair[1].view.joint('pelvis', p);
    return { x: (ax + b.x) / 2, span: Math.abs(ax - b.x), top: Math.max(0, Math.max(ay, b.y) - 1.05) };
  }

  private mask(i: 0 | 1): number {
    if (!this.fighting) return 0;
    const s = this.state, m = this.o.script ? this.o.script(this.frames)[i] : this.ai[i].next(s, i, this.env) & ~LEFT_OUT, x = s.f[i].x;
    return Math.abs(x) > (this.o.room ?? ROOM) ? m & ~(x > 0 ? Btn.RIGHT : Btn.LEFT) : m;
  }

  private tick(fx: Fx, sound: Sound) {
    const s = this.state, masks: [number, number] = [this.mask(0), this.mask(1)];
    this.prev = cloneState(s);
    step(s, masks, this.env); this.frames++;
    for (const f of s.f) { f.hp = f.maxHp; f.energy = 0; }
    const pan = Math.max(-0.6, Math.min(0.6, this.x * 0.12));
    for (const e of s.events) {
      if (e.t === 'hit' || e.t === 'block') {
        const v = e.by ? 0 : 1, by = this.pair[e.by].view, other = this.pair[v].view, dir = s.f[v].x >= s.f[e.by].x ? 1 : -1;
        this.hits.push({ e, dir });
        if (e.t === 'hit') other.onHit(e, by, FX_COLOR[e.fx]); else other.onBlock({ y: e.y, heavy: e.fx !== 'light' }, by);
        sound(e.t === 'block' ? 'block' : e.heavy ? 'hitHeavy' : 'hitLight', e.t === 'hit' && e.heavy ? 1 : 0.7, pan);
      } else if (e.t === 'parry') { const at = this.pair[e.who].view.onCatch(this.pair[e.who ? 0 : 1].view); fx.block(at.x - this.o.at.x, at.y, s.f[e.who].facing); sound('parry', 0.9, pan); }
      else if (e.t === 'jump' || e.t === 'land' || e.t === 'dodge') { fx.dust(s.f[e.who].x, 0.4); if (e.t !== 'dodge') sound(e.t, 0.6, pan); }
      else if (e.t === 'fall') { fx.dust(s.f[e.who].x, 1.2); sound('fall', 0.9, pan); this.o.onBlow?.(s.f[e.who].x + this.o.at.x, 0.1, this.o.at.z, 0.6); }
    }
    this.quiet = !this.fighting && s.f.every((f) => f.state === 'IDLE') ? this.quiet + 1 : 0;
  }

  /** Call before anybody is drawn; both figures are moved here. */
  update(dt: number, time: number, fx: Fx, sound: Sound) {
    this.t += dt;
    this.acc += dt / FRAME;
    let n = 0;
    while (this.acc >= 1 && n < 6) { this.tick(fx, sound); this.acc--; n++; }
    if (this.acc >= 1) this.acc = 0;
    fx.group.position.set(this.o.at.x, 0, this.o.at.z);
    const { state: s, prev, pair } = this, frozen = s.freeze > 0;
    for (const i of s.f[0].move === 'throw' ? [1, 0] as const : [0, 1] as const) {
      const me = pair[i], foe = pair[i ? 0 : 1].view;
      me.engaged = { prev: prev.f[i], cur: s.f[i], alpha: this.acc, df: frozen ? 0 : dt / FRAME, freeze: s.freeze, foe: foe.body, foeX: foe.x + this.o.at.x, foeEye: foe.eye + foe.y };
      me.update(dt, time, pair);
    }
    for (const { e, dir } of this.hits) {
      let x = e.x, y = e.y;
      if (pair[e.by].view.strikePoint(s.f[e.by], p)) { x = p.x - this.o.at.x; y = e.y + (p.y - e.y) * 0.92; }
      if (e.t === 'hit') { fx.hit(x, y, dir, e.heavy, FX_COLOR[e.fx], false); fx.flash(FX_COLOR[e.fx], x, y, 0.8, e.heavy ? 9 : 4); } else fx.block(x, y, dir);
      this.o.onBlow?.(x + this.o.at.x, y, this.o.at.z, e.t === 'block' ? 0.25 : e.heavy ? 1 : 0.4);
    }
    this.hits.length = 0;
    if (this.quiet > 24) this.end();
  }

  /** Both are free again, wherever the fight has taken them. */
  end() { if (this.done) return; this.done = true; for (const q of this.pair) q.released(); }
}
