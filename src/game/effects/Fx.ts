import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, type ColorRepresentation, DoubleSide, DynamicDrawUsage, Group, Mesh, MeshBasicMaterial, PlaneGeometry, PointLight, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import type { HitFx } from '@/game/combat/types';
import type { QualityProfile } from '@/game/rendering/quality';
import { Particles } from './Particles';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Ribbon behind a striking limb. Keeps a short history of two points and smooths it. */
export class SwingTrail {
  readonly mesh: Mesh;
  private static N = 9;
  private static SUB = 4;
  private hist: Float32Array;
  private len = 0;
  private fade = 0;
  private geo = new BufferGeometry();
  private color = { value: new Color('#fff') };
  private opacity = { value: 0 };

  constructor() {
    const rows = (SwingTrail.N - 1) * SwingTrail.SUB + 1;
    this.hist = new Float32Array(SwingTrail.N * 6);
    const pos = new Float32Array(rows * 6), t = new Float32Array(rows * 4), idx: number[] = [];
    for (let i = 0; i < rows; i++) { t.set([i / (rows - 1), 0, i / (rows - 1), 1], i * 4); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    this.geo.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('aT', new BufferAttribute(t, 2));
    this.geo.setIndex(idx);
    this.mesh = new Mesh(this.geo, new ShaderMaterial({
      uniforms: { uC: this.color, uO: this.opacity }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      vertexShader: 'attribute vec2 aT; varying vec2 vT; void main(){ vT = aT; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying vec2 vT; uniform vec3 uC; uniform float uO; void main(){ float k = pow( max( 0.0, 1.0 - vT.x ), 1.5 ) * smoothstep( 0.0, 0.1, vT.x ); float e = pow( max( 0.0, vT.y ), 2.2 ) * ( 1.0 - smoothstep( 0.9, 1.0, vT.y ) ); gl_FragColor = vec4( mix( uC, vec3( 1.0 ), 0.45 * e ) * k * e * uO, 1.0 ); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 25;
    this.mesh.visible = false;
  }

  start(color: ColorRepresentation) { this.color.value.set(color); this.len = 0; this.fade = 1; }

  /** `active`: add a sample; otherwise the ribbon fades out. */
  update(active: boolean, inner: Vector3, outer: Vector3, dt: number, power: number) {
    if (this.fade <= 0) { this.mesh.visible = false; return; }
    const h = this.hist, N = SwingTrail.N, S = SwingTrail.SUB;
    if (active || this.len > 0) {
      h.copyWithin(6, 0, (N - 1) * 6);
      h[0] = inner.x; h[1] = inner.y; h[2] = inner.z; h[3] = outer.x; h[4] = outer.y; h[5] = outer.z;
      this.len = Math.min(N, this.len + 1);
    }
    this.fade -= dt * (active ? 0.6 : 8);
    if (this.len < 2 || this.fade <= 0) { this.mesh.visible = false; if (this.fade <= 0) this.len = 0; return; }
    const p = this.geo.attributes.position.array as Float32Array, at = (i: number, k: number) => h[Math.min(this.len - 1, Math.max(0, i)) * 6 + k];
    for (let i = 0; i < N - 1; i++) for (let s = 0; s < S; s++) {
      const u = s / S, u2 = u * u, u3 = u2 * u, r = (i * S + s) * 6;
      for (let k = 0; k < 6; k++) {
        const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k);
        p[r + k] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (3 * b - a - 3 * c + d) * u3);
      }
    }
    for (let k = 0; k < 6; k++) p[(N - 1) * S * 6 + k] = at(N - 1, k);
    this.geo.attributes.position.needsUpdate = true;
    this.opacity.value = Math.max(0, this.fade) * power;
    this.mesh.visible = true;
  }
  dispose() { this.geo.dispose(); (this.mesh.material as ShaderMaterial).dispose(); }
}

interface Wave { mesh: Mesh; t: number; life: number; from: number; to: number; flat: boolean; power: number }

export const FX_COLOR: Record<HitFx, string> = { light: '#ffd9a0', heavy: '#ffae5a', energy: '#5fa8ff', fire: '#ff6a1f', wind: '#a8f0e0', shock: '#8fd0ff', metal: '#ffe08a' };

/** Impact effects: particles, shock waves and light flashes. */
export class Fx {
  readonly group = new Group();
  readonly particles: Particles;
  private waves: Wave[] = [];
  private lights: { l: PointLight; k: number }[] = [];
  private nextLight = 0;
  private wet: boolean;
  private ringGeo = new PlaneGeometry(1, 1);
  private domeGeo = new SphereGeometry(1, 32, 16);
  private time = 0;

  constructor(q: QualityProfile, wet: boolean) {
    this.wet = wet;
    this.particles = new Particles(q.particles);
    this.group.add(this.particles.group);
    // The number of lights never changes while playing, otherwise every material would have to be recompiled.
    for (let i = 0; i < (q.detail ? 2 : 1); i++) { const l = new PointLight('#fff', 0, 7, 1.8); this.lights.push({ l, k: 0 }); this.group.add(l); }
  }

  flash(color: ColorRepresentation, x: number, y: number, z: number, power: number) {
    const s = this.lights[this.nextLight++ % this.lights.length];
    s.l.color.set(color); s.l.position.set(x, y, z); s.k = power;
  }

  /** Expanding ring, facing the camera or lying on the floor, or a dome. */
  wave(kind: 'face' | 'floor' | 'dome', color: ColorRepresentation, x: number, y: number, z: number, from: number, to: number, life: number, power = 1.5) {
    let w = this.waves.find((v) => v.t >= v.life && (v.mesh.geometry === this.domeGeo) === (kind === 'dome'));
    if (!w) {
      const dome = kind === 'dome';
      const mesh = new Mesh(dome ? this.domeGeo : this.ringGeo, new ShaderMaterial({
        uniforms: { uC: { value: new Color() }, uK: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
        vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv * 2.0 - 1.0; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -p.xyz ); gl_Position = projectionMatrix * p; }',
        fragmentShader: dome
          ? 'varying vec3 vN, vV; uniform vec3 uC; uniform float uK; void main(){ float f = pow( max( 0.0, 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ) ), 2.6 ); gl_FragColor = vec4( uC * ( f + 0.05 ) * uK, 1.0 ); }'
          : 'varying vec2 vUv; uniform vec3 uC; uniform float uK; void main(){ float r = length( vUv ); float w = 0.05 + 0.2 * uK; float f = smoothstep( 1.0 - w, 0.97, r ) * ( 1.0 - smoothstep( 0.97, 1.0, r ) ) + 0.07 * smoothstep( 0.2, 1.0, r ) * step( r, 0.98 ); gl_FragColor = vec4( uC * f * uK, 1.0 ); }',
      }));
      mesh.renderOrder = 28;
      w = { mesh, t: 0, life: 0, from: 0, to: 0, flat: false, power: 1 };
      this.waves.push(w);
      this.group.add(mesh);
    }
    w.t = 0; w.life = life; w.from = from; w.to = to; w.flat = kind === 'floor'; w.power = power;
    ((w.mesh.material as ShaderMaterial).uniforms.uC.value as Color).set(color);
    w.mesh.position.set(x, y, z);
    w.mesh.rotation.set(kind === 'floor' ? -Math.PI / 2 : 0, 0, 0);
    w.mesh.visible = true;
  }

  // ---------------------------------------------------------------- recipes
  /** dir: direction the victim is pushed to */
  hit(fx: HitFx, x: number, y: number, dir: number, heavy: boolean, accent: string) {
    const p = this.particles, k = heavy ? 1 : 0.6, z = 0.24, tint = FX_COLOR[fx];
    p.emit({ sprite: 'flare', x, y, z, size: heavy ? 0.78 : 0.46, grow: 1.3, life: heavy ? 0.13 : 0.09, color: tint, power: heavy ? 2.8 : 2.4, rot: rnd(0, 6) });
    p.emit({ sprite: 'dot', x, y, z, size: heavy ? 0.5 : 0.34, grow: 0.5, life: 0.07, color: '#ffffff', power: 2.6 });
    if (heavy) this.wave('face', tint, x, y, z, 0.2, 1.9, 0.26, 1.5);
    p.burst(heavy ? 26 : 11, () => {
      const a = rnd(-1.25, 1.25), v = rnd(2.2, 7.5) * (0.6 + 0.6 * k);
      return { sprite: 'spark', x, y, z, vx: dir * Math.cos(a) * v, vy: Math.sin(a) * v + 0.8, vz: rnd(-0.8, 1.8), size: rnd(0.05, 0.1) * (0.8 + k * 0.5), life: rnd(0.16, 0.42), color: Math.random() < 0.35 ? '#ffffff' : tint, power: 3.2, gravity: 9, drag: 2.4, stretch: 0.36 };
    });
    p.burst(heavy ? 5 : 2, () => ({ sprite: 'smoke', additive: false, x, y, z: z - 0.1, vx: dir * rnd(0.3, 1.5), vy: rnd(-0.2, 0.9), size: rnd(0.25, 0.45) * (0.7 + k * 0.5), grow: 2.4, life: rnd(0.3, 0.6), color: '#8d857d', alpha: 0.32, drag: 3, spin: rnd(-1, 1) }));
    this.flash(tint, x, y, 0.9, heavy ? 16 : 7);
    if (fx === 'energy') this.sparkle(x, y, accent, heavy ? 16 : 8);
    if (fx === 'fire') p.burst(12, () => ({ sprite: 'dot', x: x + rnd(-0.15, 0.15), y: y + rnd(-0.2, 0.2), z, vx: dir * rnd(0.2, 1.8), vy: rnd(0.6, 2.6), size: rnd(0.12, 0.3), grow: 0.2, life: rnd(0.25, 0.6), color: Math.random() < 0.4 ? '#ffc04a' : '#ff5a14', power: 2.4, drag: 2 }));
    if (fx === 'wind') p.burst(12, (i) => ({ sprite: 'spark', x: x - dir * 0.4, y: y + rnd(-0.6, 0.6), z: rnd(-0.3, 0.5), vx: dir * rnd(4, 9), vy: rnd(-0.4, 0.4), size: 0.05, life: rnd(0.2, 0.4), color: i % 3 ? '#c8fff2' : accent, power: 1.6, drag: 2.5, stretch: 0.9 }));
    if (fx === 'shock') { p.burst(9, () => { const a = rnd(0, 6.28), v = rnd(3, 6); return { sprite: 'spark', x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 0.09, life: rnd(0.08, 0.2), color: '#d8f0ff', power: 4, drag: 6, stretch: 1.1 }; }); this.wave('face', accent, x, y, z, 0.1, 1.2, 0.18, 1.8); }
    if (fx === 'metal') p.burst(8, () => ({ sprite: 'shard', additive: false, x, y, z, vx: dir * rnd(0.6, 3.4), vy: rnd(0.8, 3.6), vz: rnd(-0.5, 1.4), size: rnd(0.03, 0.07), life: rnd(0.5, 0.9), color: '#c9ccd2', gravity: 9, bounce: 0.4, spin: rnd(-12, 12) }));
  }

  block(x: number, y: number, dir: number) {
    const p = this.particles;
    this.wave('face', '#8fc4ff', x, y, 0.26, 0.15, 0.95, 0.18, 1.6);
    p.emit({ sprite: 'flare', x, y, z: 0.26, size: 0.5, grow: 1.4, life: 0.1, color: '#a8d4ff', power: 2.4 });
    p.burst(9, () => { const a = rnd(-1.3, 1.3), v = rnd(1.5, 4.5); return { sprite: 'spark', x, y, z: 0.26, vx: -dir * Math.cos(a) * v, vy: Math.sin(a) * v + 0.6, vz: rnd(0, 1.5), size: 0.05, life: rnd(0.15, 0.32), color: '#bfe0ff', power: 2.6, gravity: 8, drag: 2, stretch: 0.36 }; });
    this.flash('#8fc4ff', x, y, 0.9, 6);
  }
  parry(x: number, y: number, accent: string) {
    this.wave('face', '#ffffff', x, y, 0.3, 0.2, 2.4, 0.3, 2);
    this.wave('face', accent, x, y, 0.3, 0.1, 1.5, 0.42, 2);
    this.sparkle(x, y, accent, 22);
    this.flash(accent, x, y, 1, 20);
  }
  sparkle(x: number, y: number, color: string, n: number) {
    this.particles.burst(n, () => { const a = rnd(0, 6.28), v = rnd(0.5, 3); return { sprite: Math.random() < 0.3 ? 'flare' : 'dot', x: x + Math.cos(a) * 0.1, y: y + Math.sin(a) * 0.1, z: rnd(0, 0.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: rnd(0.05, 0.16), grow: 0.2, life: rnd(0.25, 0.65), color, power: 2.6, drag: 3 }; });
  }
  /** Dust, or spray on wet ground. */
  dust(x: number, amount: number, dir = 0) {
    const p = this.particles;
    if (this.wet) {
      p.burst(14 * amount, () => { const s = Math.random() < 0.5 ? -1 : 1; return { sprite: 'spark', additive: false, x: x + rnd(-0.2, 0.2), y: 0.04, z: rnd(-0.25, 0.3), vx: (dir || s) * rnd(0.6, 2.8), vy: rnd(0.7, 2.6) * Math.min(1.3, 0.6 + amount * 0.3), vz: rnd(-0.6, 0.8), size: rnd(0.025, 0.05), life: rnd(0.22, 0.45), color: '#cfd8e6', alpha: 0.6, gravity: 9, stretch: 0.4 }; });
      this.wave('floor', '#5a6478', x, 0.015, 0, 0.2, 0.9 + amount * 0.5, 0.4, 0.35);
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
  explosion(x: number, y: number, color: string, k = 1) {
    this.wave('dome', color, x, y, 0, 0.2, 2.9 * k, 0.42, 1.5);
    this.wave('face', '#ffffff', x, y, 0.2, 0.3, 4.5 * k, 0.35, 1.6);
    this.wave('floor', color, x, 0.03, 0, 0.4, 6 * k, 0.6, 1.6);
    this.particles.burst(40 * k, () => { const a = rnd(0, 6.28), v = rnd(3, 12) * k; return { sprite: 'spark', x, y, z: rnd(-0.2, 0.3), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(-2, 3), size: rnd(0.07, 0.16), life: rnd(0.3, 0.9), color: Math.random() < 0.3 ? '#ffffff' : color, power: 3.4, gravity: 5, drag: 2, stretch: 0.3 }; });
    this.particles.burst(12 * k, () => ({ sprite: 'smoke', additive: false, x: x + rnd(-0.4, 0.4), y: y + rnd(-0.4, 0.5), vx: rnd(-2, 2), vy: rnd(-0.2, 1.8), size: rnd(0.5, 0.9), grow: 2.5, life: rnd(0.6, 1.3), color: '#6c665f', alpha: 0.35, drag: 2.4, spin: rnd(-1, 1) }));
    this.flash(color, x, y, 1.1, 40);
  }

  update(dt: number) {
    this.time += dt;
    this.particles.update(dt, this.time);
    for (const s of this.lights) { s.k = s.k < 0.05 ? 0 : s.k * Math.exp(-dt * 13); s.l.intensity = s.k; }
    for (const w of this.waves) {
      if (w.t >= w.life) { w.mesh.visible = false; continue; }
      w.t += dt;
      const u = Math.min(1, w.t / w.life), e = 1 - (1 - u) ** 3;
      w.mesh.scale.setScalar(w.from + (w.to - w.from) * e);
      (w.mesh.material as ShaderMaterial).uniforms.uK.value = (1 - u) ** 1.5 * w.power;
    }
  }
  dispose() {
    this.particles.dispose();
    for (const w of this.waves) (w.mesh.material as ShaderMaterial).dispose();
    this.ringGeo.dispose(); this.domeGeo.dispose();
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
