import { AiController } from '@/game/ai/AiController';
import { getArena } from '@/game/arenas';
import type { ArenaId } from '@/game/arenas/types';
import { audio } from '@/game/audio/AudioManager';
import { playFightSounds } from '@/game/audio/fightAudio';
import type { CameraFeel } from '@/game/camera/FightCamera';
import { buildFighterDef } from '@/game/characters/derive';
import { getCharacter } from '@/game/characters/roster';
import type { CharacterConfig } from '@/game/characters/types';
import { INTRO } from '@/game/combat/constants';
import { cloneState, createMatch, perform, step } from '@/game/combat/sim';
import { Btn, type MatchRules, type MatchState, type SimEnv, type SimEvent } from '@/game/combat/types';
import { WORLD_IDS } from '@/game/effects/world/moves';
import { input } from '@/game/input/InputManager';
import { Rollback } from '@/game/net/Rollback';
import type { NetTransport } from '@/game/net/transport';
import { type FightHost, FightView } from '@/game/rendering/FightView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { giveBack, lend, SkillLab } from './SkillLab';

export type Control = 'human' | 'cpu' | 'dummy' | 'remote';
/** Online private-room fight: this machine plays `side`, the peer's inputs arrive over the transport. */
export interface OnlineConfig { side: 0 | 1; transport: NetTransport; onDesync?: () => void; onStall?: (stalled: boolean) => void }
export type DummyMode = 'stand' | 'crouch' | 'jump' | 'block' | 'cpu';

export interface FightPlayer { id: string; outfit: number; control: Control; /** CPU strength 0..1 */ skill: number }
export interface FightConfig {
  arena: ArenaId;
  players: [FightPlayer, FightPlayer];
  rules: MatchRules;
  seed: number;
  /** jump straight into the fight */
  skipIntro?: boolean;
  /** both have been introduced already, in a scene of the story: the entrance begins with the look they give each other */
  met?: boolean;
  online?: OnlineConfig;
}
/** Receives every simulated frame. Implementations write to the DOM directly, React is not involved. */
export interface FightObserver {
  onFrame(s: MatchState, events: SimEvent[]): void;
  onOver(s: MatchState): void;
}
export interface SessionOptions { feel: CameraFeel; reducedMotion: boolean; /** the fight takes place in this world instead of its arena */ host?: FightHost; onProgress?(ratio: number, label: string): void }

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
  /** how fast the fight runs, 1 = as it should; slow motion of the admin cheats, never online */
  pace = 1;
  private prev: MatchState;
  private ai: (AiController | null)[];
  private gr: GameRenderer;
  private raf = 0;
  private last = 0;
  /** milliseconds the processor was busy with the last picture */
  private work = 0;
  private acc = 0;
  private slow = 0;
  private slowScale = 1;
  private over = false;
  private overFrames = 0;
  private held = 0;
  private disposed = false;
  private calm = false;
  private rollback: Rollback | null = null;
  private netHandlers: { onInput: NetTransport['onInput']; onCheck: NetTransport['onCheck'] } | null = null;
  private lastCheck = -1;
  private stalled = false;
  /** Training: while it is open, the skill lab decides when the simulation takes a step. */
  lab: SkillLab | null = null;
  /** Presses the buttons of the human player until it gives null (a demonstration); never asked in an online fight. */
  script: ((s: MatchState, who: 0 | 1) => number | null) | null = null;
  /** last masks, shown by the input display in training */
  readonly inputs: [number, number] = [0, 0];

  constructor(gr: GameRenderer, config: FightConfig) {
    this.gr = gr;
    this.config = config;
    this.configs = [getCharacter(config.players[0].id), getCharacter(config.players[1].id)];
    this.env = { def: [buildFighterDef(this.configs[0]), buildFighterDef(this.configs[1])], rules: config.rules };
    this.state = createMatch(this.env, config.skipIntro ? 'announce' : 'intro');
    if (config.met && !config.skipIntro) this.state.pf = INTRO.stare - 1;
    this.prev = cloneState(this.state);
    this.ai = config.players.map((p, i) => (p.control === 'human' || p.control === 'remote' ? null : new AiController(this.env.def[i], p.skill, config.seed + i * 977)));
    if (config.online) {
      const net = config.online;
      this.rollback = new Rollback(this.state, this.env, net.side);
      this.state = this.rollback.state;
      this.prev = cloneState(this.state);
      const onInput = (from: number, masks: number[]) => { this.rollback?.receive(from, masks); if (this.rollback) this.state = this.rollback.state; };
      const onCheck = (frame: number, hash: number) => {
        const mine = this.rollback?.checksum(frame);
        if (mine !== null && mine !== undefined && mine !== hash) net.onDesync?.();
      };
      this.netHandlers = { onInput, onCheck };
      net.transport.onInput = onInput;
      net.transport.onCheck = onCheck;
    }
  }

  async load(o: SessionOptions): Promise<void> {
    const { players, arena } = this.config; this.calm = o.reducedMotion;
    audio.voices(this.configs.map((c) => c.voice)); audio.prepare(getArena(arena).music);
    this.view = await FightView.create(this.gr, {
      arena, host: o.host, feel: o.feel, reducedMotion: o.reducedMotion, progress: o.onProgress,
      fighters: [{ cfg: this.configs[0], def: this.env.def[0], outfit: players[0].outfit }, { cfg: this.configs[1], def: this.env.def[1], outfit: players[1].outfit }],
      sound: (id, gain, pan, rate) => audio.play(id, { gain, pan, rate }),
    });
    if (this.disposed) this.view.dispose();
  }

  start() {
    const humans = this.config.players.filter((p) => p.control === 'human').length;
    input.start(this.config.online ? true : humans < 2);
    audio.ambience(this.view.meta.ambience);
    audio.music(this.view.meta.music, 0.8);
    this.view.onEvents([{ t: 'phase', phase: this.state.phase, round: 1 }], this.state);
    this.observer?.onFrame(this.state, [{ t: 'phase', phase: this.state.phase, round: 1 }]);
    this.gr.onResize = () => { if (this.lab) this.lab.refresh(); else if (this.paused) this.redraw(); };
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  setPaused(p: boolean) {
    if (this.config.online) return; // an online fight cannot pause; leaving is the only way out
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

  /** `pocket`: a phone, which may be slower before the lab leaves anything out. */
  async openLab(pocket: boolean): Promise<SkillLab | null> {
    if (this.lab) return this.lab;
    const { env, view } = this, { moves } = env.def[0], own = WORLD_IDS.map((id) => moves[lend(env.def[0], id)]);
    const stage = await view.openLab([...own, ...own.flatMap((m) => (m.counterInto ? [moves[m.counterInto]] : []))]), { world } = view.skills;
    if (this.disposed) return null;
    const lab = new SkillLab({
      env, quality: world.kit.level, state: () => this.state,
      buttons: (s, i) => this.partner(s, i),
      place: (x0, x1) => { this.reset(); const [a, b] = this.state.f; a.x = x0; b.x = x1; a.facing = x0 < x1 ? 1 : -1; b.facing = x0 < x1 ? -1 : 1; this.prev = cloneState(this.state); },
      perform: (who, id) => { perform(this.state, who, id, env); this.react(this.state.events, this.state); },
      step: (masks) => { this.advance(masks); return this.state.events; },
      move: (alpha, frames, body, effect) => view.advance(this.prev, this.state, alpha, frames, body, effect),
      tune: (t) => { world.tune(t); world.kit.use(t.quality, t.particles, t.light); },
      picture: (p) => { stage.show(p, world.met(p.move)?.at); }, release: () => world.release(), cover: (below, right) => stage.cover(below, right),
    }, this.calm, pocket);
    this.lab = lab; lab.clear(); return lab;
  }
  /** Back to the training. */
  closeLab() { if (!this.lab) return; this.lab = null; this.slow = 0; this.view.closeLab(); giveBack(this.env.def[0]); this.reset(); }

  private mask(i: 0 | 1, human: [number, number]): number {
    const p = this.config.players[i];
    if (p.control === 'human') {
      // when two of them play it is the first one
      if (this.script && (i === 0 || this.config.players[0].control !== 'human')) {
        const buttons = this.script(this.state, i);
        if (buttons !== null) return buttons;
        this.script = null;
      }
      return human[i];
    }
    if (p.control === 'cpu' || this.dummy === 'cpu') return this.ai[i]!.next(this.state, i, this.env);
    return this.partner(this.state, i);
  }
  /** What the training partner presses. */
  private partner(s: MatchState, i: 0 | 1): number {
    switch (this.dummy) {
      case 'crouch': return Btn.DOWN;
      case 'jump': return s.frame % 50 < 4 ? Btn.UP : 0;
      case 'block': return Btn.BLOCK | (s.f[i ? 0 : 1].crouch ? Btn.DOWN : 0);
      default: return 0;
    }
  }

  /** Advances exactly one frame. Public so that tests can drive a session without a display loop. */
  tick(human: [number, number] = input.poll()): boolean {
    if (this.config.online && this.rollback) return this.tickOnline(human[0]);
    const masks: [number, number] = [this.mask(0, human), this.mask(1, human)];
    // any fresh attack button skips cinematics
    const s = this.state, pressed = human[0] | human[1], fresh = pressed & ~this.held;
    this.held = pressed;
    if ((s.phase === 'intro' && s.pf > 20 || s.phase === 'finisher' && s.pf > 45) && fresh & ATTACKS) masks[0] |= Btn.SKIP;
    if (s.phase === 'over' && s.pf > 20 && fresh & ATTACKS) this.view.finale?.skip();
    this.advance(masks);
    return true;
  }
  /** One online frame: local input into the rollback core, packet out, newest state to picture and sound. */
  private tickOnline(local: number): boolean {
    const net = this.config.online!, rb = this.rollback!;
    let mask = local;
    const s = this.state, fresh = mask & ~this.held;
    this.held = mask;
    if ((s.phase === 'intro' && s.pf > 20 || s.phase === 'finisher' && s.pf > 45) && fresh & ATTACKS) mask |= Btn.SKIP;
    this.prev = cloneState(this.state);
    const advanced = rb.advance(mask);
    // send even while stalled: the redundancy window is how the peer catches up
    const packet = rb.packet();
    net.transport.sendInput(packet.from, packet.masks, rb.confirmed);
    if (advanced !== !this.stalled) { this.stalled = !advanced; net.onStall?.(this.stalled); }
    if (!advanced) return false;
    this.state = rb.state;
    this.inputs[0] = rb.last[0]; this.inputs[1] = rb.last[1];
    const checkFrame = rb.confirmed - (rb.confirmed % 30);
    if (checkFrame > this.lastCheck) {
      const hash = rb.checksum(checkFrame);
      if (hash !== null) { this.lastCheck = checkFrame; net.transport.sendCheck(checkFrame, hash); }
    }
    this.react(this.state.events, this.state);
    return true;
  }
  private advance(masks: [number, number]) {
    const s = this.state;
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
    // the result comes when the winner and the loser have had their picture
    if (s.phase === 'over' && !this.over && (this.view.finale ? this.view.finale.over : ++this.overFrames > 150)) { this.over = true; this.observer?.onOver(s); }
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.paused) { this.last = now; return; }
    this.gr.tick(now, this.work);
    const from = performance.now();
    this.picture(now);
    this.work = performance.now() - from;
  };
  private picture(now: number) {
    // a picture that began before the pause ended is older than its end, and going back in time leaves the camera without a place
    const ms = Math.max(0, Math.min(100, now - this.last));
    this.last = now;
    if (this.lab) { this.lab.aspect = this.gr.aspect; if (this.lab.run(ms / 1000)) this.view.draw(); return; }
    let scale = this.pace;
    if (this.config.online) scale = 1; // both machines must advance at the same rate
    else if (this.slow > 0) { this.slow -= ms / 1000; scale *= this.slowScale + (1 - this.slowScale) * Math.max(0, 1 - this.slow * 5) ** 2; }
    const frames = (ms / FRAME) * scale;
    this.acc += frames;
    let n = 0;
    while (this.acc >= 1 && n < 6) { if (!this.tick()) { this.acc = Math.min(this.acc, 1); break; } this.acc--; n++; }
    if (this.acc >= 1) this.acc = 0; // hopelessly slow device: drop time instead of spiralling
    this.view.render(this.prev, this.state, this.acc, frames, (ms / 1000) * scale);
  }

  /** Draws the current state once: a canvas that changes its size while the fight is paused is empty. */
  redraw() { this.view.render(this.prev, this.state, 1, 0, 0); }

  dispose() {
    this.disposed = true;
    if (this.config.online && this.netHandlers) {
      const t = this.config.online.transport;
      if (t.onInput === this.netHandlers.onInput) t.onInput = null;
      if (t.onCheck === this.netHandlers.onCheck) t.onCheck = null;
    }
    cancelAnimationFrame(this.raf);
    // one that has never started has taken neither of them, and somebody else may have them by now
    if (this.raf) { this.gr.onResize = null; input.end(); }
    this.view?.dispose();
  }
}
