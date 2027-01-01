import { AdditiveBlending, type BufferGeometry, Float32BufferAttribute, type CanvasTexture, CircleGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, ShaderMaterial, Sprite, SpriteMaterial } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture, Disposer } from '@/game/arenas/kit';
import { tr } from '@/i18n';
import { part, type Rgb, whole } from './city/LifeShape';

export const rgb = (c: string): Rgb => { const { r, g, b } = new Color(c); return [r, g, b]; };
/** From 0 to 1 between two moments, softly at both ends. */
export const ramp = (t: number, from: number, to: number): number => { const k = Math.min(1, Math.max(0, (t - from) / (to - from))); return k * k * (3 - 2 * k); };
/** Up between the first two moments and down again between the last two. */
export const hill = (t: number, a: number, b: number, c: number, d: number): number => ramp(t, a, b) * (1 - ramp(t, c, d));
/** A box with round edges, standing on `y`. */
export const block = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.03): BufferGeometry => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y + h / 2, z);
const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
/** A line of writing around a middle, in the language of the player and never wider than `most`. */
export function write(c: CanvasRenderingContext2D, text: string, x: number, y: number, high: number, most: number, ink: string, thick = 800): void {
  c.font = `${thick} ${high}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ink; c.fillText(tr(text), x, y, most);
}
/** A form of the office: a heading, lines, crosses in boxes, and a stamp. */
export function form(c: CanvasRenderingContext2D, w: number, h: number, title: string, stamp: string): void {
  c.fillStyle = '#f3efe2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1d2a4a'; c.fillRect(w * 0.08, h * 0.05, w * 0.84, h * 0.13); write(c, title, w / 2, h * 0.118, h * 0.1, w * 0.76, '#f3efe2');
  c.fillStyle = '#5a6070'; for (let i = 0; i < 9; i++) { const y = h * (0.26 + i * 0.07); c.fillRect(w * 0.2, y, w * (0.5 + ((i * 37) % 25) / 100), h * 0.012); c.strokeStyle = '#5a6070'; c.lineWidth = h * 0.006; c.strokeRect(w * 0.09, y - h * 0.015, h * 0.04, h * 0.04); if (i % 3 === 1) { c.beginPath(); c.moveTo(w * 0.09, y - h * 0.015); c.lineTo(w * 0.09 + h * 0.04, y + h * 0.025); c.moveTo(w * 0.09 + h * 0.04, y - h * 0.015); c.lineTo(w * 0.09, y + h * 0.025); c.stroke(); } }
  c.save(); c.translate(w * 0.6, h * 0.76); c.rotate(-0.25); c.strokeStyle = '#c4142b'; c.lineWidth = h * 0.016; c.strokeRect(-w * 0.34, -h * 0.075, w * 0.68, h * 0.15); write(c, stamp, 0, h * 0.005, h * 0.1, w * 0.6, '#c4142b', 900); c.restore();
}

/** Something flat that is written on and can be written on anew. */
export interface Screen { mesh: Mesh<PlaneGeometry, MeshBasicMaterial>; put(state: string | number): void }
/** Many of the same: every one is told where it is. */
export interface Swarm { mesh: InstancedMesh; set(i: number, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number, s?: number): void; done(): void }

/** Light of the night on whatever has a colour of its own: the moon, the sky, the neon of the street from both sides, and what shines by itself. */
const VERTEX = `attribute vec3 color; attribute vec2 aWhat; varying vec3 vC, vN, vW; varying float vG;
void main() { vC = color; vG = aWhat.x; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = mat3( modelMatrix ) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAGMENT = `uniform float uTime; varying vec3 vC, vN, vW; varying float vG;
void main() {
  vec3 n = normalize( vN ), v = normalize( cameraPosition - vW ), r = reflect( - v, n );
  float moon = max( 0.0, dot( n, vec3( -0.465, 0.788, 0.404 ) ) ), f = pow( clamp( 1.0 - dot( n, v ), 0.0, 1.0 ), 4.0 );
  vec3 light = mix( vec3( 0.16, 0.11, 0.2 ), vec3( 0.2, 0.25, 0.4 ), n.y * 0.5 + 0.5 ) + moon * vec3( 0.75, 0.8, 1.0 ) + max( 0.0, n.x ) * vec3( 0.34, 0.1, 0.26 ) + max( 0.0, - n.x ) * vec3( 0.06, 0.24, 0.34 );
  vec3 sky = mix( vec3( 0.3, 0.12, 0.3 ), vec3( 0.09, 0.14, 0.3 ), smoothstep( -0.2, 0.5, r.y ) ) + vec3( 0.7, 0.4, 0.9 ) * smoothstep( 0.8, 1.0, sin( r.x * 9.0 + r.z * 5.0 ) ) * smoothstep( 0.5, 0.9, 1.0 - abs( r.y ) ) * 0.35;
  gl_FragColor = vec4( vC * light + sky * ( 0.06 + 0.7 * f ) + vec3( 0.8, 0.85, 1.0 ) * pow( max( 0.0, dot( r, vec3( -0.465, 0.788, 0.404 ) ) ), 40.0 ) * 0.6 + vC * vG, 1.0 );
}`;
const SWIRL = `uniform float uTime, uOpen; uniform vec3 uOne, uTwo; varying vec2 vP;
void main() {
  float r = length( vP ), a = atan( vP.y, vP.x ), in1 = clamp( r / max( 0.001, uOpen ), 0.0, 1.0 ); if ( r > uOpen ) discard;
  float arms = 0.5 + 0.5 * sin( a * 3.0 + 9.0 * in1 - uTime * 3.2 ), fine = 0.5 + 0.5 * sin( a * 11.0 - 16.0 * in1 + uTime * 4.0 );
  vec3 c = mix( uOne * 0.12, mix( uOne, uTwo, arms ), smoothstep( 0.12, 0.8, in1 ) ) * ( 0.35 + 0.65 * arms ) + uTwo * fine * 0.18 * in1;
  gl_FragColor = vec4( c + mix( uTwo, vec3( 1.0 ), 0.4 ) * smoothstep( 0.86, 0.97, in1 ) * 1.3, 1.0 );
}`;

/** Makes the parts of one of them and frees all of it again. */
export class Kit {
  readonly group = new Group();
  readonly time = { value: 0 };
  /** frees what is given to it together with the rest */ readonly d = new Disposer();
  private readonly skin = this.d.add(new ShaderMaterial({ uniforms: { uTime: this.time }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide }));
  private soft: CanvasTexture | null = null;
  /** `fine`: rounder and more of it */
  constructor(readonly fine: boolean) { this.group.userData.layer = true; }
  /** One piece out of parts that have their colours. */
  solid(parts: BufferGeometry[], to: Object3D = this.group): Mesh { const m = new Mesh(this.d.add(whole(parts)), this.skin); to.add(m); return m; }
  /** A group that turns around a place of its own. */
  joint(x: number, y: number, z: number, to: Object3D = this.group): Group { const g = new Group(); g.position.set(x, y, z); to.add(g); return g; }
  screen(w: number, h: number, dots: number, draw: (c: CanvasRenderingContext2D, w: number, h: number, state: string | number) => void, first: string | number = 0, o: { bright?: number; to?: Object3D; both?: boolean } = {}): Screen {
    const high = Math.round((dots * h) / w), map = canvasTexture(this.d, dots, high, (c, a, b) => draw(c, a, b, first)), look = this.d.add(new MeshBasicMaterial({ map, color: new Color(1, 1, 1).multiplyScalar(o.bright ?? 0.8), side: o.both ? DoubleSide : 0, alphaTest: 0.5 }));
    const mesh = new Mesh(this.d.add(new PlaneGeometry(w, h)), look); (o.to ?? this.group).add(mesh); let now = first;
    return { mesh, put: (state) => { if (state === now) return; now = state; const c = (map.image as HTMLCanvasElement).getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, dots, high); draw(c, dots, high, state); map.needsUpdate = true; } };
  }
  /** `n` sheets with the same picture on both sides, or with `shape` as many of that in the colours it is given. */
  swarm(n: number, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, bright = 0.75): Swarm {
    const map = canvasTexture(this.d, 128, Math.round((128 * h) / w), draw), look = this.d.add(new MeshBasicMaterial({ map, side: DoubleSide, color: new Color(1, 1, 1).multiplyScalar(bright) }));
    return this.many(new InstancedMesh(this.d.add(new PlaneGeometry(w, h)), look, n));
  }
  /** The same for something solid; every one has its own colour. */
  beads(n: number, shape: BufferGeometry, colours: readonly string[], bright = 0.8): Swarm {
    const m = new InstancedMesh(this.d.add(shape), this.d.add(new MeshBasicMaterial({ color: new Color(1, 1, 1).multiplyScalar(bright), side: DoubleSide })), n);
    for (let i = 0; i < n; i++) m.setColorAt(i, new Color(colours[i % colours.length]));
    return this.many(m);
  }
  private many(mesh: InstancedMesh): Swarm {
    const o = new Object3D(); mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; this.d.add(mesh); this.group.add(mesh); o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < mesh.count; i++) mesh.setMatrixAt(i, o.matrix);
    return { mesh, set: (i, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }, done: () => { mesh.instanceMatrix.needsUpdate = true; } };
  }
  private get blob(): CanvasTexture { return (this.soft ??= canvasTexture(this.d, 64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); })); }
  /** Light in the air; `power` of its colour is set later. */
  halo(color: string, size: number, x: number, y: number, z: number, to: Object3D = this.group): { at: Sprite; power(k: number): void } {
    const c = new Color(color), look = this.d.add(new SpriteMaterial({ map: this.blob, blending: AdditiveBlending, depthWrite: false, transparent: true })), at = new Sprite(look); at.position.set(x, y, z); at.scale.setScalar(size); to.add(at);
    const power = (k: number) => { at.visible = k > 0.01; look.color.copy(c).multiplyScalar(k); }; power(0); return { at, power };
  }
  /** The same light in front of a wall: it stands still and looks to +z, where a halo would turn with the camera and be cut by the wall. */
  glare(color: string, size: number, x: number, y: number, z: number): { at: Mesh; power(k: number): void } {
    const c = new Color(color), look = this.d.add(new MeshBasicMaterial({ map: this.blob, blending: AdditiveBlending, depthWrite: false, transparent: true })), at = new Mesh(this.d.add(new PlaneGeometry(size, size)), look); at.position.set(x, y, z); this.group.add(at);
    const power = (k: number) => { at.visible = k > 0.01; look.color.copy(c).multiplyScalar(k); }; power(0); return { at, power };
  }
  /** The dark below something that stands there. */
  shade(w: number, d: number, x = 0, z = 0): void { const m = new Mesh(this.d.add(new PlaneGeometry(w, d).rotateX(-Math.PI / 2)), this.d.add(new MeshBasicMaterial({ map: this.blob, color: 0, transparent: true, opacity: 0.85, depthWrite: false }))); m.position.set(x, 0.02, z); this.group.add(m); }
  /** A disc in which everything turns; `open` says how wide it is. It looks to +z. */
  swirl(r: number, one: string, two: string, to: Object3D = this.group): { mesh: Mesh; open(r: number): void } {
    const open = { value: 0 }, look = this.d.add(new ShaderMaterial({ side: DoubleSide, uniforms: { uTime: this.time, uOpen: open, uOne: { value: new Color(one) }, uTwo: { value: new Color(two) } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: SWIRL }));
    const mesh = new Mesh(this.d.add(new CircleGeometry(r, this.fine ? 48 : 24)), look); mesh.visible = false; to.add(mesh);
    return { mesh, open: (k) => { open.value = k; mesh.visible = k > 0.01; } };
  }
  /** Something bright of one colour that can be seen through, such as glass and beams. */
  clear(shape: BufferGeometry, color: string, power: number, to: Object3D = this.group, fade = 0): Mesh<BufferGeometry, MeshBasicMaterial> {
    // a beam ends in nothing: 1 fades towards the wide end of a cone, -1 towards its top
    if (fade) shape.setAttribute('color', new Float32BufferAttribute(Array.from({ length: shape.attributes.uv.count }, (_, i) => { const v = shape.attributes.uv.getY(i), a = fade > 0 ? v : 1 - v; return [a, a, a]; }).flat(), 3));
    const m = new Mesh(this.d.add(shape), this.d.add(new MeshBasicMaterial({ vertexColors: !!fade, color: new Color(color).multiplyScalar(power), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }))); to.add(m); return m;
  }
  dispose() { this.group.removeFromParent(); this.d.dispose(); }
}
export { part };
