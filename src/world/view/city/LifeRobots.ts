import { type BufferGeometry, ConeGeometry, CylinderGeometry, DoubleSide, PlaneGeometry, ShaderMaterial, SphereGeometry, type Texture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { findWay, type Roll } from '../../guide/way';
import { CELLS } from './LifeArt';
import { closest, forgotten, type Terrain } from './LifePigeons';
import type { Ghost } from '../../online/creatures';
import { box, type Copies, copies, EACH, fog, part, type Rgb, SOLID_FRAGMENT, SOLID_PLACE, SOLID_VERTEX, whole } from './LifeShape';
import { type Shared, uStill } from './shared';

const G = { none: 0, face: 1, text: 2, strip: 3, lamp: 4, flag: 5, beacon: 6 } as const, WHEEL = 1;
/** As high as a knee, with six wheels, a flag so that nobody falls over it, and a face. */
function robot(fine: boolean): BufferGeometry {
  const SHELL: Rgb = [0.5, 0.52, 0.55], DARK: Rgb = [0.014, 0.015, 0.02], GREY: Rgb = [0.12, 0.125, 0.14], RED: Rgb = [0.75, 0.13, 0.01], n = fine ? 10 : 7, side = (s: number) => new PlaneGeometry(0.4, 0.125).rotateY((s * Math.PI) / 2).translate(s * 0.232, 0.345, -0.02);
  return whole([
    part(new RoundedBoxGeometry(0.46, 0.27, 0.64, fine ? 2 : 1, 0.075).translate(0, 0.33, 0), SHELL), part(new RoundedBoxGeometry(0.43, 0.09, 0.58, fine ? 2 : 1, 0.04).translate(0, 0.475, -0.01), GREY), part(box(0.4, 0.09, 0.5, 0, 0.18, 0), DARK), part(box(0.47, 0.016, 0.56, 0, 0.222, 0), DARK, G.strip),
    part(new RoundedBoxGeometry(0.36, 0.17, 0.05, 1, 0.02).translate(0, 0.375, 0.31), DARK), part(new PlaneGeometry(0.33, 0.14).translate(0, 0.375, 0.337), DARK, G.face), ...[-0.15, 0.15].map((x) => part(new CylinderGeometry(0.022, 0.022, 0.03, 8).rotateX(Math.PI / 2).translate(x, 0.255, 0.318), DARK, G.lamp)),
    part(side(1), SHELL, G.text), part(side(-1), SHELL, G.text), part(new CylinderGeometry(0.006, 0.008, 0.72, 4).translate(-0.17, 0.82, -0.25), GREY), part(new ConeGeometry(0.075, 0.24, 3, 1).rotateZ(-Math.PI / 2).scale(1, 1, 0.05).translate(-0.04, 1.09, -0.25), RED, G.flag), part(new SphereGeometry(0.018, 7, 5).translate(-0.17, 1.19, -0.25), DARK, G.beacon),
    ...[-0.21, 0, 0.21].flatMap((z) => [-1, 1].flatMap((s) => [part(new CylinderGeometry(0.088, 0.088, 0.065, n).rotateZ(Math.PI / 2).translate(s * 0.215, 0.088, z), DARK, 0, WHEEL), part(new CylinderGeometry(0.045, 0.045, 0.072, 6).rotateZ(Math.PI / 2).translate(s * 0.215, 0.088, z), GREY, 0, WHEEL)])),
  ]);
}

/** Metres a second, metres from which it wants to see who that is, seconds it looks and seconds it has had enough of it, and where it is forgotten. */
const PACE = 0.95, GREET = 2.7, STARE = 2.9, BORED = 14, LOST = 66;
/** Metres around a fight on the pavement that they leave free: one that rolls between the camera and the two hides them with its flag. */
export const CLEAR = 16;
export interface Robot { x: number; y: number; z: number; yaw: number; to: number; /** metres until it looks for a new way */ way: number; speed: number; tilt: number; mood: number; stare: number; bored: number; gone: number; there: boolean; /** tells it apart from all others in the city, and how often it has changed hands between the players */ id: number; turn: number }
/** What becomes of somebody who is shown the way: they set out, they are there, the robot has lost them, or there is no way. */
export type Led = 'go' | 'there' | 'lost' | 'none';
export interface Lead { readonly who: Robot; readonly x: number; readonly z: number; tell(what: Led): void; path: number[] | null; at: number; job: ReturnType<typeof findWay> | null; /** it has set out */ gone: boolean; /** seconds until it looks for a way again, and how often there was none */ rest: number; fails: number }
/** Showing the way: metres a second while somebody follows closely, metres from which on it goes slowly and waits, where it gives up, and how near the end is. How many pieces of the search fit into one picture. */
const HURRY = 4.4, SLOW = 8, WAITS = 13, GIVES_UP = 160, ARRIVED = 3.6, PIECES = 6, TRIES = 12;
const nearest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** They roll along the pavement, stop before the player, look up, wait, and drive around. Knows nothing of pictures. */
export class Robots {
  readonly all: Robot[];
  /** those of the other players, which move as these say; the players themselves */
  readonly far = new Map<number, Robot & { from: number }>(); others: readonly { x: number; z: number }[] = [];
  private count: number;
  /** all that can be seen */
  get seen(): Robot[] { return [...this.all, ...this.far.values()]; }
  private readonly rng: Rng;
  constructor(count: number, seed = 11) { this.count = count; const r = this.rng = new Rng(seed); this.all = Array.from({ length: count }, () => this.make(r)); }
  private make(r: Rng): Robot { return { x: 0, y: 0, z: 0, yaw: r.next() * 6.283, to: 0, way: 0, speed: 0, tilt: 0, mood: 0, stare: 0, bored: 0, gone: 0, there: false, id: Math.floor(Math.random() * 65536), turn: 0 }; }
  /** Another level of the picture has more or fewer of them. Whoever shows the way stays. */
  resize(count: number) {
    this.count = count;
    const { all } = this, keep = this.lead?.who ?? this.cab, i = keep ? all.indexOf(keep) : -1; if (i > 0) { all.splice(i, 1); all.unshift(keep!); }
    while (all.length < count) all.push(this.make(this.rng)); all.length = count;
  }

  lead: Lead | null = null;
  /** the one that is a taxi just now, and moves as that one says */
  cab: Robot | null = null;
  nearest(x: number, z: number, r: number): Robot | null { let best: Robot | null = null, least = r; for (const b of [...this.all, ...[...this.far.values()].filter((f) => f.stare !== Infinity)]) { const d = Math.hypot(b.x - x, b.z - z); if (b.there && b !== this.cab && d < least) { best = b; least = d; } } return best; }
  /** It stands still and listens until `bye`. */
  talk(b: Robot) { b.stare = Infinity; if (this.far.delete(b.id)) { b.turn = (b.turn + 1) & 127; this.all.push(b); } }
  /** Whether it has no time for anybody else. */
  busy(b: Robot): boolean { return b === this.cab || b === this.lead?.who || b.stare === Infinity; }
  /** What is known of those of the other players. One of the own ones that somebody else has spoken to is theirs from now on. */
  hear(ghosts: Iterable<Ghost>) {
    const here = new Set<number>();
    for (const g of ghosts) {
      const i = this.all.findIndex((b) => b.id === g.id);
      if (i >= 0) { const b = this.all[i], newer = ((g.turn - b.turn) << 25) >> 25; if (newer <= 0 || this.busy(b)) continue; this.all.splice(i, 1); this.far.set(b.id, { ...b, from: g.from }); }
      let b = this.far.get(g.id); if (!b) this.far.set(g.id, (b = { ...this.make(this.rng), id: g.id, from: g.from }));
      here.add(g.id); Object.assign(b, { x: g.x, y: g.y, z: g.z, yaw: g.yaw, mood: g.a, tilt: g.b, gone: g.gone, turn: g.turn, from: g.from, stare: g.busy ? Infinity : 0, there: true });
    }
    for (const id of this.far.keys()) if (!here.has(id)) this.far.delete(id);
  }
  bye(b: Robot) { if (b.stare === Infinity) b.stare = 0.01; }
  guide(who: Robot, x: number, z: number, tell: Lead['tell']) { this.lead = { who, x, z, tell, path: null, at: 0, job: null, gone: false, rest: 0, fails: 0 }; }
  dismiss() { const { lead } = this; this.lead = null; if (lead) Object.assign(lead.who, { stare: STARE, way: 0 }); }
  private show(dt: number, t: Terrain & { roll?: Roll }, l: Lead, px: number, pz: number, fight?: { x: number; z: number } | null) {
    const b = l.who, roll = (x: number, z: number) => t.roll?.(x, z) ?? null, end = (what: Led) => { this.dismiss(); l.tell(what); }, dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz);
    // it would stand in the picture of a fight
    b.there = !fight || Math.hypot(b.x - fight.x, b.z - fight.z) > CLEAR; if (!b.there) return;
    if (d > GIVES_UP) { end('lost'); return; }
    if (Math.hypot(l.x - b.x, l.z - b.z) < ARRIVED) { if (!l.gone) l.tell('go'); end('there'); return; }
    l.rest -= dt;
    if (!l.path && l.rest <= 0) {
      l.job ??= findWay(roll, b.x, b.z, l.x, l.z);
      for (let n = 0; n < PIECES && l.job; n++) {
        const r = l.job.next(); if (!r.done) continue;
        l.job = null;
        if (r.value && r.value.length > 2) { l.path = r.value; l.at = 0; l.fails = 0; if (!l.gone) { l.gone = true; l.tell('go'); } }
        // on the way the next piece of the city may not be loaded yet
        else if (!l.gone || ++l.fails > TRIES) { end('none'); return; } else l.rest = 1;
      }
    }
    const { path } = l; let pace = 0;
    if (path) {
      if (Math.hypot(path[l.at * 2] - b.x, path[l.at * 2 + 1] - b.z) < 0.7) {
        // straight on to the furthest place that can be reached without a corner
        const last = path.length / 2 - 1; let to = l.at + 1;
        for (let k = Math.min(last, l.at + 7); k > to; k--) { const u = path[k * 2] - b.x, v = path[k * 2 + 1] - b.z, m = Math.ceil(Math.hypot(u, v)); let free = true; for (let i = 1; i <= m && free; i++) free = roll(b.x + (u * i) / m, b.z + (v * i) / m) !== null; if (free) { to = k; break; } }
        if (to > last) l.path = null; else l.at = to;
      }
      if (l.path) { b.to = Math.atan2(path[l.at * 2] - b.x, path[l.at * 2 + 1] - b.z); pace = d < SLOW ? HURRY : d < WAITS ? PACE : 0; }
    }
    const looks = pace === 0; if (looks) b.to = Math.atan2(dx, dz);
    const turn = nearest(b.to - b.yaw); b.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * 4.5); if (Math.abs(turn) > 0.5) pace = 0;
    b.speed += (pace - b.speed) * Math.min(1, dt * 5); const step = looks || Math.abs(turn) > 0.5 ? 0 : b.speed * dt; b.gone += step;
    b.x += Math.sin(b.yaw) * step; b.z += Math.cos(b.yaw) * step; b.y = t.height(b.x, b.z) ?? b.y;
    b.tilt += ((looks && Math.abs(turn) < 0.6 ? 0.34 : 0) - b.tilt) * Math.min(1, dt * 5); b.mood += (1 - b.mood) * Math.min(1, dt * 7);
  }

  /** How far it could go in a direction, up to six metres. */
  private room(t: Terrain, x: number, z: number, a: number): number { let d = 0; while (d < 6 && t.free(x + Math.sin(a) * (d + 0.75), z + Math.cos(a) * (d + 0.75), 0.55)) d += 0.75; return d; }
  update(dt: number, t: Terrain & { roll?: Roll }, px: number, pz: number, fight?: { x: number; z: number } | null) {
    const r = this.rng, off = (x: number, z: number) => !fight || Math.hypot(x - fight.x, z - fight.z) > CLEAR;
    const me = { px, pz }; let theirs = 0; for (const f of this.far.values()) if (Math.hypot(f.x - px, f.z - pz) < LOST) theirs++;
    for (const b of [...this.all]) {
      if (this.cab === b) continue;
      ({ px, pz } = me);
      if (this.lead?.who === b) { this.show(dt, t, this.lead, px, pz, fight); continue; }
      if (!b.there || forgotten(b.x, b.z, px, pz, LOST, this.others) || !off(b.x, b.z)) {
        if (this.all.length > this.count) { this.all.splice(this.all.indexOf(b), 1); continue; }
        if (theirs >= this.count) { b.there = false; continue; }
        const a = r.next() * 6.283, far = (b.there ? 28 : 9) + r.next() * 24, x = px + Math.sin(a) * far, z = pz + Math.cos(a) * far, y = t.free(x, z, 0.9) && off(x, z) ? t.height(x, z) : null;
        b.there = y !== null; if (y !== null) Object.assign(b, { x, y, z, way: 0, stare: 0, bored: 0, speed: 0, yaw: r.next() * 6.283 });
        continue;
      }
      if (b.stare !== Infinity) ({ x: px, z: pz } = closest(b.x, b.z, px, pz, this.others));
      const dx = px - b.x, dz = pz - b.z, d = Math.hypot(dx, dz);
      if (b.stare > 0) { b.stare -= dt; b.to = Math.atan2(dx, dz); if (b.stare <= 0) { b.bored = BORED; b.way = 0; } } else if (d < GREET && b.bored <= 0) b.stare = STARE;
      b.bored -= dt; const look = b.stare > 0;
      if (!look && b.way <= 0) {
        // straight on if that is possible, or else the way that turns least; around whoever stands before it
        let best = 0, most = -1; for (let i = 0; i < 9; i++) { const turn = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.62 + (r.next() - 0.5) * 0.3, a = b.yaw + turn, far = this.room(t, b.x, b.z, a), blocked = (d < 4 && Math.cos(a - Math.atan2(dx, dz)) > 0.75 ? 5 : 0) + (off(b.x + Math.sin(a) * 3, b.z + Math.cos(a) * 3) ? 0 : 9), v = far - Math.abs(turn) * 1.1 - blocked; if (v > most) { most = v; best = a; b.way = Math.max(0.4, far * 0.8); } }
        b.to = best;
      }
      const turn = nearest(b.to - b.yaw); b.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * 2.2);
      const go = look || Math.abs(turn) > 0.5 || (d < 0.95 && Math.cos(b.yaw - Math.atan2(dx, dz)) > 0.3) ? 0 : PACE; b.speed += (go - b.speed) * Math.min(1, dt * 5); const step = b.speed * dt; b.way -= Math.max(step, look ? 0 : dt * 0.06); b.gone += step;
      // at the edge of a fight it stops and looks for another way
      const nx = b.x + Math.sin(b.yaw) * step, nz = b.z + Math.cos(b.yaw) * step; if (off(nx, nz)) { b.x = nx; b.z = nz; b.y = t.height(nx, nz) ?? b.y; } else b.way = 0;
      b.tilt += ((look && Math.abs(turn) < 0.6 ? 0.34 : 0) - b.tilt) * Math.min(1, dt * 5); b.mood += ((look ? 1 : 0) - b.mood) * Math.min(1, dt * 7);
    }
  }
  /** x, y, z and turn, then how much it looks at somebody, how far it leans back, a number of its own and the metres it has rolled. */
  write(out: Float32Array): number { let n = 0; this.seen.forEach((b) => { if (b.there && (n + 1) * EACH <= out.length) out.set([b.x, b.y, b.z, b.yaw, b.mood, b.tilt, (b.id % 64) * 0.29, b.gone % 1000], n++ * EACH); }); return n; }
}

export function makeRobots(d: Disposer, s: Shared, art: Texture, fine: boolean, most: number): Copies {
  const { uTime, uGlow, uHaze } = s.uniforms, [u, v, w, h] = CELLS.parcel;
  return copies(d.add(robot(fine)), d.add(new ShaderMaterial({
    uniforms: { uTime, uGlow, uHaze, uStill, tArt: { value: art }, ...fog() }, fog: true, side: DoubleSide,
    vertexShader: /* glsl */`${SOLID_VERTEX}
      void main() {
        vec3 p = position, n = normal;
        if ( aWhat.y < 0.5 ) {
          // it leans back on its last pair of wheels, and trembles a little on the stones
          float a = aBy.y, c = cos( a ), s = sin( a ); p.yz = mat2( c, - s, s, c ) * ( p.yz - vec2( 0.09, -0.21 ) ) + vec2( 0.09, -0.21 ); n.yz = mat2( c, - s, s, c ) * n.yz;
          p.y += sin( aBy.w * 21.0 ) * 0.004; if ( aWhat.x == ${G.flag}.0 || p.y > 0.7 ) p.x += sin( uTime * 5.0 + aBy.z * 20.0 + p.x * 14.0 ) * 0.02 * smoothstep( 0.6, 1.2, p.y );
        }
        ${SOLID_PLACE}
      }`,
    fragmentShader: /* glsl */`uniform sampler2D tArt; ${SOLID_FRAGMENT}
      void main() {
        vec3 n = normalize( vN ) * ( gl_FrontFacing ? 1.0 : -1.0 ), c = lit( vC, n, 0.8 ); float k = floor( vWhat.x + 0.5 ), mood = vOwn.x, own = vOwn.z;
        if ( k == ${G.face}.0 ) {
          // two eyes of light: they blink, and get big and round for whoever they look up to
          vec2 q = ( vUv - vec2( 0.5, 0.48 + 0.12 * mood ) ) * vec2( 2.36, 1.0 ); float shut = smoothstep( 0.9, 0.96, abs( sin( uTime * 0.63 + own * 17.0 ) ) ) * ( 1.0 - 0.7 * mood ), wide = mix( 0.15, 0.24, mood );
          q.x += ( 1.0 - mood ) * 0.1 * sin( uTime * 0.7 + own * 9.0 ); q.x = abs( q.x ) - 0.46; vec2 e = q / vec2( wide, mix( 0.27, 0.3, mood ) * ( 1.0 - 0.9 * shut ) ); float r = dot( e * e, e * e );
          float eye = 1.0 - smoothstep( 0.7, 1.15, r ), glint = mood * ( 1.0 - smoothstep( 0.02, 0.05, dot( q - vec2( 0.05, 0.1 ), q - vec2( 0.05, 0.1 ) ) * 6.0 ) );
          c = vec3( 0.002, 0.01, 0.02 ) + c * 0.3 + mix( vec3( 0.12, 1.5, 2.3 ), vec3( 0.5, 2.3, 2.6 ), mood ) * eye * ( 0.8 + 0.2 * sin( vUv.y * 170.0 ) ) + glint * 2.0;
        }
        else if ( k == ${G.text}.0 ) { vec3 t = texture2D( tArt, vec2( ${u.toFixed(4)}, ${v.toFixed(4)} ) + vUv * vec2( ${w.toFixed(4)}, ${h.toFixed(4)} ) ).rgb; c = lit( t * 0.7, n, 0.6 ) + t * 0.12; }
        else if ( k == ${G.strip}.0 ) c = mix( vec3( 1.9, 0.5, 0.03 ), vec3( 0.1, 1.5, 1.9 ), mood ) * ( 0.75 + 0.25 * sin( uTime * 3.0 + own * 9.0 ) );
        else if ( k == ${G.lamp}.0 ) c = vec3( 2.6, 2.4, 2.0 );
        else if ( k == ${G.flag}.0 ) c += vC * 0.5;
        else if ( k == ${G.beacon}.0 ) c = vec3( 3.0, 0.5, 0.04 ) * ( 0.25 + 0.75 * mix( smoothstep( 0.2, 0.9, sin( uTime * 4.0 + own * 9.0 ) ), 0.5, uStill ) );
        gl_FragColor = vec4( c, 1.0 );
        #include <fog_fragment>
      }`,
  })), most);
}
