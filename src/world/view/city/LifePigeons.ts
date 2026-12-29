import { BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { type Copies, copies, EACH, egg, fog, part, type Rgb, SOLID_FRAGMENT, SOLID_PLACE, SOLID_VERTEX, whole } from './LifeShape';
import { type Shared, uStill } from './shared';

/** The player who is nearest to a place: `mine`, or one of the others. */
export const closest = (x: number, z: number, px: number, pz: number, others: readonly { x: number; z: number }[]): { x: number; z: number } => { let best = { x: px, z: pz }, least = Math.hypot(px - x, pz - z); for (const o of others) { const d = Math.hypot(o.x - x, o.z - z); if (d < least) { least = d; best = o; } } return best; };
/** Metres from another player within which what is lost to its own one stays, and metres from that one at which it goes all the same. */
export const STAYS = 45, ENOUGH = 115;
/** Whether something has been left behind by everybody. */
export const forgotten = (x: number, z: number, px: number, pz: number, lost: number, others: readonly { x: number; z: number }[]): boolean => { const d = Math.hypot(x - px, z - pz); return d > lost && (d > ENOUGH || !others.some((o) => Math.hypot(o.x - x, o.z - z) < STAYS)); };
/** What a small creature has to know of the city. */
export interface Terrain { height(x: number, z: number): number | null; /** paved, with room for a circle of `r` metres, and neither in a road nor where one should be quiet */ free(x: number, z: number, r: number): boolean }

const LIMB = { body: 0, head: 1, wing: 2, shut: 3, leg: 4, tail: 5 } as const;
/** One wing: an arm and a hand with feathers. The shader folds it at the shoulder and at the wrist. */
function wing(side: number, color: Rgb, tip: Rgb): BufferGeometry[] {
  const flat = (points: readonly (readonly [number, number])[], c: Rgb) => {
    const g = new BufferGeometry(), n = points.length;
    for (const [name, v, size] of [['position', points.flatMap(([x, z]) => [x * side, 0.03, z]), 3], ['normal', points.flatMap(() => [0, 1, 0]), 3], ['uv', points.flatMap(() => [0, 0]), 2]] as const) g.setAttribute(name, new Float32BufferAttribute(v, size));
    g.setIndex(Array.from({ length: n - 2 }, (_, i) => (side > 0 ? [0, i + 2, i + 1] : [0, i + 1, i + 2])).flat());
    return part(g, c, 0, LIMB.wing);
  };
  return [flat([[0.03, 0.06], [0.17, 0.085], [0.17, -0.07], [0.1, -0.085], [0.03, -0.075]], color), flat([[0.17, 0.085], [0.27, 0.05], [0.345, -0.03], [0.3, -0.05], [0.235, -0.062], [0.17, -0.07]], tip)];
}
/** Feet at 0, looks to +z, as long as a hand and a half. */
function pigeon(fine: boolean): BufferGeometry {
  const BLUE: Rgb = [0.1, 0.12, 0.155], PALE: Rgb = [0.3, 0.33, 0.38], INK: Rgb = [0.03, 0.033, 0.045], NECK: Rgb = [0.03, 0.17, 0.12], PINK: Rgb = [0.45, 0.09, 0.07], n = fine ? 8 : 6, m = fine ? 5 : 4;
  return whole([
    part(egg(0.062, 0.062, 0.115, 0, 0.115, 0, n, m).rotateX(-0.22), BLUE), part(egg(0.04, 0.062, 0.042, 0, 0.175, 0.082, n, m), NECK, 1, LIMB.head), part(egg(0.03, 0.03, 0.036, 0, 0.232, 0.1, n, m), INK, 0, LIMB.head),
    part(new ConeGeometry(0.009, 0.034, 5).rotateX(Math.PI / 2 + 0.2).translate(0, 0.226, 0.146), [0.2, 0.17, 0.16], 0, LIMB.head), ...[-1, 1].map((s) => part(egg(0.004, 0.006, 0.006, s * 0.028, 0.238, 0.112, 5, 3), [1, 0.22, 0.03], 2, LIMB.head)),
    ...[-1, 1].flatMap((s) => [part(egg(0.02, 0.047, 0.105, s * 0.052, 0.127, -0.022, n, m).rotateX(-0.12), PALE, 3, LIMB.shut), ...wing(s, PALE, [0.13, 0.15, 0.19]), part(new CylinderGeometry(0.005, 0.005, 0.065, 4).translate(s * 0.025, 0.036, 0.008), PINK, 0, LIMB.leg), part(new ConeGeometry(0.02, 0.05, 4).rotateX(Math.PI / 2).scale(1, 0.25, 1).translate(s * 0.025, 0.005, 0.02), PINK, 0, LIMB.leg)]),
    part(egg(0.036, 0.009, 0.085, 0, 0.09, -0.15, n, 4), [0.06, 0.07, 0.09], 0, LIMB.tail),
  ]);
}

/** Seconds of a flight and of the time a flock stays after it, metres from which it is afraid and beyond which it is forgotten, and where a new one comes down. */
const FLIGHT = [5.2, 7.4], FEAR = 4.2, LOST = 58, NEAR = 9, FAR = 34;
const ss = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
interface Bird { x: number; y: number; z: number; yaw: number; /** walks, pecks, looks around */ does: 'walk' | 'peck' | 'look'; left: number; phase: number; peck: number; walk: number; /** the flight */ wait: number; long: number; fx: number; fy: number; fz: number; tx: number; tz: number; a: number; r: number; top: number; bank: number }
interface Flock { birds: Bird[]; x: number; z: number; /** seconds in the air, below 0 on the ground */ air: number; /** until something that only they have heard */ calm: number; there: boolean }

/** Pigeons in flocks: they peck, walk, and when somebody comes too near all of them burst up, go round once and land somewhere else. Knows nothing of pictures. */
export class Flocks {
  readonly flocks: Flock[];
  /** the other players, and how many flocks of theirs are near already */
  others: readonly { x: number; z: number }[] = []; theirs = 0;
  private readonly rng: Rng;
  constructor(count: number, private readonly most: number, seed = 5) {
    const r = this.rng = new Rng(seed);
    this.flocks = Array.from({ length: count }, () => ({ x: 0, z: 0, air: -1, calm: 0, there: false, birds: Array.from({ length: Math.max(8, most - r.int(5)) }, () => ({ x: 0, y: 0, z: 0, yaw: 0, does: 'look' as const, left: 0, phase: r.next(), peck: 0, walk: 0, wait: 0, long: 1, fx: 0, fy: 0, fz: 0, tx: 0, tz: 0, a: 0, r: 0, top: 0, bank: 0 })) }));
  }
  /** Somewhere on the pavement, not where another flock is and not at the feet of the player. */
  private place(t: Terrain, me: Flock, x: number, z: number, px: number, pz: number, from: number, to: number): { x: number; z: number } | null {
    for (let i = 0; i < 14; i++) {
      const a = this.rng.next() * 6.283, d = from + (to - from) * this.rng.next(), u = x + Math.sin(a) * d, v = z + Math.cos(a) * d;
      if (Math.hypot(u - px, v - pz) > NEAR && t.free(u, v, 1.7) && t.height(u, v) !== null && this.flocks.every((f) => f === me || !f.there || Math.hypot(f.x - u, f.z - v) > 7)) return { x: u, z: v };
    }
    return null;
  }
  private rise(t: Terrain, f: Flock, px: number, pz: number) {
    const to = this.place(t, f, px, pz, px, pz, 13, FAR), r = this.rng; if (!to) return;
    f.air = 0; const turn = r.chance(0.5) ? 1 : -1, a = Math.atan2(f.x - px, f.z - pz);
    for (const b of f.birds) {
      const d = 0.25 + Math.sqrt(r.next()) * 1.5, w = r.next() * 6.283; Object.assign(b, { fx: b.x, fy: b.y, fz: b.z, tx: to.x + Math.sin(w) * d, tz: to.z + Math.cos(w) * d, wait: Math.hypot(b.x - px, b.z - pz) * 0.03 + r.next() * 0.22, long: FLIGHT[0] + (FLIGHT[1] - FLIGHT[0]) * r.next(), a, r: turn * (4.5 + r.next() * 2.6), top: 4.6 + r.next() * 3.4 });
    }
    f.x = to.x; f.z = to.z;
  }
  update(dt: number, t: Terrain, px: number, pz: number) {
    const r = this.rng;
    for (const f of this.flocks) {
      if (f.air < 0 && (!f.there || forgotten(f.x, f.z, px, pz, LOST, this.others))) {
        if (this.theirs >= this.flocks.length) { f.there = false; continue; }
        const at = this.place(t, f, px, pz, px, pz, f.there ? 26 : 10, FAR); f.there = !!at; if (!at) continue;
        f.x = at.x; f.z = at.z; f.calm = 25 + r.next() * 50;
        for (const b of f.birds) { const d = 0.3 + Math.sqrt(r.next()) * 1.6, w = r.next() * 6.283; b.x = at.x + Math.sin(w) * d; b.z = at.z + Math.cos(w) * d; b.y = t.height(b.x, b.z) ?? 0; b.yaw = r.next() * 6.283; b.left = r.next() * 2; }
      }
      if (f.air < 0) {
        f.calm -= dt; let afraid = f.calm < 0; const p = closest(f.x, f.z, px, pz, this.others);
        for (const b of f.birds) { this.potter(b, dt, t, f); if (Math.hypot(b.x - p.x, b.z - p.z) < FEAR) afraid = true; }
        if (afraid) { this.rise(t, f, p.x, p.z); f.calm = 30 + r.next() * 60; }
      } else {
        f.air += dt; let done = true;
        for (const b of f.birds) if (this.fly(b, dt, t, f.air)) done = false;
        if (done) f.air = -1;
      }
    }
  }
  private potter(b: Bird, dt: number, t: Terrain, f: Flock) {
    const r = this.rng; b.left -= dt; b.bank = 0;
    if (b.left < 0) {
      const k = r.next(); b.does = k < 0.5 ? 'peck' : k < 0.84 ? 'walk' : 'look'; b.left = b.does === 'walk' ? 0.7 + r.next() * 1.6 : 0.6 + r.next() * 1.9;
      // back to the others once in a while
      if (b.does === 'walk') b.yaw = Math.hypot(b.x - f.x, b.z - f.z) > 1.9 ? Math.atan2(f.x - b.x, f.z - b.z) + r.next() - 0.5 : b.yaw + (r.next() - 0.5) * 2.4;
    }
    const go = b.does === 'walk' ? 1 : 0; b.walk += (go - b.walk) * Math.min(1, dt * 9); b.peck += ((b.does === 'peck' ? 1 : 0) - b.peck) * Math.min(1, dt * 7);
    if (b.walk > 0.02) { b.x += Math.sin(b.yaw) * 0.36 * b.walk * dt; b.z += Math.cos(b.yaw) * 0.36 * b.walk * dt; b.y = t.height(b.x, b.z) ?? b.y; }
    b.phase += dt * (b.does === 'peck' ? 1.7 : 3.1);
  }
  /** False when it stands again. */
  private fly(b: Bird, dt: number, t: Terrain, air: number): boolean {
    const u = (air - b.wait) / b.long; b.walk = b.peck = 0;
    if (u <= 0) return true;
    const end = t.height(b.tx, b.tz) ?? b.fy;
    if (u >= 1) { if (b.bank || b.y !== end) { b.x = b.tx; b.z = b.tz; b.y = end; b.bank = 0; b.left = this.rng.next(); b.does = 'look'; } return false; }
    // up in a hurry, once around, and down to the new place
    const go = ss(0.12, 0.96, u), round = Math.sin(Math.PI * u), w = b.a + (b.r > 0 ? 1 : -1) * u * 6.9, x = b.fx + (b.tx - b.fx) * go + Math.sin(w) * Math.abs(b.r) * round, z = b.fz + (b.tz - b.fz) * go + Math.cos(w) * Math.abs(b.r) * round;
    const vx = x - b.x, vz = z - b.z, yaw = Math.atan2(vx, vz); if (Math.hypot(vx, vz) > 1e-4) { const d = Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw)); b.yaw += d * Math.min(1, dt * 9); b.bank = Math.max(-0.9, Math.min(0.9, (dt > 0 ? d / dt : 0) * -0.05)) || 0.001; }
    b.x = x; b.z = z; b.y = b.fy + (end - b.fy) * go + b.top * ss(0, 0.34, u) * (1 - ss(0.6, 1, u));
    // beats hard on the way up and before landing, glides in between
    b.peck = 1 - 0.72 * ss(0.3, 0.45, u) * (1 - ss(0.7, 0.86, u)) * (0.5 + 0.5 * Math.sin(b.a * 9 + b.top * 5 + air * 2.6)); b.phase += dt * (6.4 + 3 * b.peck); b.walk = 0.55 * (1 - ss(0.1, 0.4, u)) + 0.6 * ss(0.8, 0.95, u);
    return true;
  }
  /** Writes them down for the graphics chip: x, y, z and turn, then in the air or not, the beat, how far the beat or the pecking goes, and the walk or how steep it flies. */
  write(out: Float32Array): number {
    let n = 0;
    for (const f of this.flocks) if (f.there) for (const b of f.birds) { const o = n++ * EACH, up = f.air > b.wait && b.bank ? 1 : 0; out[o] = b.x; out[o + 1] = b.y; out[o + 2] = b.z; out[o + 3] = b.yaw; out[o + 4] = up ? 2 + b.bank : 0; out[o + 5] = b.phase % 1000; out[o + 6] = b.peck; out[o + 7] = b.walk; }
    return n;
  }
  get size(): number { return this.flocks.length * this.most; }
}

export function makePigeons(d: Disposer, s: Shared, fine: boolean, most: number): Copies {
  const { uTime, uGlow, uHaze } = s.uniforms;
  return copies(d.add(pigeon(fine)), d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`${SOLID_VERTEX}
      mat2 spin( float a ) { float c = cos( a ), s = sin( a ); return mat2( c, s, - s, c ); }
      void main() {
        vec3 p = position, n = normal; float k = aWhat.y, up = step( 0.5, aBy.x ), own = fract( float( gl_InstanceID ) * 0.618 ), beat = aBy.y;
        if ( k == ${LIMB.wing}.0 ) {
          // from the shoulder on, and the hand a little later than the arm
          float side = sign( p.x ), arm = min( abs( p.x ) - 0.03, 0.14 ), hand = max( abs( p.x ) - 0.17, 0.0 ), a = sin( beat * 6.2832 ) * 0.95 * aBy.z + 0.16, b = a + sin( beat * 6.2832 - 1.1 ) * 0.7 * aBy.z - 0.12;
          p = vec3( side * ( 0.03 + arm * cos( a ) + hand * cos( b ) ), 0.145 + arm * sin( a ) + hand * sin( b ), p.z ) * up; n = vec3( - side * sin( hand > 0.0 ? b : a ), cos( hand > 0.0 ? b : a ), 0.0 );
        }
        if ( k == ${LIMB.shut}.0 ) p *= 1.0 - up;
        if ( k == ${LIMB.leg}.0 ) { p.z += ( p.x > 0.0 ? 1.0 : -1.0 ) * sin( beat * 6.2832 ) * 0.022 * aBy.w * ( 1.0 - up ) * ( 1.0 - smoothstep( 0.005, 0.065, p.y ) ); if ( up > 0.5 ) { p.y = 0.075; p.z -= 0.06; } }
        if ( k == ${LIMB.tail}.0 ) p.x *= 1.0 + up * 1.1;
        if ( k == ${LIMB.head}.0 && up < 0.5 ) {
          // the head stays where it is in the street while the body walks on, then it jerks after it
          float b = fract( beat * 2.0 ); p.z += aBy.w * 0.026 * ( b < 0.7 ? 1.0 - b / 0.35 : ( b - 0.7 ) / 0.15 - 1.0 );
          // down to the crumbs and up again, and a look to either side
          float down = aBy.z * smoothstep( -0.2, 0.75, sin( beat * 6.2832 ) ) * 2.0, look = ( 1.0 - aBy.z ) * ( 1.0 - aBy.w ) * 1.1 * ( floor( fract( uTime * 0.31 + own * 5.0 ) * 3.0 ) - 1.0 );
          p.yz = spin( down ) * ( p.yz - vec2( 0.135, 0.06 ) ) + vec2( 0.135, 0.06 ); n.yz = spin( down ) * n.yz; vec2 q = spin( look ) * ( p.xz - vec2( 0.0, 0.085 ) ); p.xz = q + vec2( 0.0, 0.085 ); n.xz = spin( look ) * n.xz;
        }
        if ( up > 0.5 ) { float roll = aBy.x - 2.0, nose = aBy.w; p.y -= 0.12; p.xy = spin( roll ) * p.xy; n.xy = spin( roll ) * n.xy; p.yz = spin( - nose ) * p.yz; n.yz = spin( - nose ) * n.yz; p.y += 0.12; }
        p *= 1.12 + 0.16 * own;
        ${SOLID_PLACE}
        vOwn.w = own;
      }`,
    fragmentShader: /* glsl */`${SOLID_FRAGMENT}
      void main() {
        vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), v = normalize( cameraPosition - vSpot ), c = vC; float k = floor( vWhat.x + 0.5 ), own = vOwn.w;
        // one in six is white, one is brown, all others are the colour of the pavement
        if ( k < 2.0 && own > 0.83 ) c = mix( c, vec3( 0.5, 0.5, 0.52 ), 0.8 ); else if ( own > 0.7 ) c *= vec3( 1.5, 0.85, 0.6 );
        // the neck is green from one side and purple from the other
        if ( k == 1.0 ) c = mix( vec3( 0.02, 0.24, 0.14 ), vec3( 0.16, 0.05, 0.19 ), smoothstep( 0.2, 0.8, dot( n, v ) ) );
        // two dark bars across the closed wing
        if ( k == 3.0 ) c *= 1.0 - 0.82 * step( 0.5, fract( vP.z * 22.0 + vP.y * 5.0 ) ) * step( vP.z, -0.03 );
        vec3 light = lit( c * 1.5, n, 0.35 ) + glowAt( vAt.xz ) * 0.1 * pow( clamp( 1.0 - dot( n, v ), 0.0, 1.0 ), 2.0 );
        if ( k == 2.0 ) light = vec3( 1.2, 0.35, 0.05 );
        gl_FragColor = vec4( light, 1.0 );
        #include <fog_fragment>
      }`,
  })), most);
}
