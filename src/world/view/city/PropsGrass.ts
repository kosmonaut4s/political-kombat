import { LIFE_GLSL, uLife, uVeil } from './LifeField';
import { BufferGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, RGFormat, ShaderMaterial, Sphere, Vector3 } from 'three';
import { Rng } from '@/utils/random';
import { SURF } from '../../city/format';
import { CELLS, CHUNK, type Chunk } from '../../core/chunk';
import { lawnOf } from './PropsGreen';
import { DUSK_GLSL, fog, WIND_GLSL } from './PropsTrees';
import { LAWN_GLSL } from './StreetsShader';
import { type Frame, GLOW_GLSL, type Layer, type Shared, uFine, uMown } from './shared';

/** Side of a square of blades: the same as that of the grid of the ground, so that every blade stands on it exactly. */
const SIDE = CHUNK / CELLS;
/** Numbers for each square: its corner, x and z, and the height of the ground at its four corners. */
const EACH = 6;
/** Squares that a piece of the city can show at once. */
const MOST = 200;

/** Squares of a piece with any lawn in them. */
export function patchesOf(c: Chunk, lawn: Uint8Array): Float32Array {
  const out: number[] = [], n = CELLS + 1, h = c.heights, per = SIDE * 2;
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    let some = false; for (let b = 0; b <= per && !some; b += 2) for (let a = 0; a <= per && !some; a += 2) some = lawn[((j * per + b) * SURF + i * per + a) * 2] > 126;
    const k = j * n + i; if (some) out.push(c.cx * CHUNK + i * SIDE, c.cz * CHUNK + j * SIDE, h[k], h[k + 1], h[k + n], h[k + n + 1]);
  }
  return new Float32Array(out);
}

/** The blades of one square: where each of them stands, four numbers of its own, and for its corners how high they are and to which side. */
function blades(count: number, joints: number): BufferGeometry {
  const rng = new Rng(joints * 7 + 3), position: number[] = [], own: number[] = [], index: number[] = [];
  for (let i = 0; i < count; i++) {
    // they grow in tufts
    const x = rng.next(), z = rng.next(), four = [rng.next(), rng.next(), rng.next(), i / count], first = position.length / 4;
    for (let k = 0; k <= joints; k++) for (const e of k === joints ? [0] : [-1, 1]) { position.push(x, z, k / joints, e); own.push(...four); }
    for (let k = 0; k < joints; k++) { const a = first + k * 2; if (k === joints - 1) index.push(a, a + 1, a + 2); else index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const g = new BufferGeometry(); g.setAttribute('aStand', new Float32BufferAttribute(position, 4)); g.setAttribute('aOwn', new Float32BufferAttribute(own, 4)); g.setIndex(index);
  return g;
}

interface Piece { chunk: Chunk; /** worked out when somebody first comes near, which on weak devices is never */ places: Float32Array; map: DataTexture | null; meshes: { mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; at: InstancedBufferAttribute }[] }

/**
 * Blades of grass around the player, one by one: many and bent near by, fewer and wider further out, until only the picture on the ground is left. It takes its
 * colours from the same place, so nobody sees where they end. Weak devices have the picture alone.
 */
export class Grass implements Layer {
  private readonly pieces = new Map<string, Piece>();
  private readonly root = new Group();
  private shapes: { geometry: BufferGeometry; from: number; to: number; mat: ShaderMaterial }[] = [];
  private level = '';
  private readonly at = { value: new Vector3() };

  constructor(private readonly s: Shared) { this.root.userData.layer = true; s.world.add(this.root); }

  quality() {
    const { q } = this.s; if (this.level === q.id) return;
    this.level = q.id; this.clear();
    if (q.density < 0.5) return;
    const near = 9, far = 12 + 16 * q.density, make = (from: number, to: number, count: number, joints: number) => { this.shapes.push({ geometry: blades(Math.round(count * q.density), joints), from, to, mat: this.material(from, to, joints) }); };
    make(0, near, 5600, 2); make(near, far, 2400, 1);
  }

  private material(from: number, to: number, joints: number): ShaderMaterial {
    const { uniforms: { uTime, uGlow } } = this.s;
    return new ShaderMaterial({
      uniforms: { uTime, uGlow, uLife, uVeil, uAt: this.at, uFine, uMown, uLawn: { value: null }, ...fog() }, fog: true, side: DoubleSide, defines: { FROM: from.toFixed(1), TO: to.toFixed(1), JOINTS: joints },
      vertexShader: /* glsl */`
        attribute vec4 aStand, aOwn, aHigh; attribute vec2 aPlace;
        uniform mediump sampler2DArray uFine; uniform sampler2D uLawn; uniform float uTime; uniform vec3 uAt; uniform vec4 uMown; varying vec3 vC;
        ${GLOW_GLSL} ${WIND_GLSL} ${DUSK_GLSL} ${LAWN_GLSL} ${LIFE_GLSL}
        #include <fog_pars_vertex>
        void main() {
          vec2 u = aStand.xy, p = aPlace + u * ${SIDE.toFixed(1)}, in1 = p - floor( aPlace / ${CHUNK}.0 + 0.001 ) * ${CHUNK}.0;
          float d = distance( p, uAt.xz ), lawn; vec2 l = ( texture2D( uLawn, ( in1 * 2.0 + 0.5 ) / ${SURF}.0 ).rg * 255.0 - 128.0 ) / 8.0; lawn = l.x;
          // the same two triangles as the ground
          float y = u.x + u.y <= 1.0 ? aHigh.x + ( aHigh.y - aHigh.x ) * u.x + ( aHigh.z - aHigh.x ) * u.y : aHigh.w + ( aHigh.z - aHigh.w ) * ( 1.0 - u.x ) + ( aHigh.y - aHigh.w ) * ( 1.0 - u.y );
          vec4 big = textureLod( uFine, vec3( p / 71.0, 0.0 ), 0.0 ), mid = textureLod( uFine, vec3( p.yx / 17.0, 0.0 ), 0.0 ); float bald = baldAt( big, mid ), wild = smoothstep( 0.35, 0.9, mid.r * 0.5 + big.b * 0.5 ) * smoothstep( 1.0, 7.0, lawn );
          // fewer of them with the distance and towards the edge, where a trodden strip is left
          float thin = smoothstep( FROM, TO, d ), keep = ( 1.0 - thin * thin ) * smoothstep( -0.05, 0.75, lawn + ( aOwn.y - 0.5 ) * 0.5 ) * ( 1.0 - 0.8 * bald ), dead = 1.0 - smoothstep( 0.0, 0.25, lifeAt( p ).b * 1.25 - 0.5 * mid.r - 0.5 * big.b ), there = step( aOwn.w, keep * ( 1.0 - 0.6 * dead ) );
          #if JOINTS == 1
          there *= smoothstep( FROM - 1.5, FROM + 0.5, d + aOwn.x );
          #else
          there *= 1.0 - smoothstep( TO - 1.0, TO, d + aOwn.x - 0.5 );
          #endif
          // none through the sills of the three doors of a vote (guide/vote.ts)
          vec2 m = p - uMown.xy; m = abs( vec2( m.x * uMown.z - m.y * uMown.w, m.x * uMown.w + m.y * uMown.z + 6.95 ) ); there *= 1.0 - ( uMown.z > 1.01 ? step( length( p - uMown.xy ), uMown.z ) : step( m.y, 0.8 ) * step( min( m.x, abs( m.x - 5.8 ) ), 2.47 ) );
          float tall = ( 0.05 + 0.1 * aOwn.x * aOwn.x + 0.2 * wild * ( 0.35 + 0.65 * aOwn.y ) ) * ( 0.55 + 0.45 * smoothstep( 0.0, 2.5, lawn ) ) * there * ( 1.0 - 0.45 * dead ), t = aStand.z, turn = aOwn.z * 6.2832;
          vec2 side = vec2( cos( turn ), sin( turn ) ), lean = vec2( -side.y, side.x ) * ( 0.25 + 0.5 * aOwn.y );
          // gusts run over the meadow; whoever walks through it parts it
          float g = gust( p + aOwn.xy ); lean += WIND * ( 0.12 + 0.75 * g ) + 0.12 * sin( uTime * ( 3.0 + 2.0 * aOwn.x ) + p.x * 2.0 + turn ) * side;
          vec2 off = p - uAt.xz; float push = 1.0 - smoothstep( 0.12, 0.6, length( off ) ); lean += off / max( length( off ), 0.05 ) * push * 1.6;
          float wide = ( 0.0045 + 0.0045 * aOwn.y ) * ( 1.0 + 0.17 * d ) * ( 1.0 - t * t * 0.75 ) * there;
          vec3 at = vec3( p.x, y - 0.015, p.y ); at.xz += side * aStand.w * wide + lean * tall * t * t; at.y += tall * t * ( 1.0 - 0.28 * min( 1.0, dot( lean, lean ) ) * t );
          vec3 n = normalize( vec3( lean.x * 0.5, 1.0, lean.y * 0.5 ) + vec3( side.y, 0.0, -side.x ) * ( aOwn.x - 0.5 ) * 1.2 );
          vec3 dry = mix( vec3( 1.0 ), vec3( 1.75, 1.2, 0.62 ), max( step( 0.93, aOwn.x + 0.12 * mid.g ) * 0.85, dead * 1.15 ) );
          float up = mix( 0.42 + 1.1 * t, 1.05, thin * 0.7 ), park = 1.0 - smoothstep( -13.0, -5.0, l.y );
          vC = lawnAt( big, mid ) * dry * ( 0.72 + 0.56 * aOwn.y ) * up * ( dusk( n, glowAt( p ), 0.0, 0.45 + 0.55 * t ) + PARK * park );
          // rain on the tips that a gust turns to the sky
          vC += vec3( 0.05, 0.09, 0.13 ) * t * t * t * ( 0.1 + g ) * step( 0.55, aOwn.y ) * 0.5;
          vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ); gl_Position = there > 0.0 ? projectionMatrix * mvPosition : vec4( 0.0, 0.0, 2.0, 1.0 );
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vC;
        #include <fog_pars_fragment>
        void main() {
          gl_FragColor = vec4( vC, 1.0 );
          #include <fog_fragment>
        }`,
    });
  }

  add(c: Chunk, key: string) { if (c.city) this.pieces.set(key, { chunk: c, places: new Float32Array(), map: null, meshes: [] }); }
  remove(key: string) { const p = this.pieces.get(key); if (p) { this.bare(p); this.pieces.delete(key); } }

  /** Gives a piece its meshes, once somebody comes near it. */
  private plant(p: Piece) {
    const lawn = lawnOf(p.chunk); p.places = patchesOf(p.chunk, lawn);
    const map = p.map = new DataTexture(lawn, SURF, SURF, RGFormat); map.unpackAlignment = 1; map.minFilter = map.magFilter = LinearFilter; map.needsUpdate = true;
    for (const { geometry, mat } of this.shapes) {
      const g = new InstancedBufferGeometry(), at = new InstancedBufferAttribute(new Float32Array(MOST * 2), 2), high = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
      g.index = geometry.index; for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
      g.setAttribute('aPlace', at); g.setAttribute('aHigh', high); g.boundingSphere = new Sphere(new Vector3(), 1e6);
      const mesh = new Mesh(g, mat); mesh.frustumCulled = false; mesh.onBeforeRender = () => { mat.uniforms.uLawn.value = map; mat.uniformsNeedUpdate = true; };
      this.root.add(mesh); p.meshes.push({ mesh, at });
    }
  }

  update({ x, z, lens }: Frame) {
    const { shapes, at } = this; if (!shapes.length) return;
    at.value.set(x, 0, z);
    const far = shapes[shapes.length - 1].to, look = lens.getWorldDirection(ahead), flat = Math.hypot(look.x, look.z) || 1, t = Math.tan((lens.fov * Math.PI) / 360), deep = flat - Math.abs(look.y) * t, cos = deep <= 0 ? -2 : deep / Math.hypot(deep, t * lens.aspect), fx = look.x / flat, fz = look.z / flat;
    for (const [key, p] of this.pieces) {
      const [cx, cz] = key.split('_').map(Number), away = Math.max(Math.abs(x - (cx + 0.5) * CHUNK), Math.abs(z - (cz + 0.5) * CHUNK)) - CHUNK / 2;
      if (away > far) { if (p.map && away > far + 40) this.bare(p); for (const { mesh } of p.meshes) mesh.visible = false; continue; }
      if (!p.map) this.plant(p);
      p.meshes.forEach(({ mesh, at: place }, i) => {
        const { from, to } = shapes[i], high = mesh.geometry.attributes.aHigh as InstancedBufferAttribute, a = place.array, h = high.array, l = p.places; let n = 0;
        for (let k = 0; k < l.length && n < MOST; k += EACH) {
          const mx = l[k] + SIDE / 2, mz = l[k + 1] + SIDE / 2, d = Math.hypot(mx - x, mz - z); if (d > to + HALF || d < from - HALF - 2) continue;
          const ex = mx - lens.position.x, ez = mz - lens.position.z; if (ex * fx + ez * fz < Math.hypot(ex, ez) * cos - HALF - 0.5) continue;
          a[n * 2] = l[k]; a[n * 2 + 1] = l[k + 1]; for (let j = 0; j < 4; j++) h[n * 4 + j] = l[k + 2 + j]; n++;
        }
        mesh.visible = n > 0; mesh.geometry.instanceCount = n; if (n) { place.needsUpdate = high.needsUpdate = true; }
      });
    }
  }
  /** Nobody sees single blades in a puddle. */
  hidden() { return [this.root]; }

  private bare(p: Piece) { for (const { mesh } of p.meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); } p.meshes = []; p.map?.dispose(); p.map = null; }
  private clear() { for (const p of this.pieces.values()) this.bare(p); for (const { geometry, mat } of this.shapes) { geometry.dispose(); mat.dispose(); } this.shapes = []; }
  dispose() { this.clear(); this.pieces.clear(); this.root.removeFromParent(); }
}
/** From the middle of a square to its corner. */
const HALF = SIDE * Math.SQRT1_2;
const ahead = new Vector3();
