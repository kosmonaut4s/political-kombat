import { tr } from '@/i18n';
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, Mesh, PlaneGeometry, Points, ShaderMaterial, Sphere, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { LIFE_GLSL, uLife } from './LifeField';
import { type Shared, uMown, uStill } from './shared';
import { CLEAR_GLSL } from './ShowBear';

/** The middle of the two lawns of Leipziger Platz: east, height of the grass, south. */
const LAWNS = [[-43, 1.05, 1001], [-43, 0.9, 1072]] as const;
/** What the swarm of lights becomes, one after the other: the law, what it costs, what comes of it, and that everybody loves each other all the same. */
const SIGNS = ['§', '€', 'JEIN', '♥'] as const;
/** Metres: how high the middle of a sign hangs above the trees, how high and how wide it may be, and how thick. */
const UP = 38, HIGH = 21, WIDE = 34, THICK = 2.2;
/** Lights in a swarm and drops in a fountain. */
const SWARM = 7000, DROPS = 5200, SHARE: Record<QualityProfile['id'], number> = { LOW: 0.25, MEDIUM: 0.5, HIGH: 1, ULTRA: 1 };

/** So many places inside of the letters, from the middle of them. The seeds are the same everywhere, so nothing jumps when somebody comes back. */
function placesOf(text: string, n: number, random: () => number): number[] {
  const el = document.createElement('canvas'), c = el.getContext('2d', { willReadFrequently: true })!, W = el.width = 640, H = el.height = 256;
  c.font = "900 200px 'Barlow Condensed', 'Arial Narrow', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(tr(text), W / 2, H / 2);
  const px = c.getImageData(0, 0, W, H).data, full: [number, number][] = []; let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 128) { full.push([x, y]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = Math.min(HIGH / Math.max(1, y1 - y0), WIDE / Math.max(1, x1 - x0)), out: number[] = [];
  for (let i = 0; i < n; i++) { const [x, y] = full[Math.floor(random() * full.length)] ?? [W / 2, H / 2]; out.push((x + random() - (x0 + x1) / 2) * k, ((y0 + y1) / 2 - y - random()) * k, (random() - 0.5) * THICK); }
  return out;
}

/** Leipziger Platz: over each lawn a swarm of small lights that forms one sign after the other, and below it a fountain of light that dances on glowing rings. */
export class ShowPlaza {
  readonly root = new Group();
  /** too small or too flat to be seen in the wet street */
  readonly low: Mesh[] = [];
  private readonly parts: { shape: BufferGeometry; n: number }[] = [];

  constructor(d: Disposer, { uniforms: { uTime, uCalm } }: Shared) {
    let s = 7; const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const uniforms = { uTime, uCalm, uStill, uLife }, look = { uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending };
    const swarm = d.add(new BufferGeometry()), drops = d.add(new BufferGeometry());
    SIGNS.forEach((text, i) => swarm.setAttribute(i ? `aSign${i}` : 'position', new Float32BufferAttribute(placesOf(text, SWARM, random), 3)));
    swarm.setAttribute('aLot', new Float32BufferAttribute(Array.from({ length: SWARM * 3 }, random), 3)); swarm.boundingSphere = new Sphere(new Vector3(0, UP, 0), 26);
    drops.setAttribute('position', new Float32BufferAttribute(Array.from({ length: DROPS * 3 }, random), 3)); drops.boundingSphere = new Sphere(new Vector3(0, 8, 0), 18);
    this.parts.push({ shape: swarm, n: SWARM }, { shape: drops, n: DROPS });

    const dot = 'varying vec3 vC; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vC * ( exp( - r * r * 5.0 ) * ( 1.0 - smoothstep( 0.75, 1.0, r ) ) ), 1.0 ); }';
    const lights = d.add(new ShaderMaterial({
      ...look, fragmentShader: dot,
      vertexShader: /* glsl */`attribute vec3 aSign1, aSign2, aSign3, aLot; uniform float uTime, uCalm, uStill; varying vec3 vC; ${CLEAR_GLSL}${LIFE_GLSL}
        vec3 sign1( float i ) { return i < 0.5 ? position : i < 1.5 ? aSign1 : i < 2.5 ? aSign2 : aSign3; }
        void main() {
          // both lawns show the same sign, one of them half a sign later
          vec3 mid = ( modelMatrix * vec4( 0.0, ${UP}.0, 0.0, 1.0 ) ).xyz; float t = uTime / 9.0 + step( 1040.0, mid.z ) * 0.5, n = mod( floor( t ), 4.0 );
          // the lights set off one after the other
          float k = smoothstep( 0.0, 1.0, clamp( ( fract( t ) * 9.0 - 6.2 - aLot.x * 1.1 ) / 1.7, 0.0, 1.0 ) ), loose = k * ( 1.0 - k ) * 4.0;
          vec3 p = mix( sign1( n ), sign1( mod( n + 1.0, 4.0 ) ), k );
          float a = aLot.y * 6.2832 + uTime * ( 0.5 + aLot.z ); p += vec3( sin( a ), cos( a * 0.8 ), sin( a * 1.3 ) ) * ( 0.12 + loose * mix( 5.0, 1.5, uStill ) * ( 0.3 + aLot.z ) );
          // it always turns to whoever looks, swinging a little so that one sees how thick it is
          vec2 to = normalize( cameraPosition.xz - mid.xz + 1e-4 ); float w = 0.38 * sin( uTime * 0.45 ), c = cos( w ), s = sin( w ); to = vec2( to.x * c - to.y * s, to.x * s + to.y * c );
          vec3 at = mid + vec3( to.y * p.x + to.x * p.z, p.y, - to.x * p.x + to.y * p.z ); vec4 eye = viewMatrix * vec4( at, 1.0 ); float far = max( 1.0, - eye.z );
          gl_Position = projectionMatrix * eye; float want = 330.0 / far, size = clamp( want, 2.2, 14.0 ), wide = max( size, 3.0 ); gl_PointSize = wide; // with less than three pixels a light twinkles from one to the next as it moves; it shines as much as before
          vec3 hue = n < 0.5 ? vec3( 0.1, 0.75, 1.0 ) : n < 1.5 ? vec3( 1.0, 0.62, 0.12 ) : n < 2.5 ? vec3( 0.75, 0.2, 1.0 ) : vec3( 1.0, 0.08, 0.38 ), next = n < 0.5 ? vec3( 1.0, 0.62, 0.12 ) : n < 1.5 ? vec3( 0.75, 0.2, 1.0 ) : n < 2.5 ? vec3( 1.0, 0.08, 0.38 ) : vec3( 0.1, 0.75, 1.0 );
          vC = mix( hue, next, k ) * ( 0.65 + 0.35 * sin( a * 1.7 ) ) * ( 1.0 + 1.2 * loose ) * 0.7 * min( 1.0, want / size + 0.25 ) * size * size / ( wide * wide ) * clearAt( far ) * ( 1.0 - uCalm ) * lifeAt( mid.xz ).a;
        }`,
    }));
    const water = d.add(new ShaderMaterial({
      ...look, fragmentShader: dot,
      vertexShader: /* glsl */`uniform float uTime, uCalm, uStill; varying vec3 vC; ${CLEAR_GLSL}${LIFE_GLSL}
        void main() {
          // two rings of jets and one in the middle; each jet has a height of its own that runs around the ring like a wave
          float ring = position.x < 0.14 ? 0.0 : position.x < 0.5 ? 1.0 : 2.0, jets = ring < 0.5 ? 1.0 : ring < 1.5 ? 10.0 : 20.0, a = floor( position.y * jets ) / jets * 6.2832, speed = mix( 1.0, 0.5, uStill );
          float high = ring < 0.5 ? 13.0 + 4.0 * sin( uTime * 0.7 * speed ) : ring < 1.5 ? 7.0 + 3.5 * sin( a * 2.0 + uTime * 1.5 * speed ) : 3.6 + 2.2 * sin( a * 3.0 - uTime * 1.9 * speed );
          float rise = sqrt( 2.0 * 9.81 * high ), life = 2.0 * rise / 9.81, /* the clock goes by the mean height of a ring: divided by a life that changes, the drops jumped about, and more so the later it got */ t = fract( position.z + uTime / ( 0.90305 * sqrt( ring < 0.5 ? 13.0 : ring < 1.5 ? 7.0 : 3.6 ) ) ) * life, up = rise * t - 4.905 * t * t, r = ring * 5.5 - ( ring > 0.5 ? 0.55 * t : 0.0 );
          float lot = fract( position.x * 91.7 + position.z * 37.3 ), b = lot * 6.2832; vec3 p = vec3( sin( a ) * r, up, cos( a ) * r ) + vec3( sin( b ), 0.0, cos( b ) ) * t * ( 0.12 + 0.25 * fract( lot * 17.0 ) );
          vec4 eye = modelViewMatrix * vec4( p, 1.0 ); float far = max( 1.0, - eye.z ), want = 190.0 / far, size = clamp( want, 2.0, 12.0 ), wide = max( size, 3.0 ); gl_Position = projectionMatrix * eye; gl_PointSize = wide;
          vC = mix( vec3( 0.08, 0.62, 1.0 ), vec3( 1.0, 0.12, 0.62 ), clamp( up / 12.0 + 0.25 * sin( uTime * 0.4 + ring ), 0.0, 1.0 ) ) * ( 0.45 + 0.5 * lot ) * min( 1.0, want / size + 0.2 ) * size * size / ( wide * wide ) * clearAt( far ) * smoothstep( 1.0, 4.0, far ) * ( 1.0 - uCalm ) * lifeAt( ( modelMatrix * vec4( p, 1.0 ) ).xz ).a;
        }`,
    }));
    const rings = d.add(new ShaderMaterial({
      ...look, uniforms: { ...uniforms, uMown }, vertexShader: `varying vec2 vP, vAt; varying float vFar; void main() { vAt = ( modelMatrix * vec4( position, 1.0 ) ).xz; vP = uv * 2.0 - 1.0; vec4 eye = modelViewMatrix * vec4( position, 1.0 ); vFar = - eye.z; gl_Position = projectionMatrix * eye; }`,
      fragmentShader: /* glsl */`uniform float uTime, uCalm, uStill; uniform vec4 uMown; varying vec2 vP, vAt; varying float vFar; ${CLEAR_GLSL}${LIFE_GLSL}
        float line( float d, float wide ) { return exp( - d * d / ( wide * wide ) ); }
        void main() {
          float r = length( vP ) * 17.0, a = atan( vP.y, vP.x ), wave = fract( r / 17.0 - uTime * mix( 0.16, 0.06, uStill ) ), thin = 0.09 + vFar * 0.0012;
          float still = line( r - 5.5, thin ) + line( r - 11.0, thin ) + 0.8 * line( r - 15.6, thin ) * step( 0.35, fract( a * 3.8197 + uTime * 0.05 ) );
          vec3 c = vec3( 0.06, 0.7, 1.0 ) * ( still * 1.5 + 0.13 * exp( - r * 0.2 ) ) + vec3( 1.0, 0.1, 0.6 ) * ( 0.4 * pow( max( wave, 0.0 ), 9.0 ) + 0.07 * exp( - abs( r - 11.0 ) * 0.5 ) );
          // nothing shines on the air above a hole
          float gap = uMown.z > 1.01 ? smoothstep( uMown.z - 0.9, uMown.z, length( vAt - uMown.xy ) ) : 1.0;
          gl_FragColor = vec4( c * gap * ( 1.0 - smoothstep( 15.8, 17.0, r ) ) * clearAt( vFar ) * ( 1.0 - uCalm ) * lifeAt( vAt ).a, 1.0 );
        }`,
    }));
    const flat = d.add(new PlaneGeometry(34, 34).rotateX(-Math.PI / 2).translate(0, 0.16, 0));
    for (const at of LAWNS) for (const o of [new Points(swarm, lights), new Points(drops, water), new Mesh(flat, rings)]) { o.position.set(at[0], at[1], at[2]); o.renderOrder = 6; this.root.add(o); if (o instanceof Mesh) this.low.push(o); }
  }

  quality(q: QualityProfile) { for (const { shape, n } of this.parts) shape.setDrawRange(0, Math.round(n * SHARE[q.id])); }
}
