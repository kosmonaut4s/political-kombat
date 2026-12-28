import { AdditiveBlending, BoxGeometry, type BufferGeometry, CatmullRomCurve3, CircleGeometry, type Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { merged } from '@/game/arenas/kitCity';
import type { QualityProfile } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import type { Frame } from './shared';
import { NEON_GLSL } from './SkyDome';

type P3 = [number, number, number];
/** A way through the air: metres per second, metres between two of them, metres to the right of the middle. A ring is flown one way only. */
interface Lane { way: P3[]; speed: number; gap: number; side: number; drones?: boolean; ring?: boolean }

/**
 * The lanes follow the streets below them. Over the memorial for the murdered Jews of Europe (x -200..70, z 485..645) nobody flies: the lane along
 * Ebertstrasse makes a bend around it over the park.
 */
const LANES: readonly Lane[] = [
  // Strasse des 17. Juni and Unter den Linden, over the gate
  { way: [[-2300, 42, 1000], [-2000, 38, 580], [-1650, 36, 430], [-1000, 36, 378], [-82, 36, 305], [500, 36, 258], [1200, 38, 202], [2300, 46, 114]], speed: 17, gap: 68, side: 7 },
  { way: [[-1700, 58, 435], [-82, 58, 305], [500, 58, 258], [2300, 62, 114]], speed: 27, gap: 95, side: 12 },
  // Potsdamer Platz, Ebertstrasse, past the Reichstag to the north
  { way: [[-20, 52, 2100], [-60, 50, 1400], [-105, 50, 1233], [-168, 50, 1105], [-170, 50, 1040], [-160, 49, 940], [-148, 48, 830], [-176, 47, 735], [-218, 46, 655], [-228, 46, 565], [-218, 46, 474], [-160, 46, 380], [-114, 47, 290], [-108, 48, 200], [-100, 50, 40], [-95, 52, -90], [-70, 54, -260], [-140, 60, -1700]], speed: 15, gap: 76, side: 6 },
  // Leipziger Strasse
  { way: [[2300, 50, 850], [500, 43, 995], [-60, 43, 1041], [-171, 43, 1050], [-300, 43, 1062], [-517, 43, 1080], [-640, 44, 1152], [-1000, 48, 1480], [-1600, 56, 2100]], speed: 15, gap: 60, side: 6 },
  // Friedrichstrasse
  { way: [[380, 44, -1300], [440, 41, -117], [476, 41, 300], [545, 41, 1100], [610, 44, 2200]], speed: 13, gap: 70, side: 5 },
  // the fast ones: from Potsdamer Platz to the main station, and along the Spree
  { way: [[-60, 126, 2200], [-171, 126, 1050], [-480, 124, -100], [-645, 126, -678], [-820, 134, -1700]], speed: 38, gap: 105, side: 9 },
  { way: [[-2300, 78, -160], [-1000, 74, -110], [-560, 74, -330], [-120, 74, -110], [500, 74, -205], [2300, 84, -420]], speed: 24, gap: 100, side: 8 },
  // parcels
  { way: [[-1100, 29, 386], [-82, 30, 305], [500, 29, 258], [900, 29, 226]], speed: 8, gap: 58, side: 17, drones: true },
  { way: [[-470, 30, -15], [-265, 30, -15], [-258, 30, 185], [-470, 30, 195]], speed: 7, gap: 64, side: 0, drones: true, ring: true },
  { way: [[-50, 42, 988], [-10, 42, 1030], [-50, 42, 1072], [-92, 42, 1030]], speed: 6, gap: 44, side: 0, drones: true, ring: true },
];

const CAR = 0, DRONE = 1, BEACON = 2;
/** Bodies are only drawn this near, and at most so many of them; further away there are only lights. They shrink on the last metres. */
const NEAR = 340, BODIES = 64, LAST = 60;
interface Flyer { path: Float32Array; length: number; speed: number; from: number; side: number; ring: boolean; rise: number }

/** Which part of the body it is goes into u, and what it belongs to into v. */
const part = (g: BufferGeometry, paint: number, kind: number): BufferGeometry => { const n = g.attributes.position.count; return g.setAttribute('uv', new Float32BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? kind : paint)), 2)); };
/** A box with a smaller upper side that is moved to the back. */
function wedge(w: number, h: number, l: number, top: number, long: number, back: number): BufferGeometry {
  const g = new BoxGeometry(w, h, l), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * top, p.getY(i), p.getZ(i) * long - back);
  g.computeVertexNormals();
  return g;
}
/** The dark bodies of both kinds in one, looking along +z. The shader leaves out what is not meant. */
function bodies(): BufferGeometry {
  const out = [part(wedge(1.9, 0.5, 4.7, 0.94, 0.9, 0.1), 0, CAR), part(wedge(1.94, 0.3, 4.3, 0.98, 1.06, 0).rotateZ(Math.PI).translate(0, -0.38, 0), 3, CAR), part(wedge(1.6, 0.52, 2.7, 0.72, 0.5, 0.25).translate(0, 0.5, -0.25), 1, CAR), part(new CircleGeometry(0.3, 8).rotateX(Math.PI / 2).translate(0, -0.545, 0), 2, CAR), part(new BoxGeometry(1.7, 0.07, 0.06).translate(0, 0.08, -2.36), 4, CAR)];
  for (const x of [-1, 1]) { out.push(part(wedge(0.07, 0.5, 0.8, 1, 0.5, 0.2).translate(x * 0.86, 0.45, -1.9), 3, CAR)); out.push(part(new BoxGeometry(0.05, 0.05, 1.7).translate(x * 0.95, -0.36, 0), 2, CAR), part(new BoxGeometry(0.42, 0.09, 0.08).translate(x * 0.6, -0.04, 2.32), 7, CAR)); for (const z of [-1.5, 1.45]) out.push(part(new CylinderGeometry(0.44, 0.36, 0.34, 6, 1, true).translate(x * 1.06, -0.36, z), 3, CAR), part(new CircleGeometry(0.29, 7).rotateX(Math.PI / 2).translate(x * 1.06, -0.46, z), 2, CAR)); }
  out.push(part(wedge(0.8, 0.34, 1.1, 0.7, 0.7, 0).translate(0, 0.1, 0), 0, DRONE), part(new BoxGeometry(0.8, 0.6, 0.8).translate(0, -0.45, 0), 5, DRONE), part(new BoxGeometry(0.82, 0.08, 0.82).translate(0, -0.42, 0), 2, DRONE));
  for (const a of [0.7, 2.44]) out.push(part(new BoxGeometry(0.1, 0.08, 3).rotateY(a).translate(0, 0.16, 0), 3, DRONE));
  for (const x of [-0.97, 0.97]) for (const z of [-1.15, 1.15]) out.push(part(new CylinderGeometry(0.07, 0.07, 0.2, 3, 1, true).translate(x, 0.24, z), 3, DRONE), part(new CircleGeometry(0.62, 8).rotateX(Math.PI / 2).translate(x, 0.33, z), 6, DRONE));
  return merged(out);
}

/** Hover cars and parcel drones over the streets, and the red lamps on top of the towers. Close ones have a body, all of them lights and a trail. */
export class SkyTraffic {
  readonly lights: Mesh; readonly bodies: Mesh;
  private readonly flyers: Flyer[] = [];
  private readonly at: Float32Array; private readonly go: Float32Array; private readonly look: Float32Array;
  private readonly nearAt = new Float32Array(BODIES * 4); private readonly nearGo = new Float32Array(BODIES * 3); private readonly nearLook = new Float32Array(BODIES * 4);
  private readonly changed: InstancedBufferAttribute[]; private readonly changedNear: InstancedBufferAttribute[];
  private readonly flying = new InstancedBufferGeometry(); private readonly near = new InstancedBufferGeometry();
  private count = 0; private most = BODIES; private reach = NEAR;

  constructor(d: Disposer, uTime: { value: number }, uHaze: { value: Color }, private readonly beacons: P3[]) {
    const rng = new Rng(1237), flyers: { f: Flyer; look: number[] }[] = [];
    for (const { way, speed, gap, side, drones, ring = false } of LANES) {
      const curve = new CatmullRomCurve3(way.map((p) => new Vector3(...p)), ring, 'centripetal'), length = curve.getLength(), n = Math.ceil(length / 14), path = new Float32Array(curve.getSpacedPoints(n).flatMap((p) => p.toArray()));
      for (const dir of ring ? [1] : [1, -1]) for (let s = 0; s < length - gap * 0.5; s += gap) flyers.push({
        f: { path, length, speed: speed * dir, from: s + rng.range(-0.28, 0.28) * gap, side: side + rng.range(-0.8, 0.8), ring, rise: (dir > 0 ? 0 : 3.2) + rng.range(-1, 1) },
        look: [drones ? DRONE : CAR, drones ? rng.range(0.9, 1.3) : rng.chance(0.14) ? rng.range(1.5, 1.9) : rng.range(0.9, 1.15), rng.pick(drones ? [1, 4, 4] : [0, 0, 1, 1, 2, 3]), rng.next()],
      });
    }
    // mixed, so that a level with fewer of them simply takes the first ones
    for (let i = flyers.length - 1; i > 0; i--) { const k = rng.int(i + 1); [flyers[i], flyers[k]] = [flyers[k], flyers[i]]; }
    this.flyers = flyers.map((f) => f.f);
    const b = beacons.length, n = b + flyers.length;
    this.at = new Float32Array(n * 4); this.go = new Float32Array(n * 3);
    this.look = new Float32Array([...beacons.flatMap(() => [BEACON, 1, 5, rng.next()]), ...flyers.flatMap((f) => f.look)]);
    for (const [i, p] of beacons.entries()) this.at.set([...p, 1], i * 4);
    const moving = (g: InstancedBufferGeometry, at: Float32Array, go: Float32Array, look: Float32Array) => {
      const list = [new InstancedBufferAttribute(at, 4), new InstancedBufferAttribute(go, 3), new InstancedBufferAttribute(look, 4)];
      for (const [k, name] of ['aAt', 'aGo', 'aLook'].entries()) g.setAttribute(name, list[k].setUsage(DynamicDrawUsage));
      d.add(g); return list;
    };
    this.changed = moving(this.flying, this.at, this.go, this.look).slice(0, 2); this.changedNear = moving(this.near, this.nearAt, this.nearGo, this.nearLook);
    const body = d.add(bodies());
    for (const name of ['position', 'normal', 'uv']) this.near.setAttribute(name, body.attributes[name]);
    this.bodies = new Mesh(this.near, d.add(new ShaderMaterial({
      uniforms: { uHaze }, side: DoubleSide,
      vertexShader: /* glsl */`attribute vec4 aAt, aLook; attribute vec3 aGo; varying vec3 vN, vTo; varying vec2 vPaint; varying vec3 vHue; ${NEON_GLSL}
        void main() {
          vPaint = vec2( uv.x, aLook.w ); vHue = NEON[ int( aLook.z + 0.5 ) ];
          vec3 r = normalize( cross( vec3( 0.0, 1.0, 0.0 ), aGo ) ), u = cross( aGo, r );
          vec4 p = modelMatrix * vec4( aAt.xyz + ( r * position.x + u * position.y + aGo * position.z ) * aLook.y * aAt.w, 1.0 );
          vN = r * normal.x + u * normal.y + aGo * normal.z; vTo = p.xyz - cameraPosition;
          gl_Position = abs( uv.y - aLook.x ) > 0.5 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: /* glsl */`varying vec3 vN, vTo; varying vec2 vPaint; varying vec3 vHue; uniform vec3 uHaze;
        void main() {
          vec3 n = normalize( vN ), v = normalize( vTo ); if ( dot( n, v ) > 0.0 ) n = - n;
          float rim = pow( 1.0 - max( 0.0, - dot( n, v ) ), 3.0 ), d = length( vTo );
          vec3 paint = mix( vec3( 0.045, 0.05, 0.07 ), vHue * 0.12, step( 0.6, vPaint.y ) ), around = mix( vec3( 0.75, 0.24, 0.6 ), vec3( 0.16, 0.22, 0.5 ), 0.5 + 0.5 * n.y ), c = paint * around + around * rim * 0.12;
          if ( vPaint.x > 6.5 ) c = vec3( 1.6, 1.8, 2.2 );
          else if ( vPaint.x > 5.5 ) c = vec3( 0.05, 0.06, 0.09 );
          else if ( vPaint.x > 4.5 ) c = vec3( 0.2, 0.13, 0.07 ) * around;
          else if ( vPaint.x > 3.5 ) c = vec3( 1.7, 0.05, 0.08 );
          else if ( vPaint.x > 2.5 ) c = vec3( 0.02 ) * around + around * rim * 0.05;
          else if ( vPaint.x > 1.5 ) c = vHue * 1.7;
          else if ( vPaint.x > 0.5 ) c = vec3( 0.01, 0.012, 0.02 ) + vec3( 0.2, 0.3, 0.55 ) * rim + vec3( 0.12, 0.07, 0.03 ) * step( 0.5, fract( vPaint.y * 9.0 ) );
          gl_FragColor = vec4( mix( uHaze, c, exp( - d * d * 4.41e-6 ) ), 1.0 );
        }` })));
    // lamp in front, lamp behind, trail, glow below; the number of the part is in z
    const quads = new Float32Array([0, 1, 2, 3].flatMap((k) => [-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k]));
    this.flying.setAttribute('position', new Float32BufferAttribute(quads, 3)); this.flying.setIndex([0, 1, 2, 3].flatMap((k) => [0, 1, 2, 0, 2, 3].map((i) => i + k * 4)));
    this.lights = new Mesh(this.flying, d.add(new ShaderMaterial({
      uniforms: { uTime }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: /* glsl */`attribute vec4 aAt, aLook; attribute vec3 aGo; varying vec2 vUv; varying vec3 vC; varying float vTrail; uniform float uTime; ${NEON_GLSL}
        void main() {
          int part = int( position.z + 0.5 ); bool drone = aLook.x > 0.5, beacon = aLook.x > 1.5;
          vUv = position.xy; vTrail = part == 2 ? 1.0 : 0.0;
          vec3 hue = NEON[ int( aLook.z + 0.5 ) ], at = ( modelMatrix * vec4( aAt.xyz, 1.0 ) ).xyz, to = cameraPosition - at; float far = length( to ), s = aLook.y; to /= far;
          float ahead = dot( aGo, to ), size = 0.0; vC = vec3( 0.0 );
          if ( beacon ) {
            if ( part == 1 ) { size = 3.0 + far * 0.004; vC = vec3( 1.5, 0.05, 0.07 ) * smoothstep( 0.1, 0.9, 0.5 + 0.5 * sin( uTime * 1.7 + aLook.w * 6.3 ) ); }
          } else if ( part == 0 ) { at += aGo * 2.35 * s; size = drone ? 0.5 : 1.15; vC = vec3( 1.15, 1.3, 1.6 ) * ( 0.05 + 1.35 * smoothstep( 0.05, 1.0, ahead ) ) * ( drone ? 0.5 : 1.0 ); }
          else if ( part == 1 ) {
            at -= aGo * ( drone ? 0.0 : 2.4 * s ) + vec3( 0.0, drone ? -0.4 : 0.0, 0.0 ); size = drone ? 0.55 : 1.0;
            vC = drone ? mix( vec3( 0.1, 1.5, 0.5 ), vec3( 1.6, 0.06, 0.05 ), step( 0.5, aLook.w ) ) * step( 0.8, fract( uTime * 0.9 + aLook.w * 7.0 ) ) : vec3( 1.7, 0.045, 0.09 ) * ( 0.05 + 1.1 * smoothstep( 0.0, 0.9, - ahead ) );
          } else if ( part == 3 ) { at.y -= 0.6 * s; size = drone ? 1.3 : 2.7; vC = hue * ( drone ? 0.3 : 0.26 ) * smoothstep( -0.25, 0.5, - to.y ); }
          vec4 p;
          if ( part == 2 && ! drone ) {
            // a ribbon that turns its flat side to the eye
            float along = 0.5 - 0.5 * position.x, wide = max( 0.3 * s, far * 0.0013 ); vec3 side = normalize( cross( aGo, to ) + vec3( 0.0, 1e-4, 0.0 ) );
            at += - aGo * ( 2.4 * s + along * 8.0 ) + side * position.y * wide;
            vC = mix( vec3( 1.3, 0.05, 0.12 ), hue, smoothstep( 0.0, 0.7, along ) ) * ( 1.0 - along ) * ( 1.0 - along ) * 0.42 * ( 0.3 * s / wide );
            p = viewMatrix * vec4( at, 1.0 );
          } else {
            // a lamp far away is never smaller than two pixels, or it would twinkle, and gives off the same light
            float least = max( size * s, far * 0.0034 ); vC *= mix( 1.0, size * s / max( least, 1e-3 ), 0.8 );
            p = viewMatrix * vec4( at, 1.0 ); p.xy += position.xy * least; p.z += 0.3;
          }
          vC *= aAt.w * exp( - far * 0.0013 ) * smoothstep( 1.0, 6.0, far );
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vC; varying float vTrail;
        void main() {
          float r = length( vUv ), a = vTrail > 0.5 ? ( 1.0 - abs( vUv.y ) ) : pow( max( 0.0, 1.0 - r ), 2.6 ) * 0.8 + 1.3 * exp( - r * r * 34.0 );
          gl_FragColor = vec4( vC * a, 1.0 );
        }` })));
    this.lights.renderOrder = 16;
    for (const m of [this.lights, this.bodies]) m.frustumCulled = false;
  }

  quality(q: QualityProfile) {
    this.count = Math.round(this.flyers.length * Math.min(1, q.density)); this.most = Math.round(BODIES * Math.min(1, q.density));
    this.flying.instanceCount = this.beacons.length + this.count;
  }

  update({ time, lens }: Frame) {
    const { flyers, at, go, look, nearAt, nearGo, nearLook, count, most, reach } = this, b = this.beacons.length, { x: ex, y: ey, z: ez } = lens.position;
    let near = 0;
    for (let i = 0; i < count; i++) {
      const { path, length, speed, from, side, ring, rise } = flyers[i], n = path.length / 3 - 1, s = (((from + speed * time) % length) + length) % length, k = (s / length) * n, j = Math.min(n - 1, Math.floor(k)) * 3, m = Math.min(j + 3, n * 3 - 3), t = k - j / 3, dir = Math.sign(speed);
      // the direction changes along with the place, so that nobody turns by jerks
      let dx = (path[j + 3] - path[j]) * (1 - t) + (path[m + 3] - path[m]) * t, dy = (path[j + 4] - path[j + 1]) * (1 - t) + (path[m + 4] - path[m + 1]) * t, dz = (path[j + 5] - path[j + 2]) * (1 - t) + (path[m + 5] - path[m + 2]) * t;
      const l = dir / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l;
      const o = (b + i) * 4, g = (b + i) * 3, x = path[j] + (path[j + 3] - path[j]) * t - dz * side, y = path[j + 1] + (path[j + 4] - path[j + 1]) * t + rise + Math.sin(time * 0.7 + i) * 0.25, z = path[j + 2] + (path[j + 5] - path[j + 2]) * t + dx * side;
      // they come out of the haze and go back into it
      const there = ring ? 1 : Math.min(1, s / 150, (length - s) / 150), far = Math.hypot(x - ex, y - ey, z - ez);
      at[o] = x; at[o + 1] = y; at[o + 2] = z; at[o + 3] = there; go[g] = dx; go[g + 1] = dy; go[g + 2] = dz;
      if (near < most && far < reach) {
        for (let q = 0; q < 4; q++) { nearAt[near * 4 + q] = at[o + q]; nearLook[near * 4 + q] = look[o + q]; if (q < 3) nearGo[near * 3 + q] = go[g + q]; }
        nearAt[near * 4 + 3] *= Math.min(1, (reach - far) / LAST); near++;
      }
    }
    this.near.instanceCount = near;
    // in a crowd the circle gets smaller before the places run out, so that nobody comes out of nothing
    this.reach = Math.max(LAST, Math.min(NEAR, reach + (near > most * 0.92 ? -4 : near < most * 0.8 ? 1 : 0)));
    for (const a of this.changed) a.needsUpdate = true;
    for (const a of this.changedNear) a.needsUpdate = true;
  }
}
