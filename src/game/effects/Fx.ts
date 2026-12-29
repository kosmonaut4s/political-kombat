import { AdditiveBlending, CanvasTexture, Color, type ColorRepresentation, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, PointLight, ShaderMaterial, Vector3 } from 'three';
import type { HitFx } from '@/game/combat/types';
import type { QualityProfile } from '@/game/rendering/quality';
import { Particles } from './Particles';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Wave { mesh: Mesh; t: number; life: number; from: number; to: number; power: number }

export const FX_COLOR: Record<HitFx, string> = { light: '#ffd9a0', heavy: '#ffae5a', energy: '#5fa8ff', fire: '#ff6a1f', wind: '#a8f0e0', shock: '#8fd0ff', metal: '#ffe08a' };

/** Impact effects: particles, shock waves and light flashes. */
export class Fx {
  readonly group = new Group();
  readonly particles: Particles;
  private waves: Wave[] = [];
  private lights: { l: PointLight; k: number; at: Vector3; c: Color }[] = [];
  private nextLight = 0;
  /** lights that skill effects ask for in this picture */
  private lamps: { c: Color; x: number; y: number; z: number; k: number }[] = Array.from({ length: 6 }, () => ({ c: new Color(), x: 0, y: 0, z: 0, k: 0 }));
  private asked = 0;
  private wet: boolean;
  private ringGeo = new PlaneGeometry(1, 1);
  private time = 0;

  constructor(q: QualityProfile, wet: boolean) {
    this.wet = wet;
    this.particles = new Particles(q.particles);
    this.group.add(this.particles.group);
    this.light(q);
  }
  private light(q: QualityProfile) {
    const most = q.detail ? 2 : 1;
    // The number of lights never changes while playing, otherwise every material would have to be recompiled.
    while (this.lights.length > most) this.lights.pop()!.l.removeFromParent();
    while (this.lights.length < most) { const l = new PointLight('#fff', 0, 7, 1.8); this.lights.push({ l, k: 0, at: new Vector3(), c: new Color() }); this.group.add(l); }
  }

  /** As many sprites and lights as another quality level has; whatever is in the air stays there. */
  adapt(q: QualityProfile) { this.particles.adapt(q.particles); this.light(q); }

  flash(color: ColorRepresentation, x: number, y: number, z: number, power: number) {
    const s = this.lights[this.nextLight++ % this.lights.length];
    s.c.set(color); s.at.set(x, y, z); s.k = power;
  }

  /** A light that lasts as long as somebody asks for it in every picture. The brightest ones get the few lights there are. */
  lamp(c: Color, x: number, y: number, z: number, power: number) {
    if (power < 0.1) return;
    let s = this.lamps[Math.min(this.asked, this.lamps.length - 1)];
    if (this.asked >= this.lamps.length) { s = this.lamps.reduce((a, b) => (b.k < a.k ? b : a)); if (s.k > power) return; } else this.asked++;
    s.c.copy(c); s.x = x; s.y = y; s.z = z; s.k = power;
  }

  /** Thin ring that runs over the ground. */
  wave(color: ColorRepresentation, x: number, from: number, to: number, life: number, power = 1.5) {
    let w = this.waves.find((v) => v.t >= v.life);
    if (!w) {
      const mesh = new Mesh(this.ringGeo, new ShaderMaterial({
        uniforms: { uC: { value: new Color() }, uK: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: 'varying vec2 vUv; uniform vec3 uC; uniform float uK; void main(){ float r = length( vUv ), d = r - 0.9; float f = exp( - abs( d ) * 42.0 ) + 0.26 * exp( min( 0.0, d ) * 7.0 ) * step( d, 0.0 ); gl_FragColor = vec4( uC * f * ( 1.0 - smoothstep( 0.92, 1.0, r ) ) * uK, 1.0 ); }',
      }));
      mesh.renderOrder = 28; mesh.rotation.x = -Math.PI / 2;
      w = { mesh, t: 0, life: 0, from: 0, to: 0, power: 1 };
      this.waves.push(w);
      this.group.add(mesh);
    }
    w.t = 0; w.life = life; w.from = from; w.to = to; w.power = power;
    ((w.mesh.material as ShaderMaterial).uniforms.uC.value as Color).set(color);
    w.mesh.position.set(x, 0.03, 0);
    w.mesh.visible = true;
  }

  // ---------------------------------------------------------------- recipes
  /** What flies off when a blow lands: sparks and dust out of the clothes. Flash and pressure wave belong to the look of the attack; one that is `dressed` has sparks of its own, too. */
  hit(x: number, y: number, dir: number, heavy: boolean, tint: string, dressed: boolean) {
    const p = this.particles, k = heavy ? 1 : 0.6, z = 0.24, pale = dressed ? 0.12 : 0.3;
    p.burst(dressed ? 10 : heavy ? 24 : 9, () => {
      const a = rnd(-1.25, 1.25), v = rnd(2.2, 7.5) * (0.6 + 0.6 * k);
      return { sprite: 'spark', x, y, z, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v + 0.8, vz: rnd(-0.8, 1.8), size: rnd(0.04, 0.08) * (0.8 + k * 0.5), life: rnd(0.16, 0.42), color: Math.random() < pale ? '#fff1dc' : tint, power: 3.2, gravity: 9, drag: 2.4, stretch: 0.36 };
    });
    p.burst(heavy ? 5 : 2, () => ({ sprite: 'smoke', additive: false, x, y, z: z - 0.1, vx: dir * rnd(0.3, 1.5), vy: rnd(-0.2, 0.9), size: rnd(0.25, 0.45) * (0.7 + k * 0.5), grow: 2.4, life: rnd(0.3, 0.6), color: '#8d857d', alpha: 0.32, drag: 3, spin: rnd(-1, 1) }));
  }
  /** Sparks off a guard; the look of the guard draws the rest. */
  block(x: number, y: number, dir: number) {
    this.particles.burst(9, () => { const a = rnd(-1.3, 1.3), v = rnd(1.5, 4.5); return { sprite: 'spark', x, y, z: 0.26, vx: -dir * Math.cos(a) * v, vy: Math.sin(a) * v + 0.6, vz: rnd(0, 1.5), size: 0.05, life: rnd(0.15, 0.32), color: '#bfe0ff', power: 2.6, gravity: 8, drag: 2, stretch: 0.36 }; });
    this.flash('#8fc4ff', x, y, 0.9, 6);
  }
  sparkle(x: number, y: number, color: string, n: number) {
    this.particles.burst(n, () => { const a = rnd(0, 6.28), v = rnd(0.5, 3); return { sprite: Math.random() < 0.3 ? 'flare' : 'dot', x: x + Math.cos(a) * 0.1, y: y + Math.sin(a) * 0.1, z: rnd(0, 0.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: rnd(0.05, 0.16), grow: 0.2, life: rnd(0.25, 0.65), color, power: 2.6, drag: 3 }; });
  }
  /** Dust, or spray on wet ground. */
  dust(x: number, amount: number, dir = 0) {
    const p = this.particles;
    if (this.wet) {
      p.burst(14 * amount, () => { const s = Math.random() < 0.5 ? -1 : 1; return { sprite: 'spark', additive: false, x: x + rnd(-0.2, 0.2), y: 0.04, z: rnd(-0.25, 0.3), vx: (dir || s) * rnd(0.6, 2.8), vy: rnd(0.7, 2.6) * Math.min(1.3, 0.6 + amount * 0.3), vz: rnd(-0.6, 0.8), size: rnd(0.025, 0.05), life: rnd(0.22, 0.45), color: '#cfd8e6', alpha: 0.6, gravity: 9, stretch: 0.4 }; });
      this.wave('#5a6478', x, 0.2, 0.9 + amount * 0.5, 0.4, 0.45);
      p.burst(3 * amount, () => ({ sprite: 'smoke', additive: false, x: x + rnd(-0.3, 0.3), y: 0.1, z: rnd(-0.2, 0.2), vx: dir * 0.8 + rnd(-1, 1), vy: rnd(0.1, 0.4), size: 0.3, grow: 2.6, life: rnd(0.4, 0.8), color: '#7c8494', alpha: 0.16, drag: 2.5 }));
      return;
    }
    p.burst(8 * amount, () => { const s = Math.random() < 0.5 ? -1 : 1; return { sprite: 'smoke', additive: false, x: x + rnd(-0.2, 0.2), y: rnd(0.03, 0.15), z: rnd(-0.3, 0.3), vx: (dir || s) * rnd(0.4, 1.9), vy: rnd(0.05, 0.6), vz: rnd(-0.4, 0.5), size: rnd(0.16, 0.3), grow: 3, life: rnd(0.35, 0.8), color: '#a79c8e', alpha: 0.26, drag: 3, spin: rnd(-1.5, 1.5) }; });
  }
  papers(x: number, y: number, n: number) {
    this.particles.burst(n, () => ({ sprite: 'paper', additive: false, x: x + rnd(-0.2, 0.2), y: y + rnd(-0.2, 0.2), z: rnd(-0.2, 0.5), vx: rnd(-2.4, 2.4), vy: rnd(1.2, 4.2), vz: rnd(-1, 1), size: rnd(0.16, 0.24), life: rnd(1.2, 2.2), color: '#d9d6cc', gravity: 3.4, drag: 1.7, spin: rnd(-4, 4), bounce: 0.05 }));
  }
  /** Rising motes around a fighter who charges, heals or is buffed. */
  aura(x: number, y: number, h: number, color: string, n: number) {
    this.particles.burst(n, () => { const a = rnd(0, 6.28); return { sprite: 'dot', x: x + Math.cos(a) * 0.38, y: y + rnd(0, h), z: Math.sin(a) * 0.38, vy: rnd(0.6, 1.8), size: rnd(0.04, 0.1), grow: 0.2, life: rnd(0.3, 0.7), color, power: 2.4 }; });
  }
  vanish(x: number, y: number, color: string) {
    this.particles.burst(14, () => ({ sprite: 'smoke', additive: false, x: x + rnd(-0.25, 0.25), y: y + rnd(0.1, 1.6), z: rnd(-0.2, 0.3), vx: rnd(-0.8, 0.8), vy: rnd(0, 0.8), size: rnd(0.3, 0.5), grow: 2, life: rnd(0.3, 0.6), color: '#4a4f5c', alpha: 0.45, drag: 2 }));
    this.sparkle(x, y + 1, color, 12);
  }

  update(dt: number) {
    this.time += dt;
    this.particles.update(dt, this.time);
    for (const s of this.lights) s.k = s.k < 0.05 ? 0 : s.k * Math.exp(-dt * 13);
    for (const w of this.waves) {
      if (w.t >= w.life) { w.mesh.visible = false; continue; }
      w.t += dt;
      const u = Math.min(1, w.t / w.life), e = 1 - (1 - u) ** 3;
      w.mesh.scale.setScalar(w.from + (w.to - w.from) * e);
      (w.mesh.material as ShaderMaterial).uniforms.uK.value = (1 - u) ** 1.5 * w.power;
    }
  }
  /** Ends the picture: everything that wanted to add a sprite or a light has done so. */
  flush() {
    this.particles.flush();
    for (const s of this.lights) { s.l.intensity = s.k; s.l.position.copy(s.at); s.l.color.copy(s.c); }
    for (let n = Math.min(this.asked, this.lights.length); n > 0; n--) {
      const want = this.lamps.reduce((a, b) => (b.k > a.k ? b : a)), s = this.lights.reduce((a, b) => (b.l.intensity < a.l.intensity ? b : a));
      if (want.k <= s.l.intensity) break;
      s.l.intensity = want.k; s.l.position.set(want.x, want.y, want.z); s.l.color.copy(want.c); want.k = 0;
    }
    for (const w of this.lamps) w.k = 0;
    this.asked = 0;
  }
  dispose() {
    this.particles.dispose();
    for (const w of this.waves) (w.mesh.material as ShaderMaterial).dispose();
    this.ringGeo.dispose();
  }
}

/** Soft contact shadow that grounds a fighter on every quality level. */
export class ContactShadow {
  readonly mesh: Mesh;
  private static tex: CanvasTexture | null = null;
  constructor() {
    if (!ContactShadow.tex) {
      const el = document.createElement('canvas'); el.width = el.height = 128;
      const c = el.getContext('2d')!, g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(0.45, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
      ContactShadow.tex = new CanvasTexture(el);
    }
    this.mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: ContactShadow.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false }));
    this.mesh.renderOrder = 2;
  }
  update(x: number, z: number, height: number, wide: number, deep: number, strength: number) {
    this.mesh.position.set(x, 0.012, z);
    const s = 1 + height * 0.5;
    this.mesh.scale.set(wide * s, 1, deep * s);
    (this.mesh.material as MeshBasicMaterial).opacity = strength / (1 + height * 2.2);
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as MeshBasicMaterial).dispose(); }
}
