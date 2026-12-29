import { AdditiveBlending, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, ShaderMaterial, type SkinnedMesh, Vector3 } from 'three';
import type { Timing } from '@/game/animation/clips';
import type { SfxId } from '@/game/audio/AudioManager';
import type { FightCamera, Shot } from '@/game/camera/FightCamera';
import { identityTransform, type ViewTransform } from '@/game/animation/Body';
import type { Expression } from '@/game/characters/CharacterModel';
import type { FinisherDef } from '@/game/characters/types';
import type { Fx } from '@/game/effects/Fx';
import { createProp, type PropInstance } from '@/game/effects/props';

export interface Scene { clip: string; frame: number; attack?: Timing }
export interface FinisherContext {
  fx: Fx;
  camera: FightCamera;
  group: Group;
  /** starting positions; the fighters stand 2 m apart */
  winnerX: number;
  loserX: number;
  winnerHeight: number;
  loserHeight: number;
  victory: string;
  sound(id: SfxId, gain?: number): void;
  /** Draws the blow in the look of the finisher. */
  strike(x: number, y: number, k: number): void;
}

/** From this frame on nothing new happens: whoever has lost lies, sticks or is gone for good, and the winner has turned to the audience. */
const SETTLED = 282;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (f: number, a: number, b: number) => clamp((f - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const out3 = (t: number) => 1 - (1 - t) ** 3;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Choreographs the six kinds of cinematic endings. Everything is slapstick: nobody bleeds or breaks. */
export class FinisherDirector {
  winner: Scene = { clip: 'stand', frame: 0 };
  loser: Scene | null = null;
  readonly loserXf: ViewTransform = identityTransform();
  /** the winner steps up to the opponent for blows that need the reach of an arm */
  readonly winnerXf: ViewTransform = identityTransform();
  /** what effects go by: 0..1 while the blow is prepared, frames since it landed (below 0 before that), and its place */
  readonly beat = { p: 0, since: -999, x: 0 };
  /** 0..1: the winner turns from the opponent towards the audience */
  turn = 0;
  winnerFace: Partial<Expression> = {};
  loserFace: Partial<Expression> = {};
  /** 0..1 radial blur and flash, consumed by the view */
  radial = 0;
  readonly flash = new Color(0, 0, 0);
  private last = -1;
  private prop: PropInstance | null = null;
  private extra: { mesh: Mesh; dispose(): void }[] = [];
  private orbiters: PropInstance[] = [];
  private def: FinisherDef;
  private c: FinisherContext;
  private dir: 1 | -1;
  private time = 0;
  /** 1, or by how much the pictures of the winner step back, because ears, horns or a hat end well above the height of its body */
  private tall = 1;

  constructor(def: FinisherDef, c: FinisherContext) {
    this.def = def;
    this.c = c;
    this.dir = c.loserX >= c.winnerX ? 1 : -1;
    // the height of a figure ends at its skull; where its model ends, only its meshes say, and they stand next to the stage
    let top = Infinity;
    c.group.parent?.traverse((o) => {
      if (o.userData.height !== c.winnerHeight) return;
      let y = 0;
      o.traverse((m) => { const p = (m as SkinnedMesh).isSkinnedMesh && (m as SkinnedMesh).geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) y = Math.max(y, p.getY(i)); });
      // of two figures of the same height the lower one counts: for a winner of ordinary height nothing changes, whoever it beats
      top = Math.min(top, y);
    });
    // hair ends within 4 %, and for it nothing changes; anything more is shown like the hair of a politician, which ends at 95 % of the height
    if (top < Infinity && top > c.winnerHeight * 1.04) this.tall = (top / c.winnerHeight) * 1.05;
    c.sound('finisherStart');
  }

  /** True once when the timeline passes `at`. */
  private cue(f: number, at: number) { return this.last < at && f >= at; }
  /** Shot in stage coordinates mirrored so that the winner is always on the left of the composition. */
  private shot(o: 'w' | 'l' | 'm', p: [number, number, number], t: [number, number, number], fov: number, roll = 0): Shot {
    const c = this.c, x = o === 'w' ? c.winnerX + this.winnerXf.x : o === 'l' ? c.loserX : (c.winnerX + c.loserX) / 2, d = this.dir, k = o === 'w' ? this.tall : 1;
    return { position: new Vector3(x + d * p[0] * k, p[1] * k, p[2] * k), target: new Vector3(x + d * t[0] * k, t[1] * k, t[2] * k), fov, roll: roll * d };
  }
  private cam(f: number, from: number, s: Shot) { this.c.camera.setShot(s, this.cue(f, from) || from === 0 ? this.last < from : false); }

  update(f: number, dt: number) {
    this.time += dt;
    this.radial = Math.max(0, this.radial - dt * 1.8);
    this.flash.multiplyScalar(Math.max(0, 1 - dt * 7));
    this.winnerFace = f < 110 ? { angry: 1, open: f > 60 && f < 120 ? 0.5 : 0.1 } : { smile: 0.9, angry: 0 };
    this[this.def.kind](f, dt);
    this.prop?.update?.(this.time);
    for (const o of this.orbiters) o.update?.(this.time);
    this.last = f;
  }

  /** The film is over. When it has been cut short, both are at once where it would have left them, without the noise it makes on the way there; the answer is true then. */
  end(): boolean {
    if (this.last >= SETTLED) return false;
    this.last = SETTLED; this[this.def.kind](SETTLED, 0);
    return true;
  }

  private bang(x: number, y: number, k: number) {
    const { camera, sound, strike } = this.c;
    strike(x, y, k);
    camera.shake(1);
    this.radial = 0.16;
    this.flash.set(this.def.color).multiplyScalar(0.3).addScalar(0.1);
    sound('finisherHit');
  }
  /** Energy gathers until frame `until`; the blow lands at frame `hit` at the place `at`. The look of the finisher draws it. */
  private charge(f: number, until: number, hit = until, at = this.c.loserX) {
    this.beat.p = seg(f, 0, hit); this.beat.since = f - hit; this.beat.x = at;
    if (f < until) this.c.camera.shake(0.03 + seg(f, 0, until) * 0.05);
  }
  /** The winner covers the last metre with a quick step, so that the blow really lands. `gap` is the distance at contact. */
  private approach(f: number, from: number, hit: number, gap: number) { const { winnerX: w, loserX: l } = this.c, way = Math.max(0, Math.abs(l - w) - gap), u = seg(f, from, hit); this.winnerXf.x = this.dir * way * u * u * (3 - 2 * u); }
  private spawnProp(scale: number): PropInstance {
    if (!this.prop) {
      this.prop = createProp(this.def.prop ?? 'raute', this.def.color);
      this.prop.object.scale.setScalar(scale);
      this.prop.object.traverse((o) => { o.castShadow = true; });
      this.c.group.add(this.prop.object);
    }
    return this.prop;
  }
  private crash(x: number, k = 1) { this.c.fx.dust(x, 2.4 * k); this.c.fx.wave('#ffffff', x, 0.3, 2.6 * k, 0.45, 0.8); this.c.camera.shake(0.75 * k); this.c.sound('fall'); }
  /** The loser flies from frame `from` to `to`, `far` metres back and `high` metres up, lands on the back and slides on with the speed that is left. */
  private hurl(f: number, from: number, to: number, far: number, high: number, lifted = 0) {
    const x = this.loserXf, u = seg(f, from, to), n = to - from, end = far * 0.75 / n, slide = 38;
    x.x = this.dir * (far * u * (1.25 - 0.25 * u) + (end * slide / 3) * out3(seg(f, to, to + slide)));
    x.y = u < 1 ? lifted * (1 - u) + high * Math.sin(Math.PI * u) : 0;
    this.loser = u < 1 ? { clip: 'thrown', frame: 100 * u } : { clip: 'fallen', frame: f - to };
  }
  private celebrate(f: number, from: number) { if (f >= from) this.winner = { clip: this.c.victory, frame: f - from }; }
  private heroShot(f: number, from: number, to = 330) {
    this.turn = smooth(seg(f, from - 24, from + 14));
    if (f < from) return;
    const u = seg(f, from, to), h = this.c.winnerHeight;
    this.cam(f, from, this.shot('w', [0.95 - u * 0.5, 0.8, 2.85 - u * 0.45], [0.05, h * 0.67, 0], 31, 0.03));
  }

  // ---------------------------------------------------------------- shock wave sends the loser across the stage
  private blast(f: number) {
    const { fx, winnerX: wx, loserX: lx, winnerHeight: h } = this.c, d = this.dir, x = this.loserXf;
    this.winner = { clip: 'powerblast', frame: f };
    this.loser = null;
    this.charge(f, 98, 104, wx + d * 1.1);
    if (f < 52) this.cam(f, 0, this.shot('w', [1.5 - f * 0.006, 0.75, 1.75 - f * 0.008], [0.05, h * 0.72, 0], 30, -0.05));
    else if (f < 104) { const u = seg(f, 52, 104); this.cam(f, 52, this.shot('m', [0.1, 0.62 + u * 0.1, 3.9 - u * 0.7], [0, 0.98, 0], 36, 0.02)); }
    else if (f < 176) { const u = seg(f, 104, 176); this.cam(f, 104, this.shot('l', [1.0 + u * 2.4, 0.95, 5.0], [0.3 + u * 2.5, 1.15, 0], 38, -0.03)); }
    this.loserFace = f < 104 ? { pain: 0.6, open: 0.5, blink: 0 } : { pain: 1, open: 0.8, blink: 0.2 };
    if (f >= 60 && f < 104) { x.y = 0.12 * smooth(seg(f, 60, 100)); x.x = Math.sin(f * 2.7) * 0.014; }
    if (this.cue(f, 104)) { this.bang(wx + d * 1.1, 1.1, 1.25); fx.papers(lx, 1, 22); this.c.sound('ko', 0.6); }
    if (f >= 104) { this.hurl(f, 104, 160, 3.1, 0.75, 0.12); if (f >= 160 && f < 186 && Math.random() < 0.5) fx.dust(lx + x.x, 0.4, d); }
    if (this.cue(f, 160)) this.crash(lx + d * 3.1);
    if (f > 184) this.celebrate(f, 184);
    this.heroShot(f, 190);
  }

  // ---------------------------------------------------------------- one enormous punch, the loser flies off and ploughs through the ground
  private smash(f: number) {
    const { fx, loserX: lx, winnerHeight: h } = this.c, d = this.dir, x = this.loserXf, HIT = 92, LAND = 142;
    this.winner = f < HIT + 78 ? { clip: 'cross', frame: f, attack: { s: HIT, a: 16, r: 62, T: HIT + 78 } } : { clip: 'stand', frame: f - HIT - 78 };
    this.loser = null;
    this.charge(f, HIT - 4, HIT); this.approach(f, HIT - 36, HIT - 4, 0.88);
    if (f < 46) this.cam(f, 0, this.shot('w', [-0.9 + f * 0.004, 0.7, 2.1 - f * 0.008], [0.05, h * 0.66, 0], 33, 0.05));
    else if (f < HIT + 6) { const u = seg(f, 46, HIT + 6); this.cam(f, 46, this.shot('m', [0.25 + 0.35 * u, 0.62 + 0.12 * u, 3.7 - u * 0.5], [0.25 * u, 1.02, 0], 36, -0.03)); }
    else if (f < 196) { const u = seg(f, HIT + 6, LAND), w = seg(f, LAND, 190); this.cam(f, HIT + 6, this.shot('l', [0.7 + 2.3 * u, 0.85 + 0.1 * u, 4.7 - 1.3 * w], [0.3 + 2.5 * u + 0.35 * w, 1.05 - 0.55 * w, 0], 38, -0.03)); }
    this.loserFace = f < HIT ? { pain: 0.5 * seg(f, 40, 80), open: 0.65 * seg(f, 50, 84), blink: 0 } : { pain: 1, open: 0.7, blink: 0.3 };
    if (this.cue(f, HIT - 14)) this.c.sound('whoosh');
    if (this.cue(f, HIT)) { this.bang(lx - d * 0.12, 1.32, 1.15); this.c.sound('hitHeavy'); fx.papers(lx, 1, 14); }
    if (f >= HIT) {
      this.hurl(f, HIT, LAND, 3.0, 0.7);
      // over backwards once, close to the body and fast, then stretched out and slower
      const t = seg(f, HIT, HIT + (LAND - HIT) * 0.78);
      x.pitch = t < 1 ? -2 * Math.PI * (1 - (1 - t) ** 1.35) : 0;
      if (f >= LAND && f < LAND + 32 && Math.random() < 0.6) fx.dust(lx + x.x, 0.6, d);
    }
    if (this.cue(f, LAND)) this.crash(lx + d * 3.0, 1.2);
    // the last pebble, see the look
    if (this.cue(f, HIT + 91)) this.c.sound('tick');
    if (f > 190) this.celebrate(f, 190);
    this.heroShot(f, 196);
  }

  // ---------------------------------------------------------------- something very large falls on the loser
  private drop(f: number) {
    const { fx, group, loserX: lx, winnerHeight: h, loserHeight: lh } = this.c, x = this.loserXf, HIT = 100;
    this.winner = { clip: 'callDown', frame: f };
    this.loser = null;
    this.charge(f, 34, HIT);
    if (f < 40) this.cam(f, 0, this.shot('w', [0.95, 0.45, 2.1 - f * 0.008], [0, h * 0.86, 0], 34, 0.06));
    else if (f < 84) { const u = seg(f, 40, 84); this.cam(f, 40, this.shot('l', [-0.35, 3.7 - u * 0.5, 2.5], [0, 0.95, 0], 34)); }
    else if (f < 210) { const u = seg(f, 84, 210); this.cam(f, 84, this.shot('m', [0.5 + u * 0.5, 0.72, 5.1 - u * 1.2], [0.55 + u * 0.4, 1.15 - u * 0.3, 0], 36)); }
    if (this.cue(f, 34)) {
      const m = new Mesh(new CircleGeometry(1, 40).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false, fog: false }));
      m.position.set(lx, 0.02, 0); m.renderOrder = 3; group.add(m);
      this.extra.push({ mesh: m, dispose: () => { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); } });
      this.c.sound('whoosh', 0.7);
    }
    if (this.extra[0]) { const s = seg(f, 34, HIT), m = this.extra[0].mesh; m.scale.setScalar(0.35 + 0.95 * s); (m.material as MeshBasicMaterial).opacity = f < HIT ? 0.62 * s : 0.62 * (1 - seg(f, 176, 200)); }
    this.loserFace = f < HIT ? { open: 0.75 * seg(f, 40, 70), pain: 0.3, blink: 0 } : { pain: 0.6, blink: 0.6, open: 0.3 };
    if (f > 38 && f < HIT) this.loser = { clip: 'lookup', frame: f - 38 };
    const p = f > 74 && f < 206 ? this.spawnProp(2.5) : this.prop;
    if (p) {
      const u = seg(f, 78, HIT), land = 1.08, o = p.object;
      const face = this.def.prop === 'chart' ? Math.PI - 0.3 : -this.dir * 0.5; // the back of the chart shows falling prices
      if (f < HIT) { o.position.set(lx, land + 9 * (1 - u * u), 0); o.rotation.set(0.25 * (1 - u), face, 0.3 * (1 - u)); }
      else if (f < 176) { const w = Math.exp(-(f - HIT) * 0.07) * Math.sin((f - HIT) * 0.42); o.position.set(lx, land + 0.24 * Math.abs(w), 0); o.rotation.set(0.05 * w, face, 0.12 * w); }
      else { const v = seg(f, 176, 204); o.scale.setScalar(2.5 * Math.max(0.001, 1 - v * v)); o.position.y = land + 0.8 * v; o.rotation.y += 0.25; }
      o.visible = f < 204;
    }
    if (this.cue(f, HIT)) { this.bang(lx, 0.35, 0.9); this.crash(lx, 1.3); fx.papers(lx, 0.6, 20); }
    if (this.cue(f, 198)) { fx.vanish(lx, 0.4, this.def.color); this.c.sound('teleport', 0.7); }
    if (f >= HIT) {
      // pressed flat, later the loser pops back into shape and topples over
      const v = f - 214, back = v < 0 ? 0 : 1 - Math.exp(-v * 0.16) * Math.cos(v * 0.55);
      x.sy = 0.05 + 0.95 * Math.max(0, back); x.sx = 1.5 - 0.5 * Math.min(1.15, Math.max(0, back));
      this.loser = v < 26 ? { clip: 'stand', frame: 0 } : { clip: 'collapse', frame: (v - 26) * 1.2 };
      if (this.cue(f, 214)) this.c.sound('jump');
      if (v >= 26) { x.sx = 1; x.sy = 1; }
      if (this.cue(f, 214 + 26 + 40)) this.crash(lx, 0.5);
    }
    if (f > 236) this.celebrate(f, 236);
    if (f >= 210 && f < 262) this.cam(f, 210, this.shot('l', [0.5, 0.75, 4.3], [0, lh * 0.5, 0], 34));
    this.heroShot(f, 262);
  }

  // ---------------------------------------------------------------- uppercut into orbit, returns head first
  private launch(f: number) {
    const { fx, loserX: lx, winnerHeight: h, loserHeight: lh } = this.c, d = this.dir, x = this.loserXf, HIT = 62, STAR = 122, BACK = 206;
    this.winner = f < 150 ? { clip: 'uppercut', frame: f, attack: { s: HIT, a: 14, r: 60, T: HIT + 74 } } : { clip: 'adjust', frame: f - 150 };
    this.loser = null;
    this.charge(f, HIT - 6, HIT);
    this.approach(f, HIT - 38, HIT - 5, 0.82);
    if (f < HIT + 10) this.cam(f, 0, this.shot('m', [-0.1 + f * 0.004, 0.55, 3.4 - f * 0.014], [0.1, 1.02, 0], 33, -0.04));
    else if (f < STAR + 26) { const u = seg(f, HIT + 10, STAR); this.cam(f, HIT + 10, this.shot('l', [-0.7, 0.35, 3.0], [0.1, 1.6 + 7.5 * u, -1.2 * u], 44, 0.05)); }
    else if (f < BACK - 14) this.cam(f, STAR + 26, this.shot('w', [1.5, 1.35, 2.6], [0.1, h * 0.78, 0], 32));
    else if (f < 262) { const u = seg(f, BACK - 14, 262); this.cam(f, BACK - 14, this.shot('l', [0.5, 0.7, 4.2 - u * 0.7], [0, 0.8, 0], 36)); }
    this.loserFace = { pain: f < HIT ? 0.4 : 1, open: f < HIT ? 0.2 : 0.9, blink: 0 };
    if (this.cue(f, HIT)) { this.bang(lx - d * 0.1, 1.5, 0.75); this.c.sound('hitHeavy'); }
    if (f >= HIT && f < BACK - 10) {
      const u = seg(f, HIT, STAR);
      x.y = 19 * u; x.pitch = -Math.PI * 5 * u; x.x = d * 0.35 * u; x.z = -3.5 * u * u;
      this.loser = { clip: 'thrown', frame: 30 };
      x.visible = f < STAR;
      if (f < HIT + 30 && Math.random() < 0.8) fx.particles.emit({ sprite: 'smoke', additive: false, x: lx + x.x, y: x.y + 0.6, z: x.z, size: 0.5, grow: 2.2, life: 0.7, color: '#9a938a', alpha: 0.4 });
      if (this.cue(f, STAR)) {
        this.c.sound('tick'); this.c.sound('special', 0.35);
        for (const s of [1, 0.6]) fx.particles.emit({ sprite: 'flare', x: lx + d * 0.35, y: 9.1, z: -2.2, size: 1.7 * s, grow: 0.2, life: 0.55, color: s === 1 ? this.def.color : '#ffffff', power: 4, rot: 0.3 });
      }
    }
    if (this.cue(f, BACK - 26)) this.c.sound('whoosh');
    if (f >= BACK - 10) {
      const u = seg(f, BACK - 10, BACK), sink = -lh * 0.52;
      x.visible = true; x.x = 0; x.z = 0; x.pitch = Math.PI;
      const w = f > BACK ? Math.exp(-(f - BACK) * 0.09) * Math.sin((f - BACK) * 0.7) : 0;
      x.y = f < BACK ? 8 * (1 - u * u) + sink * u : sink; x.pitch = Math.PI + w * 0.16;
      this.loser = { clip: 'stuck', frame: f - BACK };
    }
    if (this.cue(f, BACK)) { this.bang(lx, 0.2, 0.8); this.crash(lx, 1.4); fx.papers(lx, 0.4, 14); }
    if (f > 236) this.celebrate(f, 236);
    this.heroShot(f, 262);
  }

  // ---------------------------------------------------------------- whirlwind
  private whirl(f: number, dt: number) {
    const { fx, group, loserX: lx, winnerHeight: h } = this.c, x = this.loserXf, IN = 100, OUT = 232;
    this.winner = f < OUT ? { clip: 'powerblast', frame: Math.min(f, 200) } : { clip: 'stand', frame: 0 };
    this.loser = null;
    this.charge(f, 96, IN);
    if (f < 46) this.cam(f, 0, this.shot('w', [1.4, 0.7, 1.9 - f * 0.008], [0, h * 0.72, 0], 31, 0.04));
    else if (f < OUT) { const a = seg(f, 46, OUT) * 1.3 - 0.5; this.cam(f, 46, this.shot('m', [Math.sin(a) * 6.2 + 0.4, 0.8 + a * 0.3, Math.cos(a) * 6.2], [0.5, 1.55, 0], 38, 0.05 * Math.sin(f * 0.05))); }
    else if (f < 268) this.cam(f, OUT, this.shot('l', [0.5, 0.6, 3.8], [0, 0.8, 0], 35));
    if (this.cue(f, 58)) {
      const mat = new ShaderMaterial({
        uniforms: { uT: { value: 0 }, uC: { value: new Color(this.def.color) }, uK: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
        vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; uniform float uT; void main(){ vUv = uv; vec3 p = position; p.x += sin( uT * 4.0 + p.y * 1.4 ) * 0.12 * p.y; p.z += cos( uT * 3.3 + p.y * 1.7 ) * 0.1 * p.y; vec4 m = modelViewMatrix * vec4( p, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -m.xyz ); gl_Position = projectionMatrix * m; }',
        fragmentShader: 'varying vec2 vUv; varying vec3 vN, vV; uniform float uT, uK; uniform vec3 uC; float h( vec2 p ){ return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); } float n( vec2 p, float w ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float a = mod( i.x, w ), b = mod( i.x + 1.0, w ); return mix( mix( h( vec2( a, i.y ) ), h( vec2( b, i.y ) ), f.x ), mix( h( vec2( a, i.y + 1.0 ) ), h( vec2( b, i.y + 1.0 ) ), f.x ), f.y ); } void main(){ float x = vUv.x * 7.0 + uT * 8.0 + vUv.y * 5.0, a = n( vec2( x, vUv.y * 15.0 ), 7.0 ) * 0.6 + n( vec2( x * 3.0, vUv.y * 42.0 ), 21.0 ) * 0.4; a = smoothstep( 0.45, 0.95, a ); float rim = smoothstep( 0.02, 0.62, abs( dot( normalize( vN ), normalize( vV ) ) ) ); gl_FragColor = vec4( mix( uC * uC, uC + 0.08, a ) * a * rim * uK * smoothstep( 0.0, 0.1, vUv.y ) * ( 1.0 - smoothstep( 0.55, 1.0, vUv.y ) ), 1.0 ); }',
      });
      const m = new Mesh(new CylinderGeometry(1.9, 0.45, 4.4, 40, 24, true).translate(0, 2.2, 0), mat);
      m.position.set(lx, 0, 0); m.renderOrder = 24; group.add(m);
      this.extra.push({ mesh: m, dispose: () => { m.geometry.dispose(); mat.dispose(); } });
      for (let i = 0; i < 4; i++) { const p = createProp(this.def.prop ?? 'files', this.def.color); p.object.scale.setScalar(0.55); group.add(p.object); this.orbiters.push(p); }
      this.c.sound('special');
    }
    const t = this.extra[0];
    const k = smooth(seg(f, 58, IN)) * (1 - smooth(seg(f, OUT - 8, OUT + 8)));
    if (t) { const u = (t.mesh.material as ShaderMaterial).uniforms; u.uT.value = this.time; u.uK.value = k * 1.9; t.mesh.scale.set(0.3 + 0.7 * k, 0.2 + 0.8 * k, 0.3 + 0.7 * k); }
    for (const [i, o] of this.orbiters.entries()) { const a = this.time * 7 + i * 1.57, y = 0.7 + i * 0.62; o.object.position.set(lx + Math.cos(a) * (0.7 + y * 0.35), y + 0.2 * Math.sin(a * 1.3), Math.sin(a) * (0.7 + y * 0.35)); o.object.rotation.set(a, a * 1.3, 0); o.object.scale.setScalar(Math.max(0.001, 0.55 * k)); o.object.visible = k > 0.02; }
    if (k > 0.2) {
      if (Math.random() < dt * 40) { const a = rnd(0, 6.28); fx.particles.emit({ sprite: Math.random() < 0.5 ? 'paper' : 'smoke', additive: false, x: lx + Math.cos(a), y: rnd(0.1, 0.6), z: Math.sin(a), vx: -Math.sin(a) * 4, vy: rnd(2, 5), vz: Math.cos(a) * 4, size: rnd(0.18, 0.4), life: rnd(0.6, 1.2), color: '#c9c6bd', alpha: 0.5, drag: 0.6, spin: 6 }); }
      this.c.camera.shake(0.05);
      if (Math.floor(f / 30) !== Math.floor(this.last / 30)) this.c.sound('whoosh', 0.8);
    }
    this.loserFace = { pain: 0.8, open: 0.9, blink: 0.1 };
    if (f >= 74 && f < OUT + 14) {
      const up = smooth(seg(f, 74, 130)) * (1 - seg(f, OUT, OUT + 14) ** 2);
      // ten full turns, so that nobody snaps round on the floor
      const a = seg(f, 74, 120), b = seg(f, OUT, OUT + 14);
      x.y = 0.95 * up + 0.12 * Math.sin(f * 0.14) * up; x.yaw = (20 * Math.PI * (46 * (a ** 3 - a ** 4 / 2) + clamp(f - 120, 0, OUT - 120) + 14 * (b - b * b / 2))) / (OUT - 90);
      x.pitch = 0.35 * Math.sin(f * 0.11) * up;
      this.loser = f < OUT ? { clip: 'grabbed', frame: 20 } : { clip: 'thrown', frame: 50 + 50 * b };
    }
    if (this.cue(f, IN)) { this.bang(lx, 0.9, 0.7); }
    if (f >= OUT + 14) { x.y = 0; x.yaw = 0; x.pitch = 0; this.loser = { clip: 'fallen', frame: f - OUT - 14 }; }
    if (this.cue(f, OUT + 14)) { this.crash(lx, 1.2); fx.papers(lx, 1.4, 16); }
    if (f > OUT + 10) this.celebrate(f, OUT + 10);
    this.heroShot(f, 268);

  }

  // ---------------------------------------------------------------- the floor opens
  private trapdoor(f: number) {
    const { fx, group, loserX: lx, winnerHeight: h, loserHeight: lh } = this.c, x = this.loserXf, OPEN = 66, FALL = 128;
    this.winner = { clip: 'point', frame: f };
    this.loser = null;
    this.charge(f, 40, OPEN);
    if (f < 54) this.cam(f, 0, this.shot('w', [1.45 - f * 0.006, 0.95, 2.0], [0.12, h * 0.75, 0], 32, 0.03));
    else if (f < 84) this.cam(f, 54, this.shot('l', [0.3, 2.3, 3.0], [0, 0.35, 0], 38));
    else if (f < 212) { const u = seg(f, 84, FALL); this.cam(f, 84, this.shot('l', [0.15, 1.5 - 0.1 * u, 4.5 - 0.4 * u], [0, lh * 0.47 - 0.25 * seg(f, FALL, 150), 0], 33)); }
    if (this.cue(f, OPEN - 6)) {
      const mk = (g: CircleGeometry | RingGeometry, color: string, power: number, order: number) => {
        const m = new Mesh(g.rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), fog: false, polygonOffset: true, polygonOffsetFactor: -4 * order, polygonOffsetUnits: -4 * order }));
        m.position.set(lx, 0.012 + 0.004 * order, 0); m.renderOrder = 3 + order; group.add(m);
        this.extra.push({ mesh: m, dispose: () => { m.geometry.dispose(); (m.material as MeshBasicMaterial).dispose(); } });
      };
      mk(new CircleGeometry(0.78, 48), '#000000', 1, 1); mk(new RingGeometry(0.765, 0.8, 48), this.def.color, 1.8, 2);
      this.c.sound('uiError', 0.8); this.c.sound('fall', 0.6);
    }
    const o = out3(seg(f, OPEN - 6, OPEN + 6)) * (1 - smooth(seg(f, 186, 200)));
    for (const e of this.extra) { e.mesh.scale.setScalar(Math.max(0.001, o)); e.mesh.visible = o > 0.01; }
    if (this.cue(f, OPEN)) { fx.dust(lx, 1.2); this.c.camera.shake(0.4); }
    this.loserFace = f < 100 ? { open: 0.1, blink: f > 88 && f < 94 ? 1 : 0, pain: 0.1 } : { open: 0.85, pain: 0.9, blink: 0 };
    if (f >= OPEN && f < FALL) { this.loser = { clip: f < 102 ? 'stand' : 'flail', frame: f - 102 }; x.y = 0.03 * Math.sin(f * 0.3); }
    if (f >= FALL) { const u = (f - FALL) / 60; x.y = -9.5 * u * u * 1.6; this.loser = { clip: 'flail', frame: f - 102 }; x.visible = f < 172; }
    if (this.cue(f, FALL)) { this.c.sound('jump'); this.c.sound('ko', 0.7); }
    if (this.cue(f, 172)) { fx.dust(lx, 2); fx.papers(lx, 0.1, 12); this.c.sound('fall'); this.c.camera.shake(0.6); this.flash.set(this.def.color).multiplyScalar(0.25); }
    if (this.cue(f, 198)) { this.c.sound('block'); fx.wave(this.def.color, lx, 0.9, 1.6, 0.3, 1); }
    if (f > 204) this.celebrate(f, 204);
    this.heroShot(f, 212);
  }

  dispose() {
    for (const e of this.extra) { e.mesh.removeFromParent(); e.dispose(); }
    this.prop?.object.removeFromParent();
    for (const o of this.orbiters) o.object.removeFromParent();
    this.extra = []; this.orbiters = []; this.prop = null;
  }
}
