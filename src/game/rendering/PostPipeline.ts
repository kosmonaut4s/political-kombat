import {
  Color, DepthTexture, FloatType, HalfFloatType, LinearFilter, type PerspectiveCamera, RGBAFormat, type Scene, ShaderMaterial, UnsignedIntType, Vector2, type WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { QualityProfile } from './quality';

/** Colour grading and screen effects. Arenas set the look, the fight adds short impulses. */
export interface PostParams {
  exposure: number;
  bloom: number;
  threshold: number;
  vignette: number;
  grain: number;
  saturation: number;
  contrast: number;
  shadowTint: Color;
  highTint: Color;
  /** impulses */
  aberration: number;
  radial: number;
  center: Vector2;
  flash: Color;
  fade: number;
  /** depth of field: 0 = everything is sharp, 1 = like a portrait lens; only on quality levels that can afford it */
  blur: number;
  /** what is this far away from the camera is sharp, in metres */
  focus: number;
}

export const defaultPost = (): PostParams => ({
  exposure: 1, bloom: 0.55, threshold: 1, vignette: 0.42, grain: 0.035, saturation: 1.04, contrast: 1.06,
  shadowTint: new Color(0, 0, 0), highTint: new Color(1, 1, 1), aberration: 0, radial: 0, center: new Vector2(0.5, 0.5), flash: new Color(0, 0, 0), fade: 0, blur: 0, focus: 5,
});

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

/**
 * A single pixel that is infinite or not a number would be smeared over half of the picture by the bloom, and drivers differ in
 * what they do with one. The bits are compared because compilers are allowed to drop isnan().
 */
const FINITE = /* glsl */`
vec3 finite( vec3 c ) {
  uvec3 bits = floatBitsToUint( c ) & uvec3( 0x7fffffffu );
  return mix( min( c, vec3( 64.0 ) ), vec3( 0.0 ), greaterThan( bits, uvec3( 0x7f800000u ) ) );
}`;

const DOWN = /* glsl */`${FINITE}
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold; uniform bool uFirst;
vec3 s( vec2 o ) { vec3 c = texture2D( tMap, vUv + o * uTexel ).rgb; return uFirst ? finite( c ) : c; }
vec3 karis( vec3 a, vec3 b, vec3 c, vec3 d ) {
  vec4 w = 1.0 / ( 1.0 + vec4( dot( a, vec3( 0.3, 0.6, 0.1 ) ), dot( b, vec3( 0.3, 0.6, 0.1 ) ), dot( c, vec3( 0.3, 0.6, 0.1 ) ), dot( d, vec3( 0.3, 0.6, 0.1 ) ) ) );
  return ( a * w.x + b * w.y + c * w.z + d * w.w ) / ( w.x + w.y + w.z + w.w );
}
void main() {
  vec3 a = s( vec2( -1.0, 1.0 ) ), b = s( vec2( 1.0, 1.0 ) ), c = s( vec2( -1.0, -1.0 ) ), d = s( vec2( 1.0, -1.0 ) );
  vec3 col;
  if ( uFirst ) {
    col = karis( a, b, c, d );
    float l = max( col.r, max( col.g, col.b ) );
    float soft = clamp( l - uThreshold + 0.4, 0.0, 0.8 ); soft = soft * soft / 1.6;
    col *= max( soft, l - uThreshold ) / max( l, 1e-4 );
    col = min( col, vec3( 24.0 ) );
  } else {
    vec3 e = s( vec2( -2.0, 2.0 ) ), f = s( vec2( 2.0, 2.0 ) ), g = s( vec2( -2.0, -2.0 ) ), h = s( vec2( 2.0, -2.0 ) ), m = s( vec2( 0.0 ) );
    col = ( a + b + c + d ) * 0.155 + ( e + f + g + h ) * 0.055 + m * 0.16;
  }
  gl_FragColor = vec4( col, 1.0 );
}`;

const UP = /* glsl */`
varying vec2 vUv; uniform sampler2D tMap, tBase; uniform vec2 uTexel; uniform float uMix;
void main() {
  vec4 o = uTexel.xyxy * vec4( -1.0, -1.0, 1.0, 1.0 );
  vec3 c = texture2D( tMap, vUv ).rgb * 4.0;
  c += ( texture2D( tMap, vUv + vec2( o.x, 0.0 ) ).rgb + texture2D( tMap, vUv + vec2( o.z, 0.0 ) ).rgb + texture2D( tMap, vUv + vec2( 0.0, o.y ) ).rgb + texture2D( tMap, vUv + vec2( 0.0, o.w ) ).rgb ) * 2.0;
  c += texture2D( tMap, vUv + o.xy ).rgb + texture2D( tMap, vUv + o.zy ).rgb + texture2D( tMap, vUv + o.xw ).rgb + texture2D( tMap, vUv + o.zw ).rgb;
  gl_FragColor = vec4( texture2D( tBase, vUv ).rgb + c / 16.0 * uMix, 1.0 );
}`;

/**
 * Depth of field, gathered along a spiral at half the resolution. A sample only counts as far as its own circle of confusion reaches, and
 * something behind the point that is worked out never spreads over it: a sharp face keeps its outline in front of a soft background, while
 * somebody who stands right in front of the lens melts over what is behind.
 */
const LENS = /* glsl */`${FINITE}
varying vec2 vUv; uniform sampler2D tMap, tDepth; uniform vec2 uTexel, uClip; uniform float uFocus, uScale, uMost;
float far( vec2 uv ) { return uClip.x * uClip.y / ( uClip.y - texture2D( tDepth, uv ).r * ( uClip.y - uClip.x ) ); }
float size( float z ) { return min( abs( 1.0 / uFocus - 1.0 / z ) * uScale, uMost ); }
void main() {
  float z = far( vUv ), own = size( z ), all = 1.0, r = 0.9, a = 0.0, cover = own;
  vec3 sum = finite( texture2D( tMap, vUv ).rgb );
  for ( int i = 0; i < 40; i ++ ) {
    if ( r > uMost ) break;
    vec2 uv = vUv + vec2( cos( a ), sin( a ) ) * uTexel * r;
    float d = far( uv ), k = size( d );
    if ( d > z ) k = min( k, own * 2.0 );
    float m = smoothstep( r - 0.7, r + 0.7, k );
    sum += mix( sum / all, finite( texture2D( tMap, uv ).rgb ), m );
    if ( d < z ) cover = max( cover, k * m );
    all += 1.0; a += 2.39996323; r += 0.9 / r;
  }
  gl_FragColor = vec4( sum / all, smoothstep( 0.35, 1.3, cover ) );
}`;

const FINAL = /* glsl */`${FINITE}
varying vec2 vUv;
uniform sampler2D tSoft; uniform bool uLens;
uniform sampler2D tScene, tBloom; uniform vec2 uTexel, uCenter; uniform vec3 uShadow, uHigh, uFlash;
uniform float uExposure, uBloom, uVignette, uGrain, uSaturation, uContrast, uAberration, uRadial, uFade, uTime, uAspect;
uniform bool uFxaa;
vec3 aces( vec3 x ) {
  const mat3 m1 = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 );
  const mat3 m2 = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
  vec3 v = m1 * x; v = ( v * ( v + 0.0245786 ) - 0.000090537 ) / ( v * ( 0.983729 * v + 0.4329510 ) + 0.238081 );
  return clamp( m2 * v, 0.0, 1.0 );
}
vec3 px( vec2 uv ) { return finite( texture2D( tScene, uv ).rgb ); }
float luma( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
vec3 fetch( vec2 uv ) {
  vec3 c = px( uv );
  if ( uFxaa ) {
    // compact edge smoothing for quality levels without MSAA
    vec3 n = px( uv + vec2( 0.0, uTexel.y ) ), s = px( uv - vec2( 0.0, uTexel.y ) );
    vec3 e = px( uv + vec2( uTexel.x, 0.0 ) ), w = px( uv - vec2( uTexel.x, 0.0 ) );
    float ln = luma( n ), ls = luma( s ), le = luma( e ), lw = luma( w ), lc = luma( c );
    float hi = max( lc, max( max( ln, ls ), max( le, lw ) ) ), lo = min( lc, min( min( ln, ls ), min( le, lw ) ) );
    float k = smoothstep( 0.12, 0.4, ( hi - lo ) / ( hi + 0.05 ) );
    vec2 dir = vec2( ln - ls, le - lw ); float len = max( abs( dir.x ), abs( dir.y ) ) + 1e-4;
    dir = dir / len * uTexel * vec2( 1.0, -1.0 );
    c = mix( c, ( px( uv + dir * 0.6 ) + px( uv - dir * 0.6 ) ) * 0.5, k * 0.8 );
  }
  return c;
}
void main() {
  vec2 d = vUv - uCenter; vec3 c;
  if ( uRadial > 0.001 ) {
    c = vec3( 0.0 ); float j = fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    for ( int i = 0; i < 9; i ++ ) { float t = ( float( i ) + j ) / 9.0; c += px( vUv - d * uRadial * t ); }
    c /= 9.0;
  } else c = fetch( vUv );
  if ( uLens ) { vec4 soft = texture2D( tSoft, vUv ); c = mix( c, soft.rgb, soft.a ); }
  if ( uAberration > 0.0002 ) {
    c.r = px( vUv + d * uAberration ).r;
    c.b = px( vUv - d * uAberration ).b;
  }
  c += texture2D( tBloom, vUv ).rgb * uBloom;
  c = aces( c * uExposure * 1.25 );
  c = mix( 1.055 * pow( max( c, vec3( 0.0 ) ), vec3( 0.41666 ) ) - 0.055, 12.92 * c, step( c, vec3( 0.0031308 ) ) );
  float l = luma( c );
  c = mix( vec3( l ), c, uSaturation );
  c = ( c - 0.5 ) * uContrast + 0.5;
  c += uShadow * ( 1.0 - l ) * ( 1.0 - l );
  c *= mix( vec3( 1.0 ), uHigh, l );
  vec2 q = ( vUv - 0.5 ) * vec2( mix( 1.0, uAspect, 0.35 ), 1.0 );
  c *= 1.0 - uVignette * smoothstep( 0.32, 0.92, length( q ) );
  float g = fract( sin( dot( gl_FragCoord.xy + fract( uTime ) * 61.7, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
  c += g * uGrain * ( 1.0 - l * 0.7 );
  c = mix( c, vec3( 1.0 ), uFlash );
  gl_FragColor = vec4( clamp( c, 0.0, 1.0 ) * ( 1.0 - uFade ), 1.0 );
}`;

/** HDR scene target (MSAA) -> bloom chain -> tone mapping, grading and screen effects in one final pass. */
export class PostPipeline {
  private scene!: WebGLRenderTarget;
  private down: WebGLRenderTarget[] = [];
  private up: WebGLRenderTarget[] = [];
  private quad = new FullScreenQuad();
  private downMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: DOWN, depthTest: false, depthWrite: false, uniforms: { tMap: { value: null }, uTexel: { value: new Vector2() }, uThreshold: { value: 1 }, uFirst: { value: false } } });
  private upMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: UP, depthTest: false, depthWrite: false, uniforms: { tMap: { value: null }, tBase: { value: null }, uTexel: { value: new Vector2() }, uMix: { value: 1 } } });
  private finalMat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBloom: { value: null }, uTexel: { value: new Vector2() }, uCenter: { value: new Vector2() }, uShadow: { value: new Color() }, uHigh: { value: new Color() }, uFlash: { value: new Color() },
      uExposure: { value: 1 }, uBloom: { value: 0 }, uVignette: { value: 0 }, uGrain: { value: 0 }, uSaturation: { value: 1 }, uContrast: { value: 1 }, uAberration: { value: 0 }, uRadial: { value: 0 }, uFade: { value: 0 },
      uTime: { value: 0 }, uAspect: { value: 1 }, uFxaa: { value: false }, tSoft: { value: null }, uLens: { value: false },
    },
  });
  private lensMat = new ShaderMaterial({ vertexShader: VERT, fragmentShader: LENS, depthTest: false, depthWrite: false, uniforms: { tMap: { value: null }, tDepth: { value: null }, uTexel: { value: new Vector2() }, uClip: { value: new Vector2() }, uFocus: { value: 5 }, uScale: { value: 0 }, uMost: { value: 0 } } });
  private soft: WebGLRenderTarget | null = null;
  /** Laid over the finished picture before it glows, with what was drawn (tScene), its depth (tDepth, uClip) and the camera (uCamera, uRay). It holds for one picture, so whoever wants it sets it again for the next; without one nothing is done. */
  over: ShaderMaterial | null = null;
  private mixed: WebGLRenderTarget | null = null;
  private levels = 0;
  private msaa = 0;
  private renderer: WebGLRenderer;

  constructor(renderer: WebGLRenderer) { this.renderer = renderer; }

  resize(w: number, h: number, q: QualityProfile) {
    this.disposeTargets();
    this.levels = q.bloom;
    this.msaa = q.msaa;
    const opt = { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false } as const;
    this.scene = new WebGLRenderTarget(w, h, { ...opt, samples: q.msaa, depthBuffer: true });
    const { reversedDepthBuffer: back } = this.renderer.capabilities;
    if (q.detail || back) this.scene.depthTexture = new DepthTexture(w, h, back ? FloatType : UnsignedIntType);
    if (q.detail) {
      this.soft = new WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { ...opt, depthBuffer: false });
    }
    let bw = w, bh = h;
    for (let i = 0; i < this.levels; i++) {
      bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1);
      this.down.push(new WebGLRenderTarget(bw, bh, { ...opt, depthBuffer: false }));
      if (i < this.levels - 1) this.up.push(new WebGLRenderTarget(bw, bh, { ...opt, depthBuffer: false }));
    }
  }

  private draw(mat: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  render(scene: Scene, camera: PerspectiveCamera, p: PostParams, time: number, aspect: number) {
    const r = this.renderer, lens = this.soft && p.blur > 0.01 ? this.soft : null, over = this.scene.depthTexture && this.over; let whole = this.scene; this.over = null;
    // the depth is only copied out of the multisampled buffer when somebody reads it
    this.scene.resolveDepthBuffer = !!lens || !!over;
    r.setRenderTarget(this.scene);
    r.clear();
    r.render(scene, camera);
    if (over) {
      const { width, height } = this.scene, o = over.uniforms, { elements: e } = camera.projectionMatrix; this.mixed ??= new WebGLRenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false, depthBuffer: false });
      o.tScene.value = this.scene.texture; o.tDepth.value = this.scene.depthTexture; o.uCamera.value.copy(camera.matrixWorld); o.uRay.value.set(1 / e[0], 1 / e[5]); if (camera.reversedDepth) o.uClip.value.set(camera.far, camera.near); else o.uClip.value.set(camera.near, camera.far);
      this.draw(over, this.mixed); whole = this.mixed;
    }
    if (lens) {
      const l = this.lensMat.uniforms, h = lens.height;
      l.tMap.value = whole.texture; l.tDepth.value = this.scene.depthTexture; l.uTexel.value.set(1 / lens.width, 1 / h); if (camera.reversedDepth) l.uClip.value.set(camera.far, camera.near); else l.uClip.value.set(camera.near, camera.far);
      l.uFocus.value = p.focus; l.uScale.value = 0.034 * h * p.blur; l.uMost.value = Math.min(8, 0.0165 * h);
      this.draw(this.lensMat, lens);
    }
    let bloom = null;
    if (this.levels > 0 && p.bloom > 0) {
      const u = this.downMat.uniforms;
      u.uThreshold.value = p.threshold;
      let src = whole;
      for (const [i, t] of this.down.entries()) {
        u.tMap.value = src.texture; u.uFirst.value = i === 0; u.uTexel.value.set(1 / src.width, 1 / src.height);
        this.draw(this.downMat, t);
        src = t;
      }
      const v = this.upMat.uniforms;
      for (let i = this.levels - 2; i >= 0; i--) {
        v.tMap.value = src.texture; v.tBase.value = this.down[i].texture; v.uTexel.value.set(1 / src.width, 1 / src.height); v.uMix.value = 0.82;
        this.draw(this.upMat, this.up[i]);
        src = this.up[i];
      }
      bloom = src.texture;
    }
    const f = this.finalMat.uniforms;
    f.tScene.value = whole.texture;
    f.tBloom.value = bloom; f.tSoft.value = lens?.texture ?? null; f.uLens.value = !!lens;
    f.uBloom.value = bloom ? p.bloom * 0.34 : 0;
    f.uTexel.value.set(1 / this.scene.width, 1 / this.scene.height);
    f.uCenter.value.copy(p.center); f.uShadow.value.copy(p.shadowTint); f.uHigh.value.copy(p.highTint); f.uFlash.value.copy(p.flash);
    f.uExposure.value = p.exposure; f.uVignette.value = p.vignette; f.uGrain.value = p.grain; f.uSaturation.value = p.saturation; f.uContrast.value = p.contrast;
    f.uAberration.value = p.aberration; f.uRadial.value = p.radial; f.uFade.value = p.fade; f.uTime.value = time % 10; f.uAspect.value = aspect; f.uFxaa.value = this.msaa === 0;
    this.draw(this.finalMat, null);
  }

  private disposeTargets() {
    this.scene?.depthTexture?.dispose(); this.scene?.dispose();
    this.soft?.dispose(); this.soft = null; this.mixed?.dispose(); this.mixed = null;
    for (const t of [...this.down, ...this.up]) t.dispose();
    this.down = [];
    this.up = [];
  }

  dispose() { this.disposeTargets(); this.downMat.dispose(); this.upMat.dispose(); this.finalMat.dispose(); this.lensMat.dispose(); this.quad.dispose(); }
}
