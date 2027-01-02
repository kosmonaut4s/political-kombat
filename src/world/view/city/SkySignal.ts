import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector3 } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { tr } from '@/i18n';
import { Rng } from '@/utils/random';
import type { District } from '../../city/life';
import { FACE_GLSL } from './LifeField';
import { type Shared, uStill } from './shared';

const DOTS: Readonly<Record<QualityId, number>> = { LOW: 2200, MEDIUM: 4200, HIGH: 7500, ULTRA: 9000 }, MOST = 9000;
/** Seconds after which amber comes on, after which it bursts, and that it is there at all. */
const AMBER = 4.6, BURST = 4.5, LASTS = 9;
type Face = NonNullable<District['face']>;

/** A traffic light as high as a house: from red over amber to green. */
const SIGNAL = /* glsl */`
        // three round lights above each other in a frame, all of it in small squares like on a board
        float a = aOwn.w * 6.2832, n = floor( aOwn.y * 3.0 ); hue = n;
        float now = uT < ${AMBER} ? 0.0 : uT < uGreen ? 1.0 : 2.0, since = uT - ( now < 0.5 ? 0.9 : now < 1.5 ? ${AMBER} : uGreen );
        if ( part < 0.72 ) { q = vec2( cos( a ), sin( a ) ) * sqrt( aOwn.z ) * 7.4 + vec2( 0.0, ( 1.0 - n ) * 18.5 ); on = n == now ? 1.0 + 1.6 * exp( - max( 0.0, since ) * 3.0 ) : 0.045; }
        else if ( part < 0.86 ) { q = vec2( cos( a ), sin( a ) ) * ( 8.4 + 0.5 * aOwn.z ) + vec2( 0.0, ( 1.0 - n ) * 18.5 ); on = n == now ? 0.9 : 0.16; }
        else { float e = aOwn.w * 4.0, l = fract( e ) * 2.0 - 1.0; q = e < 1.0 ? vec2( l * 11.0, 29.0 ) : e < 2.0 ? vec2( l * 11.0, - 29.0 ) : vec2( e < 3.0 ? - 11.0 : 11.0, l * 29.0 ); on = 0.5; hue = now; }
        q = floor( q / 0.62 + 0.5 ) * 0.62;`;
/** A form as large: its fourteen boxes are ticked one after the other, and then a stamp comes down on it. */
const FORM = /* glsl */`
        float since = uT - uGreen, l = aOwn.z, n = floor( aOwn.y * 14.0 ), y = 11.5 - n * 2.55; hue = 1.0;
        if ( part < 0.13 ) { float e = aOwn.w * 4.0, k = fract( e ) * 2.0 - 1.0; q = e < 1.0 ? vec2( k * 19.0, 27.0 ) : e < 2.0 ? vec2( k * 19.0, - 27.0 ) : vec2( e < 3.0 ? - 19.0 : 19.0, k * 27.0 ); on = 0.5; }
        else if ( part < 0.2 ) { q = vec2( - 15.5 + 26.0 * l, 21.5 - 2.6 * aOwn.y ); on = 0.4; }
        else if ( part < 0.5 ) {
          float t = uT - 1.3 - n * ( uGreen - 2.6 ) / 14.0;
          if ( aOwn.w < 0.34 ) { q = vec2( - 15.5 + ( 15.0 + 9.0 * fract( n * 0.618 ) ) * l, y ); on = 0.3; }
          else if ( aOwn.w < 0.6 ) { float e = l * 4.0, k = fract( e ) * 2.0 - 1.0; q = vec2( 13.0, y ) + 0.95 * ( e < 1.0 ? vec2( k, 1.0 ) : e < 2.0 ? vec2( k, - 1.0 ) : vec2( e < 3.0 ? - 1.0 : 1.0, k ) ); on = 0.35; }
          else { q = vec2( 13.0, y ) + ( l < 0.33 ? mix( vec2( - 0.9, 0.1 ), vec2( - 0.2, - 0.8 ), l * 3.0 ) : mix( vec2( - 0.2, - 0.8 ), vec2( 2.0, 1.9 ), ( l - 0.33 ) * 1.5 ) ); on = l < t * 3.0 ? 1.0 + 1.6 * exp( - t * 3.0 ) : 0.0; hue = 2.0; }
        } else {
          // from close before one's eyes down onto the sheet
          float k = clamp( 1.0 + since / 0.4, 0.0, 1.0 ); k *= k; q = mat2( 0.955, 0.296, - 0.296, 0.955 ) * position.xy * mix( 4.5, 1.0, k ) - vec2( 0.0, 4.0 ); on = k > 0.0 ? mix( 0.05, 1.1, k ) * ( 1.0 + 2.5 * exp( - max( 0.0, since ) * 3.5 ) ) : 0.0; hue = 0.0;
        }
        if ( part < 0.5 ) on *= mix( 0.85, abs( dot( q + vec2( 0.0, 4.0 ), vec2( - 0.296, 0.955 ) ) ) < 6.6 ? 0.06 : 0.45, smoothstep( 0.0, 0.5, since ) ); // what lies below the stamp cannot be read any more
        if ( since > 0.0 ) q.y -= 2.2 * exp( - since * 4.0 ) * cos( since * 26.0 ) * ( 1.0 - uStill );`;

/** Places on what is stamped, in metres around its middle: a word in a frame. */
function stamped(word: string, rng: Rng, out: Float32Array): void {
  const el = document.createElement('canvas'), w = el.width = 512, h = el.height = 132, c = el.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeRect(5, 5, w - 10, h - 10); c.font = '900 104px "Barlow Condensed", "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(word, w / 2, h / 2 + 5, w - 46);
  const { data } = c.getImageData(0, 0, w, h), at: number[] = []; for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] > 127) at.push(i);
  for (let i = 0; at.length && i < out.length; i += 3) { const k = at[rng.int(at.length)]; out[i] = ((k % w) - w / 2) * 0.088; out[i + 1] = (h / 2 - Math.floor(k / w)) * 0.088; }
}

/** The end of a quarrel, for everybody to see, over the heart of its district: a signal that turns green, or a form that is stamped. And then it rains down on the whole square. */
export class SkySignal {
  private readonly d = new Disposer(); private readonly all: Readonly<Record<Face, Points>>; private readonly dots: BufferGeometry; private face: Face = 'ampel'; private readonly at = { value: new Vector3() }; /** seconds since it has begun, and when it turns green */ private readonly time = { value: 1e3 }; private readonly green = { value: 9 };
  /** nothing of it is in the picture of a film */
  hidden = false;

  constructor(s: Shared) {
    const { d } = this, rng = new Rng(29), own = new Float32Array(MOST * 4), word = new Float32Array(MOST * 3); for (let i = 0; i < own.length; i++) own[i] = rng.next(); stamped(tr('GENEHMIGT'), rng, word);
    const g = this.dots = d.add(new BufferGeometry()); g.setAttribute('position', new BufferAttribute(word, 3)); g.setAttribute('aOwn', new BufferAttribute(own, 4)); g.setDrawRange(0, DOTS[s.q.id]);
    const make = (face: number, what: string) => { const p = new Points(g, d.add(new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uAt: this.at, uT: this.time, uGreen: this.green, uStill },
      vertexShader: /* glsl */`
      attribute vec4 aOwn; uniform vec3 uAt; uniform float uT, uGreen, uStill; varying vec3 vC; ${FACE_GLSL}
      void main() {
        float part = aOwn.x, on = 0.0, hue = 0.0; vec2 q; ${what}
        vec2 to = cameraPosition.xz - uAt.xz; to /= max( 0.1, length( to ) ); vec3 top = uAt + vec3( 0.0, 9.0, 0.0 ), p = uAt + vec3( to.y * q.x, 49.0 + q.y, - to.x * q.x );
        // it shoots up out of what stands there
        float come = clamp( ( uT - aOwn.z * 0.7 ) / 1.1, 0.0, 1.0 ); come = 1.0 - ( 1.0 - come ) * ( 1.0 - come ) * ( 1.0 - come ); p = mix( top, p, come );
        // and when it is over it flies apart over the square and rains down
        float u = max( 0.0, uT - uGreen - ${BURST} + 1.6 * fract( aOwn.w * 7.0 ) * uStill ) * ( 1.0 - 0.85 * uStill ), way = fract( aOwn.w * 31.0 + aOwn.z ) * 6.2832, v = 12.0 + 60.0 * aOwn.z * aOwn.z; p.xz += vec2( cos( way ), sin( way ) ) * v * ( 1.0 - exp( - u * 1.1 ) ); p.y += 9.0 * u * fract( aOwn.y * 13.0 ) - 5.5 * u * u * ( 0.5 + 0.5 * fract( aOwn.y * 7.0 ) );
        bool there = uT < uGreen + ${LASTS}.0 && p.y > uAt.y - 1.0; vec4 mv = modelViewMatrix * vec4( p, 1.0 ); gl_Position = there ? projectionMatrix * mv : vec4( 0.0, 0.0, 2.0, 1.0 );
        if ( u > 0.0 ) { hue = ${face}.0 > 1.5 ? floor( fract( aOwn.y * 29.0 ) * 3.0 ) : 2.0; on = 0.25 + 0.9 * step( 0.6, fract( aOwn.x * 53.0 + uT * ( 0.6 + 1.4 * ( 1.0 - uStill ) ) ) ); }
        gl_PointSize = clamp( ( u > 0.0 ? 330.0 : 430.0 ) / max( 1.0, - mv.z ), 1.6, 12.0 ); vC = faceHue( ${face}.0, hue ) * on * 0.62 * ( 1.0 - smoothstep( ${LASTS - 2.5}, ${LASTS}.0, uT - uGreen ) );
      }`, fragmentShader: 'varying vec3 vC; void main() { vec2 q = abs( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vC * ( 1.0 - smoothstep( 0.3, 0.5, max( q.x, q.y ) ) ), 1.0 ); }' })));
      p.frustumCulled = false; p.visible = false; p.matrixAutoUpdate = false; p.renderOrder = 12; s.world.add(p); return p; };
    this.all = { ampel: make(1, SIGNAL), akte: make(2, FORM) };
  }
  quality(s: Shared): void { this.dots.setDrawRange(0, DOTS[s.q.id]); }
  /** It rises there, and turns green after so many seconds. */
  begin(face: Face, at: Vector3, green: number): void { this.face = face; this.at.value.copy(at); this.green.value = green; this.time.value = 0; }
  update(dt: number, first: boolean): void { this.time.value += dt; for (const [face, p] of Object.entries(this.all)) p.visible = first || (face === this.face && !this.hidden && this.time.value < this.green.value + LASTS); }
  off(): void { for (const p of Object.values(this.all)) p.visible = false; }
  dispose(): void { for (const p of Object.values(this.all)) p.removeFromParent(); this.d.dispose(); }
}
