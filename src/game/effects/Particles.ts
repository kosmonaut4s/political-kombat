import {
  AdditiveBlending, CanvasTexture, Color, type ColorRepresentation, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial,
} from 'three';

/** Cells of the generated sprite atlas (4 x 4). */
export const Sprite = { spark: 0, smoke: 1, flare: 2, ring: 3, paper: 4, shard: 5, drop: 6, dot: 7, star: 8, raute: 9, leaf: 10, coin: 11, flake: 12, ember: 13, bubble: 14, wisp: 15 } as const;
export type SpriteId = keyof typeof Sprite;
/** Things instead of light: they tumble and do not fade in. */
const SOLID = new Set<number>([Sprite.paper, Sprite.shard, Sprite.leaf, Sprite.coin]);

export interface Emit {
  sprite: SpriteId;
  x: number; y: number; z?: number;
  vx?: number; vy?: number; vz?: number;
  /** seconds */
  life: number;
  size: number;
  /** size change over the lifetime (factor at the end) */
  grow?: number;
  color: ColorRepresentation;
  /** brightness multiplier, > 1 blooms */
  power?: number;
  alpha?: number;
  gravity?: number;
  drag?: number;
  spin?: number;
  rot?: number;
  /** elongation along the velocity */
  stretch?: number;
  additive?: boolean;
  /** bounce off the floor instead of falling through */
  bounce?: number;
  delay?: number;
}

function atlas(): CanvasTexture {
  const S = 128, el = document.createElement('canvas');
  el.width = S * 4; el.height = S * 4;
  const c = el.getContext('2d')!;
  const cell = (i: number, draw: () => void) => { c.save(); c.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); c.beginPath(); c.rect(-S / 2, -S / 2, S, S); c.clip(); draw(); c.restore(); };
  const radial = (r: number, stops: [number, number][]) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [o, a] of stops) g.addColorStop(o, `rgba(255,255,255,${a})`);
    c.fillStyle = g; c.fillRect(-S / 2, -S / 2, S, S);
  };
  cell(0, () => { c.scale(1, 0.16); radial(58, [[0, 1], [0.25, 0.85], [0.6, 0.25], [1, 0]]); });
  cell(1, () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) { const a = rnd() * 7, r = rnd() * 26; c.save(); c.translate(Math.cos(a) * r, Math.sin(a) * r); radial(14 + rnd() * 18, [[0, 0.16], [0.6, 0.08], [1, 0]]); c.restore(); }
  });
  cell(2, () => {
    radial(30, [[0, 1], [0.3, 0.55], [1, 0]]);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      c.save(); c.rotate((i * Math.PI) / 5 + (i % 2) * 0.13);
      const L = i % 2 ? 34 : 61, g = c.createLinearGradient(0, 0, L, 0);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, -5); c.lineTo(L, 0); c.lineTo(0, 5); c.fill(); c.restore();
    }
  });
  cell(3, () => radial(62, [[0, 0], [0.62, 0], [0.8, 0.35], [0.9, 1], [0.96, 0.3], [1, 0]]));
  cell(4, () => { c.fillStyle = '#fff'; c.fillRect(-30, -42, 60, 84); c.fillStyle = 'rgba(40,46,60,.55)'; for (let i = 0; i < 8; i++) c.fillRect(-22, -32 + i * 8, i % 3 === 2 ? 26 : 44, 3); });
  cell(5, () => { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-30, 26); c.lineTo(4, -40); c.lineTo(32, 18); c.lineTo(6, 34); c.fill(); });
  cell(6, () => { c.scale(1, 0.42); radial(48, [[0, 0.9], [0.55, 0.6], [1, 0]]); });
  cell(7, () => radial(58, [[0, 1], [0.35, 0.6], [1, 0]]));
  const star = (R: number, r: number, n: number, turn: number) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = turn + (i * Math.PI) / n, k = i % 2 ? r : R; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.closePath(); };
  cell(8, () => { radial(60, [[0, 0.5], [0.5, 0.12], [1, 0]]); c.fillStyle = '#fff'; star(44, 18, 5, -Math.PI / 2); c.fill(); });
  cell(9, () => { radial(60, [[0, 0.4], [0.6, 0.1], [1, 0]]); const path = (k: number) => { c.beginPath(); c.moveTo(0, -46 * k); c.lineTo(30 * k, 0); c.lineTo(0, 46 * k); c.lineTo(-30 * k, 0); c.closePath(); }; c.fillStyle = 'rgba(255,255,255,.4)'; path(1); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 6; c.stroke(); });
  cell(10, () => {
    const half = (k: number, shade: string) => { c.fillStyle = shade; c.beginPath(); c.moveTo(-54, 0); c.bezierCurveTo(-20, 34 * k, 24, 30 * k, 54, 0); c.lineTo(-54, 0); c.fill(); };
    half(1, '#fff'); half(-1, '#c4c4c4'); c.strokeStyle = '#8a8a8a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-60, 0); c.lineTo(50, 0); for (let i = -2; i < 3; i++) { c.moveTo(i * 17, 0); c.lineTo(i * 17 + 13, 14); c.moveTo(i * 17, 0); c.lineTo(i * 17 + 13, -14); } c.stroke();
  });
  cell(11, () => { const disc = (r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }; disc(46, '#fff'); disc(38, '#a8a8a8'); disc(33, '#e6e6e6'); c.fillStyle = '#9a9a9a'; star(21, 9, 5, -Math.PI / 2); c.fill(); });
  cell(12, () => { c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = 'round'; for (let i = 0; i < 6; i++) { c.save(); c.rotate((i * Math.PI) / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(48, 0); for (const x of [20, 34]) { c.moveTo(x, 0); c.lineTo(x + 11, 11); c.moveTo(x, 0); c.lineTo(x + 11, -11); } c.stroke(); c.restore(); } });
  cell(13, () => { radial(34, [[0, 0.9], [0.4, 0.35], [1, 0]]); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-20, 3); c.lineTo(-5, -11); c.lineTo(15, -7); c.lineTo(21, 5); c.lineTo(3, 12); c.fill(); });
  cell(14, () => { radial(50, [[0, 0.1], [0.72, 0.16], [0.84, 0.95], [0.93, 0.85], [1, 0]]); c.fillStyle = '#fff'; c.beginPath(); c.arc(-15, -17, 8, 0, 7); c.fill(); });
  cell(15, () => { c.lineCap = 'round'; for (let i = 0; i < 26; i++) { const u = i / 25, a = -2.5 + u * 2.7, r = 46 - u * 13; c.fillStyle = `rgba(255,255,255,${0.32 * Math.sin(u * Math.PI)})`; c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r + 14, 4 + 7 * Math.sin(u * Math.PI), 0, 7); c.fill(); } });
  const t = new CanvasTexture(el);
  t.generateMipmaps = true;
  return t;
}

const STRIDE = 20;
// px py pz size | vx vy vz rot | r g b a | life max grow gravity | drag spin stretch bounce  (sprite and delay live in side arrays)

class Pool {
  readonly mesh: Mesh;
  private data: Float32Array;
  private sprite: Uint8Array;
  private delay: Float32Array;
  private n = 0;
  /** sprites written for the current picture */
  private out = 0;
  private cap: number;
  private a: InstancedBufferAttribute;
  private b: InstancedBufferAttribute;
  private c: InstancedBufferAttribute;
  private geo: InstancedBufferGeometry;

  constructor(cap: number, map: CanvasTexture, additive: boolean) {
    this.cap = cap;
    this.data = new Float32Array(cap * STRIDE);
    this.sprite = new Uint8Array(cap);
    this.delay = new Float32Array(cap);
    const quad = new PlaneGeometry(1, 1), g = this.geo = new InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); g.instanceCount = 0;
    const attr = (size: number) => new InstancedBufferAttribute(new Float32Array(cap * size), size).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.a = attr(4); this.b = attr(4); this.c = attr(4);
    g.setAttribute('aPos', this.a); g.setAttribute('aVel', this.b); g.setAttribute('aCol', this.c);
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { tMap: { value: map } }, transparent: true, depthWrite: false, blending: additive ? AdditiveBlending : NormalBlending,
      // aVel = velocity xyz * stretch (or rotation in x with w = -1), fract part of aVel.w carries the sprite
      vertexShader: `attribute vec4 aPos, aVel, aCol; varying vec2 vUv; varying vec4 vCol;
        void main(){ float s = floor( aVel.w ); vUv = ( vec2( mod( s, 4.0 ), 3.0 - floor( s / 4.0 ) ) + uv ) * 0.25; vCol = aCol;
          vec4 mv = viewMatrix * vec4( aPos.xyz, 1.0 ); vec2 q = position.xy * aPos.w;
          if ( fract( aVel.w ) > 0.25 ) { vec3 v = ( viewMatrix * vec4( aVel.xyz, 0.0 ) ).xyz; float l = length( v.xy ); vec2 d = l > 1e-4 ? v.xy / l : vec2( 1.0, 0.0 ); q.x *= 1.0 + l; mv.xy += d * q.x + vec2( -d.y, d.x ) * q.y; }
          else { float c = cos( aVel.x ), n = sin( aVel.x ); q.y *= aVel.y; mv.xy += mat2( c, n, -n, c ) * q; }
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec4 vCol; uniform sampler2D tMap;
        void main(){ vec4 t = texture2D( tMap, vUv ); float a = t.a * vCol.a; if ( a < 0.004 ) discard; gl_FragColor = vec4( vCol.rgb * t.rgb, a ); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 31 : 30;
  }

  add(e: Emit, c: Color) {
    if (this.n >= this.cap) return;
    const i = this.n++, d = this.data, o = i * STRIDE;
    this.sprite[i] = Sprite[e.sprite];
    this.delay[i] = e.delay ?? 0;
    d[o] = e.x; d[o + 1] = e.y; d[o + 2] = e.z ?? 0; d[o + 3] = e.size;
    d[o + 4] = e.vx ?? 0; d[o + 5] = e.vy ?? 0; d[o + 6] = e.vz ?? 0; d[o + 7] = e.rot ?? Math.random() * 6.28;
    const p = e.power ?? 1;
    d[o + 8] = c.r * p; d[o + 9] = c.g * p; d[o + 10] = c.b * p; d[o + 11] = e.alpha ?? 1;
    d[o + 12] = e.life; d[o + 13] = e.life; d[o + 14] = e.grow ?? 1; d[o + 15] = e.gravity ?? 0;
    d[o + 16] = e.drag ?? 0; d[o + 17] = e.spin ?? 0; d[o + 18] = e.stretch ?? 0; d[o + 19] = e.bounce ?? 0;
  }

  update(dt: number, t: number) {
    const d = this.data, a = this.a.array as Float32Array, b = this.b.array as Float32Array, c = this.c.array as Float32Array;
    let out = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE;
      if (this.delay[i] > 0) this.delay[i] -= dt;
      else {
        d[o + 12] -= dt;
        const k = Math.exp(-d[o + 16] * dt);
        d[o + 4] *= k; d[o + 5] = d[o + 5] * k - d[o + 15] * dt; d[o + 6] *= k;
        d[o] += d[o + 4] * dt; d[o + 1] += d[o + 5] * dt; d[o + 2] += d[o + 6] * dt; d[o + 7] += d[o + 17] * dt;
        if (d[o + 19] > 0 && d[o + 1] < 0.02 && d[o + 5] < 0) { d[o + 1] = 0.02; d[o + 5] *= -d[o + 19]; d[o + 4] *= 0.6; d[o + 17] *= 0.4; }
      }
      if (d[o + 12] <= 0) { // swap with the last living particle
        const l = --this.n;
        if (l !== i) { d.copyWithin(o, l * STRIDE, l * STRIDE + STRIDE); this.sprite[i] = this.sprite[l]; this.delay[i] = this.delay[l]; }
        i--;
        continue;
      }
      if (this.delay[i] > 0) continue;
      const u = 1 - d[o + 12] / d[o + 13], q = out * 4, s = this.sprite[i], st = d[o + 18];
      a[q] = d[o]; a[q + 1] = d[o + 1]; a[q + 2] = d[o + 2]; a[q + 3] = d[o + 3] * (1 + (d[o + 14] - 1) * (1 - (1 - u) * (1 - u)));
      if (st > 0) { b[q] = d[o + 4] * st; b[q + 1] = d[o + 5] * st; b[q + 2] = d[o + 6] * st; b[q + 3] = s + 0.5; }
      else { b[q] = d[o + 7]; b[q + 1] = SOLID.has(s) ? Math.cos(t * 7 + d[o + 7] * 3) : 1; b[q + 2] = 0; b[q + 3] = s + 0.01; }
      const fade = Math.min(1, u * 14) * (1 - u * u);
      c[q] = d[o + 8]; c[q + 1] = d[o + 9]; c[q + 2] = d[o + 10]; c[q + 3] = d[o + 11] * (SOLID.has(s) ? Math.min(1, (1 - u) * 4) : fade);
      out++;
    }
    this.out = out;
  }

  /** One sprite for this picture only, see Particles.put. */
  put(s: number, x: number, y: number, z: number, size: number, r: number, g: number, bl: number, alpha: number, rot: number, flip: number, vx: number, vy: number, vz: number) {
    if (this.out >= this.cap) return;
    const q = this.out++ * 4, a = this.a.array as Float32Array, b = this.b.array as Float32Array, c = this.c.array as Float32Array;
    a[q] = x; a[q + 1] = y; a[q + 2] = z; a[q + 3] = size;
    if (vx || vy || vz) { b[q] = vx; b[q + 1] = vy; b[q + 2] = vz; b[q + 3] = s + 0.5; } else { b[q] = rot; b[q + 1] = flip; b[q + 2] = 0; b[q + 3] = s + 0.01; }
    c[q] = r; c[q + 1] = g; c[q + 2] = bl; c[q + 3] = alpha;
  }

  flush() {
    const out = this.out;
    this.geo.instanceCount = out;
    this.mesh.visible = out > 0;
    if (out > 0) for (const x of [this.a, this.b, this.c]) { x.clearUpdateRanges(); x.addUpdateRange(0, out * 4); x.needsUpdate = true; }
  }

  clear() { this.n = this.out = 0; }
  /** Takes over what is in the air in another one, as far as there is room. */
  adopt(p: Pool) { this.n = Math.min(p.n, this.cap); this.data.set(p.data.subarray(0, this.n * STRIDE)); this.sprite.set(p.sprite.subarray(0, this.n)); this.delay.set(p.delay.subarray(0, this.n)); }
  dispose() { this.geo.dispose(); (this.mesh.material as ShaderMaterial).dispose(); }
}

/** All short-lived sprites of a fight. Two draw calls, fixed memory, no allocations while running. */
export class Particles {
  readonly group = new Group();
  private map = atlas();
  private add!: Pool;
  private mix!: Pool;
  private color = new Color();
  /** emission factor from the quality profile */
  density!: number;

  constructor(density: number) { this.adapt(density); }
  /** Emits as much as another quality level wants, and has room for it. What is in the air stays there. */
  adapt(density: number) {
    const { add, mix } = this, room = Math.max(0.5, density);
    this.density = density;
    this.add = new Pool(Math.round(1000 * room), this.map, true); this.mix = new Pool(Math.round(460 * room), this.map, false);
    for (const [old, now] of [[mix, this.mix], [add, this.add]] as const) { if (old) { now.adopt(old); old.mesh.removeFromParent(); old.dispose(); } this.group.add(now.mesh); }
  }

  emit(e: Emit) { (e.additive === false ? this.mix : this.add).add(e, this.color.set(e.color)); }
  /** Number of particles scaled by quality, never less than one. */
  count(n: number): number { return Math.max(1, Math.round(n * this.density)); }
  burst(n: number, f: (i: number, n: number) => Emit) { const c = this.count(n); for (let i = 0; i < c; i++) this.emit(f(i, c)); }

  /** A sprite that is drawn once, for things that hang on a bone. Call between `update` and `flush`; `c` is linear, a direction (vx, vy, vz) stretches it. */
  put(sprite: SpriteId, x: number, y: number, z: number, size: number, c: Color, power: number, alpha: number, additive = true, rot = 0, flip = 1, vx = 0, vy = 0, vz = 0) {
    if (alpha > 0.01 && size > 0) (additive ? this.add : this.mix).put(Sprite[sprite], x, y, z, size, c.r * power, c.g * power, c.b * power, alpha, rot, flip, vx, vy, vz);
  }

  /** Moves everything that has been emitted. */
  update(dt: number, t: number) { this.add.update(dt, t); this.mix.update(dt, t); }
  /** Hands the sprites of this picture to the graphics card. */
  flush() { this.add.flush(); this.mix.flush(); }
  clear() { this.add.clear(); this.mix.clear(); }
  dispose() { this.add.dispose(); this.mix.dispose(); this.map.dispose(); }
}
