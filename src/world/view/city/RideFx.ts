import { CustomBlending, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, type Material, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';
import { Disposer } from '@/game/arenas/kit';
import type { QualityId } from '@/game/rendering/quality';
import { NEON } from '../../city/format';
import { type Bearing, DRIVES } from '../../play/drive';
import { isCar, type Ride } from '../../play/seat';
import { fog } from './LifeShape';
import { type Frame, GLOW_GLSL, type Layer, type Shared, uStill } from './shared';

/** What flies about: sparks that fall and jump, spray from the wet road, the flame of a turbo, and paper: applications, bills and what else a government leaves behind. */
const BIT = { spark: 0, spray: 1, flame: 2, paper: 3 } as const;
/** Bits and strips of light at once. */
const BITS: Readonly<Record<QualityId, number>> = { LOW: 90, MEDIUM: 180, HIGH: 360, ULTRA: 520 }, STRIPS: Readonly<Record<QualityId, number>> = { LOW: 90, MEDIUM: 200, HIGH: 420, ULTRA: 640 };
/** Metres from the player from which on nothing is thrown about; metres between two pieces of a strip; what somebody drives through the city in. */
const SEES = 90, PIECE = 0.55;
type Hue = readonly [number, number, number];
const HUES: Readonly<Partial<Record<Ride, Hue>>> = { scooter: NEON[0] as Hue, bike: NEON[0] as Hue, moto: NEON[1] as Hue, hover: NEON[0] as Hue };
const hueOf = (kind: Ride): Hue => HUES[kind] ?? (NEON[1] as Hue);

/** A ring of copies of one flat square: a new one takes the place of the oldest. */
class Ring {
  readonly mesh: Mesh; readonly data: Float32Array; private readonly buffer: InstancedInterleavedBuffer; private next = 0; private most = 0; private readonly geometry = new InstancedBufferGeometry(); private fresh = false;
  constructor(d: Disposer, look: Material, private readonly each: number, room: number, names: readonly string[], order: number) {
    this.data = new Float32Array(room * each).fill(-99); this.buffer = new InstancedInterleavedBuffer(this.data, each).setUsage(DynamicDrawUsage) as InstancedInterleavedBuffer;
    const g = d.add(this.geometry); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    names.forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.mesh = new Mesh(g, look); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.room(room);
  }
  room(n: number) { this.most = n; this.next = 0; this.data.fill(-99); this.geometry.instanceCount = n; this.fresh = true; }
  put(...v: number[]) { this.data.set(v, this.next * this.each); this.next = (this.next + 1) % this.most; this.fresh = true; }
  send() { if (this.fresh) { this.buffer.needsUpdate = true; this.fresh = false; } }
}

interface Trail { x: number; y: number; z: number; owed: number; light: { x: number; y: number; z: number }[]; seen: number }
/** What comes off everything that is driven: trails of light, marks of a drift, sparks, spray and paper. It is made out of how something moves, so everybody sees the same of everybody. */
export class RideFx implements Layer {
  private readonly d = new Disposer(); private readonly root = new Group();
  private readonly bits: Ring; private readonly strips: Ring;
  private readonly clock = { value: 0 }; private readonly trails = new Map<string | number, Trail>();
  private power = 1; private x = 0; private z = 0;

  constructor(s: Shared) {
    const { d, root, clock } = this, { uGlow, uCalm, uHaze } = s.uniforms, common = { fog: true, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
    this.bits = new Ring(d, d.add(new ShaderMaterial({ ...common, uniforms: { ...fog(), uClock: clock, uGlow, uCalm, uHaze },
      vertexShader: /* glsl */`
        attribute vec4 iFrom, iMove, iHue, iMore; uniform float uClock, uCalm, fogDensity;
        varying vec2 vUv; varying vec3 vHue, vAt; varying float vLife, vClear, vLit; flat varying float vKind, vSeed;
        void main() {
          // an empty place holds -99 everywhere, its life too: only t >= life leaves it out, t / life would be below 1
          float t = uClock - iFrom.w, life = iMove.w, k = t / life; vKind = iMore.x; vSeed = iMore.y; vUv = position.xy; vHue = iHue.rgb; vLife = k; vLit = 1.0;
          if ( t < 0.0 || t >= life || uCalm > 0.5 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
          float drag = vKind == 0.0 ? 0.9 : vKind == 1.0 ? 2.6 : vKind == 2.0 ? 3.4 : 1.7, gone = ( 1.0 - exp( - drag * t ) ) / drag; vec3 p = iFrom.xyz + iMove.xyz * gone, v = iMove.xyz * exp( - drag * t );
          if ( vKind == 0.0 ) { float fall = 9.0 * t * t * 0.5; p.y -= fall; v.y -= 9.0 * t; float under = iMore.z - p.y; if ( under > 0.0 ) { p.y = iMore.z + min( under * 0.35, 0.3 ); v.y = abs( v.y ) * 0.4; } }
          else if ( vKind == 1.0 ) p.y = max( iMore.z + 0.05, p.y - 2.2 * t * t );
          else if ( vKind == 3.0 ) { float a = t * ( 2.4 + vSeed * 2.0 ) + vSeed * 40.0; p += vec3( sin( a ), 0.0, cos( a * 0.8 ) ) * 0.35 * min( 1.0, t ); p.y = max( iMore.z + 0.03, p.y - 0.55 * t * t ); }
          vAt = p; vec3 at = ( modelMatrix * vec4( p, 1.0 ) ).xyz; float size = iHue.w; vec4 m;
          if ( vKind == 0.0 ) {
            vec3 to = cameraPosition - at, way = normalize( v + vec3( 0.0, 1e-4, 0.0 ) ), side = normalize( cross( way, to ) + vec3( 1e-5, 0.0, 0.0 ) ); float wide = max( size, length( to ) * 0.0011 );
            m = viewMatrix * vec4( at + way * position.x * ( 0.03 + length( v ) * 0.018 ) + side * position.y * wide, 1.0 );
          } else if ( vKind == 3.0 ) {
            float on = step( p.y, iMore.z + 0.04 ), a = ( 1.0 - on ) * t * ( 4.0 + vSeed * 5.0 ) + vSeed * 20.0, b = vSeed * 31.0 + t * 1.3 * ( 1.0 - on ); vec3 q = vec3( position.x * 0.105, 0.0, position.y * 0.148 );
            float c = cos( a ), s = sin( a ); if ( on < 0.5 ) q = vec3( q.x * c, q.x * s, q.z ); q = vec3( q.x * cos( b ) + q.z * sin( b ), q.y, q.z * cos( b ) - q.x * sin( b ) ); vLit = 0.55 + 0.45 * abs( c );
            m = viewMatrix * vec4( at + q, 1.0 );
          } else { float a = vSeed * 6.28 + t * ( vSeed - 0.5 ) * 3.0; m = viewMatrix * vec4( at, 1.0 ); m.xy += mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ) * position.xy * size * ( vKind == 1.0 ? 0.35 + 1.5 * sqrt( k ) : 1.0 - 0.6 * k ); }
          float far = length( m.xyz ); vClear = exp( - far * far * fogDensity * fogDensity ) * smoothstep( 0.4, 1.6, far ); gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */`
        ${GLOW_GLSL} uniform vec3 uHaze; varying vec2 vUv; varying vec3 vHue, vAt; varying float vLife, vClear, vLit; flat varying float vKind, vSeed;
        void main() {
          float r = length( vUv ), soft = clamp( 1.0 - r, 0.0, 1.0 ), left = 1.0 - vLife;
          if ( vKind == 0.0 ) { float a = ( 1.0 - vUv.y * vUv.y ) * ( 0.35 + 0.65 * smoothstep( -1.0, 1.0, vUv.x ) ); gl_FragColor = vec4( mix( vHue, vec3( 1.0, 0.95, 0.8 ), left * left * 0.7 ) * 3.4 * a * left * vClear, 0.0 ); }
          else if ( vKind == 1.0 ) { float a = soft * soft * left * left * 0.34 * vClear; vec3 c = glowAt( vAt.xz ) * 0.75 + uHaze * 0.8 + vHue * 0.3; gl_FragColor = vec4( c * a, a * 0.55 ); }
          else if ( vKind == 2.0 ) { float a = soft * soft * left; gl_FragColor = vec4( mix( vHue, vec3( 1.0 ), soft * left * 0.6 ) * a * 2.2 * vClear, 0.0 ); }
          else {
            // a form: a head, lines, a stamp. Every fifth is a bank note
            vec2 q = vUv * 0.5 + 0.5; float note = step( 0.8, vSeed ), ink = step( 0.42, fract( q.y * 11.0 ) ) * step( 0.12, q.x ) * step( q.x, 0.86 - 0.3 * fract( floor( q.y * 11.0 ) * 0.37 + vSeed ) ) * step( q.y, 0.76 ) * step( 0.2, q.y );
            vec3 paper = mix( vec3( 0.86, 0.84, 0.78 ), vec3( 0.34, 0.62, 0.4 ), note ); paper = mix( paper, vec3( 0.12, 0.13, 0.2 ), ink * 0.6 * ( 1.0 - note ) ); paper = mix( paper, vec3( 0.75, 0.06, 0.1 ), step( abs( length( ( q - vec2( 0.72, 0.16 ) ) * vec2( 1.0, 1.4 ) ) - 0.11 ), 0.022 ) * ( 1.0 - note ) ); paper = mix( paper, vec3( 0.12, 0.3, 0.18 ), note * step( abs( length( vUv * vec2( 1.0, 1.4 ) ) - 0.4 ), 0.07 ) );
            float a = ( 1.0 - smoothstep( 0.82, 1.0, vLife ) ) * vClear; gl_FragColor = vec4( paper * ( glowAt( vAt.xz ) * 0.55 + vec3( 0.2, 0.2, 0.32 ) ) * vLit * a, a );
          }
        }` })), 16, BITS.ULTRA, ['iFrom', 'iMove', 'iHue', 'iMore'], 16);
    this.strips = new Ring(d, d.add(new ShaderMaterial({ ...common, uniforms: { ...fog(), uClock: clock, uCalm }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: 2,
      vertexShader: /* glsl */`
        attribute vec4 iFrom, iTo, iHue; uniform float uClock, uCalm, fogDensity; varying vec2 vUv; varying vec3 vC; flat varying float vMark;
        void main() {
          float born = iFrom.w, life = abs( iTo.w ), along = position.x * 0.5 + 0.5; vMark = step( iTo.w, 0.0 );
          float t = ( uClock - born ) / life; vUv = position.xy; if ( t < 0.0 || t >= 1.0 || uCalm > 0.5 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); return; }
          vec3 way = iTo.xyz - iFrom.xyz, p = mix( iFrom.xyz - way * 0.03, iTo.xyz + way * 0.03, along ); vec3 at = ( modelMatrix * vec4( p, 1.0 ) ).xyz;
          // a mark lies on the road, a trail of light faces whoever looks at it
          vec3 side = vMark > 0.5 ? normalize( vec3( way.z, 0.0, - way.x ) + vec3( 1e-5, 0.0, 0.0 ) ) : normalize( cross( way, cameraPosition - at ) + vec3( 0.0, 1e-5, 0.0 ) ); float left = 1.0 - t;
          vec4 m = viewMatrix * vec4( at + side * position.y * iHue.w * ( vMark > 0.5 ? 1.0 : 0.35 + 0.65 * left ), 1.0 ); float far = length( m.xyz );
          vC = iHue.rgb * left * left * exp( - far * far * fogDensity * fogDensity ) * smoothstep( 0.5, 2.5, far ); gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv; varying vec3 vC; flat varying float vMark;
        void main() { float a = 1.0 - vUv.y * vUv.y; gl_FragColor = vMark > 0.5 ? vec4( vC * a * 0.9, a * min( 0.5, dot( vC, vec3( 0.8 ) ) ) ) : vec4( vC * a * a * 1.5, 0.0 ); }` })), 12, STRIPS.ULTRA, ['iFrom', 'iTo', 'iHue'], 9);
    root.userData.layer = true; root.add(this.strips.mesh, this.bits.mesh); s.world.add(root); this.quality(s);
  }
  quality({ q }: Shared) { this.bits.room(BITS[q.id]); this.strips.room(STRIPS[q.id]); this.power = q.id === 'LOW' ? 0.35 : q.id === 'MEDIUM' ? 0.65 : 1; }

  private bit(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, [r, g, b]: Hue, size: number, ground: number) { this.bits.put(x, y, z, this.clock.value, vx, vy, vz, life, r, g, b, size, kind, Math.random(), ground, 0); }
  private near(x: number, z: number): boolean { return Math.hypot(x - this.x, z - this.z) < SEES && uStill.value < 0.5; }
  /** Something has been hit there: `power` in metres a second. */
  crash(x: number, y: number, z: number, nx: number, nz: number, power: number, ground: number) {
    if (!this.near(x, z)) return; const n = Math.min(34, 6 + power * 2.4) * this.power, w = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) this.bit(BIT.spark, x + w() * 0.3, y + w() * 0.4, z + w() * 0.3, nx * power * 0.4 + w() * 7, 1.5 + Math.random() * 4, nz * power * 0.4 + w() * 7, 0.4 + Math.random() * 0.6, [1, 0.5, 0.12], 0.012, ground);
    if (power > 7) for (let i = 0; i < 5 * this.power; i++) this.paper(x, y + 0.5, z, w() * 5, 3 + Math.random() * 2, w() * 5, ground);
  }
  /** It has come down from the air. */
  land(x: number, y: number, z: number, wide: number, power: number) { if (!this.near(x, z)) return; for (let i = 0; i < Math.min(16, 5 + power * 2) * this.power; i++) { const a = Math.random() * 6.283, s = Math.sin(a), c = Math.cos(a); this.bit(BIT.spray, x + s * wide, y + 0.1, z + c * wide, s * (2 + power * 0.4), 0.8, c * (2 + power * 0.4), 0.7, [0.1, 0.14, 0.2], 0.35, y); } }
  paper(x: number, y: number, z: number, vx: number, vy: number, vz: number, ground: number) { this.bit(BIT.paper, x, y, z, vx, vy, vz, 3.5 + Math.random() * 2, [1, 1, 1], 0.1, ground); }

  /** Told in every picture of everything that is driven: `id` is who, `y` the road below. */
  ride(id: string | number, kind: Ride, x: number, y: number, z: number, heading: number, b: Bearing, dt: number, grounded: boolean) {
    let t = this.trails.get(id); if (!t) this.trails.set(id, t = { x, y, z, owed: 0, light: [], seen: 0 });
    t.seen = this.clock.value; const step = Math.hypot(x - t.x, z - t.z); t.x = x; t.z = z; t.y = y;
    if (!this.near(x, z) || step > 8) { t.light = []; return; }
    const d = DRIVES[kind], fast = Math.abs(b.speed), s = Math.sin(heading), c = Math.cos(heading), hue = hueOf(kind), floats = isCar(kind) || kind === 'hover', now = this.clock.value, slides = grounded && Math.abs(b.side) > 1.6, w = () => Math.random() - 0.5, at = (a: number, l: number): [number, number] => [x + c * a + s * l, z - s * a + c * l], back = -(d.long + (isCar(kind) ? d.wide * 0.9 : 0.25));
    // --- strips: light behind at speed, and marks on the road in a drift
    const ends = isCar(kind) ? [-d.wide * 0.72, d.wide * 0.72] : [0], spots = [...ends.map((a) => ({ at: at(a, back), y: y + d.float + (isCar(kind) ? 0.55 : 0.42), mark: false })), ...(isCar(kind) ? ends : [0]).flatMap((a) => [{ at: at(a, -d.long * 0.8), y: y + 0.03, mark: true }])];
    if (!t.light.length) t.light = spots.map((p) => ({ x: p.at[0], y: p.y, z: p.at[1] }));
    spots.forEach((p, i) => {
      const from = t.light[i], far = Math.hypot(p.at[0] - from.x, p.at[1] - from.z); if (far < PIECE) return;
      const glow = p.mark ? 0 : Math.min(1, Math.max(0, (fast - d.top * 0.45) / (d.top * 0.5))) * (0.55 + 1.5 * b.burn);
      if (far < 6 && (p.mark ? slides : glow > 0.02)) this.strips.put(from.x, from.y, from.z, now, p.at[0], p.y, p.at[1], p.mark ? -3.2 : 0.5 + 0.35 * b.burn, hue[0] * (p.mark ? 0.4 : glow), hue[1] * (p.mark ? 0.4 : glow), hue[2] * (p.mark ? 0.4 : glow), p.mark ? (floats ? 0.13 : 0.06) : isCar(kind) ? 0.05 : 0.035);
      from.x = p.at[0]; from.y = p.y; from.z = p.at[1];
    });
    // --- bits, so many a second
    const each = (rate: number, make: () => void) => { let n = rate * this.power * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); for (; n > 0; n--) make(); };
    const vx = s * b.speed - c * b.side, vz = c * b.speed + s * b.side, [bx, bz] = at(0, back);
    if (grounded && fast > 5) each(Math.min(46, fast * 1.7) * (floats ? 0.8 : 0.6), () => { const [px, pz] = at(w() * d.wide * 1.8, -d.long * 0.7); this.bit(BIT.spray, px, y + 0.12, pz, vx * 0.42 + w() * 2, 0.7 + Math.random() * (0.6 + fast * 0.05), vz * 0.42 + w() * 2, 0.45 + Math.random() * 0.5, [hue[0] * 0.2, hue[1] * 0.2, hue[2] * 0.2], (floats ? 0.34 : 0.2) + fast * 0.008, y); });
    if (slides) each(26 + Math.abs(b.side) * 9, () => { const [px, pz] = at(-Math.sign(b.side) * -d.wide * 0.9, -d.long * (0.3 + Math.random() * 0.7)); this.bit(BIT.spark, px, y + 0.08, pz, vx * 0.5 + w() * 3, 0.6 + Math.random() * 2.4, vz * 0.5 + w() * 3, 0.25 + Math.random() * 0.45, hue, 0.01, y); });
    if (b.burn > 0.2) {
      each(110 * b.burn, () => { const a = ends[Math.floor(Math.random() * ends.length)], [px, pz] = at(a, back); this.bit(BIT.flame, px + w() * 0.08, y + d.float + 0.42 + w() * 0.1, pz + w() * 0.08, vx * 0.55 + w(), w() * 0.6, vz * 0.55 + w(), 0.16 + Math.random() * 0.2, hue, (isCar(kind) ? 0.22 : 0.13), y); });
      // the public purse
      each(kind === 'car-stage' || kind === 'car-limo' ? 9 : 3, () => this.paper(bx + w() * 0.5, y + 0.7 + d.high * 0.2, bz + w() * 0.5, vx * 0.3 + w() * 3, 1.5 + Math.random() * 2, vz * 0.3 + w() * 3, y));
    }
  }
  update({ dt, x, z }: Frame) {
    this.clock.value += dt; this.x = x; this.z = z;
    for (const [id, t] of this.trails) if (this.clock.value - t.seen > 1) this.trails.delete(id);
    // the numbers of the graphics chip get coarse after hours
    if (this.clock.value > 3000) { this.clock.value = 0; this.bits.data.fill(-99); this.strips.data.fill(-99); this.trails.clear(); }
    this.bits.send(); this.strips.send();
  }
  hidden() { return [this.bits.mesh, this.strips.mesh]; }
  dispose() { this.root.removeFromParent(); this.d.dispose(); }
}
