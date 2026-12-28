import { Color, Group, Matrix4, type Object3D, Quaternion, type Scene, Vector3 } from 'three';
import { otherHand, strokeOf } from '@/game/animation/aim';
import { type Limb, strikingLimb } from '@/game/animation/Animator';
import { Body, type BodyFrame, type Impact } from '@/game/animation/Body';
import { loadMotion } from '@/game/animation/motion';
import { CharacterModel, type Expression } from '@/game/characters/CharacterModel';
import type { CharacterConfig } from '@/game/characters/types';
import type { FighterDef, FighterState, MoveDef, PropId } from '@/game/combat/types';
import { ContactShadow } from '@/game/effects/Fx';
import { createProp, HELD, type PropInstance } from '@/game/effects/props';
import { floats, heldLength, putAway } from '@/game/effects/props/held';
import { anchors, limbEnd, OPPOSITE, readAnchors } from '@/game/effects/skills/anchors';
import type { Anchors } from '@/game/effects/skills/look';
import { lookOf } from '@/game/effects/skills/looks';
import { markActor } from './PlanarReflection';
import type { QualityProfile } from './quality';

export interface FighterFrame extends BodyFrame { face?: Partial<Expression> }

const va = new Vector3(), vb = new Vector3(), vc = new Vector3(), outer = new Vector3(), WHITE = new Color('#fff'), vRim = new Color(), qa = new Quaternion(), qb = new Quaternion();
/** Joints that can rest on the floor and how high they are when they do. */
const SUPPORT: [joint: string, rest: number][] = [['foot_l', 0.09], ['foot_r', 0.09], ['calf_l', 0.07], ['calf_r', 0.07], ['head', 0.13]];

/** One visible fighter: model, pose, face, held props, limb trails and edge light. */
export class FighterView {
  readonly model: CharacterModel;
  readonly group = new Group();
  readonly def: FighterDef;
  readonly cfg: CharacterConfig;
  readonly body: Body;
  private shadow = new ContactShadow();
  private held = new Map<PropId, { inst: PropInstance; box: Group; mount: boolean }>();
  private grip = { l: new Group(), r: new Group() };
  private shown: PropId | null = null;
  private pop = 0;
  private flash = 0;
  private flashColor = new Color();
  private rim = new Color();
  private accent = new Color();
  private face: Expression = { angry: 0.2, pain: 0, smile: 0, blink: 0, open: 0 };
  private hurt = 0;
  private nextBlink = 2;
  private drift = { x: 0, y: 0, toX: 0, toY: 0, next: 0 };
  private focus = new Vector3();
  /** where the bones are now, for effects that hang on them */
  readonly at: Anchors;

  static async load(cfg: CharacterConfig, def: FighterDef, outfit: number, side: 0 | 1, q: QualityProfile): Promise<FighterView> {
    const [model] = await Promise.all([CharacterModel.load(cfg, outfit, q), loadMotion()]);
    return new FighterView(model, cfg, def, side);
  }

  private constructor(model: CharacterModel, cfg: CharacterConfig, def: FighterDef, side: 0 | 1) {
    this.model = model;
    this.cfg = cfg;
    this.def = def;
    this.group.add(model.root);
    this.body = new Body(cfg, def, model.rig, model.height, side, this.group, model.root);
    this.makeGrips(); this.accent.set(cfg.accent);
    markActor(this.group);
    this.at = anchors(this.body.facing, model.height);
  }

  addTo(scene: Scene) { scene.add(this.group, this.shadow.mesh); }

  /** Props are mounted in a palm frame: y runs from the little finger to the index finger, z along the fingers. */
  private makeGrips() {
    for (const s of ['l', 'r'] as const) {
      const hand = this.model.bone(`hand_${s}`), { fingers } = this.model.rig.arms, y = va.copy(fingers.axis(s, 'thumb')), z = vb.copy(fingers.axis(s, 'along')), g = this.grip[s];
      g.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(vc.crossVectors(y, z), y, z));
      g.position.fromArray(fingers.rest(s).hold as number[]);
      hand.add(g);
    }
  }

  /** The frame in which things are held by the pose's left or right hand; a body that faces left is mirrored. */
  palm(hand: 'l' | 'r'): Group { return this.grip[(hand === 'r') === this.direction > 0 ? 'r' : 'l']; }
  /** World position of a joint after the last update. */
  joint(name: string, out = new Vector3()): Vector3 { return out.copy(this.model.rig.joint(name)).applyMatrix4(this.model.root.matrixWorld); }
  /** interpolated position on stage */
  get x(): number { return this.body.x; }
  get y(): number { return this.body.y; }
  get eye(): number { return this.body.eye; }
  /** Body height the camera should keep in frame. */
  get height(): number { return this.model.height; }
  get direction(): 1 | -1 { return this.body.facing; }

  onHit(e: Impact, by: FighterView, color: string) { this.body.struck(e, by.body); by.body.met(); this.flash = e.heavy ? 1 : 0.65; this.flashColor.set(color).lerp(WHITE, 0.3); this.hurt = e.heavy ? 1 : 0.6; }
  onBlock(e: Pick<Impact, 'y' | 'heavy'>, by: FighterView) { this.body.blocked(e); by.body.met(); this.flash = 0.35; this.flashColor.set('#7fb4ff'); }
  /** The raised hand of a counter has stopped a blow of `by`. Returns where. */
  onCatch(by: FighterView): Vector3 { return this.body.catches(by.body); }
  pulse(color: string, k = 1) { this.flash = k; this.flashColor.set(color); }

  private showProp(id: PropId | null, floating: boolean, dt: number, time: number) {
    if (id && id !== this.shown) {
      if (this.shown) this.held.get(this.shown)!.box.visible = false;
      this.shown = id;
      this.pop = 0;
      if (!this.held.has(id)) {
        const inst = createProp(id, this.cfg.accent), box = new Group(), m = HELD[id];
        if (m && !floating) { inst.object.scale.setScalar(m.scale); inst.object.rotation.set(...m.rotation); inst.object.position.set(...m.position); }
        inst.object.traverse((o: Object3D) => { o.castShadow = true; });
        box.add(inst.object);
        markActor(box);
        this.held.set(id, { inst, box, mount: !!m && !floating });
      }
    }
    if (!this.shown) return;
    const h = this.held.get(this.shown)!;
    // nothing vanishes from one picture to the next: it shrinks in the hand
    this.pop = Math.min(1, this.pop + (id ? dt : -dt) * 9);
    if (this.pop <= 0 && !id) { h.box.visible = false; this.shown = null; return; }
    const e = 1 + 1.7 * (this.pop - 1) ** 3 + 0.7 * (this.pop - 1) ** 2; // small overshoot
    h.box.visible = true;
    h.box.scale.setScalar(Math.max(0.001, e));
    h.inst.update?.(time);
    if (h.mount) {
      const g = this.direction < 0 ? this.grip.l : this.grip.r, { tool } = this.body;
      if (h.box.parent !== g) g.add(h.box);
      // a tool with a way of its own is only carried by the hand
      if (tool.k > 0) h.box.quaternion.copy(g.getWorldQuaternion(qa)).invert().multiply(this.model.root.getWorldQuaternion(qb)).multiply(tool.turn); else if (id) h.box.quaternion.identity();
      // hands that hold it closer to its head: the shaft comes out further on their other side
      if (tool.k > 0 || id) h.box.position.set(0, tool.k > 0 ? -tool.slid : 0, 0).applyQuaternion(h.box.quaternion);
    } else {
      if (h.box.parent !== this.group) this.group.add(h.box);
      h.box.position.set(this.direction * 0.62, 1.2 + Math.sin(time * 3) * 0.03, 0.12);
      h.box.rotation.y = this.direction * 0.7;
    }
  }

  update(i: FighterFrame) {
    const { cur: f, alpha, dt, time } = i, xf = i.transform;
    this.body.update(i);
    this.model.root.visible = xf.visible;

    // --- props
    const m: MoveDef | undefined = !i.scene && f.state === 'ATTACKING' && f.move ? this.def.moves[f.move] : undefined;
    const mf = Math.max(0, f.mf - 1 + (i.freeze > 0 ? 1 : alpha));
    let prop: PropId | null = null;
    if (m?.prop && mf > 3 && mf < putAway(m)) prop = m.prop;
    // what the other one has caught is still in their hands
    if (this.body.tool.caught && this.body.captor) prop = this.body.tool.prop;
    const floating = !!m && floats(m);
    this.showProp(prop, floating, dt, time);
    this.anchor(m, mf, prop);

    // --- light on the body
    const g = this.model.glow;
    this.flash = Math.max(0, this.flash - dt * 9);
    g.uHitC.value.copy(this.flashColor).multiplyScalar(this.flash * this.flash * 0.13);
    this.rim.setRGB(0, 0, 0);
    const beat = 0.75 + 0.25 * Math.sin(time * 9);
    // an ultimate brings light enough of its own
    if ((f.buffAtk > 0 || f.buffDef > 0) && !m?.flash) this.rim.copy(this.accent).multiplyScalar(1.1 * beat);
    const look = lookOf(m), own = look && (look.tint?.main ?? this.accent), guarded = !!m?.armor && mf >= m.armor[0] - 3 && mf <= m.armor[1], waits = m?.kind === 'counter' || !!m?.counterWindow;
    if (own && (guarded || waits)) this.rim.add(vRim.copy(own).multiplyScalar(waits ? 0.75 * beat : 1.1));
    else if (guarded) this.rim.setRGB(this.rim.r + 1.6, this.rim.g + 1.2, this.rim.b + 0.5);
    else if (waits) this.rim.setRGB(this.rim.r + 0.5 * beat, this.rim.g + 0.9 * beat, this.rim.b + 1.5 * beat);
    if (f.state === 'DODGING') this.rim.setRGB(0.35, 0.5, 0.8);
    g.uRimC.value.lerp(this.rim, Math.min(1, dt * 14));

    this.updateFace(i, m, mf, dt, time);
    this.updateEyes(i, dt, time);
    this.shadow.mesh.visible = xf.visible;
    if (xf.visible) this.ground(xf.sx);
  }

  /** The limb that strikes at frame `mf`, for somebody who faces right. */
  private striker(m: MoveDef, mf: number): Limb { const l = strikingLimb(m, this.cfg); return m.hits.length > 1 && otherHand(m, strokeOf(m, mf)) ? OPPOSITE[l] : l; }
  private anchor(m: MoveDef | undefined, mf: number, prop: PropId | null) {
    const a = this.at, l = m ? this.striker(m, mf) : 'hand_r';
    readAnchors(a, this.body, l);
    this.limbEnd(l, prop, m?.anim); a.tip.copy(outer); a.held = prop ?? l;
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
    const { tool } = this.body;
    // a long tool meets the opponent somewhere along its length
    if (tool.k > 0 && tool.near) { out.copy(tool.touched ? tool.touch : tool.close); return true; }
    this.limbEnd(this.striker(m, f.mf), m.prop ?? null, m.anim);
    out.copy(outer);
    return true;
  }

  /** Puts the point somebody strikes with into `outer`. */
  private limbEnd(l: Limb, prop: PropId | null, anim?: string) {
    // something that is simply held ends where it was made to end
    if (prop && HELD[prop] && l.startsWith('hand') && anim !== 'shoulder' && this.body.tool.k <= 0) outer.set(0, heldLength(prop), 0).applyMatrix4(((l === 'hand_l') === (this.direction > 0) ? this.grip.l : this.grip.r).matrixWorld);
    else limbEnd(this.body, l, anim, !!prop && !!HELD[prop], outer);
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
    const f = i.cur, d = this.drift, dazed = f.state === 'DIZZY' || f.state === 'KNOCKDOWN' || f.state === 'DEFEAT';
    if (time > d.next) {
      const k = dazed ? 0.22 : 0.035;
      d.toX = (Math.random() * 2 - 1) * k; d.toY = (Math.random() * 2 - 1) * k * 0.7;
      d.next = time + (dazed ? 0.5 + Math.random() * 0.8 : 0.35 + Math.random() * 1.4);
    }
    const k = 1 - Math.exp(-dt * (dazed ? 5 : 45));
    d.x += (d.toX - d.x) * k; d.y += (d.toY - d.y) * k;
    this.focus.set(i.target.x, i.target.eye, i.target.z ?? 0.05);
    this.model.updateMotion(this.focus, d.x, d.y, i.freeze > 0 ? 0 : dt, this.body.rig.floor);
  }

  dispose() {
    this.group.removeFromParent(); this.shadow.mesh.removeFromParent();
    this.shadow.dispose(); this.model.dispose();
  }
}
