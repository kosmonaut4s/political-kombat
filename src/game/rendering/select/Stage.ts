import { AdditiveBlending, Box3, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, type PerspectiveCamera, PlaneGeometry, type Scene, ShaderMaterial, type Texture, Vector2, Vector4 } from 'three';
import type { CharacterConfig } from '@/game/characters/types';
import { createProp, type PropInstance } from '@/game/effects/props';
import type { GameRenderer } from '../GameRenderer';
import { makeReflective, PlanarReflection } from '../PlanarReflection';
import type { QualityProfile } from '../quality';
import { emblem, tile } from './emblems';
import { OPEN, type Piece, SETS, type StageSet } from './sets';

/** The wall of light stands this far behind the figures. */
const WALL = -8;
/** Height of the middle of an emblem above the floor, and how large it is, in metres. */
const EYE = 2.3, WIDE = 4.4;
const BEAMS = 3;

const PLAIN = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const WALL_LIGHT = /* glsl */`
varying vec2 vP;
uniform sampler2D tE0, tE1, tP0, tP1;
uniform vec3 uC0, uC1, uD0, uD1;
uniform vec4 uS0, uS1; // where the middle is, how much of it is lit, how strongly it answers, tiles a metre
uniform vec2 uM0, uM1;
uniform float uT, uPair, uCut;
float hash( float n ){ return fract( sin( n * 91.17 ) * 4375.85 ); }
vec3 side( vec2 p, sampler2D tE, sampler2D tP, vec3 c, vec3 d, vec4 s, vec2 m ) {
  vec2 q = p - vec2( s.x, ${EYE.toFixed(2)} );
  float up = s.y * 8.6 - hash( floor( p.x * 2.5 ) ) * 1.6 - 0.2, on = smoothstep( 0.0, 0.2, up - p.y ), edge = on * ( 1.0 - smoothstep( 0.0, 0.7, up - p.y ) ) * ( 1.0 - smoothstep( 0.9, 1.0, s.y ) );
  float r = length( q * vec2( 0.8, 1.0 ) ), near = exp( -r * r * 0.12 ), wave = 0.5 + 0.5 * sin( r * 2.3 - uT * 1.4 );
  vec3 o = mix( d, c, 0.35 + 0.5 * wave ) * texture2D( tP, p * s.w + m * uT ).r * ( 0.035 + 0.3 * near * ( 0.55 + 0.45 * wave ) );
  o += c * near * 0.13 + d * 0.03;
  vec2 uv = q / ${WIDE.toFixed(2)} + 0.5;
  if ( uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ) {
    vec2 e = texture2D( tE, uv ).rg; float at = e.g / max( e.r, 0.02 ), run = fract( uT * 0.16 - at );
    float drawn = smoothstep( at - 0.02, at + 0.02, s.y * 1.3 - 0.28 );
    o += mix( c, vec3( 1.0 ), 0.3 ) * e.r * drawn * ( 0.55 + 1.5 * exp( -run * 9.0 ) + 1.3 * s.z );
    float rim = smoothstep( 0.0, 0.1, min( min( uv.x, 1.0 - uv.x ), min( uv.y, 1.0 - uv.y ) ) );
    o += c * textureLod( tE, uv, 4.6 ).r * s.y * rim * ( 0.4 + 0.9 * s.z );
  }
  return o * on + c * edge * 1.1;
}
void main(){
  // held upright one looks along the floor and past its edge: the wall goes on there as its own reflection
  vec2 p = vP + vec2( 0.0, ${EYE.toFixed(2)} ); float under = step( p.y, 0.0 ); p.y = abs( p.y );
  float cut = p.x - uCut + ( p.y - ${EYE.toFixed(2)} ) * 0.28;
  vec3 c = uPair > 0.5 && cut > 0.0 ? side( p, tE1, tP1, uC1, uD1, uS1, uM1 ) : side( p, tE0, tP0, uC0, uD0, uS0, uM0 );
  c += mix( uC0, uC1, smoothstep( -0.1, 0.1, cut ) ) * uPair * ( exp( -abs( cut ) * 26.0 ) * 1.4 + exp( -abs( cut ) * 3.0 ) * 0.12 );
  // diodes close up, the seams of the panels from further away
  float px = max( fwidth( p.x ), fwidth( p.y ) ); vec2 dp = fract( p * 22.0 ) - 0.5;
  c *= mix( 1.75 * ( 1.0 - smoothstep( 0.12, 0.56, length( dp ) ) ), 1.0, smoothstep( 0.008, 0.02, px ) );
  vec2 seam = abs( fract( p * 0.8 ) - 0.5 ); c *= 1.0 - 0.45 * smoothstep( 0.488, 0.497, max( seam.x, seam.y ) );
  c *= 1.0 - under * ( 1.0 - 0.3 * exp( - p.y * 0.5 ) );
  gl_FragColor = vec4( c + vec3( 0.0022, 0.0026, 0.004 ), 1.0 );
}`;
/** A ring of light under the feet: ticks run round it, and it answers when somebody shows themselves. */
const RING = /* glsl */`
varying vec2 vP; uniform vec3 uC; uniform vec3 uS; uniform float uT;
void main(){
  float r = length( vP ), a = atan( vP.y, vP.x ), w = fwidth( r ) + 0.004;
  float line = 1.0 - smoothstep( 0.008, 0.008 + w, abs( r - 0.78 ) );
  float ticks = ( 1.0 - smoothstep( 0.03, 0.03 + w, abs( r - 0.88 ) ) ) * step( 0.55, fract( a * 7.6394 + uT * 0.2 ) ) * ( 0.35 + 0.65 * smoothstep( 0.4, 1.0, sin( a + uT * 1.6 ) ) );
  float out1 = ( 1.0 - smoothstep( 0.0, 0.12, abs( r - 0.5 - uS.z * 1.1 ) ) ) * ( 1.0 - uS.z );
  float pool = exp( -r * r * 2.6 ) * 0.16;
  float all = ( line * ( 1.2 + uS.y ) + ticks * 0.8 + out1 * 0.7 + pool ) * uS.x * ( 1.0 - smoothstep( 1.2, 1.6, r ) );
  gl_FragColor = vec4( uC * all, 1.0 );
}`;
const BEAM = 'varying float vD; varying vec3 vN, vV; void main(){ vD = uv.y; vN = normalMatrix * normal; vec4 v = modelViewMatrix * vec4( position, 1.0 ); vV = - v.xyz; gl_Position = projectionMatrix * v; }';
const BEAM_LIGHT = /* glsl */`
varying float vD; varying vec3 vN, vV; uniform vec3 uC; uniform float uK, uT;
void main(){
  float face = abs( dot( normalize( vN ), normalize( vV ) ) );
  float k = pow( max( 0.0, face ), 2.2 ) * smoothstep( 0.0, 0.5, vD ) * ( 0.35 + 0.65 * vD * vD );
  gl_FragColor = vec4( uC * k * uK, 1.0 );
}`;

interface Standing { piece: Piece; it: PropInstance; group: Group; k: number; wait: number; gone: boolean; high: number }
/** One half of the stage. */
interface Side {
  /** whose stage is wanted, and whose is there */
  want: string; is: string; set: StageSet; colors: [Color, Color]; lit: number; beat: number; since: number; pieces: Standing[]; ring: ShaderMaterial; floor: Mesh; beams: Mesh[]; light: ShaderMaterial; ready: boolean;
  maps: [Texture, Texture] | null;
}
const ease = (k: number) => { const u = k - 1; return 1 + 2.2 * u * u * u + 1.2 * u * u; };

/** The stage of the selection: a wall of light, moving lamps, a floor that mirrors, and for everybody the things they are known for. */
export class SelectStage {
  private gr: GameRenderer;
  private scene: Scene;
  private cam: PerspectiveCamera;
  private calm: boolean;
  private root = new Group();
  private wall: ShaderMaterial;
  private floor: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private mirror: PlanarReflection | null = null;
  private sides: [Side, Side];
  private gone = false;

  constructor(gr: GameRenderer, scene: Scene, cam: PerspectiveCamera, calm: boolean) {
    this.gr = gr; this.scene = scene; this.cam = cam; this.calm = calm;
    const v = (x = 0) => ({ value: new Vector4(x) }), c = () => ({ value: new Color() });
    this.wall = new ShaderMaterial({ uniforms: { tE0: { value: null }, tE1: { value: null }, tP0: { value: null }, tP1: { value: null }, uC0: c(), uC1: c(), uD0: c(), uD1: c(), uS0: v(), uS1: v(), uM0: { value: new Vector2() }, uM1: { value: new Vector2() }, uT: { value: 0 }, uPair: { value: 0 }, uCut: { value: 0 } }, vertexShader: PLAIN, fragmentShader: WALL_LIGHT });
    const back = new Mesh(new PlaneGeometry(44, 14), this.wall); back.position.set(0, EYE, WALL);
    this.floor = new Mesh(new PlaneGeometry(44, 16).rotateX(-Math.PI / 2), new MeshStandardMaterial()); this.floor.position.z = 0; this.floor.receiveShadow = true;
    this.root.add(back, this.floor); scene.add(this.root);
    this.sides = [this.side(), this.side()];
    this.applyQuality(gr.quality);
  }

  private side(): Side {
    const ring = new ShaderMaterial({ uniforms: { uC: { value: new Color() }, uS: { value: new Vector4() }, uT: { value: 0 } }, vertexShader: PLAIN, fragmentShader: RING.replace('uniform vec3 uS', 'uniform vec4 uS'), transparent: true, blending: AdditiveBlending, depthWrite: false });
    const light = new ShaderMaterial({ uniforms: { uC: { value: new Color() }, uK: { value: 0 }, uT: { value: 0 } }, vertexShader: BEAM, fragmentShader: BEAM_LIGHT, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
    const floor = new Mesh(new PlaneGeometry(3.4, 3.4), ring); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.006; floor.renderOrder = 1;
    // the lamp is at the origin and shines down along -y
    const cone = new CylinderGeometry(0.05, 0.62, 8, 28, 1, true).translate(0, -4, 0), beams = Array.from({ length: BEAMS }, () => new Mesh(cone, light));
    this.root.add(floor, ...beams);
    return { want: '', is: '', set: OPEN, colors: [new Color(), new Color()], lit: 0, beat: 0, since: 9, pieces: [], ring, floor, beams, light, ready: false, maps: null };
  }

  applyQuality(q: QualityProfile) {
    this.mirror?.dispose(); this.mirror = q.reflection ? new PlanarReflection(q.reflection, true) : null;
    this.floor.material.dispose(); const m = this.floor.material = new MeshStandardMaterial({ color: '#0b0c11', roughness: q.reflection ? 0.24 : 0.36, metalness: 0.25 });
    makeReflective(m, this.mirror, 5, 0.02);
    // without a mirror one looks through it, at the wall that goes on below the other way round
    if (!this.mirror) { m.transparent = true; m.opacity = 0.35; }
  }

  /** Whose stage it is to be; '' leaves it dark, null means that somebody is still to be chosen. The things come when `enter` is called. */
  dress(i: 0 | 1, c: CharacterConfig | null | '') {
    const s = this.sides[i], id = c === null ? 'open' : c === '' ? '' : c.id;
    if (s.want === id) return;
    s.want = id; s.ready = id === 'open'; for (const p of s.pieces) p.gone = true;
    s.set = c ? SETS[c.id] ?? OPEN : OPEN;
    const [a, b] = s.set.colors ?? (c ? [c.accent, c.accent2] : OPEN.colors!); s.colors = [new Color(a), new Color(b)];
  }
  /** The figure comes in: the wall goes on and their things come up. */
  enter(i: 0 | 1) {
    const s = this.sides[i]; if (s.ready) return; s.ready = true;
    for (const [n, piece] of s.set.pieces.entries()) {
      const it = createProp(piece.prop, s.colors[0]), group = new Group(), o = it.object, box = new Box3().setFromObject(o);
      o.scale.multiplyScalar(piece.size); o.position.y = -box.min.y * piece.size; group.add(o); group.visible = false;
      const one: Standing = { piece, it, group, k: 0, wait: 0.12 + n * 0.14, gone: false, high: (box.max.y - box.min.y) * piece.size }; s.pieces.push(one);
      // the shaders first: a picture that waits for them is a halt that everybody sees
      void this.gr.prepare(group, this.cam, this.scene).then(() => { if (!this.gone && !one.gone) { group.visible = true; this.root.add(group); } });
    }
  }
  /** Somebody strikes a pose, or is chosen. */
  hit(i: 0 | 1, power: number) { const s = this.sides[i]; s.beat = Math.max(s.beat, power); s.since = 0; }

  /** `at`: where the figures stand on the screen (-1..1). `wide`: half the width of the picture in metres `far` metres away from the camera, where they are. `pair`: two of them. */
  update(dt: number, t: number, at: readonly [number, number], wide: number, far: number, pair: boolean) {
    const u = this.wall.uniforms, near = (z: number) => wide * ((far - z) / far), share = pair ? 0.32 : 0.4, room = Math.min(1.15, Math.max(0.4, (near(-3) * share) / 1.35)), small = Math.min(1, room + 0.15);
    u.uT.value = t; u.uPair.value += ((pair ? 1 : 0) - u.uPair.value) * Math.min(1, dt * 6);
    for (const [i, s] of this.sides.entries()) {
      if (s.want !== s.is) {
        s.lit = Math.max(0, s.lit - dt * 5);
        if (!s.lit) { s.is = s.want; s.maps?.forEach((m) => m.dispose()); s.maps = s.is ? [emblem(s.set.emblem, this.gr.quality.detail ? 1024 : 512), tile(s.set.tile)] : null; u[`tE${i}`].value = s.maps?.[0] ?? null; u[`tP${i}`].value = s.maps?.[1] ?? null; }
      } else if (s.is && s.ready) s.lit = this.calm ? 1 : Math.min(1, s.lit + dt * 0.85);
      s.beat *= Math.exp(-dt * 2.4); s.since += dt;
      const x = at[i] * near(0), [c, d] = s.colors, open = s.is === 'open';
      (u[`uC${i}`].value as Color).copy(c); (u[`uD${i}`].value as Color).copy(d); (u[`uS${i}`].value as Vector4).set(at[i] * near(WALL), s.lit, s.beat, s.set.scale); (u[`uM${i}`].value as Vector2).set(...s.set.drift).multiplyScalar(this.calm ? 0 : 1);
      s.floor.position.x = x; s.ring.uniforms.uC.value.copy(c); s.ring.uniforms.uT.value = this.calm ? 0 : t; (s.ring.uniforms.uS.value as Vector4).set(s.lit * (open ? 0.5 + 0.25 * Math.sin(t * 2.2) : 1), s.beat * 2, Math.min(1, s.since * 1.4), 0);
      s.light.uniforms.uC.value.copy(c).lerp(WHITE, 0.25); s.light.uniforms.uK.value = s.lit * (0.16 + s.beat * 0.3);
      for (const [n, b] of s.beams.entries()) {
        // they swing about, and come together over whoever shows themselves
        const side = n - 1, z = -2.2 - Math.abs(side) * 1.4, sway = this.calm ? 0 : Math.sin(t * (0.37 + n * 0.11) + n * 2.1 + i * 1.3) * (0.24 - s.beat * 0.16);
        b.position.set(at[i] * near(z) + side * 1.5 * room, 6.2, z); b.rotation.set(0.05 + sway * 0.4, 0, side * -0.2 * (1 + s.beat * 0.5) + sway);
      }
      s.pieces = s.pieces.filter((p) => {
        const { piece: o, group: g } = p, { move = 'lift' } = o;
        if (p.gone) p.k -= dt * 4; else if (g.visible && (p.wait -= dt) < 0) p.k = this.calm ? 1 : Math.min(1, p.k + dt * 1.5);
        if (p.k <= 0 && p.gone) { g.removeFromParent(); return false; }
        const k = p.k <= 0 ? 0 : p.gone ? p.k : ease(p.k), clock = this.calm ? 0 : t + o.x * 3;
        p.it.update?.(t);
        const z = move === 'orbit' ? -0.5 - o.x + Math.sin(clock * 0.7) * o.x : o.z, dx = move === 'orbit' ? Math.cos(clock * 0.7) * o.x * 0.9 * small : o.x * room;
        g.position.set(at[i] * near(z) + dx, move === 'lift' ? o.y * k * small - (this.mirror ? (1 - k) * (p.high + o.y + 0.1) * small : 0) : o.y + Math.sin(clock * 0.9) * 0.08, z);
        g.scale.setScalar(small * (move === 'lift' ? 1 : Math.max(0.001, k))); if (move === 'lift' && !this.mirror) g.scale.y *= Math.max(0.001, k);
        g.rotation.y = move === 'turn' ? clock * 0.8 : move === 'orbit' ? -clock * 0.7 : ((o.yaw ?? 0) * Math.PI) / 180 + (move === 'float' ? Math.sin(clock * 0.6) * 0.12 : 0);
        return true;
      });
    }
    u.uCut.value = pair ? ((at[0] + at[1]) / 2) * near(WALL) : 0;
  }

  /** The picture in the floor, drawn before the one that is shown. */
  reflect(cam: PerspectiveCamera) { if (!this.gr.lost) this.mirror?.render(this.gr.gl, this.scene, cam, [this.floor, this.sides[0].floor, this.sides[1].floor]); }

  dispose() {
    this.gone = true; this.mirror?.dispose();
    // the things share what they are made of with the fights, which keep it
    for (const s of this.sides) { for (const p of s.pieces) p.group.removeFromParent(); s.maps?.forEach((m) => m.dispose()); s.ring.dispose(); s.light.dispose(); s.floor.geometry.dispose(); s.beams[0].geometry.dispose(); }
    this.wall.dispose(); for (const o of this.root.children) { const m = o as Mesh; m.geometry?.dispose(); } this.floor.material.dispose();
    this.root.removeFromParent();
  }
}
const WHITE = new Color('#ffffff');
