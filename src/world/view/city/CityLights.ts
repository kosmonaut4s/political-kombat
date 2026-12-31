import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Points, ShaderMaterial } from 'three';
import { Disposer } from '@/game/arenas/kit';
import { AREA } from '../../city/format';
import type { CityData, Plan } from '../../city/source';
import { closed } from './CarsRoads';
import { LIFE_GLSL, luckAt, uLife } from './LifeField';
import { fog } from './PropsTrees';
import type { Frame, Layer, Shared } from './shared';

/** Metres between two lamps on one side of a street, from the middle of it to them, and how high they hang. */
const LAMP = 30, SIDE = 6.5, HIGH = 6;
/** Metres of road for each car that may be there, and seconds in which one gets that far. */
export const GAP = 44; const PACE = 3.6;
/** Metres of a street from which on it counts as one of the big ones. */
const BIG = 1100;
/** Metres above the ground from which on the lights are seen, and where all of them are there. */
const FROM = 32, FULL = 95;
/** 1 for whoever is so many metres above the ground that they look over the roofs, 0 in the streets. */
export const aloft = (up: number): number => Math.min(1, Math.max(0, (up - FROM) / (FULL - FROM)));
/** Metres for each cell of the ground. */
const CELL = 125;

/** How high the ground lies anywhere in the city, from the feet of its houses. */
export function groundOf({ a: { pos, foot } }: Awaited<ReturnType<CityData['far']>>): (x: number, z: number) => number {
  const w = Math.ceil((AREA.x1 - AREA.x0) / CELL), h = Math.ceil((AREA.z1 - AREA.z0) / CELL), sum = new Float32Array(w * h), n = new Float32Array(w * h), cell = (v: number, low: number, most: number) => Math.min(most - 1, Math.max(0, Math.floor((v - low) / CELL)));
  for (let v = 0; v < foot.length; v++) { const k = cell(pos[v * 3 + 2] / 10, AREA.z0, h) * w + cell(pos[v * 3] / 10, AREA.x0, w); sum[k] += foot[v] / 10; n[k]++; }
  // where no house stands it is as high as beside it
  for (let left = true, turn = 0; left && turn < w + h; turn++) {
    left = false; const now = n.slice();
    for (let k = 0; k < now.length; k++) { if (now[k]) continue; const x = k % w; for (const o of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (now[o]) { sum[k] += sum[o] / now[o]; n[k]++; } left ||= !n[k]; }
  }
  const at = (i: number, j: number) => { const k = Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i)); return sum[k] / (n[k] || 1); };
  return (x, z) => { const u = (x - AREA.x0) / CELL - 0.5, v = (z - AREA.z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j; return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t; };
}

/**
 * The lights of all streets. `lamps`: x, y, z and the colour. `bands`: the light on the road, for each straight piece both ends, half its width, the colour and how far along the line it begins. `from` and `to`: where a car is at the beginning and at the end of its turn, `slot`: its number in the row, how busy the
 * street is, and a number of the row. At the end of its turn each car stands where the next one began, and takes its number over: so the row goes on for ever and nothing jumps.
 */
export function lightsOf(plan: Pick<Plan, 'streets' | 'rules'>, ground: (x: number, z: number) => number) {
  const lamps: number[] = [], bands: number[] = [], from: number[] = [], to: number[] = [], slot: number[] = []; let line = 0;
  for (const lines of Object.values(plan.streets)) {
    const long = (l: number[]) => { let n = 0; for (let i = 2; i < l.length; i += 2) n += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); return n; }, big = lines.reduce((n, l) => n + long(l), 0) > BIG, luck = luckAt(lines[0][0], lines[0][1]);
    // the big ones are gold, and among the small ones some have the colours of the neon
    const hue = big ? 0 : luck < 0.2 ? 1 : luck < 0.4 ? 2 : 3;
    for (const l of lines) {
      const rule = plan.rules[line++], length = long(l), walk = rule === 'F';
      /** the place so many metres along the line, and so many to its right */
      const at = (s: number, off: number): [number, number] => {
        let i = 2; for (; i < l.length - 2; i += 2) { const n = Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]); if (s <= n) break; s -= n; }
        const dx = l[i] - l[i - 2], dz = l[i + 1] - l[i - 1], n = Math.hypot(dx, dz) || 1; return [l[i - 2] + (dx * s - dz * off) / n, l[i - 1] + (dz * s + dx * off) / n];
      };
      for (let s = LAMP / 2; s < length; s += LAMP) for (const off of walk ? [0] : [-SIDE, SIDE]) { const [x, z] = at(s, off); lamps.push(x, ground(x, z) + HIGH, z, walk ? 4 : hue); }
      if (walk) continue;
      for (let i = 2, s = 0; i < l.length; i += 2) { const [a, b, c, d] = [l[i - 2], l[i - 1], l[i], l[i + 1]]; bands.push(a, ground(a, b) + 0.6, b, c, ground(c, d) + 0.6, d, big ? 13 : 8, hue, s); s += Math.hypot(c - a, d - b); }
      for (const way of rule === 'B' ? [1, -1] : rule === 'R' ? [1] : [-1]) for (let k = 0; (k + 1) * GAP <= length; k++) {
        const a = way > 0 ? k * GAP : length - k * GAP, [x, z] = at(a, 2.4 * way), [u, v] = at(a + GAP * way, 2.4 * way); if (closed(x, z) || closed(u, v)) continue;
        from.push(x, ground(x, z) + 1.2, z); to.push(u, ground(u, v) + 1.2, v); slot.push(k, big ? 0.62 : 0.2, line + (way > 0 ? 0 : 0.5));
      }
    }
  }
  return { lamps: new Float32Array(lamps), bands: new Float32Array(bands), from: new Float32Array(from), to: new Float32Array(to), slot: new Float32Array(slot) };
}

/**
 * Berlin from above: every street of the whole city as a string of lights, and the traffic that runs along it. Around the player there are real lamps and real cars, so these here
 * begin where those end; and only for whoever is high enough to look over the roofs. They are as awake as the place where they stand.
 */
export class CityLights implements Layer {
  private readonly d = new Disposer(); private asked = false; private gone = false; private lights: (Points | Mesh)[] = [];
  private readonly up = { value: 0 }; private readonly near = { value: 380 };
  constructor(private readonly s: Shared, private readonly city: CityData, private readonly sight: Readonly<Record<string, number>>) { this.quality(s); }
  quality({ q }: Shared) { this.near.value = this.sight[q.id]; }
  update({ lens, floor }: Frame) {
    const k = aloft(lens.position.y - floor); this.up.value = k; for (const p of this.lights) p.visible = k > 0;
    if (k && !this.asked) { this.asked = true; Promise.all([this.city.plan(), this.city.far()]).then(([plan, far]) => { if (!this.gone) this.build(lightsOf(plan, groundOf(far))); }, (e: unknown) => console.warn('Von oben fehlen die Lichter der Straßen', e)); }
  }
  hidden() { return this.lights; }
  private build({ lamps, bands, from, to, slot }: ReturnType<typeof lightsOf>) {
    const { d, s: { uniforms: { uTime }, world } } = this, common = { fog: true, transparent: true, depthWrite: false, blending: AdditiveBlending }, uniforms = () => ({ ...fog(), uTime, uLife, uUp: this.up, uNear: this.near });
    const hues = /* glsl */`const vec3 HUE[ 5 ] = vec3[]( vec3( 1.5, 0.78, 0.26 ), vec3( 0.14, 1.0, 1.35 ), vec3( 1.4, 0.16, 0.95 ), vec3( 1.15, 0.72, 0.42 ), vec3( 0.3, 0.75, 0.6 ) );
      uniform float uTime, uUp, uNear, fogDensity; varying vec3 vC; ${LIFE_GLSL}
      /** what is left of a light in the haze, and where the real ones end */
      float seen( vec3 at, float far ) { float air = far * fogDensity; return uUp * smoothstep( uNear * 0.75, uNear * 1.1, distance( at.xz, cameraPosition.xz ) ) * exp( - air * air * 0.55 ); }`, head = /* glsl */`${hues}
      /** as large as it is from there but never too small to be drawn */
      void put( vec4 p, vec3 at, float metres, float least ) {
        float want = metres * 1100.0 / max( 1.0, - p.z ), size = clamp( want, least, 26.0 ); gl_Position = projectionMatrix * p; gl_PointSize = size; vC *= seen( at, length( p.xyz ) ) * min( 1.0, want / size + 0.35 );
      }`, fragmentShader = 'varying vec3 vC; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vC * ( exp( - r * r * 7.0 ) + 0.8 * ( 1.0 - smoothstep( 0.15, 0.4, r ) ) ) * ( 1.0 - smoothstep( 0.75, 1.0, r ) ), 1.0 ); }';
    const shine = d.add(new BufferGeometry()).setAttribute('position', new BufferAttribute(lamps.filter((_, i) => i % 4 < 3), 3)).setAttribute('aHue', new BufferAttribute(lamps.filter((_, i) => i % 4 === 3), 1));
    const flow = d.add(new BufferGeometry()).setAttribute('position', new BufferAttribute(from, 3)).setAttribute('aTo', new BufferAttribute(to, 3)).setAttribute('aSlot', new BufferAttribute(slot, 3));
    const quad = d.add(new InstancedBufferGeometry()), part = (from: number, size: number) => new InstancedBufferAttribute(bands.filter((_, i) => i % 9 >= from && i % 9 < from + size), size);
    quad.setIndex([0, 1, 2, 2, 1, 3]).setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3)).setAttribute('aFrom', part(0, 3)).setAttribute('aTo', part(3, 3)).setAttribute('aLook', part(6, 3)); quad.instanceCount = bands.length / 9;
    this.lights = [
      new Mesh(quad, d.add(new ShaderMaterial({ ...common, side: DoubleSide, uniforms: uniforms(), vertexShader: /* glsl */`attribute vec3 aFrom, aTo, aLook; varying vec2 vAt; ${hues}
        void main() {
          vec3 at = mix( aFrom, aTo, position.x ), way = aTo - aFrom; float far = distance( cameraPosition.xz, at.xz ), wide = max( aLook.x, far * 0.0024 );
          at.xz += normalize( vec2( - way.z, way.x ) + 1e-5 ) * position.y * wide; vAt = vec2( aLook.z + position.x * length( way.xz ), position.y );
          vC = HUE[ int( aLook.y + 0.5 ) ] * woken( lifeAt( at.xz ).r, 0.3 ) * ( aLook.x / wide ) * ( aLook.y < 0.5 ? 0.5 : 0.3 ); vec4 p = modelViewMatrix * vec4( at, 1.0 ); vC *= seen( at, length( p.xyz ) ); gl_Position = projectionMatrix * p;
        }`, fragmentShader: `varying vec3 vC; varying vec2 vAt; void main() { gl_FragColor = vec4( vC * ( exp( - vAt.y * vAt.y * 3.2 ) - 0.04 ) * ( 0.75 - 0.35 * cos( vAt.x * ${((2 * Math.PI) / LAMP).toFixed(4)} ) ), 1.0 ); }` }))),
      new Points(shine, d.add(new ShaderMaterial({ ...common, uniforms: uniforms(), fragmentShader, vertexShader: /* glsl */`attribute float aHue; ${head}
        void main() {
          // where the power is gone one lamp in twelve still runs on the emergency supply
          float luck = luckAt( position.xz ), on = max( woken( lifeAt( position.xz ).r, luck ), 0.45 * step( 0.917, luck ) );
          vC = HUE[ int( aHue + 0.5 ) ] * on * ( 0.75 + 0.5 * luck ); put( modelViewMatrix * vec4( position, 1.0 ), position, aHue < 0.5 ? 4.4 : 3.2, aHue < 0.5 ? 3.0 : 2.4 );
        }` }))),
      new Points(flow, d.add(new ShaderMaterial({ ...common, uniforms: uniforms(), fragmentShader, vertexShader: /* glsl */`attribute vec3 aTo, aSlot; ${head}
        void main() {
          float turn = uTime / ${PACE.toFixed(1)}, id = mod( aSlot.x - floor( turn ), 97.0 ), luck = fract( sin( id * 12.9898 + aSlot.z * 78.233 ) * 43758.5453 ), busy = aSlot.y * ( 0.12 + 0.88 * lifeAt( position.xz ).r );
          vec3 at = mix( position, aTo, fract( turn ) ); vec4 p = modelViewMatrix * vec4( at, 1.0 ); vec3 way = normalize( aTo - position ), seen = normalize( cameraPosition - ( modelMatrix * vec4( at, 1.0 ) ).xyz );
          vC = mix( vec3( 1.5, 0.05, 0.09 ), vec3( 1.25, 1.3, 1.5 ), smoothstep( -0.15, 0.15, dot( way, seen ) ) ) * step( luck, busy ); put( p, at, 3.4, 2.6 );
        }` }))),
    ];
    for (const p of this.lights) { p.frustumCulled = false; p.visible = this.up.value > 0; p.userData.layer = true; world.add(p); }
  }
  dispose() { this.gone = true; for (const p of this.lights) p.removeFromParent(); this.d.dispose(); }
}
