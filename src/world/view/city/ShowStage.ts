import { tr } from '@/i18n';
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Sphere, Vector3 } from 'three';
import { canvasTexture, type Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import type { Shared } from './shared';
import { BEAR, CLEAR_GLSL, DICE_GLSL } from './ShowBear';

const TEXT = 'BERLINER BÄR  ◆  BITTE NICHT FÜTTERN  ◆  STREICHELN NUR MIT TERMIN  ◆  ';
const RING = 25, LAMPS = 6, FAR = 33, TOP = 820;
/** Parts of the stage; the shafts and the column come last, because the lowest level leaves them out. */
const PART = { text: 0, dash: 1, disc: 2, shaft: 3, column: 4 };
/** Squares of the ground (every five metres) in the piece of the city it stands in. */
const HOME: readonly [number, number] = [Math.floor(BEAR.x / CHUNK), Math.floor(BEAR.z / CHUNK)], REACH = 9;

/** What carries the bear: rings of writing, the disc below its feet, the shafts of the projectors and the column of light above it. Metres from the ground below it. */
function stage(): { g: BufferGeometry; plain: number } {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = [], p = new Vector3(), q = new Vector3();
  const strip = (n: number, id: number, at: (u: number, v: number) => Vector3, out: (u: number) => Vector3) => {
    const first = pos.length / 3;
    for (let i = 0; i <= n; i++) for (const v of [0, 1]) { at(i / n, v).toArray(pos, pos.length); out(i / n).toArray(nor, nor.length); uv.push(i / n, v); part.push(id); }
    for (let i = 0; i < n; i++) { const a = first + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  };
  const round = (id: number, r: number, R: number, low: number, high: number, n = 72) => strip(n, id, (u, v) => { const a = u * 2 * Math.PI, w = v ? R : r; return p.set(Math.sin(a) * w, v ? high : low, Math.cos(a) * w); }, (u) => q.set(Math.sin(u * 2 * Math.PI), 0, Math.cos(u * 2 * Math.PI)));
  round(PART.text, RING, RING, BEAR.ring - 4.2, BEAR.ring - 0.4); round(PART.dash, RING + 3.2, RING + 3.2, BEAR.ring - 5.4, BEAR.ring - 4.6); round(PART.dash, RING - 2.5, RING - 2.5, BEAR.ring + 0.4, BEAR.ring + 0.9); round(PART.disc, 0.1, RING, BEAR.ring - 0.1, BEAR.ring - 0.1);
  const plain = idx.length, axis = new Vector3(), a1 = new Vector3(), a2 = new Vector3(), from = new Vector3();
  for (let k = 0; k < LAMPS; k++) {
    const a = ((k + 0.5) / LAMPS) * 2 * Math.PI, x = Math.sin(a), z = Math.cos(a);
    from.set(x * FAR, 0, z * FAR); axis.set(-x * FAR * 0.98, BEAR.ring + (k % 2 ? 34 : 60), -z * FAR * 0.98); a1.crossVectors(axis, p.set(0, 1, 0)).normalize(); a2.crossVectors(axis, a1).normalize();
    const side = (u: number, o: Vector3) => o.copy(a1).multiplyScalar(Math.sin(u * 2 * Math.PI)).addScaledVector(a2, Math.cos(u * 2 * Math.PI));
    strip(16, PART.shaft, (u, v) => side(u, p).multiplyScalar(v ? 13 : 0.35).add(from).addScaledVector(axis, v * 1.15), (u) => side(u, q));
  }
  round(PART.column, 15, 95, BEAR.ring, TOP, 24);
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aPart', part, 1]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  g.setIndex(idx); g.boundingSphere = new Sphere(new Vector3(0, TOP / 2, 0), TOP / 2 + 100);
  return { g, plain };
}

/** The light of the bear on the wet square, on the ground itself a finger's breadth higher. */
function pool({ cx, cz, heights }: Chunk): BufferGeometry {
  const step = CHUNK / CELLS, mx = Math.round((BEAR.x - cx * CHUNK) / step), mz = Math.round((BEAR.z - cz * CHUNK) / step), n = REACH * 2 + 1, at = new Float32Array(n * n * 3), idx: number[] = [];
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const gx = mx - REACH + i, gz = mz - REACH + j; at.set([cx * CHUNK + gx * step - BEAR.x, heights[gz * (CELLS + 1) + gx] + 0.04, cz * CHUNK + gz * step - BEAR.z], k * 3);
    if (i < n - 1 && j < n - 1) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setIndex(idx);
  return g;
}

export class ShowStage {
  readonly mesh: Mesh; readonly ground: Mesh;
  private readonly plain: number;
  private readonly none = new BufferGeometry();

  constructor(d: Disposer, { uniforms: { uTime, uCalm } }: Shared, uAwake: { value: number }) {
    const { g, plain } = stage(), look = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const;
    this.plain = plain; d.add(this.none);
    const text = canvasTexture(d, 2048, 64, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = '700 50px "Arial Narrow", Arial, sans-serif'; c.scale(w / c.measureText(tr(TEXT)).width, 1); c.fillText(tr(TEXT), 0, h * 0.54); }, true);
    const mat = d.add(new ShaderMaterial({
      ...look, side: DoubleSide, uniforms: { uTime, uCalm, uAwake, uText: { value: text } },
      vertexShader: /* glsl */`attribute float aPart; varying vec2 vUv; varying vec3 vN, vTo, vP; flat varying float vPart; varying float vClear; uniform float uTime; ${CLEAR_GLSL}
        void main() {
          vec3 p = position; vUv = uv; vPart = aPart; vN = normal; vP = p;
          vec4 w = modelMatrix * vec4( p, 1.0 ); vTo = w.xyz - cameraPosition; vClear = clearAt( length( vTo ) ); gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`uniform sampler2D uText; uniform float uTime, uCalm, uAwake; varying vec2 vUv; varying vec3 vN, vTo, vP; flat varying float vPart; varying float vClear; ${DICE_GLSL}
        const vec3 CYAN = vec3( 0.03, 0.66, 1.0 ), PINK = vec3( 1.0, 0.05, 0.5 );
        void main() {
          vec3 c = vec3( 0.0 ); int part = int( vPart + 0.5 ); vec3 n = normalize( vN ), e = normalize( vTo ); float d = length( vTo );
          // seen across, a hollow body of light is thickest in its middle
          float thick = abs( dot( n, e ) ) / max( 0.15, length( e.xz ) );
          if ( part == ${PART.text} ) {
            float rail = 1.0 - smoothstep( 0.02, 0.05, min( vUv.y, 1.0 - vUv.y ) ), u = vUv.x + uTime * 0.012;
            // whoever looks at the inside sees no letters: they would be the wrong way round
            if ( gl_FrontFacing ) { float t = texture2D( uText, vec2( u, vUv.y * 0.9 + 0.05 ) ).r; c = CYAN * ( smoothstep( 0.25, 0.7, t ) * 1.7 + 0.05 ) + PINK * rail * 1.1; }
            else c = CYAN * ( 0.03 + 0.12 * step( 0.5, fract( u * 90.0 ) ) * step( abs( vUv.y - 0.5 ), 0.16 ) ) + PINK * rail * 0.5;
          } else if ( part == ${PART.dash} ) c = PINK * step( 0.45, fract( vUv.x * 72.0 - uTime * 0.35 ) ) * ( 0.35 + 1.2 * step( 0.8, fract( vUv.x * 6.0 - uTime * 0.09 ) ) );
          else if ( part == ${PART.disc} ) { float r = length( vP.xz ) / ${RING}.0, w = fwidth( r * 9.0 ) + 0.02, a = abs( fract( r * 9.0 - uTime * 0.12 ) - 0.5 ); c = CYAN * ( 0.05 + 0.3 * exp( - r * 4.0 ) + 0.4 * ( 1.0 - smoothstep( 0.06, 0.06 + w, a ) ) * min( 1.0, 0.12 / w ) * r + 0.8 * smoothstep( 0.965, 0.99, r ) ); }
          else if ( part == ${PART.shaft} ) { float far = max( 0.0, 1.0 - vUv.y ), ray = 0.75 + 0.25 * sin( vUv.x * 37.7 + uTime * 0.8 ) * sin( vUv.x * 62.8 - uTime * 0.5 ); c = mix( CYAN, PINK, 0.12 + 0.3 * vUv.y ) * thick * thick * far * ( 0.3 * far + 0.06 ) * ray; }
          else { float h = vUv.y, drift = 0.7 + 0.3 * sin( vP.y * 0.045 - uTime * 0.9 ) * sin( vP.y * 0.017 + uTime * 0.4 ); c = mix( CYAN, PINK, smoothstep( 0.2, 0.9, h ) * 0.25 ) * pow( clamp( thick, 0.0, 1.0 ), 2.0 ) * ( 1.0 - h ) * ( 1.0 - h ) * 0.17 * drift * smoothstep( 30.0, 110.0, length( vTo.xz ) ) * ( 1.0 + 9.0 * smoothstep( 250.0, 700.0, d ) ); }
          // nobody walks into a wall of light
          gl_FragColor = vec4( c * vClear * ( 1.0 - uCalm ) * mix( 0.03, 1.0, uAwake ) * smoothstep( 1.0, 14.0, d ), 1.0 );
        }`,
    }));
    // two passes for both sides would only double the calls: added light has no order
    mat.forceSinglePass = true;
    this.mesh = new Mesh(g, mat); d.add(g); this.mesh.position.set(BEAR.x, BEAR.ground, BEAR.z); this.mesh.renderOrder = 19;
    this.ground = new Mesh(this.none, d.add(new ShaderMaterial({
      ...look, uniforms: { uTime, uCalm, uAwake }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `varying vec2 vP; varying float vClear; ${CLEAR_GLSL} void main() { vP = position.xz; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vClear = clearAt( length( p.xyz ) ); gl_Position = projectionMatrix * p; }`,
      fragmentShader: /* glsl */`varying vec2 vP; varying float vClear; uniform float uTime, uCalm, uAwake;
        void main() {
          float r = length( vP ), a = atan( vP.x, vP.y ), end = 1.0 - smoothstep( 30.0, 44.0, r );
          vec2 q = vP * 0.55; for ( int i = 0; i < 3; i++ ) q += 0.55 * sin( q.yx * 1.7 + uTime * vec2( 0.31, -0.27 ) + float( i ) * 2.1 );
          float wave = pow( max( 0.0, 0.5 + 0.5 * sin( q.x + q.y ) ), 3.0 ), ring = exp( - abs( r - ${RING}.0 ) * 0.5 );
          vec3 c = mix( vec3( 0.02, 0.5, 0.85 ), vec3( 0.85, 0.05, 0.5 ), 0.5 + 0.5 * sin( a + uTime * 0.2 ) * smoothstep( 6.0, 26.0, r ) ) * ( 0.44 * exp( - r * 0.05 ) * ( 0.5 + 0.9 * wave ) + 0.32 * ring );
          // the lamps of the projectors
          float k = ( floor( a / ${(Math.PI * 2 / LAMPS).toFixed(5)} ) + 0.5 ) * ${(Math.PI * 2 / LAMPS).toFixed(5)}, l = length( vP - vec2( sin( k ), cos( k ) ) * ${FAR}.0 );
          c += vec3( 0.25, 0.85, 1.0 ) * ( 1.6 * ( 1.0 - smoothstep( 0.6, 1.0, l ) ) + 0.4 * exp( - l * 0.6 ) + 0.8 * ( 1.0 - smoothstep( 0.0, 0.12, abs( l - 1.5 ) ) ) );
          gl_FragColor = vec4( c * end * vClear * ( 1.0 - uCalm ) * mix( 0.04, 1.0, uAwake ), 1.0 );
        }`,
    })));
    this.ground.position.set(BEAR.x, 0, BEAR.z); this.ground.renderOrder = 5; this.ground.visible = false; this.ground.frustumCulled = false;
  }

  add(c: Chunk) { if (c.cx === HOME[0] && c.cz === HOME[1]) { this.clear(); this.ground.geometry = pool(c); this.ground.visible = true; } }
  remove(key: string) { if (key === HOME.join('_')) this.clear(); }
  private clear() { const { ground, none } = this; if (ground.geometry !== none) { ground.geometry.dispose(); ground.geometry = none; } ground.visible = false; }
  /** On a phone nothing may lie over the whole picture: without the shafts and the column. */
  quality(q: QualityProfile) { this.mesh.geometry.setDrawRange(0, q.id === 'LOW' ? this.plain : Infinity); }
  dispose() { this.clear(); }
}
