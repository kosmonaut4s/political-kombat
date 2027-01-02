import { CustomBlending, CylinderGeometry, type Object3D, OneFactor, OneMinusSrcAlphaFactor, Mesh, ShaderMaterial, Vector3 } from 'three';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { berlin, COUNT_TEXTS, LINES, QUARTERS, type Result, shares, type Tally, toneOf } from '../guide/quarters';
import { type Shared, uStill, uTone } from './city/shared';
import { write } from './EggKit';

/** The ring of light around the shaft of the television tower: where, how wide, and from which height to which. The same picture stands on it three times. */
const TOWER = { x: 2081, z: -156 }, R = 39, LOW = 82, HIGH = 126.5, TIMES = 3, FAR = 2200;
/** Dots of the picture, and where in it the bars stand. */
const W = 1024, H = 560, FOOT = 452, TALL = 262, EDGE = 32, STEP = (W - 2 * EDGE) / QUARTERS.length;
/** Seconds each line below the bars is there. */
const READS = 9;
const css = ([r, g, b]: readonly number[], a = 1) => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;

/** The evening of an election, all day long: bars for the ten districts go round the television tower, and the whole city has the colour of whoever was ahead at the last full hour. */
export class Projection {
  private readonly d = new Disposer(); private readonly mesh: Mesh; private readonly look: ShaderMaterial; private readonly map; private readonly bars = QUARTERS.map(() => 0);
  private readonly rgb = new Vector3(); private much = 0; private drawn = ''; private wait = 0;
  /** `state`: how they stand and who has decided the colour; `now`: seconds of the server */
  constructor(world: Object3D, private readonly s: Shared, fine: boolean, private readonly state: () => { tally: Tally | null; won: Result }, private readonly now: () => number) {
    const k = fine ? 1 : 0.5; this.map = canvasTexture(this.d, W * k, H * k, () => undefined, true);
    this.look = this.d.add(new ShaderMaterial({
      uniforms: { uMap: { value: this.map }, uTime: s.uniforms.uTime, uCalm: s.uniforms.uCalm, uStill, uInk: { value: new Vector3(0.5, 0.8, 1) } }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vN = normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uMap; uniform float uTime, uCalm, uStill; uniform vec3 uInk; varying vec2 vUv; varying vec3 vN, vV;
        void main() {
          float far = length( vV ), side = dot( normalize( vN.xz ), normalize( vV.xz ) ), row = vUv.y * 140.0, live = 1.0 - uStill;
          // now and then a few rows slip to the side, as with every hologram
          float slip = live * step( 0.985, fract( sin( floor( uTime * 7.0 ) * 12.9898 ) * 43758.5 ) ) * 0.012 * sin( floor( row / 6.0 ) * 91.7 );
          vec2 p = vec2( fract( vUv.x * ${TIMES}.0 + uTime / 240.0 + slip ), vUv.y ); vec4 t = textureGrad( uMap, p, dFdx( vUv ) * vec2( ${TIMES}.0, 1.0 ), dFdy( vUv ) * vec2( ${TIMES}.0, 1.0 ) );
          float seen = smoothstep( 0.02, 0.3, side ), lines = mix( 0.72 + 0.28 * cos( row * 6.2832 ), 0.86, smoothstep( 120.0, 420.0, far ) ), edge = exp( - min( vUv.y, 1.0 - vUv.y ) * 90.0 ), sweep = live * exp( - 40.0 * abs( fract( vUv.y + uTime * 0.11 ) - 0.5 ) );
          vec3 c = t.rgb * t.a * 1.55 * lines + uInk * ( edge * 0.9 + sweep * 0.12 + 0.02 ); float k = seen * ( 1.0 - uCalm ) * mix( 1.0, 0.6, smoothstep( 700.0, ${FAR}.0, far ) );
          gl_FragColor = vec4( c * k, 0.5 * k );
        }`,
    }));
    this.mesh = new Mesh(this.d.add(new CylinderGeometry(R, R, HIGH - LOW, fine ? 96 : 48, 1, true)), this.look); this.mesh.position.set(TOWER.x, (LOW + HIGH) / 2, TOWER.z); this.mesh.renderOrder = 12; this.mesh.userData.layer = true; world.add(this.mesh);
  }
  update(dt: number, x: number, z: number): void {
    const { tally, won } = this.state(), now = this.now(), tone = toneOf(won, now), k = 1 - Math.exp(-dt * (won === 'all' ? 1.5 : 0.45)), { rgb } = this;
    // the first colour comes up out of what was there, and does not run through black
    if (tone.much) { if (this.much < 0.01) rgb.set(...tone.rgb); else { rgb.x += (tone.rgb[0] - rgb.x) * k; rgb.y += (tone.rgb[1] - rgb.y) * k; rgb.z += (tone.rgb[2] - rgb.z) * k; } }
    this.much += (tone.much - this.much) * k; uTone.value.set(rgb.x, rgb.y, rgb.z, this.much * (1 - this.s.uniforms.uCalm.value)); if (tone.much) this.look.uniforms.uInk.value.copy(rgb);
    this.mesh.visible = Math.hypot(x - TOWER.x, z - TOWER.z) < FAR; if (!this.mesh.visible || !tally) return;
    const part = shares(tally.votes), most = Math.max(1, ...part); let moves = false;
    for (let i = 0; i < part.length; i++) { const to = won === 'all' ? 1 : part[i] / most; if (Math.abs(to - this.bars[i]) > 0.004) { this.bars[i] += (to - this.bars[i]) * (1 - Math.exp(-dt * 3)); moves = true; } else this.bars[i] = to; }
    const line = Math.floor(now / READS), left = Math.ceil((3600 - (now % 3600)) / 60), key = [tally.hour, tally.votes, tally.last, won, line, left].join(); if ((this.wait -= dt) > 0 || (!moves && key === this.drawn)) return;
    this.wait = 0.1; this.drawn = key; const el = this.map.image as HTMLCanvasElement, c = el.getContext('2d')!, scale = el.width / W; c.setTransform(scale, 0, 0, scale, 0, 0); c.clearRect(0, 0, W, H); this.draw(c, tally, won, part, line, left); this.map.needsUpdate = true;
  }
  private draw(c: CanvasRenderingContext2D, tally: Tally, won: Result, part: readonly number[], line: number, left: number): void {
    const old = shares(tally.last), high = Math.max(1, ...old), ink = won === null ? '#9fd4ff' : won === 'all' ? '#ffffff' : css(QUARTERS[won].rgb), hour = berlin(tally.hour);
    c.fillStyle = ink; c.fillRect(EDGE, 22, W - 2 * EDGE, 84); write(c, tr(COUNT_TEXTS.title, { n: hour }), W / 2, 67, 74, W - 120, '#05060c', 900);
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(EDGE, FOOT, W - 2 * EDGE, 4);
    for (const [i, q] of QUARTERS.entries()) {
      const x = EDGE + STEP * (i + 0.5), wide = STEP * 0.66, tall = Math.max(3, this.bars[i] * TALL), was = (old[i] / high) * TALL; if (was > 2) { c.strokeStyle = css(q.rgb, 0.85); c.lineWidth = 3; c.strokeRect(x - wide / 2 - 6, FOOT - was, wide + 12, was); }
      const g = c.createLinearGradient(0, FOOT - tall, 0, FOOT); g.addColorStop(0, css(q.rgb)); g.addColorStop(1, css(q.rgb, 0.45)); c.fillStyle = g; c.fillRect(x - wide / 2, FOOT - tall, wide, tall);
      write(c, won === 'all' ? '100 %' : `${part[i]} %`, x, FOOT - Math.max(tall, was) - 26, 42, STEP - 4, '#ffffff'); write(c, q.short, x, FOOT + 27, 34, STEP - 4, css(q.rgb.map((v) => 0.35 + 0.65 * v)));
    }
    const says = line % 3 === 1 ? tr(COUNT_TEXTS.next, { n: left }) : line % 3 === 0 ? (won === null ? tr(COUNT_TEXTS.none) : won === 'all' ? tr(COUNT_TEXTS.all) : tr(COUNT_TEXTS.won, { name: tr(QUARTERS[won].name) })) : tr(LINES[((line - 2) / 3) % LINES.length]);
    write(c, says, W / 2, H - 38, 46, W - 90, '#ffffff');
  }
  dispose(): void { uTone.value.w = 0; this.mesh.removeFromParent(); this.d.dispose(); }
}
