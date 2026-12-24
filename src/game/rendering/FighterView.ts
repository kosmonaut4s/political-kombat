import { Color, Group, Matrix4, type Object3D, Quaternion, type Scene, Vector3 } from 'three';
import { Animator, type Limb, strikingLimb } from '@/game/animation/Animator';
import type { Timing } from '@/game/animation/clips';
import { loadMotion } from '@/game/animation/motion';
import { CharacterModel, type Expression } from '@/game/characters/CharacterModel';
import type { CharacterConfig } from '@/game/characters/types';
import { moveLength } from '@/game/combat/baseMoves';
import type { FighterDef, FighterState, HitLevel, MoveDef, PropId } from '@/game/combat/types';
import { ContactShadow, FX_COLOR, SwingTrail } from '@/game/effects/Fx';
import { createProp, HELD, type PropInstance } from '@/game/effects/props';
import { markActor } from './PlanarReflection';
import type { QualityProfile } from './quality';

export interface ViewTransform {
  /** added to the simulated position */
  x: number; y: number; z: number;
  /** extra rotation of the whole body: yaw in radians, pitch around the hips */
  yaw: number; pitch: number;
  /** slapstick deformation */
  sx: number; sy: number;
  visible: boolean;
}
export const identityTransform = (): ViewTransform => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, sx: 1, sy: 1, visible: true });

export interface FighterFrame {
  prev: FighterState;
  cur: FighterState;
  alpha: number;
  /** simulation frames that passed since the last picture (0 during hit-stop) */
  df: number;
  dt: number;
  time: number;
  /** hit-stop frames left */
  freeze: number;
  target: { x: number; eye: number };
  scene: { clip: string; frame: number; attack?: Timing } | null;
  transform: ViewTransform;
  face?: Partial<Expression>;
}

const SCREEN_LIMB: Record<Limb, Limb> = { hand_l: 'hand_r', hand_r: 'hand_l', foot_l: 'foot_r', foot_r: 'foot_l' };
const va = new Vector3(), vb = new Vector3(), vc = new Vector3(), inner = new Vector3(), outer = new Vector3(), WHITE = new Color('#fff');
/** Joints that can rest on the floor and how high they are when they do. */
const SUPPORT: [joint: string, rest: number][] = [['foot_l', 0.09], ['foot_r', 0.09], ['calf_l', 0.07], ['calf_r', 0.07], ['head', 0.13]];
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

/** One visible fighter: model, pose, face, held props, limb trails and edge light. */
export class FighterView {
  readonly model: CharacterModel;
  readonly group = new Group();
  readonly def: FighterDef;
  readonly cfg: CharacterConfig;
  /** interpolated position on stage */
  x = 0;
  y = 0;
  eye: number;
  private anim: Animator;
  private trail = new SwingTrail();
  private shadow = new ContactShadow();
  private yaw: number;
  private facing: 1 | -1;
  private held = new Map<PropId, { inst: PropInstance; box: Group; mount: boolean }>();
  private grip = { l: new Group(), r: new Group() };
  private shown: PropId | null = null;
  private pop = 0;
  private flash = 0;
  private flashColor = new Color();
  private rim = new Color();
  private face: Expression = { angry: 0.2, pain: 0, smile: 0, blink: 0, open: 0 };
  private hurt = 0;
  private nextBlink = 2;
  private lastMove = '';
  private drift = { x: 0, y: 0, toX: 0, toY: 0, next: 0 };
  private focus = new Vector3();

  static async load(cfg: CharacterConfig, def: FighterDef, outfit: number, side: 0 | 1, q: QualityProfile): Promise<FighterView> {
    const [model] = await Promise.all([CharacterModel.load(cfg, outfit, q), loadMotion()]);
    return new FighterView(model, cfg, def, side);
  }

  private constructor(model: CharacterModel, cfg: CharacterConfig, def: FighterDef, side: 0 | 1) {
    this.model = model;
    this.cfg = cfg;
    this.def = def;
    this.anim = new Animator(cfg, def);
    this.facing = side ? -1 : 1;
    this.yaw = (this.facing * Math.PI) / 2;
    this.eye = model.height * 0.93;
    this.group.add(model.root);
    this.makeGrips();
    markActor(this.group);
  }

  addTo(scene: Scene) { scene.add(this.group, this.trail.mesh, this.shadow.mesh); }

  /** Props are mounted in a palm frame: y runs from the little finger to the index finger, z along the fingers. */
  private makeGrips() {
    for (const s of ['l', 'r'] as const) {
      const hand = this.model.bone(`hand_${s}`), idx = this.model.bone(`index_01_${s}`).position, pinky = this.model.bone(`pinky_01_${s}`).position, mid = this.model.bone(`middle_01_${s}`).position;
      const y = va.copy(idx).sub(pinky).normalize(), z = vb.copy(mid).addScaledVector(y, -mid.dot(y)).normalize(), x = vc.crossVectors(y, z);
      const g = this.grip[s];
      g.quaternion.copy(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)));
      g.position.copy(mid).multiplyScalar(0.88);
      hand.add(g);
    }
  }

  /** World position of a joint after the last update. */
  joint(name: string, out = new Vector3()): Vector3 { return out.copy(this.model.rig.joint(name)).applyMatrix4(this.model.root.matrixWorld); }
  /** Body height the camera should keep in frame. */
  get height(): number { return this.model.height; }
  get direction(): 1 | -1 { return this.facing; }

  onHit(level: HitLevel, heavy: boolean, color: string) { this.anim.onHit(level, heavy); this.flash = heavy ? 1 : 0.65; this.flashColor.set(color).lerp(WHITE, 0.55); this.hurt = heavy ? 1 : 0.6; }
  onBlock() { this.anim.onBlock(); this.flash = 0.35; this.flashColor.set('#7fb4ff'); }
  pulse(color: string, k = 1) { this.flash = k; this.flashColor.set(color); }

  private showProp(id: PropId | null, floating: boolean, dt: number, time: number) {
    if (id !== this.shown) {
      if (this.shown) this.held.get(this.shown)!.box.visible = false;
      this.shown = id;
      this.pop = 0;
      if (id && !this.held.has(id)) {
        const inst = createProp(id, this.cfg.accent), box = new Group(), m = HELD[id];
        if (m && !floating) { inst.object.scale.setScalar(m.scale); inst.object.rotation.set(...m.rotation); inst.object.position.set(...m.position); }
        inst.object.traverse((o: Object3D) => { o.castShadow = true; });
        box.add(inst.object);
        markActor(box);
        this.held.set(id, { inst, box, mount: !!m && !floating });
      }
    }
    if (!id) return;
    const h = this.held.get(id)!;
    this.pop = Math.min(1, this.pop + dt * 9);
    const e = 1 + 1.7 * (this.pop - 1) ** 3 + 0.7 * (this.pop - 1) ** 2; // small overshoot
    h.box.visible = true;
    h.box.scale.setScalar(Math.max(0.001, e));
    h.inst.update?.(time);
    if (h.mount) {
      const g = this.facing < 0 ? this.grip.l : this.grip.r;
      if (h.box.parent !== g) g.add(h.box);
    } else {
      if (h.box.parent !== this.group) this.group.add(h.box);
      h.box.position.set(this.facing * 0.62, 1.2 + Math.sin(time * 3) * 0.03, 0.12);
      h.box.rotation.y = this.facing * 0.7;
    }
  }

  update(i: FighterFrame) {
    const { cur: f, prev, alpha, df, dt, time } = i, xf = i.transform;
    const jump = Math.abs(f.x - prev.x) > 0.5, a = i.freeze > 0 || jump ? 1 : alpha;
    this.x = prev.x + (f.x - prev.x) * a;
    this.y = prev.y + (f.y - prev.y) * a;
    if (f.facing !== this.facing) { this.facing = f.facing; this.anim.flip(); this.model.rig.settle(); }
    const want = (this.facing * Math.PI) / 2;
    this.yaw = jump ? want : damp(this.yaw, want, 17, dt);

    const shake = i.freeze > 0 && (f.state === 'HITSTUN' || f.state === 'LAUNCHED' || f.state === 'BLOCKSTUN') ? Math.sin(time * 190) * Math.min(0.03, 0.007 * i.freeze) : 0;
    const dist = Math.max(0.5, Math.abs(i.target.x - this.x));
    const gaze = Math.max(-22, Math.min(22, (Math.atan2(this.eye + this.y - i.target.eye, dist) * 180) / Math.PI)) * 0.75;
    const pose = this.anim.update({ f, df, alpha: i.freeze > 0 ? 1 : alpha, time, scene: i.scene, gaze });
    const root = this.model.root;
    this.model.setPose(pose, this.facing < 0, dt);
    this.group.position.set(this.x + shake + xf.x, this.y + xf.y, xf.z);
    root.visible = xf.visible;
    root.rotation.set(0, this.yaw + xf.yaw, 0);
    root.position.set(0, 0, 0);
    if (xf.pitch) {
      // tumble around the hips instead of the feet
      const h = this.model.height * 0.54;
      root.rotation.set(0, 0, -this.facing * xf.pitch);
      root.position.set(-Math.sin(this.facing * xf.pitch) * h, h - Math.cos(xf.pitch) * h, 0);
      root.rotateY(this.yaw + xf.yaw);
    }
    root.scale.set(xf.sx, xf.sy, xf.sx);
    this.group.updateMatrixWorld(true);

    // --- attack dressing: props and trails
    const m: MoveDef | undefined = !i.scene && f.state === 'ATTACKING' && f.move ? this.def.moves[f.move] : undefined;
    const mf = Math.max(0, f.mf - 1 + (i.freeze > 0 ? 1 : alpha));
    let prop: PropId | null = null;
    if (m?.prop && mf > 3 && mf < moveLength(m) - m.recovery * 0.35) prop = m.prop;
    const floating = !!m && (m.anim === 'powerup' || m.anim === 'shoulder');
    this.showProp(prop, floating, dt, time);
    const tag = m ? `${m.id}${f.chain}` : '';
    const strong = !!m && (m.kind === 'heavy' || m.kind === 'special' || m.kind === 'air');
    if (m && (m.hits.length > 0 || m.kind === 'heavy') && mf >= m.startup - 4 && mf <= m.startup + m.active + 1) {
      if (this.lastMove !== tag) { this.lastMove = tag; this.trail.start(m.fx && m.fx !== 'light' && m.fx !== 'heavy' ? FX_COLOR[m.fx] : this.cfg.accent); }
      this.limbPoints(strikingLimb(m, this.cfg), prop);
      // during hit-stop the limb stands still, so the ribbon only fades
      this.trail.update(df > 0, inner, outer, dt, strong ? 1.5 : 0.8);
    } else {
      if (!m) this.lastMove = '';
      this.trail.update(false, inner, outer, dt, strong ? 1.5 : 0.8);
    }

    // --- light on the body
    const g = this.model.glow;
    this.flash = Math.max(0, this.flash - dt * 9);
    g.uHitC.value.copy(this.flashColor).multiplyScalar(this.flash * this.flash * 0.9);
    this.rim.setRGB(0, 0, 0);
    const beat = 0.75 + 0.25 * Math.sin(time * 9);
    if (f.buffAtk > 0) this.rim.setRGB(1.9 * beat, 0.5 * beat, 0.12 * beat);
    if (f.buffDef > 0) this.rim.setRGB(this.rim.r + 0.15 * beat, this.rim.g + 0.75 * beat, this.rim.b + 1.9 * beat);
    if (m?.armor && mf >= m.armor[0] - 3 && mf <= m.armor[1]) this.rim.setRGB(this.rim.r + 1.6, this.rim.g + 1.2, this.rim.b + 0.5);
    if (m?.kind === 'counter' || m?.counterWindow) this.rim.setRGB(this.rim.r + 0.5 * beat, this.rim.g + 0.9 * beat, this.rim.b + 1.5 * beat);
    if (f.state === 'DODGING') this.rim.setRGB(0.35, 0.5, 0.8);
    g.uRimC.value.lerp(this.rim, Math.min(1, dt * 14));

    this.updateFace(i, m, mf, dt, time);
    this.updateEyes(i, dt, time);
    this.shadow.mesh.visible = xf.visible;
    if (xf.visible) this.ground(xf.sx);
  }

  /** Lays the soft shadow under whatever is close to the floor: the feet of a standing figure, the whole length of a lying one. */
  private ground(scale: number) {
    const hip = this.joint('pelvis', va);
    let x0 = 0, x1 = 0, z0 = 0, z1 = 0, low = hip.y - 0.12;
    for (const [name, rest] of SUPPORT) {
      const p = this.joint(name, vb), y = p.y - rest, w = Math.max(0, Math.min(1, 1 - y / 0.75)), x = (p.x - hip.x) * w, z = (p.z - hip.z) * w;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); low = Math.min(low, y);
    }
    this.shadow.update(hip.x + (x0 + x1) / 2, hip.z + (z0 + z1) / 2, Math.max(0, low), x1 - x0 + 0.6 * scale, z1 - z0 + 0.55 * scale, 0.78);
  }

  /** World position of the fist, foot or prop that is striking right now. */
  strikePoint(f: FighterState, out: Vector3): boolean {
    const m = f.state === 'ATTACKING' && f.move ? this.def.moves[f.move] : undefined;
    if (!m || m.hits.length === 0 || m.kind === 'grab') return false;
    this.limbPoints(strikingLimb(m, this.cfg), m.prop ?? null);
    out.copy(outer);
    return true;
  }

  private limbPoints(l: Limb, prop: PropId | null) {
    const limb = this.facing < 0 ? SCREEN_LIMB[l] : l, s = limb.slice(-1);
    if (limb.startsWith('hand')) {
      this.joint(`lowerarm_${s}`, va); this.joint(limb, vb);
      if (prop && HELD[prop]) {
        const g = s === 'l' ? this.grip.l : this.grip.r;
        outer.set(0, HELD[prop]!.position[1] + HELD[prop]!.scale * 0.45, 0).applyMatrix4(g.matrixWorld);
        inner.copy(vb).lerp(outer, 0.45);
      } else { outer.copy(vb).addScaledVector(va.sub(vb), -0.42); inner.copy(vb).addScaledVector(va, 0.5); }
    } else {
      this.joint(`calf_${s}`, va); this.joint(limb, vb);
      outer.copy(vb).addScaledVector(va.sub(vb), -0.3); inner.copy(vb).addScaledVector(va, 0.45);
    }
  }

  private updateFace(i: FighterFrame, m: MoveDef | undefined, mf: number, dt: number, time: number) {
    const f = i.cur, t: Expression = { angry: 0.32, pain: 0, smile: 0, blink: 0, open: 0 };
    this.hurt = Math.max(0, this.hurt - dt * 1.6);
    switch (f.state) {
      case 'ATTACKING': t.angry = 0.95; if (m && mf > m.startup - 4 && mf < m.startup + m.active + 5) t.open = m.kind === 'light' ? 0.18 : 0.5; break;
      case 'HITSTUN': case 'LAUNCHED': case 'GRABBED': t.pain = 1; t.angry = 0; t.open = 0.42; t.blink = 0.35; break;
      case 'BLOCKSTUN': case 'BLOCKING': t.angry = 0.6; t.pain = 0.25; t.blink = 0.25; break;
      case 'KNOCKDOWN': case 'GETTING_UP': t.pain = 0.7; t.angry = 0.2; t.blink = f.state === 'KNOCKDOWN' ? 0.8 : 0.2; break;
      case 'DIZZY': t.pain = 0.35; t.angry = 0; t.open = 0.22; t.blink = 0.45 + 0.15 * Math.sin(time * 3); break;
      case 'DEFEAT': t.pain = 0.5; t.angry = 0; t.blink = 1; t.open = 0.12; break;
      case 'VICTORY': t.angry = 0; t.smile = 0.85; break;
      default: t.pain = this.hurt * 0.4;
    }
    if (f.hp / f.maxHp < 0.25 && t.pain < 0.3 && f.state !== 'VICTORY') { t.pain = 0.3; t.open = Math.max(t.open, 0.12 + 0.08 * Math.sin(time * 5)); }
    if (i.face) Object.assign(t, i.face);
    if (time > this.nextBlink) { if (time > this.nextBlink + 0.13) this.nextBlink = time + 1.6 + Math.random() * 3.4; else t.blink = 1; }
    const k = 1 - Math.exp(-dt * 18);
    for (const n of ['angry', 'pain', 'smile', 'blink', 'open'] as const) this.face[n] += (t[n] - this.face[n]) * (n === 'blink' ? Math.min(1, k * 2) : k);
    this.model.setFace(this.face);
  }

  /** The eyes stay on the opponent, with the small jumps real eyes make while they fixate something. */
  private updateEyes(i: FighterFrame, dt: number, time: number) {
    if (!this.model.motion) return;
    const f = i.cur, d = this.drift, dazed = f.state === 'DIZZY' || f.state === 'KNOCKDOWN' || f.state === 'DEFEAT';
    if (time > d.next) {
      const k = dazed ? 0.22 : 0.035;
      d.toX = (Math.random() * 2 - 1) * k; d.toY = (Math.random() * 2 - 1) * k * 0.7;
      d.next = time + (dazed ? 0.5 + Math.random() * 0.8 : 0.35 + Math.random() * 1.4);
    }
    const k = 1 - Math.exp(-dt * (dazed ? 5 : 45));
    d.x += (d.toX - d.x) * k; d.y += (d.toY - d.y) * k;
    this.focus.set(i.target.x, i.target.eye, 0.05);
    this.model.updateMotion(this.focus, d.x, d.y, i.freeze > 0 ? 0 : dt);
  }

  dispose() {
    this.group.removeFromParent(); this.trail.mesh.removeFromParent(); this.shadow.mesh.removeFromParent();
    this.trail.dispose(); this.shadow.dispose(); this.model.dispose();
  }
}
