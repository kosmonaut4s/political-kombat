import { AdditiveBlending, BufferGeometry, CircleGeometry, CubeCamera, DoubleSide, Float32BufferAttribute, Group, HalfFloatType, LinearMipmapLinearFilter, Mesh, type Object3D, type PerspectiveCamera, type Scene, ShaderMaterial, type Texture, Vector3, WebGLCoordinateSystem, WebGLCubeRenderTarget } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { CALM, LAMP, NEON, SIGN } from '../../city/format';
import { GATE } from '../../city/places';
import { CHUNK, type Chunk, chunkOf } from '../../core/chunk';
import { HEAD } from './PropsNear';
import { type Frame, GLOW_GLSL, type Shared } from './shared';
import { BEAR } from './ShowBear';
import { dome } from './SkyDome';

/** Points along an edge of the picture, metres it is taken above the camera, and how far it sees. */
const SIZE = 256, UP = 4, FAR = 260;
/** There is a new one after so many metres or seconds. It gets one side in every second picture, and takes the place of the old one within so many seconds. */
const MOVED = 5, AGE = 4, EVERY = 2, TURN = 0.8;
/** The layer of what is drawn in it. */
const SEEN = 5;
/** Metres between which the other side of a street is looked for, and between the looks. */
const NEAREST = 7, REACH = 90, STEP = 7;

/**
 * Metres to the houses in the east, west, south and north of a place, as high as y. Each is the middle one of five looks side by side, so that
 * neither a gap between two houses nor a kiosk decides.
 */
export function opposite(chunks: Iterable<Pick<Chunk, 'cx' | 'cz' | 'solids'>>, x: number, y: number, z: number): number[] {
  const hits = Array.from({ length: 4 }, () => new Array<number>(5).fill(REACH)), meet = (to: number, k: number, d: number) => { const l = hits[d > 0 ? to : to + 1]; l[k] = Math.min(l[k], Math.abs(d)); };
  for (const { cx, cz, solids } of chunks) for (const { ring, base, top, thin } of solids) {
    if (thin || base > y || top < y) continue;
    const ox = cx * CHUNK - x, oz = cz * CHUNK - z;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const ax = ring[j] + ox, az = ring[j + 1] + oz, bx = ring[i] + ox, bz = ring[i + 1] + oz;
      for (let k = 0; k < 5; k++) {
        const off = (k - 2) * STEP;
        if (az > off !== bz > off) meet(0, k, ax + ((bx - ax) * (off - az)) / (bz - az));
        if (ax > off !== bx > off) meet(2, k, az + ((bz - az) * (off - ax)) / (bx - ax));
      }
    }
  }
  return hits.map((l) => Math.max(NEAREST, l.sort((a, b) => a - b)[2]));
}

/**
 * Lamps, signs and walls of lamps of a piece as plain spots of light. The real ones cannot be used: what lies behind the camera is left out of them,
 * and that is just what a window in front of it shows.
 */
function lightsOf({ cx, cz, city }: Chunk): BufferGeometry {
  const { lamps, signs } = city!.a, ox = cx * CHUNK, oz = cz * CHUNK, at: number[] = [], hue: number[] = [], spot: number[] = [], index: number[] = [];
  /** `size`: half the width of a glow that always faces the picture; below 0 the number of letters on a sign that stands where it is. */
  const quad = (kind: number, x: number, y: number, z: number, ax: number, high: number, az: number, colour: readonly number[], size: number, upright = false) => {
    const v = at.length / 3; index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { at.push(x + ax * a, y + high * b, z + az * a); hue.push(...colour); spot.push(upright ? b : a, upright ? a : b, size, kind); }
  };
  for (let i = 0; i < lamps.length; i += 6) quad(0, ox + lamps[i] / 100, lamps[i + 1] / 100 + (lamps[i + 4] ? HEAD.whip : HEAD.lantern), oz + lamps[i + 2] / 100, 0, 0, 0, lamps[i + 5] ? CALM.map((v) => v * 0.4) : LAMP, 2.2);
  for (let i = 0; i < signs.length; i += 9) {
    const turn = signs[i + 3] / 1e4, nx = Math.sin(turn), nz = Math.cos(turn), w = signs[i + 4] / 200, h = signs[i + 5] / 200, type = signs[i + 6], out = type === SIGN.blade ? 0 : 0.4, blade = type === SIGN.blade;
    quad(type === SIGN.wall ? 2 : type === SIGN.holo ? 3 : 1, ox + signs[i] / 100 + nx * out, signs[i + 1] / 100, oz + signs[i + 2] / 100 + nz * out, (blade ? nx : nz) * w, h, (blade ? nz : -nx) * w, NEON[signs[i + 8] % NEON.length], -Math.max(2, Math.round((Math.max(w, h) / Math.min(w, h)) * 1.3)), blade);
  }
  // what lights up a whole square: the bear in two glows, and the gate, whose show has all colours
  if (chunkOf(BEAR.x) === cx && chunkOf(BEAR.z) === cz) { quad(3, BEAR.x, 30, BEAR.z, 0, 0, 0, [0.04, 0.6, 0.85], 27); quad(3, BEAR.x, 44, BEAR.z, 0, 0, 0, [0.8, 0.1, 0.5], 15); }
  if (chunkOf(GATE.x) === cx && chunkOf(GATE.z) === cz) quad(2, GATE.x, 14, GATE.z, Math.cos(GATE.turn) * 31, 11, -Math.sin(GATE.turn) * 31, [0.3, 0.1, 0.16], -1);
  const g = new BufferGeometry(); for (const [name, list, n] of [['position', at, 3], ['aHue', hue, 3], ['aSpot', spot, 4]] as const) g.setAttribute(name, new Float32BufferAttribute(list, n));
  g.setIndex(index);
  return g;
}

/**
 * What stands around the camera, as the six sides of a cube, for the glass of the houses: the houses themselves, the sky, the light on the street and
 * everything that shines. One picture is shown while the next is made, and the two are faded into each other. The sharpest level is never needed:
 * a pane in the rain only shows soft colours.
 */
export class Surroundings {
  /** 0 is the picture that is there, 1 the one before it: where it was taken, and the walls around it as seen from there */
  readonly uniforms = { uNow: { value: null as Texture | null }, uWas: { value: null as Texture | null }, uFrom: { value: [new Vector3(), new Vector3()] }, uLow: { value: [new Vector3(), new Vector3()] }, uHigh: { value: [new Vector3(), new Vector3()] }, uTurn: { value: 1 } };
  private readonly d = new Disposer();
  /** only seen in the picture itself */
  private readonly own = new Group();
  private readonly ground: Mesh;
  private readonly glow: ShaderMaterial;
  private readonly targets = [0, 1].map(() => new WebGLCubeRenderTarget(SIZE, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter }));
  private readonly eyes = new CubeCamera(0.5, FAR, this.targets[0]);
  private readonly pieces = new Map<string, { c: Chunk; lights: Mesh | null }>();
  /** where and when the last one was begun */
  private readonly last = { x: NaN, y: 0, z: NaN, time: 0 };
  /** heights of the two pictures in the world, which is moved up and down below the camera */
  private readonly high = [0, 0];
  private front = 0;
  /** the side that comes next, below 0 while there is nothing to do */
  private side = -1;
  private count = 0;
  private on = false;

  constructor(private readonly s: Shared, root: Object3D) {
    const { d, own, eyes } = this, { uniforms: u } = s, sky = dome(d, u); sky.octaves.value = 3;
    this.ground = new Mesh(d.add(new CircleGeometry(FAR, 24).rotateX(-Math.PI / 2)), d.add(new ShaderMaterial({
      uniforms: { uGlow: u.uGlow, uHaze: u.uHaze },
      vertexShader: 'varying vec2 vAt; varying float vFar; void main() { vec4 p = modelMatrix * vec4( position, 1.0 ); vAt = p.xz; vFar = length( position ); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `${GLOW_GLSL} uniform vec3 uHaze; varying vec2 vAt; varying float vFar; void main() { gl_FragColor = vec4( mix( vec3( 0.014, 0.012, 0.032 ) + glowAt( vAt ) * 0.24, uHaze, smoothstep( 30.0, ${FAR}.0, vFar ) ), 1.0 ); }`,
    })));
    this.glow = d.add(new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, forceSinglePass: true, uniforms: { uTime: u.uTime, uCalm: u.uCalm },
      vertexShader: 'attribute vec3 aHue; attribute vec4 aSpot; varying vec3 vHue; varying vec4 vSpot; void main() { vHue = aHue; vSpot = aSpot; vec4 p = modelViewMatrix * vec4( position, 1.0 ); p.xy += aSpot.xy * max( aSpot.z, 0.0 ); gl_Position = projectionMatrix * p; }',
      fragmentShader: /* glsl */`uniform float uTime, uCalm; varying vec3 vHue; varying vec4 vSpot;
void main() {
  vec2 p = vSpot.xy; float r = length( p ), kind = vSpot.w; vec3 c = vHue;
  if ( kind < 0.5 ) c *= ( 9.0 * exp( - r * r * 70.0 ) + 0.3 * exp( - r * 4.0 ) ) * ( 1.0 - smoothstep( 0.6, 1.0, r ) );
  else {
    // signs whose letters nobody could read, pictures that flow slowly, figures of light
    if ( kind < 1.5 ) { float x = p.x * vSpot.z * 0.5, n = floor( x ); c *= 0.4 + 3.2 * step( 0.22, x - n ) * step( abs( p.y ), 0.6 ) * ( 0.35 + 0.65 * step( 0.3, fract( sin( n * 12.9 + vHue.g * 7.0 ) * 437.5 ) ) ); }
    else if ( kind < 2.5 ) c = mix( vHue, vec3( 0.16, 0.24, 0.9 ), 0.5 + 0.5 * sin( p.y * 2.3 + p.x * 1.7 + uTime * 0.25 ) ) * ( 1.3 + 1.1 * sin( p.x * 3.7 + uTime * 0.21 ) * sin( p.y * 4.1 - uTime * 0.17 ) );
    else c *= 1.6 * exp( - dot( p * vec2( 1.7, 1.1 ), p * vec2( 1.7, 1.1 ) ) * 2.0 );
    c *= 1.0 - uCalm;
  }
  gl_FragColor = vec4( c, 1.0 );
}`,
    }));
    own.add(sky.mesh, this.ground); own.visible = false; root.add(own);
    for (const m of own.children) m.layers.set(SEEN);
    eyes.layers.set(SEEN); eyes.coordinateSystem = WebGLCoordinateSystem; eyes.updateCoordinateSystem();
    // the lights belong to it as well: with another number of them all lit materials would be looked up anew
    for (const o of s.world.children) if ('isLight' in o) o.layers.enable(SEEN);
  }

  /** Whether the glass of this level shows it. */
  set active(on: boolean) {
    if (on === this.on) return;
    const { uniforms: u } = this;
    this.on = on; this.last.x = NaN; this.side = -1; u.uTurn.value = 1; u.uNow.value = u.uWas.value = null;
    for (const p of this.pieces.values()) if (on) this.light(p); else this.dark(p);
    if (!on) for (const t of this.targets) t.dispose();
  }
  private light(p: { c: Chunk; lights: Mesh | null }) { if (!p.c.city) return; p.lights = new Mesh(lightsOf(p.c), this.glow); p.lights.layers.set(SEEN); this.own.add(p.lights); }
  private dark(p: { lights: Mesh | null }) { p.lights?.geometry.dispose(); p.lights?.removeFromParent(); p.lights = null; }

  /** `houses` is what stands in this piece; it is drawn in the picture as it is. */
  add(c: Chunk, key: string, houses: Object3D) { const p = { c, lights: null }; houses.layers.enable(SEEN); this.pieces.set(key, p); if (this.on) this.light(p); }
  remove(key: string) { const p = this.pieces.get(key); if (p) { this.dark(p); this.pieces.delete(key); } }

  update({ lens: { position: { x, y, z } }, floor, time, dt }: Frame) {
    if (!this.on) return;
    const { uniforms: u, last, high } = this;
    u.uTurn.value = Math.min(1, u.uTurn.value + dt / TURN); u.uFrom.value[0].y = high[0] - floor; u.uFrom.value[1].y = high[1] - floor;
    if (this.side < 0) {
      if (u.uTurn.value < 1 || (Math.hypot(x - last.x, y - last.y, z - last.z) < MOVED && Math.abs(time - last.time) < AGE)) return;
      last.x = x; last.y = y; last.z = z; last.time = time; this.side = 0;
      // from here on nothing may read the one that is painted over
      u.uWas.value = u.uNow.value;
    }
    if (!(this.count++ % EVERY)) this.paint(floor);
  }

  private paint(floor: number) {
    const { uniforms: u, last, own, eyes, ground, targets, high, s: { world, gr: { gl } } } = this, next = 1 - this.front, target = targets[next], old = gl.getRenderTarget(), shadows = gl.shadowMap.autoUpdate;
    world.position.y = -floor; eyes.position.set(last.x, last.y + UP - floor, last.z); eyes.updateMatrixWorld(); ground.position.set(last.x, floor, last.z);
    // the smaller levels are made once, when all six sides are there
    target.texture.generateMipmaps = this.side === 5;
    own.visible = true; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(target, this.side); gl.clear(); gl.render(world.parent as Scene, eyes.children[this.side] as PerspectiveCamera); gl.setRenderTarget(old); gl.shadowMap.autoUpdate = shadows; own.visible = false;
    if (++this.side < 6) return;
    const [east, west, south, north] = opposite([...this.pieces.values()].map((p) => p.c).filter((c) => Math.abs((c.cx + 0.5) * CHUNK - last.x) < CHUNK / 2 + REACH && Math.abs((c.cz + 0.5) * CHUNK - last.z) < CHUNK / 2 + REACH), last.x, last.y + UP, last.z);
    for (const { value: v } of [u.uFrom, u.uLow, u.uHigh]) v[1].copy(v[0]);
    high[1] = high[0]; high[0] = last.y + UP; u.uFrom.value[0].set(last.x, high[0] - floor, last.z); u.uLow.value[0].set(-west, -UP, -north); u.uHigh.value[0].set(east, REACH, south);
    u.uNow.value = target.texture; u.uTurn.value = 0; this.front = next; this.side = -1;
  }

  dispose() { this.active = false; this.pieces.clear(); this.d.dispose(); this.own.removeFromParent(); }
}
