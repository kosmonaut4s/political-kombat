import { BoxGeometry, type BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type Material, Mesh, type Object3D, PerspectiveCamera, Scene, SphereGeometry, WebGLRenderTarget } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DUSK_GLSL } from './PropsTrees';
import { GLOW_GLSL, type Shared } from './shared';

export type Rgb = readonly [number, number, number];
/** Gives every corner of a shape its colour, what it does in the dark (`glow`), and the limb or the kind it belongs to (`own`). */
export function part(g: BufferGeometry, color: Rgb, glow = 0, own = 0): BufferGeometry {
  const n = g.attributes.position.count, c = new Float32Array(n * 3), w = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { c.set(color, i * 3); w[i * 2] = glow; w[i * 2 + 1] = own; }
  g.setAttribute('color', new Float32BufferAttribute(c, 3)); g.setAttribute('aWhat', new Float32BufferAttribute(w, 2));
  if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}
export const whole = (parts: BufferGeometry[]): BufferGeometry => { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g; };
export const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
/** A ball that is stretched. */
export const egg = (w: number, h: number, d: number, x: number, y: number, z: number, n = 8, m = 6) => new SphereGeometry(1, n, m).scale(w, h, d).translate(x, y, z);

/** Numbers for each copy: x, y, z and turn, and four that every kind reads in its own way. */
export const EACH = 8;
export interface Copies { mesh: Mesh<InstancedBufferGeometry, Material>; data: Float32Array; /** shows the first `n` */ show(n: number): void }
/** `names`: attributes of four numbers each, if a kind needs more of them. */
export function copies(shape: BufferGeometry, mat: Material, most: number, names: readonly string[] = ['aAt', 'aBy']): Copies {
  const each = names.length * 4, geometry = new InstancedBufferGeometry(), data = new Float32Array(most * each), buffer = new InstancedInterleavedBuffer(data, each); buffer.setUsage(DynamicDrawUsage);
  geometry.index = shape.index;
  for (const [name, a] of Object.entries(shape.attributes)) geometry.setAttribute(name, a);
  names.forEach((name, i) => geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, i * 4)));
  const mesh = new Mesh(geometry, mat); mesh.frustumCulled = false; mesh.visible = false;
  return { mesh, data, show(n) { mesh.visible = n > 0; geometry.instanceCount = n; if (n) { buffer.clearUpdateRanges(); buffer.addUpdateRange(0, n * each); buffer.needsUpdate = true; } } };
}

/** Has the shader of something made beside the pictures, before it is seen in one: the world is not drawn straight onto the screen, and other colours need another program. `root`: where it will be. */
export async function warm(s: Shared, root: Object3D, mesh: Mesh): Promise<void> {
  const { gl } = s.gr, target = new WebGLRenderTarget(1, 1), old = gl.getRenderTarget(), stage = new Group(); let top = root; while (top.parent) top = top.parent;
  stage.add(mesh); mesh.visible = true; gl.setRenderTarget(target); const ready = s.gr.prepare(stage, new PerspectiveCamera(), top instanceof Scene ? top : undefined); gl.setRenderTarget(old); target.dispose(); await ready; mesh.visible = false;
}

export const fog = () => ({ fogColor: { value: new Color() }, fogDensity: { value: 0 } });
/** For everything that is solid here. `turned` turns a direction of a copy into the world; `vAt` is a place in the world, `vSpot` the same as the camera sees it. */
export const SOLID_VERTEX = /* glsl */`
attribute vec4 aAt, aBy; attribute vec2 aWhat; attribute vec3 color; uniform float uTime;
varying vec3 vN, vC, vAt, vSpot, vP; varying vec2 vUv, vWhat; varying vec4 vOwn;
vec3 turned( vec3 v ) { float c = cos( aAt.w ), s = sin( aAt.w ); return vec3( v.x * c + v.z * s, v.y, v.z * c - v.x * s ); }
#include <fog_pars_vertex>`;
/** Behind the shape and its normal, `p` and `n`, in metres around the feet of the copy. */
export const SOLID_PLACE = /* glsl */`
vP = p; vC = color; vUv = uv; vWhat = aWhat; vOwn = aBy; vN = turned( n ); vAt = turned( p ) + aAt.xyz; vSpot = ( modelMatrix * vec4( vAt, 1.0 ) ).xyz;
vec4 mvPosition = viewMatrix * vec4( vSpot, 1.0 ); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>`;
export const SOLID_FRAGMENT = /* glsl */`
uniform float uTime, uStill; uniform vec3 uHaze;
varying vec3 vN, vC, vAt, vSpot, vP; varying vec2 vUv, vWhat; varying vec4 vOwn;
#include <fog_pars_fragment>
${GLOW_GLSL} ${DUSK_GLSL}
/** Light of the night on something wet: the sky, the moon and the neon around it, and an edge that shines. */
vec3 lit( vec3 albedo, vec3 n, float wet ) {
  vec3 v = normalize( cameraPosition - vSpot ), g = glowAt( vAt.xz + n.xz * 0.8 ), r = reflect( - v, n ); float f = pow( clamp( 1.0 - dot( n, v ), 0.0, 1.0 ), 4.0 );
  vec3 seen = mix( g * 0.55 + uHaze * 0.5, vec3( 0.05, 0.04, 0.13 ) + uHaze * 0.7, smoothstep( -0.1, 0.5, r.y ) );
  return albedo * dusk( n, g, vP.y, 1.0 ) + wet * ( seen * ( 0.05 + 0.75 * f ) + vec3( 0.6, 0.7, 1.0 ) * pow( max( dot( r, vec3( -0.465, 0.788, 0.404 ) ), 0.0 ), 48.0 ) );
}`;
