import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import type { Disposer } from '@/game/arenas/kit';
import { Rng } from '@/utils/random';
import { AREA } from '../../city/format';
import { NEON_GLSL, SKY_GLSL } from './SkyDome';

type P3 = [number, number, number];
/** Where the surveyed city ends. Nothing in here may stand inside of it. */
export const X0 = AREA.x0;
const X1 = AREA.x1, Z0 = AREA.z0, Z1 = AREA.z1;
/** Heights between which there can be eyes. */
const LOW = -5, HIGH = 80;
/** Streets and water that go on behind the border: a point, a direction, half of the width that stays free. */
const OPEN: readonly (readonly [number, number, number, number, number])[] = [
  // in the north Rathenower Straße, Heidestraße, the canal, Scharnhorststraße, Chausseestraße, Gartenstraße, Ackerstraße, Brunnenstraße, Weinbergsweg, Choriner Straße, Schönhauser Allee and Straßburger Straße
  [-1740, -1250, 0.44, 0.9, 14], [-660, -1250, 0.5, 0.87, 18], [-470, -1250, 0.45, 0.89, 34], [-278, -1250, 0.5, 0.87, 12], [338, -1250, 0.59, 0.81, 18], [885, -1250, 0.6, 0.8, 13], [1262, -1250, 0.29, 0.96, 12], [1507, -1250, 0.46, 0.89, 16], [1598, -1250, 0.47, -0.88, 13], [1863, -1250, 0.11, -0.99, 12], [2231, -1250, 0.68, -0.73, 20], [2458, -1250, 0.62, -0.79, 12],
  // in the west Turmstraße, Alt-Moabit, the Spree, Altonaer Straße, Straße des 17. Juni, the canal, Budapester Straße, Kurfürstenstraße, Kleiststraße and Motzstraße
  [-2250, -858, 1, 0.04, 16], [-2250, -726, 0.98, 0.22, 16], [-2250, -382, 0.95, 0.31, 44], [-2250, 242, 0.81, 0.59, 18], [-2250, 481, 1, -0.09, 46], [-2250, 1176, 0.91, 0.42, 38], [-2250, 1318, 0.95, -0.31, 18], [-2250, 1624, 0.94, 0.34, 14], [-2250, 1939, 0.93, 0.36, 20], [-2250, 2372, 0.89, -0.46, 12],
  // in the south Möckernstraße, Mehringdamm, Zossener Straße, the canal, Prinzenstraße and Admiralstraße; and west of them Bülowstraße, Potsdamer Straße, Eisenacher Straße and Martin-Luther-Straße
  [10, 2500, -0.07, 1, 13], [658, 2500, 0.14, 0.99, 20], [1057, 2500, -0.19, 0.98, 13], [1493, 2500, 0.985, 0.175, 45], [1753, 2500, -0.44, 0.9, 14], [2489, 2500, -0.39, 0.92, 13], [-882, 2500, 0.26, -0.96, 14], [-1242, 2500, 0.28, -0.96, 18], [-2035, 2500, 0.02, 1, 12], [-2240, 2500, 0.01, 1, 18],
  // in the east Alexanderstraße, Stralauer Straße, the Spree, Köpenicker Straße, Oranienplatz and Skalitzer Straße
  [2500, -180, 0.57, -0.82, 24], [2500, 409, 1, 0.01, 16], [2500, 528, 1, 0.1, 58], [2500, 931, 0.92, 0.38, 14], [2500, 1925, 0.82, 0.57, 20], [2500, 2302, 0.98, -0.18, 24],
];
const free = (x: number, z: number, more: number) => OPEN.every(([ax, az, dx, dz, w]) => Math.abs((x - ax) * dz - (z - az) * dx) > (w + more) * Math.hypot(dx, dz));

/** How a wall looks: size of a window, share of them with light (less than 0: the whole of it shines), colour of the neon or -1, and a number of its own. */
type Look = readonly [cell: number, lit: number, neon: number, seed: number];

/** Collects walls. Every corner knows where on the wall it is, so that the shader can put windows on it. */
class Walls {
  readonly pos: number[] = []; readonly face: number[] = []; readonly look: number[] = []; readonly idx: number[] = [];
  /** a and b below, c above b, d above a, seen from outside with a on the left. What turns its back on the whole of the surveyed city is left out: nobody ever gets there to see it. */
  quad(a: P3, b: P3, c: P3, d: P3, l: Look) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.max(nx * (X0 - a[0]), nx * (X1 - a[0])) + Math.max(ny * (LOW - a[1]), ny * (HIGH - a[1])) + Math.max(nz * (Z0 - a[2]), nz * (Z1 - a[2])) <= 0) return;
    const n = this.pos.length / 3, w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.pos.push(...a, ...b, ...c, ...d); this.face.push(0, 0, w, h, w, 0, w, h, w, h, w, h, 0, h, w, h); this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    for (let i = 0; i < 4; i++) this.look.push(...l);
  }
  /** A box of which the upper face can be smaller: a storey, a roof, a spire. */
  box(x: number, z: number, w: number, d: number, y0: number, y1: number, turn: number, l: Look, inW = 0, inD = inW, lid: Look = [0, 0, -1, 0]) {
    const s = Math.sin(turn), c = Math.cos(turn), at = (u: number, v: number, y: number): P3 => [x + u * c + v * s, y, z - u * s + v * c], a = w / 2, b = d / 2, p = a - inW, q = b - inD;
    const low = [at(-a, b, y0), at(a, b, y0), at(a, -b, y0), at(-a, -b, y0)], top = [at(-p, q, y1), at(p, q, y1), at(p, -q, y1), at(-p, -q, y1)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(low[i], low[j], top[j], top[i], l); }
    if (p > 0 && q > 0) this.quad(top[0], top[1], top[2], top[3], lid);
  }
  /** Something round, from rings of a radius and a height. */
  lathe(x: number, z: number, rings: readonly (readonly [number, number, Look?])[], seg = 12) {
    for (let k = 1; k < rings.length; k++) {
      const [r0, y0] = rings[k - 1], [r1, y1, l = [0, 0, -1, 0.5]] = rings[k], at = (r: number, y: number, i: number): P3 => { const t = (i / seg) * Math.PI * 2; return [x + Math.sin(t) * r, y, z + Math.cos(t) * r]; };
      for (let i = 0; i < seg; i++) this.quad(at(r0, y0, i), at(r0, y0, i + 1), at(r1, y1, i + 1), at(r1, y1, i), l);
    }
  }
}

/** Places with towers: middle, spread, number and heights. What is planned today stands there by then. */
const TOWERS: readonly (readonly [number, number, number, number, number, number])[] = [
  [3000, -480, 260, 15, 110, 250], [-560, -1660, 330, 20, 80, 215], [420, -1620, 280, 12, 70, 150], [-330, 3030, 280, 18, 90, 225], [860, 2930, 330, 14, 70, 170], [-2620, 1350, 260, 17, 120, 260], [-2660, -520, 300, 10, 60, 130],
];
const DARK: Look = [0, 0, -1, 0.3];

function buildings(w: Walls, beacons: P3[]) {
  const rng = new Rng(2061), wall = (cell: number, lit: number, neon = -1): Look => [cell, lit * rng.range(0.4, 1.5), neon, rng.next()];
  // the first row behind the border is made of single houses, the ones behind it of whole blocks
  for (const [ring, off] of [22, 62, 116, 184, 270, 380, 520].entries()) {
    const near = ring < 1, deep = near ? 13 : 18 + ring * 5;
    for (const side of [0, 1, 2, 3]) {
      const along = side < 2 ? [X0 - off, X1 + off] : [Z0 - off, Z1 + off];
      for (let t = along[0]; t < along[1];) {
        const wide = near ? rng.range(16, 27) : rng.range(34, 74), m = t + wide / 2, x = side < 2 ? m : side === 2 ? X0 - off - deep / 2 : X1 + off + deep / 2, z = side === 0 ? Z0 - off - deep / 2 : side === 1 ? Z1 + off + deep / 2 : m;
        t += wide + (near ? 0 : rng.chance(0.4) ? 14 : 0);
        // the Tiergarten goes on in the west
        if ((x < X0 && z > 380 && z < 1100) || !free(x, z, wide * 0.5)) continue;
        const high = 17 + rng.next() * 5.5 + (rng.chance(0.08) ? rng.range(8, 26) : 0), l = wall(3.3 + ring * 0.5, 0.2), sx = side < 2 ? wide : deep, sz = side < 2 ? deep : wide, kind = rng.next();
        w.box(x, z, sx, sz, -8, high, 0, l);
        if (kind < 0.55) w.box(x, z, sx, sz, high, high + 4.6, 0, [3.2, 0.1, -1, l[3]], side < 2 ? 0.4 : 3.4, side < 2 ? 3.4 : 0.4, DARK);
        else if (kind < 0.8) w.box(x, z, sx, sz, high, high + 6.4, 0, DARK, side < 2 ? 0 : deep / 2, side < 2 ? deep / 2 : 0);
        else w.box(x, z, sx * 0.7, sz * 0.7, high, high + 3.2, 0, wall(3.2, 0.4));
      }
    }
  }
  for (const [cx, cz, spread, n, low, most] of TOWERS) for (let i = 0; i < n; i++) {
    const a = rng.next() * 7, r = Math.sqrt(rng.next()) * spread, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, h = low + (most - low) * rng.next() ** 1.6, b = rng.range(20, 34) + h * 0.05, k = rng.range(0.6, 1), turn = rng.range(-0.3, 0.3);
    if (!free(x, z, b)) continue;
    const neon = rng.chance(0.6) ? rng.pick([0, 0, 1, 1, 2, 3]) : -1, cell = 4 + Math.max(0, Math.hypot(x + 250, z - 375) - 700) * 0.0016, cut = rng.range(0.5, 0.8), l = wall(cell, 0.3, neon), up = wall(cell, 0.3, neon);
    w.box(x, z, b, b * k, -8, h * cut, turn, l); w.box(x, z, b * 0.74, b * k * 0.74, h * cut, h, turn, up, rng.chance(0.3) ? b * 0.2 : 0);
    if (h > 95) { w.box(x, z, 1.6, 1.6, h, h * 1.13, turn, DARK, 0.5); beacons.push([x, h * 1.13 + 1.5, z]); }
  }
}

/** The city goes on behind the border of what was surveyed: one mesh of dark silhouettes that stays where it is while the player walks. */
export function skyCity(d: Disposer, { uTime, uCalm }: { uTime: { value: number }; uCalm: { value: number } }): { mesh: Mesh; beacons: P3[] } {
  const w = new Walls(), beacons: P3[] = [], far = 3200, low = -1.6;
  buildings(w, beacons); beacons.push([78, 92, -846]); // the last one on the tower of the Charité
  // the ground out there
  for (const [a, b, c, e] of [[X0 - far, Z0 - far, X1 + far, Z0], [X0 - far, Z1, X1 + far, Z1 + far], [X0 - far, Z0, X0, Z1], [X1, Z0, X1 + far, Z1]]) w.quad([a, low, e], [c, low, e], [c, low, b], [a, low, b], [-1, 0, -1, 0]);
  const g = d.add(new BufferGeometry()), set = (name: string, l: number[], n: number) => g.setAttribute(name, new BufferAttribute(new Float32Array(l), n));
  set('position', w.pos, 3); set('aFace', w.face, 4); set('aLook', w.look, 4); g.setIndex(w.idx);
  const mesh = new Mesh(g, d.add(new ShaderMaterial({
    uniforms: { uTime, uCalm },
    vertexShader: /* glsl */`attribute vec4 aFace, aLook; varying vec4 vFace; flat varying vec4 vLook; varying vec3 vTo; varying float vHigh;
      void main() {
        vFace = aFace; vLook = aLook; vHigh = position.y; vTo = ( modelMatrix * vec4( position, 1.0 ) ).xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        // the television tower can be seen from places from which it is behind the far plane: the last bit of the depth is spread over all that is there
        #ifdef USE_REVERSED_DEPTH_BUFFER
        if ( gl_Position.w > 2400.0 ) gl_Position.z = max( gl_Position.z, gl_Position.w * ( 1.6e-6 - ( gl_Position.w - 2400.0 ) * 0.8e-9 ) );
        #else
        if ( gl_Position.w > 2400.0 ) gl_Position.z = min( gl_Position.z, gl_Position.w * ( 0.9999968 + ( gl_Position.w - 2400.0 ) * 1.6e-9 ) );
        #endif
      }`,
    fragmentShader: /* glsl */`${SKY_GLSL}
      varying vec4 vFace; flat varying vec4 vLook; varying vec3 vTo; varying float vHigh; uniform float uTime, uCalm;
      ${NEON_GLSL}
      float hash( vec2 p ) { vec3 q = fract( p.xyx * vec3( 0.1031, 0.103, 0.0973 ) ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      /** share of a pixel of the width w that lies between a and b */
      float span( float x, float w, float a, float b ) { return clamp( ( min( x + w * 0.5, b ) - max( x - w * 0.5, a ) ) / w, 0.0, 1.0 ); }
      void main() {
        float d = length( vTo ), cell = vLook.x, seed = vLook.w; vec3 to = vTo / d, n = normalize( cross( dFdx( vTo ), dFdy( vTo ) ) );
        vec2 at = vFace.xy, px = max( fwidth( at ), 1e-4 );
        // moon from the west, and from below what the streets give off
        vec3 c = vec3( 0.022, 0.021, 0.034 ) * ( 0.6 + 0.8 * seed ) * ( 0.7 + 0.8 * max( 0.0, dot( n, vec3( -0.6, 0.45, 0.5 ) ) ) ), light = vec3( 0.0 );
        c += mix( vec3( 0.05, 0.012, 0.045 ), vec3( 0.012, 0.03, 0.055 ), step( 0.5, fract( seed * 7.0 ) ) ) * exp( - max( vHigh, 0.0 ) / 9.0 );
        if ( cell < 0.0 ) c = vec3( 0.012, 0.012, 0.022 );
        if ( cell > 0.0 && vLook.y > 0.0 ) {
          vec2 size = vec2( cell, max( 3.2, cell * 0.85 ) * ( 0.94 + 0.16 * seed ) ), g = at / size, id = floor( g ), f = g - id, w = px / size;
          float k = hash( id + seed * 517.0 ), flat_ = hash( vec2( id.y, seed * 91.0 ) ), on = step( k, vLook.y * ( flat_ > 0.86 ? 2.6 : 0.85 ) );
          vec3 warm = mix( vec3( 1.0, 0.52, 0.2 ), k * 31.0 - floor( k * 31.0 ) > 0.72 ? vec3( 0.4, 0.75, 1.0 ) : vec3( 1.0, 0.68, 0.36 ), 0.75 );
          float shape = span( f.x, w.x, 0.2, 0.8 ) * span( f.y, w.y, 0.24, 0.8 ), fine = 1.0 - smoothstep( 0.35, 1.1, max( w.x, w.y ) );
          float fit = step( 2.4, at.y ) * step( at.y, vFace.w - 0.6 );
          // where a window is smaller than a pixel only the mean of them all is left
          // seen from close by there are frames, a lamp under the ceiling and dark panes where nobody is at home
          float frame = 1.0 - span( f.x, w.x, 0.485, 0.515 ) - span( f.y, w.y, 0.6, 0.63 ), room = 0.55 + 0.6 * smoothstep( 0.24, 0.8, f.y ) - 0.35 * step( 0.6, fract( k * 91.0 ) ) * step( f.y, 0.5 );
          light += warm * ( 0.25 + 0.6 * fract( k * 57.0 ) ) * mix( vLook.y * 0.3, on * shape * max( frame, 0.15 ) * room, fine ) * fit;
          c *= 1.0 - 0.75 * shape * fine * fit; c += c * 0.7 * span( f.y, w.y, 0.94, 1.0 ) * fine;
        }
        int hue = int( vLook.z + 0.5 );
        if ( vLook.z >= 0.0 && vLook.y >= 0.0 ) {
          float line = span( at.y, px.y, vFace.w - 2.6, vFace.w - 1.4 ) + step( 0.45, seed ) * ( span( at.x, px.x, 0.0, 0.7 ) + span( at.x, px.x, vFace.z - 0.7, vFace.z ) ) * step( vFace.w * 0.3, at.y );
          line += step( seed, 0.25 ) * span( fract( at.y / 19.0 ) * 19.0, px.y, 0.0, 0.7 );
          light += NEON[ hue ] * min( line, 1.0 ) * 1.5 * ( 1.0 - uCalm );
        }
        if ( vLook.y < 0.0 ) light = NEON[ hue ] * - vLook.y;
        // shops along the street
        if ( cell > 0.0 && vLook.y > 0.0 && cell < 4.4 ) {
          float g = at.x / 4.6, id = floor( g ), k = hash( vec2( id, seed * 211.0 ) ), w = px.x / 4.6, f = g - id, wide = mix( 0.8, span( f, w, 0.1, 0.9 ), 1.0 - smoothstep( 0.4, 1.2, w ) ), bars = 1.0 - span( fract( f * 3.0 ), w * 3.0, 0.0, 0.06 );
          light += vec3( 1.0, 0.56, 0.26 ) * step( 0.4, k ) * ( 0.12 + 0.3 * smoothstep( 0.4, 2.8, vHigh ) ) * span( vHigh, px.y, 0.6, 2.7 ) * wide * bars;
          light += NEON[ int( fract( seed * 37.0 ) * 5.99 ) ] * step( 0.62, fract( k * 13.0 + seed ) ) * 1.1 * span( vHigh, px.y, 3.05, 3.4 ) * wide;
        }
        vec4 air = veil( to, d, vHigh );
        gl_FragColor = vec4( mix( air.rgb, c, air.a ) + light * max( air.a, exp( - d * 0.0021 ) * 0.8 ), 1.0 );
      }`,
  })));
  // everything around the player: there is always some of it in the picture
  mesh.frustumCulled = false;
  return { mesh, beacons };
}
