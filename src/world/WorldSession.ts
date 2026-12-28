import { audio } from '@/game/audio/AudioManager';
import { buildFighterDef } from '@/game/characters/derive';
import type { CharacterConfig } from '@/game/characters/types';
import { Steps } from '@/game/cinematic/Steps';
import { FighterView } from '@/game/rendering/FighterView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import type { QualityProfile } from '@/game/rendering/quality';
import { Walker } from './actor/Walker';
import { WorldCamera } from './camera/WorldCamera';
import type { Thing } from './core/chunk';
import { Ground } from './core/Ground';
import { createMover, floor, move, type Mover, STEP_SECONDS } from './core/mover';
import { type Command, WorldInput } from './input/WorldInput';
import { Chunks, type Source } from './stream/Chunks';
import { SIGHT, WorldView } from './view/WorldView';

export interface WorldOptions {
  hero: CharacterConfig;
  source: Source;
  start: { x: number; z: number; heading: number };
  /** what the mouse and the fingers are used on */
  area: HTMLElement;
  onThing(t: Thing | null): void;
  onUse(t: Thing): void;
  onLeave(): void;
}

/** Metres within which something can be used, and a change of height in one step that is a stair and not a slope. */
const REACH = 1.9, STAIR = 0.12;

/**
 * Runs the open world: walking in fixed steps of a sixtieth of a second, the figure, the camera and the pieces of the world around it. It has a
 * loop of its own like the fight, and like that it draws with the one renderer of the app, never at the same time as somebody else.
 */
export class WorldSession {
  readonly ground = new Ground();
  readonly camera = new WorldCamera();
  readonly mover: Mover;
  readonly chunks: Chunks;
  private readonly view: WorldView;
  private readonly input: WorldInput;
  private readonly steps = new Steps('stepStone', (id, gain = 1, pan = 0, rate = 1) => audio.play(id, { gain: gain * 0.7, pan, rate }));
  private walker!: Walker;
  private was: Mover;
  /** metres the picture is above the feet for a moment, after a stair */
  private lag = 0;
  private thing: Thing | null = null;
  private raf = 0;
  private last = 0;
  private work = 0;
  private acc = 0;
  private time = 0;
  private gone = false;

  private constructor(private readonly gr: GameRenderer, private readonly o: WorldOptions) {
    this.mover = createMover(o.start.x, 0, o.start.z, o.start.heading); this.was = { ...this.mover };
    this.camera.yaw = o.start.heading;
    this.view = new WorldView(gr);
    this.chunks = new Chunks(o.source, [this.ground, this.view], SIGHT[gr.quality.id]);
    this.input = new WorldInput(o.area);
    this.input.onCommand = (c) => this.command(c);
  }

  /** Builds the world around the start. Whatever goes wrong on the way, nothing of it is left behind. */
  static async open(gr: GameRenderer, o: WorldOptions): Promise<WorldSession> {
    const s = new WorldSession(gr, o);
    try {
      const [figure] = await Promise.all([FighterView.load(o.hero, buildFighterDef(o.hero), 0, 0, gr.quality), s.chunks.first(o.start.x, o.start.z)]);
      s.walker = new Walker(figure).addTo(s.view.scene);
      s.mover.y = s.was.y = s.ground.height(o.start.x, o.start.z)!;
      return s;
    } catch (e) { s.dispose(); throw e; }
  }

  /** Nothing is drawn before this: until then the picture may still belong to somebody else. */
  start() { this.picture(0, 0); this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  stats() { return this.gr.frameStats(); }
  give(c: Command) { this.input.give(c); }
  quality(q: QualityProfile) { this.view.quality(q); this.chunks.reach = SIGHT[q.id]; }

  private command(c: Exclude<Command, 'jump'>) {
    if (c === 'view') this.camera.swap(); else if (c === 'leave') this.o.onLeave(); else if (this.thing) this.o.onUse(this.thing);
  }

  private step() {
    const { mover: m, camera: { yaw } } = this, { right, ahead, run, jump } = this.input.intent(), s = Math.sin(yaw), c = Math.cos(yaw);
    this.was = { ...m };
    move(m, { x: s * ahead - c * right, z: c * ahead + s * right, run, jump }, this.ground);
    if (m.grounded && this.was.grounded && Math.abs(m.y - this.was.y) > STAIR) this.lag += this.was.y - m.y;
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    this.gr.tick(now, this.work);
    // the time of a picture can lie before the moment in which it was asked for, and a figure cannot go back in time
    const from = performance.now(), dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    this.advance(dt);
    this.work = performance.now() - from;
  };

  /** Goes on by so many seconds and draws one picture. Public so that a test can do it without waiting. */
  advance(dt: number) {
    const turned = this.input.poll(dt);
    this.camera.turn(turned.yaw, turned.pitch);
    this.acc += dt / STEP_SECONDS;
    // a device that is far too slow loses time instead of falling further and further behind
    for (let n = 0; this.acc >= 1; n++) { if (n < 6) this.step(); this.acc--; }
    this.time += dt;
    this.chunks.update(this.mover.x, this.mover.z, this.time * 1000);
    this.picture(dt, this.acc);
  }

  private picture(dt: number, alpha: number) {
    const { was: a, mover: m, camera, walker, ground } = this, mix = (p: number, q: number) => p + (q - p) * alpha;
    this.lag *= Math.exp(-dt * 13);
    const x = mix(a.x, m.x), y = mix(a.y, m.y), z = mix(a.z, m.z), turn = Math.atan2(Math.sin(m.heading - a.heading), Math.cos(m.heading - a.heading)), shown = y + this.lag, speed = Math.hypot(m.vx, m.vz);
    camera.update(dt, x, y, z, shown, walker.view.eye, speed, ground);
    walker.update(dt, this.time, { x, y: shown, z, floor: floor(ground, x, y, z) ?? y, heading: a.heading + turn * alpha, speed, rise: m.vy, grounded: m.grounded }, camera.body);
    this.steps.hear(walker.view);
    const t = ground.thing(m.x, m.y, m.z, camera.perspective === 'first' ? camera.yaw : m.heading, REACH);
    if (t !== this.thing) { this.thing = t; this.o.onThing(t); }
    this.view.draw(camera.lens, x, y, z, this.time);
  }

  dispose() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.input.dispose(); this.chunks.dispose(); this.walker?.dispose(); this.view.dispose();
  }
}
