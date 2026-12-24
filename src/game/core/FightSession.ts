import { AiController } from '@/game/ai/AiController';
import type { ArenaId } from '@/game/arenas/types';
import { audio } from '@/game/audio/AudioManager';
import { playFightSounds } from '@/game/audio/fightAudio';
import type { CameraFeel } from '@/game/camera/FightCamera';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import type { CharacterConfig } from '@/game/characters/types';
import { cloneState, createMatch, step } from '@/game/combat/sim';
import { Btn, type MatchRules, type MatchState, type SimEnv, type SimEvent } from '@/game/combat/types';
import { input } from '@/game/input/InputManager';
import { FightView } from '@/game/rendering/FightView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';

export type Control = 'human' | 'cpu' | 'dummy';
export type DummyMode = 'stand' | 'crouch' | 'jump' | 'block' | 'cpu';

export interface FightPlayer { id: string; outfit: number; control: Control; /** CPU strength 0..1 */ skill: number }
export interface FightConfig {
  arena: ArenaId;
  players: [FightPlayer, FightPlayer];
  rules: MatchRules;
  seed: number;
  /** jump straight into the fight */
  skipIntro?: boolean;
}
/** Receives every simulated frame. Implementations write to the DOM directly, React is not involved. */
export interface FightObserver {
  onFrame(s: MatchState, events: SimEvent[]): void;
  onOver(s: MatchState): void;
}
export interface SessionOptions { feel: CameraFeel; reducedMotion: boolean; onProgress?(ratio: number, label: string): void }

const FRAME = 1000 / 60;
const ATTACKS = Btn.LP | Btn.HP | Btn.LK | Btn.HK | Btn.SPECIAL | Btn.GRAB;

/**
 * Runs one match: fixed 60 Hz simulation, input sources, slow motion and the handover to picture and
 * sound. The simulation only ever receives two button masks, so replays or a network peer can take the
 * place of a local player without touching the fight code.
 */
export class FightSession {
  readonly env: SimEnv;
  readonly configs: [CharacterConfig, CharacterConfig];
  readonly config: FightConfig;
  state: MatchState;
  dummy: DummyMode = 'stand';
  observer: FightObserver | null = null;
  view!: FightView;
  paused = false;
  private prev: MatchState;
  private ai: (AiController | null)[];
  private gr: GameRenderer;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private slow = 0;
  private slowScale = 1;
  private over = false;
  private overFrames = 0;
  private held = 0;
  private disposed = false;
  /** last masks, shown by the input display in training */
  readonly inputs: [number, number] = [0, 0];

  constructor(gr: GameRenderer, config: FightConfig) {
    this.gr = gr;
    this.config = config;
    this.configs = [getCharacter(config.players[0].id), getCharacter(config.players[1].id)];
    this.env = { def: [buildFighterDef(this.configs[0]), buildFighterDef(this.configs[1])], rules: config.rules };
    this.state = createMatch(this.env, config.skipIntro ? 'announce' : 'intro');
    this.prev = cloneState(this.state);
    this.ai = config.players.map((p, i) => (p.control === 'human' ? null : new AiController(this.env.def[i], p.skill, config.seed + i * 977)));
  }

  async load(o: SessionOptions): Promise<void> {
    const { players, arena } = this.config;
    this.view = await FightView.create(this.gr, {
      arena, feel: o.feel, reducedMotion: o.reducedMotion, progress: o.onProgress,
      fighters: [{ cfg: this.configs[0], def: this.env.def[0], outfit: players[0].outfit }, { cfg: this.configs[1], def: this.env.def[1], outfit: players[1].outfit }],
      sound: (id, gain, pan) => audio.play(id, { gain, pan }),
    });
    if (this.disposed) this.view.dispose();
  }

  start() {
    const humans = this.config.players.filter((p) => p.control === 'human').length;
    input.start(humans < 2);
    audio.ambience(this.view.meta.ambience);
    audio.music(this.view.meta.music, 0.8);
    this.view.onEvents([{ t: 'phase', phase: this.state.phase, round: 1 }], this.state);
    this.observer?.onFrame(this.state, [{ t: 'phase', phase: this.state.phase, round: 1 }]);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  setPaused(p: boolean) {
    if (this.paused === p || this.over && p) return;
    this.paused = p;
    input.release();
    if (p) audio.duck(0.25, 3600); else { audio.duck(1, 0.1); this.last = performance.now(); }
  }

  /** Training: restore starting positions and health. */
  reset() {
    this.state = createMatch(this.env, 'fight');
    this.prev = cloneState(this.state);
    const ev: SimEvent[] = [{ t: 'phase', phase: 'announce', round: 1 }, { t: 'phase', phase: 'fight', round: 1 }];
    this.view.onEvents(ev, this.state);
    this.observer?.onFrame(this.state, ev);
  }

  private mask(i: 0 | 1, human: [number, number]): number {
    const p = this.config.players[i];
    if (p.control === 'human') return human[i];
    if (p.control === 'cpu' || this.dummy === 'cpu') return this.ai[i]!.next(this.state, i, this.env);
    switch (this.dummy) {
      case 'crouch': return Btn.DOWN;
      case 'jump': return this.state.frame % 50 < 4 ? Btn.UP : 0;
      case 'block': return Btn.BLOCK | (this.state.f[i ? 0 : 1].crouch ? Btn.DOWN : 0);
      default: return 0;
    }
  }

  /** Advances exactly one frame. Public so that tests can drive a session without a display loop. */
  tick(human: [number, number] = input.poll()) {
    const masks: [number, number] = [this.mask(0, human), this.mask(1, human)];
    // any fresh attack button skips cinematics
    const s = this.state, pressed = human[0] | human[1], fresh = pressed & ~this.held;
    this.held = pressed;
    if ((s.phase === 'intro' && s.pf > 20 || s.phase === 'finisher' && s.pf > 45) && fresh & ATTACKS) masks[0] |= Btn.SKIP;
    this.inputs[0] = masks[0]; this.inputs[1] = masks[1];
    this.prev = cloneState(s);
    step(s, masks, this.env);
    this.react(s.events, s);
  }

  private react(events: SimEvent[], s: MatchState) {
    this.view.onEvents(events, s);
    playFightSounds(events, s, { hz: [this.configs[0].voice, this.configs[1].voice], def: this.env.def });
    for (const e of events) {
      if (e.t === 'ko') { this.slow = 0.95; this.slowScale = 0.24; }
      else if (e.t === 'parry') { this.slow = 0.2; this.slowScale = 0.35; }
      else if (e.t === 'phase' && e.phase === 'announce' && s.round > 1) audio.music(this.view.meta.music, 0.6);
      if (e.t === 'hit') { const v = e.by ? 0 : 1; input.rumble(v, e.heavy ? 0.9 : 0.4, e.heavy ? 180 : 70); if (e.heavy) input.rumble(e.by, 0.4, 90); }
    }
    if (s.frame % 20 === 0) {
      const low = Math.min(s.f[0].hp / s.f[0].maxHp, s.f[1].hp / s.f[1].maxHp);
      audio.setIntensity(s.phase === 'fight' ? Math.min(1, 0.25 + (1 - low) * 0.75) : 0.5);
    }
    this.observer?.onFrame(s, events);
    if (s.phase === 'over' && !this.over && ++this.overFrames > 150) { this.over = true; this.observer?.onOver(s); }
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.paused) { this.last = now; return; }
    const ms = Math.min(100, now - this.last);
    this.last = now;
    this.gr.tick(now);
    let scale = 1;
    if (this.slow > 0) { this.slow -= ms / 1000; scale = this.slowScale + (1 - this.slowScale) * Math.max(0, 1 - this.slow * 5) ** 2; }
    const frames = (ms / FRAME) * scale;
    this.acc += frames;
    let n = 0;
    while (this.acc >= 1 && n < 6) { this.tick(); this.acc--; n++; }
    if (this.acc >= 1) this.acc = 0; // hopelessly slow device: drop time instead of spiralling
    this.view.render(this.prev, this.state, this.acc, frames, (ms / 1000) * scale);
  };

  /** Draws the current state once, for example after a resize while paused. */
  redraw() { this.view.render(this.prev, this.state, 1, 0, 0); }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    input.end();
    this.view?.dispose();
  }
}
