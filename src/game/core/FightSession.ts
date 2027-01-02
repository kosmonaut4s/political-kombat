import { AiController } from '@/game/ai/AiController';
import { getArena } from '@/game/arenas';
import type { ArenaId } from '@/game/arenas/types';
import { audio, type MusicId } from '@/game/audio/AudioManager';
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
import { Ledger, type Settled } from '@/game/net/Ledger';
import { STAMP_FRAME } from '@/game/net/protocol';
import { Rollback } from '@/game/net/Rollback';
import { rulesStamp } from '@/game/net/stamp';
import type { NetTransport } from '@/game/net/transport';
import { type FightHost, FightView } from '@/game/rendering/FightView';
import type { GameRenderer } from '@/game/rendering/GameRenderer';
import { giveBack, lend, SkillLab } from './SkillLab';

export type Control = 'human' | 'cpu' | 'dummy' | 'remote';
/** Online private-room fight: this machine plays `side`, the peer's inputs arrive over the transport. */
export interface OnlineConfig {
  side: 0 | 1; transport: NetTransport;
  /** both have loaded the match and it begins */
  onMeet?: () => void;
  /** the other side calculates with other values */
  onVersion?: () => void;
  onDesync?: () => void;
  /** nothing has moved for a while because the other side cannot be heard */
  onStall?: (stalled: boolean) => void;
}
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
  /** what the place adds, after every step; never online, where both machines would have to know of it */
  rule?: (s: MatchState) => void;
}
/** Receives every simulated frame. Implementations write to the DOM directly, React is not involved. */
export interface FightObserver {
  /** `sure`: only online, where the past can still change: the frames that have become final, for everything that counts */
  onFrame(s: MatchState, events: SimEvent[], sure?: readonly Settled[]): void;
  onOver(s: MatchState): void;
}
export interface SessionOptions { feel: CameraFeel; reducedMotion: boolean; /** the fight takes place in this world instead of its arena */ host?: FightHost; onProgress?(ratio: number, label: string): void }

const FRAME = 1000 / 60;
/** milliseconds without a single step after which the player is told what the match is waiting for */
const STALL = 500;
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
  /** which choice of the quality level the picture goes back to, see GameRenderer.chosen */
  private chosen = 0;
  private changing: Promise<boolean> | null = null;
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
  private ledger = new Ledger();
  private lastCheck = -1;
  private begun = false;
  private waits = false;
  private knocks = 0;
  private tune: MusicId = 'street';
  /** milliseconds since the last step of an online fight */
  private still = 0;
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
      const onInput = (from: number, masks: number[], ack: number) => { this.rollback?.receive(from, masks, ack); if (this.rollback) this.state = this.rollback.state; };
      const onCheck = (frame: number, hash: number) => {
        if (frame === STAMP_FRAME) { if (hash !== rulesStamp()) net.onVersion?.(); return; }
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
    audio.voices(this.configs.map((c) => c.voice));
    audio.signatures(this.configs.map((c) => c.id));
    // the three great ones have a tune of their own, and so has whoever was behind a mask
    const boss = this.config.rules.boss?.some(Boolean), mighty = this.configs[1].boss && (boss || !!o.host);
    audio.prepare(this.tune = mighty ? 'crisis' : boss ? 'boss' : (o.host?.meta ?? getArena(arena)).music);
    this.chosen = this.gr.chosen;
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
    audio.music(this.tune, 0.8);
    this.view.onEvents([{ t: 'phase', phase: this.state.phase, round: 1 }], this.state);
    this.observer?.onFrame(this.state, [{ t: 'phase', phase: this.state.phase, round: 1 }]);
    this.gr.onResize = () => this.refresh();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  /** Somebody has chosen another quality level by hand since the picture was built. One that AUTO has chosen waits for the end of the round, see ease: nobody has asked for it, and it takes a moment. */
  private get outdated(): boolean { return (this.missed || this.chosen !== this.gr.chosen) && this.view.quality !== this.gr.quality; }
  /** The level could not be loaded. Whoever closes the settings again gets another try. */
  private missed = false;
  /** A new picture is needed or already on its way. */
  get turning(): boolean { return !!this.changing || this.outdated; }
  /** Shows the same moment on that level. The match has to stand still meanwhile. False when something could not be loaded; then the picture stays as it was. */
  change(): Promise<boolean> {
    return this.changing ??= (async () => {
      let well = true;
      // while one level is being loaded another one may be chosen
      while (this.outdated && !this.disposed) {
        this.chosen = this.gr.chosen; this.missed = false;
        try { await this.view.change(); well = true; } catch (e) { console.warn('Die neue Grafikstufe ließ sich nicht laden.', e); well = false; }
      }
      this.chosen = this.gr.chosen; this.missed = !well;
      if (!this.disposed) this.refresh();
      return well;
    })().finally(() => { this.changing = null; });
  }

  /** Between two rounds: has AUTO gone down a level since the picture was built, it is built for that one now. Online nobody can wait for it, and where it could not be loaded once, the fight goes on as it is. */
  ease(): Promise<boolean> | null {
    if (this.config.online || this.missed || this.changing || this.gr.setting !== 'AUTO' || this.view.quality === this.gr.quality) return null;
    this.chosen = -1; return this.change();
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
  tick(human?: [number, number]): boolean {
    if (this.config.online && this.rollback) return this.tickOnline(human);
    human ??= input.poll();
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
  private tickOnline(human?: [number, number]): boolean {
    const net = this.config.online!, rb = this.rollback!;
    // whoever has loaded faster would otherwise be ahead of the other one for the whole match; until both are there, each knocks ten times a second
    if (!rb.met) { input.wait(); if (this.knocks++ % 6 === 0) this.send(); return false; }
    if (!this.begun) { this.begun = true; net.transport.sendCheck(STAMP_FRAME, rulesStamp()); net.onMeet?.(); }
    // waiting for the other side it goes on saying what it knows. What is pressed meanwhile is kept for the first frame afterwards, and the way out stays open
    if (!rb.ready) { input.wait(); if (this.knocks++ % 3 === 0) this.send(); return false; }
    let mask = (human ?? input.poll())[0];
    const s = this.state, fresh = mask & ~this.held;
    this.held = mask;
    if ((s.phase === 'intro' && s.pf > 20 || s.phase === 'finisher' && s.pf > 45) && fresh & ATTACKS) mask |= Btn.SKIP;
    if (s.phase === 'over' && s.pf > 20 && fresh & ATTACKS) this.view.finale?.skip();
    this.prev = cloneState(this.state);
    rb.advance(mask);
    this.send();
    this.state = rb.state;
    this.inputs[0] = rb.last[0]; this.inputs[1] = rb.last[1];
    const checkFrame = rb.confirmed - (rb.confirmed % 30);
    if (checkFrame > this.lastCheck) {
      const hash = rb.checksum(checkFrame);
      if (hash !== null) { this.lastCheck = checkFrame; net.transport.sendCheck(checkFrame, hash); }
    }
    const { news, sure } = this.ledger.read(rb);
    this.react(news, this.state, sure);
    return true;
  }
  private send() { const { from, masks } = this.rollback!.packet(); this.config.online!.transport.sendInput(from, masks, this.rollback!.confirmed); }
  /** Online: the other side is gone. A match that is decided is played to its end without it; false when it is still open. */
  goOnAlone(): boolean {
    const rb = this.rollback;
    if (!rb || rb.sure.winner < 0) return false;
    rb.alone(); return true;
  }
  private advance(masks: [number, number]) {
    const s = this.state;
    this.inputs[0] = masks[0]; this.inputs[1] = masks[1];
    this.prev = cloneState(s);
    step(s, masks, this.env);
    this.config.rule?.(s);
    this.react(s.events, s);
  }

  private react(events: SimEvent[], s: MatchState, sure?: readonly Settled[]) {
    // online everybody sits at a machine of their own, with the first controller
    const side = this.config.online?.side, pad = (i: 0 | 1, strength: number, ms: number) => { if (side === undefined) input.rumble(i, strength, ms); else if (side === i) input.rumble(0, strength, ms); };
    this.view.onEvents(events, s);
    playFightSounds(events, s, { hz: [this.configs[0].voice, this.configs[1].voice], def: this.env.def });
    for (const e of events) {
      if (e.t === 'ko') { this.slow = 0.95; this.slowScale = 0.24; }
      else if (e.t === 'parry') { this.slow = 0.2; this.slowScale = 0.35; }
      else if (e.t === 'phase' && e.phase === 'announce' && s.round > 1) audio.music(this.tune, 0.6);
      if (e.t === 'hit') { pad(e.by ? 0 : 1, e.heavy ? 0.9 : 0.4, e.heavy ? 180 : 70); if (e.heavy) pad(e.by, 0.4, 90); }
    }
    if (s.frame % 20 === 0) {
      const low = Math.min(s.f[0].hp / s.f[0].maxHp, s.f[1].hp / s.f[1].maxHp);
      audio.setIntensity(s.phase === 'fight' ? Math.min(1, 0.25 + (1 - low) * 0.75) : 0.5);
    }
    this.observer?.onFrame(s, events, sure);
    // the result comes when the winner and the loser have had their picture
    if (s.phase === 'over' && !this.over && (this.view.finale ? this.view.finale.over : ++this.overFrames > 150)) { this.over = true; this.observer?.onOver(s); }
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    // with no menu open, as while a new picture is being made, Start on a controller still has to open it
    if (this.paused) { input.wait(); this.last = now; return; }
    this.gr.tick(now, this.work);
    const from = performance.now();
    this.picture(now);
    this.work = performance.now() - from;
  };
  private picture(now: number) {
    // a picture can have been announced before the moment at which the fight began or went on, when much was to be done in between: time never runs backwards
    const ms = Math.min(100, Math.max(0, now - this.last));
    this.last = now;
    if (this.lab) { this.lab.aspect = this.gr.aspect; if (this.lab.run(ms / 1000)) this.view.draw(); return; }
    let scale = this.pace;
    if (this.rollback) scale = this.rollback.pace; // no slow motion: both machines must show the same moment
    else if (this.slow > 0) { this.slow -= ms / 1000; scale *= this.slowScale + (1 - this.slowScale) * Math.max(0, 1 - this.slow * 5) ** 2; }
    const frames = (ms / FRAME) * scale;
    // while there is nothing to go on with, the picture stays on the newest moment, and the time that passes is not made up for
    this.acc = this.waits ? 1 : this.acc + frames;
    this.waits = false;
    let n = 0;
    while (this.acc >= 1 && n < 6) { if (!this.tick()) { this.waits = true; this.acc = 1; break; } this.acc--; n++; }
    if (this.acc >= 1 && !this.waits) this.acc = 0; // hopelessly slow device: drop time instead of spiralling
    if (this.begun) {
      this.still = n ? 0 : this.still + ms;
      if (this.still > STALL !== this.stalled) { this.stalled = !this.stalled; this.config.online!.onStall?.(this.stalled); }
    }
    this.view.render(this.prev, this.state, this.acc, frames, (ms / 1000) * scale);
  }

  private refresh() { if (this.lab) this.lab.refresh(); else if (this.paused) this.redraw(); }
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
