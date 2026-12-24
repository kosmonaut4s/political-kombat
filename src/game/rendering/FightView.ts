import { Color, type FogExp2, Group, Scene, Vector3 } from 'three';
import { getArena, loadArena } from '@/game/arenas';
import type { ArenaId, ArenaInstance, ArenaMeta } from '@/game/arenas/types';
import type { SfxId } from '@/game/audio/AudioManager';
import { type CameraFeel, FightCamera, type Shot } from '@/game/camera/FightCamera';
import type { CharacterConfig } from '@/game/characters/types';
import type { FighterDef, MatchState, Phase, PropId, SimEvent } from '@/game/combat/types';
import { Fx, FX_COLOR } from '@/game/effects/Fx';
import { createProp, type PropInstance } from '@/game/effects/props';
import { FighterView, identityTransform, type ViewTransform } from './FighterView';
import { FinisherDirector, type Scene as ActScene } from './FinisherDirector';
import type { GameRenderer } from './GameRenderer';
import { HitboxOverlay } from './HitboxOverlay';
import { PlanarReflection } from './PlanarReflection';
import { defaultPost, type PostParams } from './PostPipeline';
import type { QualityProfile } from './quality';

export interface ViewFighter { cfg: CharacterConfig; def: FighterDef; outfit: number }
export interface FightViewOptions {
  arena: ArenaId;
  fighters: [ViewFighter, ViewFighter];
  feel: CameraFeel;
  /** softens flashes and shaking (accessibility) */
  reducedMotion: boolean;
  sound(id: SfxId, gain?: number, pan?: number): void;
  progress?(ratio: number, label: string): void;
}

interface Shot3 { p: Vector3; t: Vector3 }
const INTRO_SPLIT = 84;
/** How a prop travels: turned out of the flight direction (radians), modelled `along` +x instead of facing the viewer, tumbling, `foot`: its lowest point when it slides over the ground. */
const FLIGHT: Partial<Record<PropId, { yaw: number; along?: boolean; spin?: number; size?: number; foot?: number }>> = {
  soundwave: { yaw: -0.35, along: true }, wave: { yaw: -0.35, along: true }, longtable: { yaw: -0.1, along: true, size: 1.2, foot: 0.17 }, puck: { yaw: 0 },
  files: { yaw: 0.75, spin: 6 }, passport: { yaw: 0.75, spin: 6 }, brake: { yaw: 0.75, spin: 6 }, mug: { yaw: 0.75, spin: 6 }, mic: { yaw: 0.4, spin: 9 },
};
const other = (i: 0 | 1): 0 | 1 => (i ? 0 : 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const point = new Vector3();

/** Everything visible in a fight. Reads simulation states and events, never writes them. */
export class FightView {
  readonly scene = new Scene();
  readonly camera = new FightCamera();
  readonly fx: Fx;
  readonly fighters: [FighterView, FighterView];
  readonly arena: ArenaInstance;
  readonly meta: ArenaMeta;
  readonly quality: QualityProfile;
  private gr: GameRenderer;
  private o: FightViewOptions;
  private refl: PlanarReflection | null;
  private post: PostParams;
  private basePost: PostParams;
  private stage = new Group();
  private shots = new Map<number, { inst: PropInstance; box: Group; spin: number; ground?: number }>();
  private xf: [ViewTransform, ViewTransform] = [identityTransform(), identityTransform()];
  private director: FinisherDirector | null = null;
  private time = 0;
  private excitement = 0.2;
  private flash = new Color(0, 0, 0);
  private radial = 0;
  private aberration = 0;
  private grey = 0;
  private phase: Phase = 'intro';
  private snap = true;
  private overAt = 0;
  private lastAura = 0;
  private boxes: HitboxOverlay | null = null;
  /** how far each fighter has turned from the opponent towards the audience, 0..1 */
  private turn: [number, number] = [0, 0];
  /** hits of the last simulated frames; drawn once the striking limb has reached its new place */
  private impacts: { e: Extract<SimEvent, { t: 'hit' | 'block' }>; dir: 1 | -1 }[] = [];

  static async create(gr: GameRenderer, o: FightViewOptions): Promise<FightView> {
    const q = gr.quality, meta = getArena(o.arena);
    const refl = q.reflection ? new PlanarReflection(q.reflection, q.reflectWorld) : null;
    let done = 0;
    const step = <T>(p: Promise<T>, label: string): Promise<T> => p.then((v) => { o.progress?.(++done / 4, label); return v; });
    const [arena, a, b] = await Promise.all([
      step(loadArena(o.arena, { renderer: gr.gl, q, reflection: refl }), meta.name),
      step(FighterView.load(o.fighters[0].cfg, o.fighters[0].def, o.fighters[0].outfit, 0, q), o.fighters[0].cfg.shortName),
      step(FighterView.load(o.fighters[1].cfg, o.fighters[1].def, o.fighters[1].outfit, 1, q), o.fighters[1].cfg.shortName),
    ]);
    const view = new FightView(gr, o, meta, arena, [a, b], refl);
    await view.warmUp();
    o.progress?.(1, '');
    return view;
  }

  private constructor(gr: GameRenderer, o: FightViewOptions, meta: ArenaMeta, arena: ArenaInstance, fighters: [FighterView, FighterView], refl: PlanarReflection | null) {
    this.gr = gr; this.o = o; this.meta = meta; this.arena = arena; this.fighters = fighters; this.refl = refl; this.quality = gr.quality;
    this.fx = new Fx(gr.quality, meta.wet);
    const s = this.scene;
    s.environment = arena.environment; s.environmentIntensity = arena.envIntensity; s.background = arena.background; s.fog = arena.fog as FogExp2 | null;
    s.add(arena.root, this.stage, this.fx.group);
    for (const f of fighters) f.addTo(s);
    const k = arena.key, q = gr.quality;
    k.castShadow = q.shadow > 0;
    if (q.shadow) {
      k.shadow.mapSize.setScalar(q.shadow); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.018; k.shadow.radius = 2.2;
      Object.assign(k.shadow.camera, { left: -5.2, right: 5.2, top: 4.2, bottom: -3, near: 0.5, far: 24 });
      k.shadow.camera.updateProjectionMatrix();
    }
    arena.onSound = (id, gain, pan) => o.sound(id, gain, pan);
    this.camera.configure(arena.camera);
    this.camera.feel = { ...o.feel, shake: o.feel.shake * (o.reducedMotion ? 0.25 : 1) };
    this.basePost = { ...defaultPost(), ...arena.post };
    this.post = { ...this.basePost, center: this.basePost.center.clone(), flash: new Color(0, 0, 0) };
    for (const f of fighters) this.preload(f);
  }

  /** Builds projectile models up front so that the first special does not stutter. */
  private preload(f: FighterView) {
    for (const m of Object.values(f.def.moves)) if (m.projectile) createProp(m.projectile.prop, f.cfg.accent);
  }

  private async warmUp() {
    this.camera.update({ x: -1.35, y: 0, height: 1.8 }, { x: 1.35, y: 0, height: 1.8 }, this.gr.aspect, 0.016, true);
    await this.gr.gl.compileAsync(this.scene, this.camera.cam);
  }

  get cinematic(): boolean { return this.director !== null; }

  /** Shows the collision boxes (training). */
  showBoxes(on: boolean) {
    if (on && !this.boxes) { this.boxes = new HitboxOverlay(); this.scene.add(this.boxes.mesh); }
    if (!on) { this.boxes?.dispose(); this.boxes = null; }
  }

  // ---------------------------------------------------------------- events
  /** Called once per simulated frame, before the picture is drawn. */
  onEvents(events: SimEvent[], s: MatchState) {
    const fx = this.fx, cam = this.camera, soft = this.o.reducedMotion ? 0.35 : 1;
    for (const e of events) {
      switch (e.t) {
        case 'hit': {
          const v = other(e.by);
          this.impacts.push({ e, dir: s.f[v].x >= s.f[e.by].x ? 1 : -1 });
          this.fighters[v].onHit(e.level, e.heavy, FX_COLOR[e.fx]);
          cam.shake(e.heavy ? 0.52 : 0.2);
          if (e.heavy) { cam.punch(0.75); this.aberration = Math.max(this.aberration, 0.011 * soft); }
          this.excitement = Math.min(1, this.excitement + (e.heavy ? 0.22 : 0.06));
          if (e.heavy && Math.random() < 0.45) fx.papers(e.x, e.y, 3);
          break;
        }
        case 'block': { const v = other(e.by); this.impacts.push({ e, dir: s.f[v].x >= s.f[e.by].x ? 1 : -1 }); this.fighters[v].onBlock(); cam.shake(0.13); break; }
        case 'armor': fx.block(e.x, e.y, s.f[e.who].facing * -1); this.fighters[e.who].pulse('#ffd36a', 0.8); cam.shake(0.25); break;
        case 'parry': { const f = s.f[e.who]; fx.parry(f.x + f.facing * 0.4, 1.25, this.fighters[e.who].cfg.accent); cam.punch(1); cam.shake(0.3); this.aberration = 0.012 * soft; this.excitement = Math.min(1, this.excitement + 0.3); break; }
        case 'tech': fx.block((s.f[0].x + s.f[1].x) / 2, 1.2, 1); cam.shake(0.2); break;
        case 'special': {
          const f = this.fighters[e.who], st = s.f[e.who];
          fx.sparkle(st.x, st.y + 1.1, f.cfg.accent, 14); fx.wave('face', f.cfg.accent, st.x, st.y + 1.1, 0, 0.3, 1.7, 0.3, 1.1); fx.flash(f.cfg.accent, st.x, 1.3, 0.9, 9); f.pulse(f.cfg.accent, 0.5);
          break;
        }
        case 'jump': case 'land': case 'dodge': if (this.quality.particles > 0.4 || e.t === 'land') fx.dust(s.f[e.who].x, e.t === 'land' ? 0.7 : 0.45, e.t === 'dodge' ? -s.f[e.who].dir * s.f[e.who].facing : 0); break;
        case 'fall': fx.dust(s.f[e.who].x, 1.5); cam.shake(0.42); break;
        case 'teleport': { const f = s.f[e.who], p = this.fighters[e.who]; fx.vanish(p.x, 0, p.cfg.accent); fx.vanish(f.x, 0, p.cfg.accent); break; }
        case 'heal': fx.aura(s.f[e.who].x, 0, 1.8, '#8dff9a', 26); this.fighters[e.who].pulse('#8dff9a', 0.7); break;
        case 'buff': fx.aura(s.f[e.who].x, 0, 1.8, this.fighters[e.who].cfg.accent, 26); fx.wave('floor', this.fighters[e.who].cfg.accent, s.f[e.who].x, 0.03, 0, 0.3, 2.4, 0.5, 1.6); this.fighters[e.who].pulse(this.fighters[e.who].cfg.accent, 0.8); break;
        case 'fury': {
          const p = this.fighters[e.who], c = p.cfg.accent, x = s.f[e.who].x;
          fx.aura(x, 0, 1.9, c, 34); fx.wave('face', c, x, 1.1, 0, 0.4, 2.6, 0.45, 1.8); fx.flash(c, x, 1.3, 1.3, 13); p.pulse(c, 1);
          cam.punch(1); cam.shake(0.5); this.aberration = Math.max(this.aberration, 0.014 * soft); this.radial = Math.max(this.radial, 0.06 * soft); this.excitement = 1;
          break;
        }
        case 'shock': {
          const x = s.f[e.who].x, c = this.fighters[e.who].cfg.accent;
          fx.wave('floor', c, x, 0.03, 0, 0.3, 5.2, 0.5, 2.4); fx.wave('floor', '#fff4dc', x, 0.04, 0, 0.2, 3.6, 0.36, 1.6); fx.flash(c, x, 0.4, 1.4, 12); fx.dust(x, 2);
          cam.shake(0.85); this.aberration = Math.max(this.aberration, 0.012 * soft);
          break;
        }
        case 'spawn': this.spawn(e.id, s); break;
        case 'expire': this.expire(e.id, e.x, e.y); break;
        case 'phase': this.onPhase(e.phase); break;
        case 'ko': this.excitement = 1; this.radial = 0.09 * soft; this.flash.setRGB(0.32 * soft, 0.3 * soft, 0.28 * soft); this.grey = 1; cam.shake(0.8); cam.punch(1); break;
        case 'finisher': this.startFinisher(e.by, e.index, s); break;
        default: break;
      }
    }
  }

  private onPhase(p: Phase) {
    this.phase = p;
    if (p === 'announce') { this.camera.setShot(null); this.snap = this.snap || this.time > 1; this.clearShots(); this.xf = [identityTransform(), identityTransform()]; }
    if (p === 'over') {
      this.overAt = this.time;
      if (this.director) {
        const d = this.director, i = this.loserIndex;
        this.xf[i] = { ...d.loserXf };
        this.after = i ? [d.winner, d.loser] : [d.loser, d.winner];
        this.endFinisher();
      } else this.after = [null, null];
    }
  }
  private loserIndex: 0 | 1 = 1;
  private crouched = 0;
  /** what both were doing when the finisher ended: they go on with it instead of starting over */
  private after: [ActScene | null, ActScene | null] = [null, null];

  private startFinisher(by: 0 | 1, index: number, s: MatchState) {
    const w = this.fighters[by], l = this.fighters[other(by)], def = w.cfg.finishers[index];
    this.loserIndex = other(by);
    this.clearShots();
    this.director?.dispose();
    this.director = new FinisherDirector(def, {
      fx: this.fx, camera: this.camera, group: this.stage, winnerX: s.f[by].x, loserX: s.f[other(by)].x, winnerHeight: w.height, loserHeight: l.height, victory: w.cfg.victory,
      sound: (id, gain) => this.o.sound(id, gain),
    });
  }
  private endFinisher() { this.director?.dispose(); this.director = null; this.radial = 0; }

  private spawn(id: number, s: MatchState) {
    const p = s.proj.find((q) => q.id === id);
    if (!p) return;
    const f = this.fighters[p.owner], d = f.def.moves[p.move].projectile!, inst = createProp(d.prop, f.cfg.accent), box = new Group();
    inst.object.scale.setScalar(Math.max(d.w, d.h) * 1.25);
    inst.object.traverse((o) => { o.castShadow = true; });
    box.add(inst.object);
    box.position.set(p.x, p.y, 0);
    const way = d.overTarget ? undefined : FLIGHT[d.prop], yaw = way?.yaw ?? 0.75;
    box.rotation.y = way?.along && p.dir < 0 ? Math.PI - yaw : p.dir * yaw;
    if (way?.size) inst.object.scale.multiplyScalar(way.size);
    this.stage.add(box);
    this.shots.set(id, { inst, box, spin: d.overTarget ? 0.6 : way?.spin ?? 0, ground: way?.foot === undefined ? undefined : way.foot * inst.object.scale.y });
    this.fx.sparkle(p.x, p.y, f.cfg.accent, 8);
    this.fx.flash(f.cfg.accent, p.x, p.y, 0.8, 10);
  }
  private expire(id: number, x: number, y: number) {
    const h = this.shots.get(id);
    if (!h) return;
    h.box.removeFromParent();
    this.shots.delete(id);
    if (Math.abs(x) < 7) { this.fx.sparkle(x, y, '#ffffff', 8); this.fx.dust(x, 0.4); }
  }
  private clearShots() { for (const h of this.shots.values()) h.box.removeFromParent(); this.shots.clear(); }

  // ---------------------------------------------------------------- picture
  /**
   * @param prev simulation state before the current one
   * @param alpha progress between both, 0..1
   * @param df simulation frames shown since the last picture
   */
  render(prev: MatchState, cur: MatchState, alpha: number, df: number, dt: number) { this.advance(prev, cur, alpha, df, dt); this.draw(); }

  /** Moves models, effects and camera without drawing. */
  advance(prev: MatchState, cur: MatchState, alpha: number, df: number, dt: number) {
    this.time += dt;
    const t = this.time, [A, B] = this.fighters;
    const pf = Math.max(0, cur.pf - 1 + (cur.freeze > 0 ? 1 : alpha)), frozen = cur.freeze > 0;
    const w = this.loserIndex === 1 ? 0 : 1;
    if (this.director) {
      this.director.update(pf, dt);
      this.radial = Math.max(this.radial, this.director.radial * (this.o.reducedMotion ? 0.3 : 1));
      this.xf[this.loserIndex] = this.director.loserXf;
      this.turn[w] = this.director.turn;
    } else for (const i of [0, 1] as const) {
      const goal = cur.phase === 'intro' ? 0.55 : cur.phase === 'over' && cur.roundWinner === i ? 1 : 0;
      this.turn[i] += (goal - this.turn[i]) * (this.snap ? 1 : Math.min(1, dt * 6));
    }
    this.xf[0].yaw = this.turned(0); this.xf[1].yaw = this.turned(1);
    for (const i of [0, 1] as const) {
      const f = this.fighters[i], o = this.fighters[other(i)];
      let scene = null, face;
      if (cur.phase === 'intro') { const start = i ? INTRO_SPLIT - 12 : 4; scene = { clip: f.cfg.intro, frame: Math.max(0, pf - start) * 1.15 }; if (pf > start + 40) face = { angry: 0.7 }; }
      else if (this.director) { const isW = i === w; scene = isW ? this.director.winner : this.director.loser; face = isW ? this.director.winnerFace : this.director.loserFace; }
      else if (cur.phase === 'over' && this.after[i]) { const a = this.after[i]; scene = { clip: a.clip, frame: a.frame + (t - this.overAt) * 60 }; }
      f.update({ prev: prev.f[i], cur: cur.f[i], alpha, df: frozen ? 0 : df, dt, time: t, freeze: cur.freeze, target: { x: o.x, eye: o.eye + o.y }, scene, transform: this.xf[i], face });
    }

    for (const { e, dir } of this.impacts) {
      let x = e.x, y = e.y;
      if (this.fighters[e.by].strikePoint(cur.f[e.by], point)) { x = Math.max(e.x - 0.22, Math.min(e.x + 0.22, point.x)); y = lerp(e.y, point.y, 0.85); }
      if (e.t === 'hit') this.fx.hit(e.fx, x, y, dir, e.heavy, this.fighters[e.by].cfg.accent); else this.fx.block(x, y, dir);
    }
    this.impacts.length = 0;

    for (const p of cur.proj) {
      const h = this.shots.get(p.id);
      if (!h) continue;
      const q = prev.proj.find((r) => r.id === p.id) ?? p, x = lerp(q.x, p.x, alpha), y = lerp(q.y, p.y, alpha);
      h.box.position.set(x, h.ground ?? y, 0);
      if (h.spin) h.inst.object.rotation.z -= p.dir * h.spin * dt;
      h.inst.update?.(t);
      if (Math.random() < dt * 45 * this.quality.particles) this.fx.particles.emit({ sprite: 'dot', x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.4, z: (Math.random() - 0.5) * 0.3, vx: -p.dir * 0.6, vy: 0.2, size: 0.06 + Math.random() * 0.1, grow: 0.1, life: 0.3 + Math.random() * 0.3, color: this.fighters[p.owner].cfg.accent, power: 2.4 });
    }
    if (t - this.lastAura > 0.09) {
      this.lastAura = t;
      for (const i of [0, 1] as const) { const f = cur.f[i], v = this.fighters[i]; if (f.buffAtk > 0) this.fx.aura(v.x, v.y, 1.7, '#ff7a30', 1); if (f.fury > 0) { this.fx.aura(v.x, v.y, 1.8, v.cfg.accent, 2); this.fx.aura(v.x, v.y, 1.5, '#ff4326', 1); } if (f.buffDef > 0) this.fx.aura(v.x, v.y, 1.7, '#5fa8ff', 1); if (f.state === 'DIZZY') this.stars(v); }
    }
    this.fx.update(dt);
    this.boxes?.update(cur, [A.def, B.def]);

    this.excitement += ((cur.phase === 'over' || cur.phase === 'finisher' ? 0.75 : 0.18) - this.excitement) * Math.min(1, dt * 0.7);
    const mid = (A.x + B.x) / 2;
    this.arena.update({ t, dt, focusX: mid, excitement: this.excitement });
    const k = this.arena.key, off = this.arena.keyOffset;
    k.position.set(mid + off[0], off[1], off[2]); k.target.position.set(mid, 0.8, 0); k.target.updateMatrixWorld();

    this.frameCamera(cur, pf, dt);
    this.grade(cur, dt);
  }

  draw() {
    this.gr.beginFrame();
    this.refl?.render(this.gr.gl, this.scene, this.camera.cam, this.arena.floor);
    this.gr.render(this.scene, this.camera.cam, this.post, this.time);
  }

  private turned(i: 0 | 1): number {
    const spin = this.director && i === this.loserIndex ? this.director.loserXf.yaw : 0;
    return spin || -this.fighters[i].direction * this.turn[i] * 0.95;
  }

  private stars(v: FighterView) {
    const p = v.joint('head'), a = this.time * 5;
    for (let i = 0; i < 2; i++) this.fx.particles.emit({ sprite: 'flare', x: p.x + Math.cos(a + i * 3.14) * 0.24, y: p.y + 0.26, z: p.z + Math.sin(a + i * 3.14) * 0.24, size: 0.13, grow: 0.5, life: 0.22, color: '#ffe26a', power: 2.2 });
  }

  /** Camera position relative to a fighter; `side` flips the composition for the right-hand fighter. */
  private portrait(v: FighterView, side: 1 | -1, p: [number, number, number], aim: [number, number], fov: number): Shot {
    const s: Shot3 = { p: new Vector3(v.x + side * p[0], v.y + p[1], p[2]), t: new Vector3(v.x + side * aim[0], v.y + v.height * aim[1], 0) };
    return { position: s.p, target: s.t, fov };
  }

  private frameCamera(cur: MatchState, pf: number, dt: number) {
    const cam = this.camera, [A, B] = this.fighters;
    if (cur.phase === 'intro') {
      const second = pf >= INTRO_SPLIT, u = second ? (pf - INTRO_SPLIT) / (170 - INTRO_SPLIT) : pf / INTRO_SPLIT;
      cam.setShot(second ? this.portrait(B, -1, [1.35 - u * 0.3, 1.02 + u * 0.12, 2.05 - u * 0.25], [0.18, 0.73], 31) : this.portrait(A, 1, [1.35 - u * 0.3, 1.02 + u * 0.12, 2.05 - u * 0.25], [0.18, 0.73], 31), pf < 2 || (second && pf < INTRO_SPLIT + 1.5));
    } else if (cur.phase === 'over' && !this.director) {
      const i = cur.roundWinner >= 0 ? (cur.roundWinner as 0 | 1) : 0, v = this.fighters[i], u = Math.min(1, (this.time - this.overAt) / 7);
      // the picture follows a winner who dances close to the ground
      const low = Math.max(0, 0.9 - v.joint('head').y / v.height);
      this.crouched += (low - this.crouched) * Math.min(1, dt * 2.5);
      const c = this.crouched;
      cam.setShot(cur.roundWinner < 0 ? null : this.portrait(v, v.direction, [1.25 - u * 0.75, 0.78 + u * 0.2, 2.85 - u * 0.35 + c * 2.6], [0.05, 0.62 - c * 0.62], 33));
    } else if (!this.director && cur.phase !== 'finisher') cam.setShot(null);
    const body = (v: FighterView) => ({ x: v.x, y: v.y, height: v.height });
    cam.update(body(A), body(B), this.gr.aspect, dt, this.snap);
    this.snap = false;
  }

  private grade(cur: MatchState, dt: number) {
    const p = this.post, b = this.basePost;
    this.radial = Math.max(0, this.radial - dt * 0.35);
    this.aberration = Math.max(0, this.aberration - dt * 0.05);
    this.grey = Math.max(0, this.grey - dt * 0.75);
    this.flash.multiplyScalar(Math.max(0, 1 - dt * 8));
    p.radial = this.radial; p.aberration = this.aberration;
    p.flash.copy(this.flash);
    if (this.director) { const f = this.director.flash; p.flash.setRGB(p.flash.r + f.r * (this.o.reducedMotion ? 0.3 : 1), p.flash.g + f.g * (this.o.reducedMotion ? 0.3 : 1), p.flash.b + f.b * (this.o.reducedMotion ? 0.3 : 1)); }
    const finish = cur.phase === 'finish' ? 1 : 0;
    p.saturation = b.saturation * (1 - 0.55 * this.grey - 0.18 * finish);
    p.contrast = b.contrast + 0.08 * this.grey;
    p.vignette = b.vignette + 0.28 * finish + 0.12 * this.grey;
  }

  /** Short hint for the frame-rate overlay and tests. */
  get activePhase(): Phase { return this.phase; }

  dispose() {
    this.endFinisher(); this.clearShots(); this.showBoxes(false);
    for (const f of this.fighters) f.dispose();
    this.fx.dispose(); this.arena.key.dispose(); this.arena.dispose(); this.refl?.dispose();
    this.scene.environment = null; this.scene.background = null; this.scene.clear();
  }
}
