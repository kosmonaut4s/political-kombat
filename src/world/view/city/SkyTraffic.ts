import { AdditiveBlending, CatmullRomCurve3, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import type { QualityProfile } from '@/game/rendering/quality';
import { Rng } from '@/utils/random';
import { NEON } from '../../city/format';
import { paintLook, writing } from './CarsLook';
import { bodies } from './CarsShape';
import { KIND } from './CarsTraffic';
import type { SkyRide } from '../../play/seat';
import type { Offer } from './CarsTaken';
import { type Crew, type Glide, Gliders } from './Gliders';
import { type Frame, type Shared, uStill } from './shared';
import { NEON_GLSL } from './SkyDome';
import { SkyTaken } from './SkyTaken';
import { Copies, flight, FLYER, LAMP_GLSL, LYING_GLSL, SkyDrones } from './SkyDrones';

type P3 = [number, number, number];
/** A way through the air: metres per second, metres between two of them, metres to the right of the middle. A ring is flown one way only. Drones have stops: a share of the way, and how many metres they sink there. */
interface Lane { way: P3[]; speed: number; gap: number; side: number; drones?: readonly number[]; stops?: readonly (readonly [at: number, sink: number])[]; ring?: boolean }

/**
 * The lanes follow the streets below them. Over the memorial for the murdered Jews of Europe (x -200..70, z 485..645) nobody flies: the lane along
 * Ebertstrasse makes a bend around it over the park.
 */
const LANES: readonly Lane[] = [
  // Strasse des 17. Juni and Unter den Linden, over the gate
  { way: [[-3500, 50, 572], [-2250, 38, 474], [-2090, 38, 470], [-1958, 40, 512], [-1826, 38, 448], [-1000, 36, 378], [-82, 36, 305], [500, 36, 258], [1200, 38, 202], [3600, 54, 14]], speed: 17, gap: 68, side: 7 },
  { way: [[-3500, 66, 572], [-2250, 58, 474], [-2090, 58, 456], [-1958, 60, 390], [-1826, 58, 434], [-82, 58, 305], [500, 58, 258], [3600, 68, 14]], speed: 27, gap: 95, side: 12 },
  // Potsdamer Platz, Ebertstrasse, past the Reichstag to the north
  { way: [[116, 56, 3850], [-60, 50, 1400], [-105, 50, 1233], [-168, 50, 1105], [-170, 50, 1040], [-160, 49, 940], [-148, 48, 830], [-176, 47, 735], [-218, 46, 655], [-228, 46, 565], [-218, 46, 474], [-160, 46, 380], [-114, 47, 290], [-108, 48, 200], [-100, 50, 40], [-95, 52, -90], [-70, 54, -260], [-40, 60, -700], [-40, 62, -960], [-140, 66, -2500]], speed: 15, gap: 76, side: 6 },
  // Leipziger Strasse
  { way: [[3600, 58, 700], [500, 43, 995], [-60, 43, 1041], [-171, 43, 1050], [-300, 43, 1062], [-517, 43, 1080], [-640, 44, 1152], [-1000, 48, 1480], [-1600, 56, 2100], [-2900, 70, 3300]], speed: 15, gap: 60, side: 6 },
  // Friedrichstrasse
  { way: [[280, 60, -2500], [380, 46, -1300], [440, 41, -117], [476, 41, 300], [545, 41, 1100], [758, 48, 3850]], speed: 13, gap: 70, side: 5 },
  // the fast ones: from Potsdamer Platz to the main station, and along the Spree
  { way: [[110, 126, 3850], [-171, 126, 1050], [-480, 124, -100], [-645, 126, -678], [-820, 134, -1700], [-900, 140, -2600]], speed: 38, gap: 105, side: 9 },
  { way: [[-3500, 92, -300], [-2300, 78, -160], [-1000, 74, -110], [-560, 74, -330], [-120, 74, -110], [500, 74, -205], [3600, 92, -640]], speed: 24, gap: 100, side: 8 },
  // drones: along Unter den Linden with a delivery on Pariser Platz, around the lawn before the Reichstag, around Leipziger Platz
  { way: [[-1100, 29, 386], [-82, 30, 305], [500, 29, 258], [900, 29, 226]], speed: 8, gap: 58, side: 17, drones: [FLYER.parcel, FLYER.film, FLYER.parcel, FLYER.sign], stops: [[0.34, 0], [0.527, 16], [0.68, 0], [0.84, 0]] },
  { way: [[-470, 30, -15], [-265, 30, -15], [-258, 30, 185], [-470, 30, 195]], speed: 7, gap: 64, side: 0, drones: [FLYER.parcel, FLYER.film, FLYER.sign], stops: [[0.12, 17], [0.62, 0]], ring: true },
  { way: [[-50, 42, 988], [-10, 42, 1030], [-50, 42, 1072], [-92, 42, 1030]], speed: 6, gap: 44, side: 0, drones: [FLYER.film, FLYER.parcel], stops: [[0.25, 0], [0.75, 0]], ring: true },
];

/** Bodies of cars are only drawn this near, and at most so many of them; further away there are only lights. They come and go on the last metres. */
const NEAR = 340, BODIES = 64, LAST = 60;
/** Seconds after which the model of the hover cars is fetched. */
const LATER = 4;
/** Dark paint, so that the city shows in it; the first is that of the taxis. */
const PAINT = [[0.46, 0.39, 0.25], [0.05, 0.035, 0.12], [0.02, 0.07, 0.09], [0.11, 0.012, 0.03], [0.02, 0.022, 0.035], [0.13, 0.14, 0.17]] as const;
/** Everything along a way is metres for a car and seconds for a drone, see `flight`. */
interface Flyer { path: Float32Array; length: number; speed: number; from: number; side: number; ring: boolean; rise: number; kind: number }

/** Seconds before and after now that say where a drone is pushed, and how many of its places that are. */
const PUSH = 0.8, AWAY = 8;
/** Places for those that somebody has taken, and how much larger a drone is that carries somebody. */
const LOOSE = 24, CARRIES = 1.75;
/** Metres to the side from which one of them can be called down. */
const CALLS = 32;
const A = new Float64Array(3), B = new Float64Array(3), C = new Float64Array(3);
/** Place number k of n on a way; k need not be a whole number. */
function place(path: Float32Array, n: number, ring: boolean, k: number, out: Float64Array) {
  k = ring ? ((k % n) + n) % n : Math.max(0, Math.min(n, k)); const i = Math.min(n - 1, Math.floor(k)), t = k - i, j = i * 3;
  for (let q = 0; q < 3; q++) out[q] = path[j + q] + (path[j + 3 + q] - path[j + q]) * t;
}

/** Hover cars and drones over the streets, and the red lamps on top of the towers. Close ones have a body, all of them lights. */
export class SkyTraffic {
  /** who has which of them */ readonly taken = new SkyTaken((n) => { const k = this.flyers[n]?.kind; return k === FLYER.car ? 'sky-car' : k === FLYER.parcel ? 'sky-parcel' : null; });
  readonly lights: Mesh; readonly bodies = new Group();
  private readonly flyers: Flyer[] = [];
  private readonly at: Float32Array; private readonly go: Float32Array; private readonly look: Float32Array;
  private readonly changed: InstancedBufferAttribute[];
  private readonly flying = new InstancedBufferGeometry(); private readonly cars: Copies; private readonly drones: SkyDrones; private readonly paint: ShaderMaterial; /** the same cars, close enough for doors, seats and whoever flies them */ private readonly gliders: Gliders;
  private readonly first: number; private count = 0; private since = 0; private most = BODIES; private reach = NEAR;

  constructor(d: Disposer, s: Shared, private readonly beacons: P3[]) {
    const { uniforms } = s, { uTime, uCalm } = uniforms, rng = new Rng(1237), flyers: { f: Flyer; look: number[] }[] = [];
    for (const { way, speed, gap, side, drones, stops = [], ring = false } of LANES) {
      const curve = new CatmullRomCurve3(way.map((p) => new Vector3(...p)), ring, 'centripetal'), metres = curve.getLength();
      const { path, seconds: length } = drones ? flight(curve, speed, ring, stops) : { path: new Float32Array(curve.getSpacedPoints(Math.ceil(metres / 14)).flatMap((p) => p.toArray())), seconds: metres };
      // drones wait at their stops, so none may come too soon after another, not even where the way begins again
      const each = drones ? metres / Math.round(metres / gap) : gap;
      for (const dir of ring ? [1] : [1, -1]) for (let s = 0; s < metres - each * 0.5; s += each) {
        const kind = drones ? rng.pick(drones) : FLYER.car, from = ((s + (drones ? rng.range(-0.1, 0.1) : rng.range(-0.28, 0.28)) * each) / metres) * length;
        flyers.push({ f: { path, length, speed: (drones ? 1 : speed) * dir, from, side: side + rng.range(-0.8, 0.8), ring, rise: (dir > 0 ? 0 : 3.2) + rng.range(-1, 1), kind }, look: [kind, drones ? rng.range(0.94, 1.06) : 1, drones ? rng.int(3) : rng.pick([0, 0, 1, 1, 2, 3]), rng.next()] });
      }
    }
    // mixed, so that a level with fewer of them simply takes the first ones
    for (let i = flyers.length - 1; i > 0; i--) { const k = rng.int(i + 1); [flyers[i], flyers[k]] = [flyers[k], flyers[i]]; }
    this.flyers = flyers.map((f) => f.f);
    const b = this.first = beacons.length + LOOSE, n = b + flyers.length;
    this.at = new Float32Array(n * 4); this.go = new Float32Array(n * 4);
    this.look = new Float32Array([...beacons.flatMap(() => [FLYER.beacon, 1, 5, rng.next()]), ...new Float32Array(LOOSE * 4), ...flyers.flatMap((f) => f.look)]);
    for (const [i, p] of beacons.entries()) { this.at.set([...p, 1], i * 4); this.go[i * 4 + 2] = 1; }
    const list = [this.at, this.go, this.look].map((a) => new InstancedBufferAttribute(a, 4)); d.add(this.flying);
    for (const [k, name] of ['aAt', 'aGo', 'aLook'].entries()) this.flying.setAttribute(name, list[k].setUsage(DynamicDrawUsage));
    this.changed = list;

    // the same body and paint as in the streets below
    const [{ shape }, ...rest] = bodies(); for (const o of rest) o.shape.dispose();
    this.paint = d.add(paintLook(s, writing(d))); this.cars = new Copies(d, shape, this.paint, ['iAt', 'iTilt', 'iPaint', 'iNeon'], BODIES);
    this.drones = new SkyDrones(d, uniforms); this.gliders = new Gliders(d, s); this.bodies.add(this.cars.mesh, this.gliders.group, ...this.drones.meshes);

    // four squares, the number is in z. A car: lamp in front, lamp behind, trail, glow below. A drone: left, right, search light, behind.
    const quads = new Float32Array([0, 1, 2, 3].flatMap((k) => [-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k]));
    this.flying.setAttribute('position', new Float32BufferAttribute(quads, 3)); this.flying.setIndex([0, 1, 2, 3].flatMap((k) => [0, 1, 2, 0, 2, 3].map((i) => i + k * 4)));
    this.lights = new Mesh(this.flying, d.add(new ShaderMaterial({
      uniforms: { uTime, uCalm, uStill }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: /* glsl */`attribute vec4 aAt, aGo, aLook; varying vec2 vUv; varying vec3 vC; varying float vTrail; uniform float uTime, uCalm, uStill; ${NEON_GLSL} ${LYING_GLSL} ${LAMP_GLSL}
        void main() {
          int part = int( position.z + 0.5 ), kind = int( aLook.x + 0.5 ); bool drone = kind > ${FLYER.car} && kind < ${FLYER.beacon};
          vUv = position.xy; vTrail = part == 2 ? 1.0 : 0.0;
          vec3 hue = NEON[ int( aLook.z + 0.5 ) ], way = aGo.xyz, at = ( modelMatrix * vec4( aAt.xyz, 1.0 ) ).xyz, to = cameraPosition - at; float far = length( to ), s = aLook.y; to /= far;
          float ahead = dot( way, to ), size = 0.0, close = smoothstep( 8.0, 60.0, far ), least = 0.0034; vC = vec3( 0.0 );
          vec4 p; bool ribbon = false;
          if ( kind == ${FLYER.beacon} ) {
            if ( part == 1 ) { size = 3.0 + far * 0.004; vC = vec3( 1.5, 0.05, 0.07 ) * smoothstep( 0.1, 0.9, 0.5 + 0.5 * sin( uTime * 1.7 + aLook.w * 6.3 ) ); }
          } else if ( drone ) {
            // small and quiet: a point on each side as on an aeroplane, mostly for whoever stands on that side, and one behind that flashes twice
            int k = kind == ${FLYER.film} ? 1 : 0; mat3 m = lying( aGo ); least = 0.0023;
            if ( part != 2 ) {
              float x = part == 0 ? 1.0 : -1.0, t = fract( uTime * 0.72 + aLook.w * 7.0 ), flash = mix( step( t, 0.05 ) + step( 0.12, t ) * step( t, 0.17 ), 0.2, uStill ); size = k == 1 ? 0.035 : 0.15;
              at += m * ( part == 3 ? TAIL[ k ] : SIDE[ k ] * vec3( x, 1.0, 1.0 ) ) * s * aAt.w;
              vC = part == 3 ? vec3( 1.8, 1.95, 2.3 ) * flash : ( part == 0 ? vec3( 1.5, 0.04, 0.04 ) : vec3( 0.04, 1.15, 0.34 ) ) * ( 0.2 + 0.8 * smoothstep( -0.45, 0.25, dot( m[ 0 ] * x, to ) ) );
            } else if ( kind != ${FLYER.sign} && fract( aLook.w * 5.7 ) < 0.6 && far < 260.0 ) {
              // the search light: a cone in the damp air that wanders a little
              float along = 0.5 - 0.5 * position.x, turn = uTime * 0.35 + aLook.w * 40.0; vec3 down = normalize( vec3( 0.0, -1.0, 0.0 ) + way * ( 0.3 + 0.2 * sin( turn ) ) + m[ 0 ] * 0.28 * cos( turn * 0.7 ) );
              at += m * ( k == 1 ? vec3( 0.0, -0.03, 0.06 ) : vec3( 0.0, -0.09, 0.24 ) ) * s; to = normalize( cameraPosition - at );
              vTrail = ( k == 1 ? 0.012 : 0.035 ) + along * ( k == 1 ? 1.0 : 2.1 ); vUv.y *= vTrail;
              at += down * along * ( k == 1 ? 7.0 : 13.0 ) + normalize( cross( down, to ) + vec3( 0.0, 0.0, 1e-4 ) ) * vUv.y; ribbon = true;
              vC = vec3( 0.55, 0.72, 1.0 ) * 0.11 * ( 1.0 - along ) * ( 1.0 - along ) * ( 1.0 - smoothstep( 180.0, 260.0, far ) );
            }
          } else if ( part == 0 ) { at += way * 2.35 * s - vec3( 0.0, 0.14, 0.0 ); size = mix( 0.6, 1.15, close ); vC = vec3( 1.15, 1.3, 1.6 ) * mix( 0.32, 1.0, close ) * ( 0.05 + 1.35 * smoothstep( 0.05, 1.0, ahead ) ); }
          else if ( part == 1 ) { at -= way * 2.4 * s; size = mix( 0.7, 1.0, close ); vC = vec3( 1.7, 0.045, 0.09 ) * mix( 0.4, 1.0, close ) * ( 0.05 + 1.1 * smoothstep( 0.0, 0.9, - ahead ) ); }
          else if ( part == 3 ) { at.y -= 0.75 * s; size = 2.7; vC = hue * ( 0.24 + 0.03 * sin( uTime * 31.0 + aLook.w * 90.0 ) * ( 1.0 - uStill ) ) * smoothstep( -0.25, 0.5, - to.y ); }
          else {
            // a ribbon that turns its flat side to the eye
            float along = 0.5 - 0.5 * position.x, wide = max( 0.3 * s, far * 0.0013 ); vec3 side = normalize( cross( way, to ) + vec3( 0.0, 1e-4, 0.0 ) );
            at += - way * ( 2.4 * s + along * 8.0 ) + side * position.y * wide; ribbon = true;
            vC = mix( vec3( 1.3, 0.05, 0.12 ), hue, smoothstep( 0.0, 0.7, along ) ) * ( 1.0 - along ) * ( 1.0 - along ) * 0.42 * ( 0.3 * s / wide );
          }
          p = viewMatrix * vec4( at, 1.0 );
          if ( ! ribbon ) {
            // a lamp far away is never smaller than two pixels, or it would twinkle, and gives off the same light
            float wide = max( size * s, far * least ); vC *= mix( 1.0, size * s / max( wide, 1e-3 ), 0.8 ); vTrail = 0.0;
            p.xy += position.xy * wide; p.z += drone ? 0.06 : 0.3;
          }
          vC *= aAt.w * ( 1.0 - uCalm ) * exp( - far * 0.0013 ) * ( drone ? smoothstep( 0.4, 1.6, far ) : smoothstep( 1.0, 6.0, far ) );
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */`varying vec2 vUv; varying vec3 vC; varying float vTrail;
        void main() {
          float r = length( vUv ), x = vTrail > 1e-3 ? max( 0.0, 1.0 - abs( vUv.y / vTrail ) ) : 0.0, a = vTrail > 1e-3 ? x * x * ( 3.0 - 2.0 * x ) : pow( max( 0.0, 1.0 - r ), 2.6 ) * 0.8 + 1.3 * exp( - r * r * 34.0 );
          gl_FragColor = vec4( vC * a, 1.0 );
        }` })));
    this.lights.renderOrder = 16; this.lights.frustumCulled = false;
  }

  quality(q: QualityProfile) {
    this.count = Math.round(this.flyers.length * Math.min(1, q.density)); this.most = Math.round(BODIES * Math.min(1, q.density));
    this.flying.instanceCount = this.first + this.count; this.drones.quality(q); this.gliders.quality(q);
    if (q.detail === 'DETAIL' in this.paint.defines) return;
    this.paint.defines = q.detail ? { DETAIL: 1 } : {}; this.paint.needsUpdate = true;
  }

  hasten() { this.gliders.load(); }
  get waits(): boolean { return this.gliders.waits; }

  update({ time, dt, x: px, y: py, z: pz, floor, lens }: Frame) {
    const { flyers, at, go, look, cars, drones, gliders, count, most, reach, first: b, taken } = this, { x: ex, y: ey, z: ez } = lens.position;
    let near = 0, l = 0; gliders.begin(floor, [taken.own, ...taken.lent].some((v) => v?.within));
    for (const v of taken.all()) {
      if (v.kind === 'sky-ship' || l >= LOOSE) continue; const i = this.beacons.length + l++, o = i * 4, own = (b + v.n) * 4, car = v.kind === 'sky-car', { x, y, z, yaw, pitch, bank } = v, c = Math.cos(pitch), far = Math.hypot(x - ex, y - ey, z - ez); look.set(look.subarray(own, own + 4), o);
      // it grows with the last metres down to whoever sits on it then
      if (!car) look[o + 1] *= CARRIES; at.set([x, y + (car ? 0.6 : 0.62), z, 1], o); go.set([Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c, car ? 0 : bank], o);
      if (car && near < most && far < NEAR) near += this.body(near, o, v, far, Math.min(1, (NEAR - far) / LAST), v.burn, /* whoever is too far away for a figure of their own is a pilot like all others */ taken.lent.has(v) && !v.held ? null : v); else if (!car) drones.offer(i, far);
    }
    for (; l < LOOSE; l++) at[(this.beacons.length + l) * 4 + 3] = 0;
    for (let i = 0; i < count; i++) {
      if (taken.gone(i)) { at[(b + i) * 4 + 3] = 0; continue; }
      const f = flyers[i], { path, length, speed, from, side, ring, rise, kind } = f, o = (b + i) * 4, n = path.length / 3 - 1, s = (((from + speed * time) % length) + length) % length, k = (s / length) * n;
      if (kind) { this.fly(f, i, k, time, o); at[o + 3] = ring ? 1 : Math.min(1, s / 20, (length - s) / 20); drones.offer(b + i, Math.hypot(at[o] - ex, at[o + 1] - ey, at[o + 2] - ez)); continue; }
      const j = Math.min(n - 1, Math.floor(k)) * 3, m = Math.min(j + 3, n * 3 - 3), t = k - j / 3, dir = Math.sign(speed);
      // the direction changes along with the place, so that nobody turns by jerks
      let dx = (path[j + 3] - path[j]) * (1 - t) + (path[m + 3] - path[m]) * t, dy = (path[j + 4] - path[j + 1]) * (1 - t) + (path[m + 4] - path[m + 1]) * t, dz = (path[j + 5] - path[j + 2]) * (1 - t) + (path[m + 5] - path[m + 2]) * t;
      const l = dir / Math.hypot(dx, dy, dz); dx *= l; dy *= l; dz *= l;
      const x = path[j] + (path[j + 3] - path[j]) * t - dz * side, y = path[j + 1] + (path[j + 4] - path[j + 1]) * t + rise + Math.sin(time * 0.7 + i) * 0.25, z = path[j + 2] + (path[j + 5] - path[j + 2]) * t + dx * side;
      // they come out of the haze and go back into it
      const there = Math.min(1, s / 150, (length - s) / 150), far = Math.hypot(x - ex, y - ey, z - ez);
      at[o] = x; at[o + 1] = y; at[o + 2] = z; at[o + 3] = there; go[o] = dx; go[o + 1] = dy; go[o + 2] = dz;
      if (near < most && far < reach) {
        // into the bend, by what the next two pieces of the way turn
        const q = Math.min(m + 3, n * 3 - 3), a = length / n, bx = path[m + 3] - path[m], bz = path[m + 5] - path[m + 2], bend = (bx * (path[j + 5] - path[j + 2]) - bz * (path[j + 3] - path[j])) * (1 - t) + ((path[q + 3] - path[q]) * bz - (path[q + 5] - path[q + 2]) * bx) * t;
        near += this.body(near, o, { x, y: y - 0.6, z, yaw: Math.atan2(dx, dz), pitch: Math.asin(dy), bank: MathUtils.clamp((dir * bend * speed * speed) / (a * a * a * 9.81), -0.5, 0.5) + Math.sin(time * 0.8 + i) * 0.02 }, far, there * Math.min(1, (reach - far) / LAST), 0, null);
      }
    }
    // first come the streets, then what flies over them
    if ((this.since += dt) > LATER) gliders.load();
    cars.show(near); gliders.end(); drones.send(at, go, look, px, py, pz);
    // in a crowd the circle gets smaller before the places run out, so that nobody comes out of nothing
    this.reach = Math.max(LAST, Math.min(NEAR, reach + (near > most * 0.92 ? -4 : near < most * 0.8 ? 1 : 0)));
    for (const a of this.changed) a.needsUpdate = true;
  }

  /** Gives back how many places among the plain ones it needs. `who`: somebody has taken it; otherwise it flies with its pilot. */
  private body(k: number, o: number, lies: Glide, far: number, there: number, burn: number, who: Crew | null): number {
    const { cars: { data }, look } = this, c = k * 16, seed = look[o + 3], taxi = seed < 0.22, paint = PAINT[taxi ? 0 : 1 + Math.floor(seed * 4.99)], neon = NEON[taxi ? 3 : look[o + 2]], { x, y, z, yaw, pitch, bank } = lies; if (this.gliders.put(lies, far, there, seed, taxi, paint, neon, burn, who)) return 0;
    data[c] = x; data[c + 1] = y; data[c + 2] = z; data[c + 3] = yaw; data[c + 4] = pitch; data[c + 5] = bank; data[c + 6] = there; data[c + 7] = seed; data[c + 11] = taxi ? KIND.taxi : KIND.sedan; data[c + 15] = 2.15;
    for (let h = 0; h < 3; h++) { data[c + 8 + h] = paint[h]; data[c + 12 + h] = neon[h] * 0.17 * (1 + 1.3 * burn); } return 1;
  }
  /** The nearest one that somebody can get into: one that stands there, or one that can be called down. `pace`: metres a second. */
  nearest(x: number, z: number): Offer<SkyRide> | null {
    let best: Offer<SkyRide> | null = null, least = 4.5; const { at, go, taken, first: b, flyers } = this, base = { solid: 1, brake: 0, turn: 0, burn: 0 };
    for (const v of taken.all()) { const d = Math.hypot(v.x - x, v.z - z); if (v !== taken.own && !taken.lent.has(v) && d < least) { least = d; best = { ...base, kind: v.kind, car: v.n, x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: 0, bank: 0, flies: false }; } }
    if (best) return best; least = CALLS;
    for (let i = 0; i < this.count; i++) {
      const { kind } = flyers[i], o = (b + i) * 4; if (kind > FLYER.parcel || at[o + 3] < 1) continue;
      const d = Math.hypot(at[o] - x, at[o + 2] - z); if (d >= least) continue; least = d;
      best = { ...base, kind: kind === FLYER.car ? 'sky-car' : 'sky-parcel', car: i, x: at[o], y: at[o + 1] - 0.6, z: at[o + 2], yaw: Math.atan2(go[o], go[o + 2]), pitch: 0, bank: 0, flies: true };
    }
    return best;
  }

  /** Where a drone is and how it lies in the air. It leans to where it is pushed: forwards when it speeds up, back when it brakes, into every bend. The wind and small corrections come on top. */
  private fly({ path, speed, side, ring, rise }: Flyer, i: number, k: number, time: number, o: number) {
    const { at, go } = this, n = path.length / 3 - 1, own = i * 2.4; place(path, n, ring, k - AWAY * speed, A); place(path, n, ring, k, B); place(path, n, ring, k + AWAY * speed, C);
    const vx = (C[0] - A[0]) / (2 * PUSH), vz = (C[2] - A[2]) / (2 * PUSH), v = Math.hypot(vx, vz) || 1, tx = vx / v, tz = vz / v, ax = (C[0] - 2 * B[0] + A[0]) / (PUSH * PUSH), az = (C[2] - 2 * B[2] + A[2]) / (PUSH * PUSH);
    const sway = Math.sin(time * 0.9 + own), drift = Math.cos(time * 0.63 + own * 2), jerk = Math.max(0, Math.sin(time * 1.35 + own * 3) - 0.93) * 14;
    // whoever waits looks around
    const turn = 0.05 * drift + (1 - Math.min(1, v / 3)) * 0.6 * Math.sin(time * 0.4 + own), c = Math.cos(turn), s = Math.sin(turn), fx = tx * c + tz * s, fz = tz * c - tx * s;
    const lean = MathUtils.clamp((ax * fx + az * fz) * 0.13 + v * 0.014 + sway * 0.028 + jerk * 0.06, -0.42, 0.42), roll = MathUtils.clamp((ax * fz - az * fx) * 0.13 + drift * 0.04 - jerk * 0.05, -0.42, 0.42);
    at[o] = B[0] - tz * side + sway * 0.14; at[o + 1] = B[1] + rise + Math.sin(time * 0.7 + i) * 0.16 + jerk * 0.05; at[o + 2] = B[2] + tx * side + drift * 0.14;
    go[o] = fx * Math.cos(lean); go[o + 1] = -Math.sin(lean); go[o + 2] = fz * Math.cos(lean); go[o + 3] = roll;
  }
}
